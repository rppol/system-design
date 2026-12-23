# Design WhatsApp
## Intuition

> **Design intuition**: WhatsApp's core challenges are message delivery guarantees (at-least-once with acknowledgments), real-time presence (online/offline for 2 billion users), and end-to-end encryption (keys on device, not server). The persistent WebSocket connection architecture is what enables real-time message delivery without polling.

**Key insight**: WhatsApp stores messages only until delivered — once a message reaches the recipient's device, it's deleted from servers. This is what enables end-to-end encryption: messages exist on servers only transiently, and in encrypted form. Server design is built around this "store and forward" with delivery receipts model.

**System at a glance**: WhatsApp is a cross-platform messaging application with 3 billion monthly active users and over 2 billion daily actives (Meta, 2025), 100+ billion messages sent per day, 1-to-1 and group messaging (up to 1024 members), voice/video calls, end-to-end encryption for all messages, media sharing (photos, videos, documents, voice notes), and read receipts (single tick -> double tick -> blue ticks).

---

## 1. Requirements Clarification

### Functional Requirements
- One-on-one messaging with delivery and read receipts
- Group messaging (up to 1024 members)
- Media sharing (images, video, audio, documents)
- Online presence and "last seen" status
- Message history (accessible after app reinstall)
- Push notifications for offline users
- Voice and video calls (media path out of scope; signaling and TURN capacity are sized in §10 and §11)

### Non-Functional Requirements
- **Availability**: 99.99% (52 min/year downtime)
- **Latency**: Messages delivered in < 500ms for online users
- **Consistency**: Eventual consistency acceptable (messages may arrive slightly out of order)
- **Durability**: Messages must not be lost in transit
- **Scale**: 100+ billion messages/day, ~3.5M messages/sec at peak

### Out of Scope
- Payment features, status/stories, business API

---

## 2. Scale Estimation

```text
Users: 3 billion MAU, 2 billion+ daily actives
Messages: 100 billion/day / 86,400 = ~1.16M messages/sec average
          Peak factor ~3x (evenings across populous timezones): ~3.5M/sec

Media: ~1 billion photo/video/document shares per day (see §10)
       1B x ~500KB uncompressed = 500 TB/day of bytes -- far more than the
       message path should ever carry
       -> Media goes to blob storage + CDN; the message itself carries only a
          URL and a decryption key (§4, Media Sharing)
       -> Message path alone: 100B x ~1KB (ciphertext + envelope + routing
          metadata) = ~100 TB/day

Connections: ~500M concurrent WebSocket connections at peak
             (2B+ daily actives, roughly 25% of them connected at once)
```

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    iOS([iOS App]) --> LB{Load Balancer}
    Droid([Android]) --> LB
    LB --> CS1(Chat Server 1)
    LB --> CS2(Chat Server 2)
    LB --> CS3(Chat Server N)
    CS1 --> Redis@{ icon: "logos:redis", form: "square", label: "Redis<br/>presence + routing", pos: "b", h: 44 }
    CS2 --> Kafka@{ icon: "logos:kafka", form: "square", label: "Kafka<br/>message queue", pos: "b", h: 44 }
    CS3 --> Media(Media Service<br/>S3 + CDN)
    CS1 --> UserDB@{ icon: "logos:cassandra", form: "square", label: "User / Group DB<br/>Cassandra", pos: "b", h: 44 }
    Kafka --> MsgStore@{ icon: "logos:cassandra", form: "square", label: "Message Store<br/>Cassandra", pos: "b", h: 44 }
    Kafka --> Push(Push Notification<br/>Service)

    class iOS,Droid io
    class LB mathOp
    class CS1,CS2,CS3 req
    class Media train
    class Push frozen
```

*Clients connect over WebSocket through a load balancer to a stateless chat-server fleet, which fans out to Redis for presence and routing, Kafka as the durability buffer, media storage, and the Cassandra-backed message and user stores.*

---

## 4. Component Deep Dives

### WebSocket Connection Management

This design keeps a persistent WebSocket connection for each online user. The real app uses its own protocol over TCP (§6).

**Why WebSocket?**
- Bidirectional: server can push messages without client polling
- Low overhead: no HTTP headers per message
- Real-time: sub-100ms delivery

**Connection mapping** (critical for routing):
```mermaid
sequenceDiagram
    participant B as User B
    participant SN as ChatServer N
    participant R as Redis
    participant A as User A
    participant SA as ChatServer A

    B->>SN: connects (WebSocket)
    SN->>R: store userId_B -> serverN
    Note over A,SA: Later, Alice sends to Bob
    A->>SA: send message to B
    SA->>R: lookup - where is B?
    R-->>SA: serverN
    SA->>SN: forward message
    SN->>B: deliver over WebSocket
```

*Redis is the connection-routing table: every WebSocket lands on exactly one chat server, and a sender's server looks up that mapping before forwarding a message to the recipient's server.*

```bash
# One entry per connected device. The chat server that owns the socket writes it,
# renews it on every heartbeat, and deletes it on a clean disconnect.
redis-cli HSET conn:u12345:d1 serverId chat-07 socketId 8f31ac connectedAt 1770000000
redis-cli EXPIRE conn:u12345:d1 30          # heartbeat every 10s renews this

# Multi-device: one user has several sockets, so the sender fans out to all of them.
redis-cli SADD  devices:u12345 d1 d2 d3
redis-cli EXPIRE devices:u12345 86400

# Routing lookup on the send path.
redis-cli SMEMBERS devices:u12345           # -> d1 d2 d3
redis-cli HGET conn:u12345:d1 serverId      # -> chat-07  (empty = offline -> push)
```

If the TTL expires the device is considered offline, so the message is queued durably and a
push notification is sent instead. The 30-second TTL against a 10-second heartbeat is
deliberate: it tolerates two lost heartbeats before declaring a device gone, which is what
stops a single GC pause or a brief network blip from bouncing every user to the push path.

**Broken, then fixed — the registry write that outlives its socket.** The obvious
implementation registers the connection on connect and deletes it on disconnect:

```java
// BROKEN: a crashed chat server never runs onClose, so Redis keeps pointing at it.
void onOpen(Session session, String userId, String deviceId) {
    redis.hset("conn:" + userId + ":" + deviceId,
               Map.of("serverId", SERVER_ID, "socketId", session.getId()));
}
void onClose(String userId, String deviceId) {
    redis.del("conn:" + userId + ":" + deviceId);          // never runs on a hard crash
}
```

If `chat-07` is OOM-killed, 800,000 registry entries still name it. Every sender then
forwards to a dead server, the forward times out after (say) 5 seconds, and the send path's
latency collapses while the messages are neither delivered nor queued.

```java
// FIXED: the registry entry is a lease, not a fact. It expires unless renewed.
private static final int LEASE_SECONDS = 30;

// A script runs as one step in Redis: no crash and no other connection gets in between.
private static final String WRITE_LEASE = """
    redis.call('HSET', KEYS[1], 'serverId', ARGV[1], 'socketId', ARGV[2], 'connectedAt', ARGV[3])
    redis.call('EXPIRE', KEYS[1], ARGV[4])""";
private static final String DELETE_IF_MINE = """
    if redis.call('HGET', KEYS[1], 'socketId') == ARGV[1] then redis.call('DEL', KEYS[1]) end""";

void onOpen(Session session, String userId, String deviceId) {
    session.getUserProperties().put("connectedAt", String.valueOf(now()));
    writeLease(session, userId, deviceId);
}

// Called from the heartbeat handler on every client ping (every ~10s).
// Writes the entry again, because EXPIRE does nothing when the key is gone.
void onHeartbeat(Session session, String userId, String deviceId) {
    writeLease(session, userId, deviceId);
}

// Fast path only. A late close must not delete the entry of a newer connection.
void onClose(Session session, String userId, String deviceId) {
    redis.eval(DELETE_IF_MINE, List.of("conn:" + userId + ":" + deviceId), List.of(session.getId()));
}

private void writeLease(Session session, String userId, String deviceId) {
    redis.eval(WRITE_LEASE, List.of("conn:" + userId + ":" + deviceId),
               List.of(SERVER_ID, session.getId(),
                       (String) session.getUserProperties().get("connectedAt"),
                       String.valueOf(LEASE_SECONDS)));
}
```

Now a server crash self-heals in at most 30 seconds with no cleanup job, no distributed lock,
and no cross-server coordination. This is the general shape: **any registry entry describing a
live process must be a lease that the process renews, never a record it promises to delete.**

<!-- clip dead-server-still-in-the-list -->

---

### Message Flow

**Happy path (both online)**:
```mermaid
sequenceDiagram
    participant Alice
    participant SA as Chat Server A
    participant R as Redis
    participant K as Kafka
    participant SB as Chat Server B
    participant Bob

    Alice->>SA: "Hey Bob!" (WebSocket)
    SA->>R: lookup Bob's server
    R-->>SA: Server B
    SA->>K: persist message (async)
    SA->>SB: forward message
    SB->>Bob: deliver (WebSocket)
    K-->>SA: write acked
    SA-->>Alice: one grey tick (server ACK)
    Bob-->>SB: ACK, delivery tick shown
    SB-->>SA: relay ACK
    SA-->>Alice: update to double tick
```

*Forwarding to Bob does not wait for the Kafka write, but the server ACK (one grey tick) does. If Chat Server A crashes before that ACK, the message stays in Alice's local send queue and the client replays it (War Story 1). The tick moves to two grey ticks only after Bob's ACK comes back through both chat servers.*

**Message delivery states**:
```mermaid
stateDiagram-v2
    state "Sent - one grey tick" as Sent
    state "Delivered - two grey ticks" as Delivered
    state "Read - two blue ticks" as Read

    [*] --> Sent: reaches<br/>WhatsApp servers
    Sent --> Delivered: reaches<br/>recipient's device
    Delivered --> Read: recipient opens<br/>the conversation
    Read --> [*]
```

*The state only moves up: sent, delivered, read. The answers can arrive in another order, because the forward to Bob does not wait for the Kafka write. So Alice's phone shows the highest state that it has seen, and Bob's phone drops a second copy of a message by its message id.*

**Offline recipient**:
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Alice([Alice sends]) --> Check{Bob online?}
    Check -->|"no - Redis miss"| Store@{ icon: "logos:cassandra", form: "square", label: "Queue in<br/>Cassandra", pos: "b", h: 44 }
    Check -->|"no - Redis miss"| Push(Push via<br/>APNs / FCM)
    Store --> Wake(Bob's device<br/>wakes, reconnects)
    Push --> Wake
    Wake --> Deliver([Server delivers<br/>queued messages])

    class Alice io
    class Check mathOp
    class Push frozen
    class Wake train
    class Deliver io
```

*When Redis shows no connection for Bob, the message is durably queued in Cassandra while a push notification wakes his device - both paths converge once he reconnects and the server drains the queue.*

---

### Message Storage

**WhatsApp's actual approach**: Messages are stored on the device, NOT long-term on servers.

- Server stores messages until they're delivered to all recipients
- Once delivered, server deletes (or can archive in encrypted form)
- This is enforced by the end-to-end encryption — server can't read messages anyway

**Schema (Cassandra)**:

```cql
-- Undelivered messages, partitioned by conversation so a reconnecting device
-- reads one contiguous slice. DESC clustering makes "newest first" a forward scan.
CREATE TABLE messages (
    conversation_id  uuid,          -- partition key: hash(min(a,b) || max(a,b)) for 1:1
    message_id       timeuuid,      -- clustering key: time-ordered within conversation
    sender_id        bigint,
    ciphertext       blob,          -- server cannot read this (E2E, below)
    message_type     text,          -- TEXT | IMAGE | VIDEO | AUDIO | DOCUMENT
    media_url        text,
    created_at       timestamp,
    PRIMARY KEY ((conversation_id), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC)
  AND default_time_to_live = 2592000          -- 30d backstop; rows are deleted on delivery
  AND compaction = {'class': 'TimeWindowCompactionStrategy',
                    'compaction_window_unit': 'DAYS',
                    'compaction_window_size': 1};

-- Per-device delivery state. Partitioned by user so "what do I still owe this
-- device?" is a single-partition read on reconnect.
CREATE TABLE pending_delivery (
    user_id          bigint,
    device_id        uuid,
    message_id       timeuuid,
    conversation_id  uuid,
    delivered_at     timestamp,
    read_at          timestamp,
    PRIMARY KEY ((user_id, device_id), message_id)
) WITH CLUSTERING ORDER BY (message_id ASC)
  AND default_time_to_live = 2592000;         -- ends with its message
```

Three choices in that DDL carry the design. `TimeWindowCompactionStrategy` keeps each day in its
own SSTable, so a day whose rows have all expired is dropped whole instead of being merged
repeatedly, which `SizeTieredCompactionStrategy` would do. It fits data that ends by TTL, and
here that has a cost: a row that is deleted on a later day leaves its tombstone in a later
window, so its space comes back only when the old window expires. The
`default_time_to_live` is a backstop, not the delivery mechanism: rows are deleted when
delivered, and the TTL only bounds the damage from a device that never returns. And
`pending_delivery` is partitioned by `(user_id, device_id)` rather than by user, because
multi-device means the same message is owed independently to each of a user's devices and
each must be able to drain its own queue.

**Why Cassandra?**
- Write-heavy (100B+ message writes/day)
- No complex queries (lookup by conversation_id + time range)
- Naturally distributed, no single point of failure
- TTL as a 30-day backstop for devices that never come back (delivered rows are deleted)

---

### Group Messaging

**Challenge**: 1 message → potentially 1024 deliveries

**Fanout approaches**:

*Option A: Fanout on write (WhatsApp's approach)*
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Alice([Alice sends to Group G]) --> Fetch(Group Service<br/>fetches member list)
    Fetch --> Fanout{Fan out}
    Fanout --> Copies@{ icon: "logos:kafka", form: "square", label: "Kafka<br/>1024 message copies", pos: "b", h: 44 }
    Copies --> Deliver([Each member's Chat Server<br/>delivers or queues offline])

    class Alice io
    class Fetch base
    class Fanout mathOp
    class Deliver io
```

*Fanout-on-write creates one Kafka copy per group member at send time - simple to reason about, but the 1024x write amplification is exactly what later gets optimized away for members who stay offline.*

Pros: Simple; member-specific delivery tracking
Cons: 1024× write amplification per group message

*Option B: Fanout on read*
- Store one copy, each member reads from group log
- Pros: low write amplification
- Cons: complex read path, harder delivery tracking per member

*Optimization for large groups*: Don't fan out to offline members immediately. Only deliver to online members. Offline members pull group messages on reconnect from a group message log.

**Maximum group size evolution**: 100 → 256 → 512 (May 2022) → 1024 (November 2022, announced alongside Communities, and still the limit).

#### Group State Storage

Each group has a `group_id` (server-assigned, 64-bit). Group metadata (name, avatar, description, admin list, settings) lives in Cassandra:

```cql
CREATE TABLE groups (
    group_id     bigint PRIMARY KEY,
    name         text,
    description  text,
    creator_id   bigint,
    created_at   timestamp,
    admin_ids    set<bigint>,
    settings     map<text, text>
);

-- Membership is its own table, not a collection column on `groups`.
-- A Cassandra collection is read whole and not paged, so each read of
-- `groups` would load all 1,024 members.
CREATE TABLE group_members (
    group_id   bigint,
    user_id    bigint,
    role       text,          -- MEMBER | ADMIN
    joined_at  timestamp,
    PRIMARY KEY ((group_id), user_id)
);

-- Reverse index: "which groups is this user in?" on reconnect.
CREATE TABLE user_groups (
    user_id    bigint,
    group_id   bigint,
    PRIMARY KEY ((user_id), group_id)
);
```

For very large groups, the member list is sharded into a separate table to avoid wide rows.

#### Group Message Fan-Out at Scale

When Alice sends a message to a 1000-member group:
1. Client encrypts once with her sender key for the group (Signal Protocol).
2. Sends ciphertext to server with destination = `group_id`.
3. Server looks up the member list, but does NOT decrypt or re-encrypt (E2E preserved).
4. Server fans out the ciphertext to each member's device(s).
5. With multi-device: 1000 members × avg 1.5 devices = ~1500 deliveries per message.

**Bandwidth implication**: A 1024-member group sending 100 messages/day amplifies to ~100K member deliveries a day. With 100,000 active groups of this size, this is 10B deliveries/day, a tenth of all group deliveries (§10: 20B group messages x 5 recipients).

The fan-out worker is the piece of code this whole section rests on. It never touches
plaintext, writes the message once into the group log, groups deliveries per destination chat
server, and sends an offline device only a push, because that device reads the group log when it
reconnects (§5):

```java
/** Fans one group ciphertext out to every member device. Never decrypts. */
public final class GroupFanoutWorker {

    private static final int BATCH = 1024;       // the largest group is one page

    private final MemberRepository members;      // group_members table
    private final ConnectionRegistry registry;   // the Redis leases above
    private final ChatServerClient servers;      // server-to-server forwarding
    private final GroupLog groupLog;             // one row per group message, read on reconnect
    private final PushGateway push;              // APNs / FCM

    /** Called once per group message, off the sender's request path. */
    public void fanout(GroupMessage msg) {
        // Durable first. A push that arrives before the row exists shows an
        // empty chat, and the user has already spent the notification.
        groupLog.append(msg);

        // 1. Page the member list. Never load 1M members into memory for a broadcast group.
        for (List<Long> page : members.pagedMemberIds(msg.groupId(), BATCH)) {

            // 2. Resolve every member's devices to the chat server holding each socket.
            //    One pipelined Redis round trip per page, not one per device.
            Map<String, List<DeviceRef>> byServer = new HashMap<>();
            List<DeviceRef> offline = new ArrayList<>();

            for (DeviceRef device : registry.lookupDevices(page)) {
                if (device.userId() == msg.senderId() && device.isSendingDevice()) {
                    continue;                        // do not echo to the sender's own device
                }
                String server = device.serverId();   // null => lease expired => offline
                if (server == null) {
                    offline.add(device);
                } else {
                    byServer.computeIfAbsent(server, k -> new ArrayList<>()).add(device);
                }
            }

            // 3. One forward per destination server, carrying many devices.
            //    With 25% of ~1,500 devices online: ~375 deliveries in 200-260 network calls.
            byServer.forEach((server, devices) -> {
                try {
                    servers.forwardBatch(server, msg.ciphertext(), msg.messageId(), devices);
                } catch (ServerUnreachableException e) {
                    offline.addAll(devices);         // treat an unreachable peer as offline
                }
            });

            // 4. Offline devices: only wake them. They pull the message from the group log.
            if (!offline.isEmpty()) {
                push.notifyAll(offline, msg.groupId());
            }
        }
    }
}
```

Three properties are worth defending out loud in an interview. The member list is **paged**,
because a broadcast-style group is the case that turns a fan-out into an OOM. Deliveries are
**grouped by destination server**: about 375 of the 1,500 devices are online (25%), and they
sit on about 200 to 260 of the 250-500 chat servers (§10), so that many network calls carry
them. The calls for one page can never pass the *server count*. And the durable write
**precedes** the push notification, because the reverse order produces the worst possible user experience: a
notification that opens an empty conversation.

#### Sender Key Distribution

- Initial setup: when Alice joins a group, every existing member sends Alice (encrypted point-to-point) their current sender key.
- Cost: O(N) per join, O(1) per subsequent message.
- Member removed: every remaining member rotates their sender key and re-distributes. O(N²) cost on removal — expensive for large groups, which is why removals are batched in admin operations.

```mermaid
xychart-beta
    title "Sender Key Cost: Join vs. Member Removal"
    x-axis "Group size (members)" [10, 100, 500, 1024]
    y-axis "Key operations" 0 --> 1100000
    bar "member removal" [100, 10000, 250000, 1048576]
    bar "join" [10, 100, 500, 1024]
```

*Joining costs O(N) key deliveries (the barely-visible lower bar), but removing one member forces every remaining member to rotate and redistribute keys - O(N²), the towering upper bar - which is why WhatsApp batches removals instead of processing them one at a time.*

#### Admin Operations

Add/remove member, change name/avatar, modify settings: special protocol stanzas that trigger an update of Cassandra group state, a notification fan-out to all members ("Alice added Bob to the group"), and a sender key rotation if removing a member. All admin operations are idempotent (replayed safely).

#### Communities (2022 Feature)

A "community" links up to 100 groups under a parent identity, plus an announcement group admins can broadcast to. Each sub-group still uses its own Signal session and sender keys — the community layer is purely an organizational wrapper, not a new encryption layer. The binding limit is on people, not groups: WhatsApp caps a community at **2,000 members total**, counting every member across its sub-groups and announcement group, so a community is a coordination construct rather than a broadcast megaphone.

#### Broadcast Lists

One-to-many distribution: sender selects up to 256 contacts; message sent individually to each (each appears as a 1:1 message). Recipients don't see other recipients (unlike groups). Server-side: just N parallel 1:1 sends — no special infrastructure.

#### Polls, Reactions, and Replies

Built as message types: a poll vote is itself an encrypted message referencing the poll's message ID. Reactions are small encrypted payloads (just the emoji + message_id reference) — bandwidth-light at <100 bytes per reaction. Aggregation is done client-side: each device collects reactions and displays counts.

---

### End-to-End Encryption (Signal Protocol)

WhatsApp implemented the Signal Protocol (formerly TextSecure / Axolotl) globally by April 2016 — one of the largest E2E deployments ever (1B+ users at the time). Understanding the protocol mechanics is critical for any senior system design discussion.

#### Key Hierarchy

- **Identity keys** (long-term): Each device generates a Curve25519 identity key pair on first install. Public key uploaded to WhatsApp's server.
- **Signed pre-keys**: Medium-term keys (rotated weekly), signed by the identity key.
- **One-time pre-keys**: Short-term keys (100+ uploaded at a time; consumed one per new conversation). When stock falls below a threshold, the client uploads more.
- **Session keys**: Derived per-conversation using the X3DH (Extended Triple Diffie-Hellman) handshake.
- **Message keys**: Derived per-message via the Double Ratchet algorithm, providing **forward secrecy** (past messages stay secure if the current key is compromised) and **future secrecy** (compromise doesn't extend forward).

#### X3DH Handshake (First Message to a New Contact)

```mermaid
sequenceDiagram
    participant B as Bob
    participant S as Server
    participant A as Alice

    Note over B,S: Setup, any time before first contact
    B->>S: publish identity key + signed prekey + one-time prekeys

    Note over A,S: Alice sends the first message, Bob offline
    A->>S: fetch Bob's identity key + signed prekey + one-time prekey
    S-->>A: return keys
    A->>A: compute SK from 4 DH outputs
    A->>S: send identity key + ephemeral key + first ciphertext
    S->>B: deliver when Bob reconnects
    B->>B: look up prekey, compute same SK, decrypt
    Note over A,B: Double Ratchet takes over from here
```

*Alice derives the shared secret entirely from Bob's uploaded keys without Bob ever being online - the one-time prekey is what lets this handshake complete asynchronously.*

1. Alice fetches Bob's identity key + signed pre-key + one one-time pre-key from the server.
2. Alice computes a shared secret SK = KDF(DH(IK_A, SPK_B) || DH(EK_A, IK_B) || DH(EK_A, SPK_B) || DH(EK_A, OPK_B)).
3. Alice sends Bob her identity key + ephemeral key + first encrypted message.
4. Bob receives the message, looks up OPK_B by ID, computes the same SK, and decrypts.
5. From this point forward, both have a shared session; the Double Ratchet takes over.

Alice can compute a shared secret using Bob's public keys WITHOUT Bob being online — this is the magic of X3DH.

#### Double Ratchet for Subsequent Messages

Key chain: RootKey → ChainKey → MessageKey (a new key for every message). Two ratchets work together:
- A **DH ratchet**, renewed on each message-direction change.
- A **chain ratchet**, deriving the next symmetric key per direction.

Even if an attacker gets one message's key: past messages stay safe (forward secrecy) and future messages use different keys (break-in recovery). Lost messages can still be decrypted out-of-order using "skipped message keys" (stored up to a configurable horizon).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    RK(Root Key) --> DHR{DH ratchet}
    DHR --> CK1(Chain Key 1)
    CK1 --> CR1{chain ratchet}
    CR1 --> MK1([Message Key 1])
    CR1 --> CK2(Chain Key 2)
    CK2 --> CR2{chain ratchet}
    CR2 --> MK2([Message Key 2])
    CK1 -.->|"discarded after use"| Gone(Old key discarded<br/>forward secrecy)

    class RK frozen
    class DHR,CR1,CR2 mathOp
    class CK1,CK2 base
    class MK1,MK2 io
    class Gone mathOp
```

*The DH ratchet steps forward only on a message-direction change; the chain ratchet derives a fresh Message Key on every message, and each Chain Key is discarded the instant it's used - the mechanism behind forward secrecy.*

<!-- clip each-message-its-own-key -->

#### Server's Limited View

WhatsApp's server stores only ciphertext plus minimal metadata (sender, recipient(s), timestamp, message ID, size) and cannot decrypt content — it has no key access. Metadata still reveals communication graphs (who talks to whom, when), which remains a critical privacy limitation even with full E2E encryption.

#### Key Transparency (2023 Initiative)

A directory service publishes verifiable logs of identity keys, so users can verify "is the key I'm encrypting to actually Bob's, not a server-substituted MITM key?" The design is based on CONIKS / Key Transparency research and ships as WhatsApp's open-sourced **Auditable Key Directory (AKD)**. Verification is automatic — a user tapping "verify security code" gets the check for free, with no extra opt-in step — and since September 2024 Cloudflare has acted as an independent third-party auditor of the directory's append-only proofs, so a tampered directory is externally detectable rather than only self-attested.

**Key storage challenge**: Private keys are stored ONLY on device. If the phone is lost, messages are gone unless backed up — backup encryption is a separate system (iCloud/Google Drive with a user-controlled key).

---

### Online Presence and Last Seen

```mermaid
stateDiagram-v2
    [*] --> Online: connects,<br/>Redis key TTL=30s
    Online --> Online: heartbeat every 10s<br/>renews TTL
    Online --> Offline: TTL expires or<br/>disconnect event
    Offline --> Online: reconnects
    Offline --> [*]: last seen stays<br/>in its own key
```

*Presence is soft state. The Redis TTL, not a persisted record, is the source of truth for "online". With a 30-second TTL and a 10-second heartbeat, a user flips to offline after about three missed heartbeats, not one.*

**Redis structure**:
```text
Key: presence:{userId}
Value: {status: ONLINE, serverId: ...}
TTL: 30 seconds

Key: lastseen:{userId}
Value: timestamp, written on every heartbeat
TTL: none, so it is still there when the presence key is gone
```

**Privacy settings**: Users can hide last seen, profile photo, status from specific people. This is a filter at read time, not write time.

---

### Media Sharing

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Sel([User selects photo]) --> Comp(Compress + encrypt<br/>on device)
    Comp --> S3@{ icon: "logos:aws-s3", form: "square", label: "Upload to S3<br/>via pre-signed URL", pos: "b", h: 44 }
    S3 --> Msg(Send message with<br/>URL + key)
    Msg -.->|"normal chat flow"| Recv(Recipient gets<br/>URL + key)
    Recv --> CDN@{ icon: "logos:aws-cloudfront", form: "square", label: "Download from<br/>CloudFront CDN", pos: "b", h: 44 }
    CDN --> Dec([Decrypt locally])

    class Sel io
    class Comp mathOp
    class Msg req
    class Recv req
    class Dec io
```

*Media bytes never touch the chat servers - only the URL and decryption key ride the normal encrypted message path, while the file itself flows through S3 and the CloudFront edge.*

Media on S3 is encrypted with a randomly generated key. The key travels with the message (encrypted). Even Amazon can't read the media.

---

### Database Design

| Data | Database | Why |
|------|----------|-----|
| Messages in transit | Cassandra | Write-heavy, TTL, distributed |
| User profiles | PostgreSQL | Relational, ACID, infrequently written |
| Contacts/Social graph | Redis + PostgreSQL | Fast lookup + durable storage |
| Online presence | Redis | Ephemeral, fast TTL, pub/sub |
| Connection routing | Redis | Low-latency lookup |
| Media files | S3 + CloudFront | Blob storage + CDN delivery |
| Group membership | Cassandra | Large groups, write-heavy |

---

## 5. Design Decisions & Tradeoffs

### Message Storage: On-Device vs. Server-Side

**Option A: Server-side persistent storage** (like email) — messages remain in a central datastore indefinitely, recoverable from any device, easy to back up centrally.

**Option B: On-device storage with transient server-side queueing (WhatsApp's approach)** — the server holds a message only until it has been delivered to all of a user's devices, then deletes it (capped at 30 days for undelivered messages).

**Decision**: On-device storage. This is what makes end-to-end encryption meaningful — if the server retained plaintext-equivalent copies, a subpoena or breach would expose history regardless of transport encryption. The trade-off is durability: losing a phone without a configured backup means losing message history.

**Closing the durability gap without reopening the plaintext gap** — this is how §1's "message history accessible after app reinstall" is actually delivered. The backup archive goes to the platform's cloud (iCloud/Google Drive), but it is encrypted on-device first with a key the cloud provider never sees, so the archive is opaque to Apple, Google *and* WhatsApp. The user picks how that key is held:

- **64-digit key**: the client generates it, shows it once, and stores it nowhere. Recovery means typing it back in. Zero server involvement, zero recovery path if it is lost.
- **User password**: the key is sealed into a **Backup Key Vault** built on hardware security modules. WhatsApp learns only that *a* key exists in the HSM, never the key itself; the HSM verifies the password and releases the key, and it permanently destroys the key after a small number of failed attempts.

That attempt limit is the whole design. A password short enough for a human to remember has far too little entropy to survive offline brute force, so the HSM converts it into an *online-only* guessing problem with a hard cap — trading "unguessable secret" for "guessable secret plus tamper-resistant hardware that refuses to be guessed at." The backup system is therefore a genuinely separate trust boundary from the messaging pipeline: compromising the chat servers yields nothing that decrypts an archive.

### Group Fanout: Write-Time vs. Read-Time

**Option A: Fanout on write** — at send time, create one message copy per group member (up to 1024x write amplification), each independently tracked for delivery and read receipts.

**Option B: Fanout on read** — store a single copy in a group log; each member's client pulls from the shared log and tracks its own read cursor.

**Decision**: Fanout on write for online members, with fanout on read as a fallback for offline members (pull on reconnect). This hybrid preserves per-member delivery and read receipts — a core WhatsApp UX feature — for the common case, while avoiding the full 1024x write cost for members who stay offline for days.

### Consistency: Eventual vs. Strict Ordering

**Option A: Strict global ordering** — a single sequencer assigns a global order to every message, guaranteeing identical message order on every device.

**Option B: Eventual consistency with client-side reordering (WhatsApp's approach)** — each message gets a server-assigned timestamp/TIMEUUID; clients display by timestamp and tolerate small reorderings.

**Decision**: Eventual consistency. A global sequencer would be a single point of contention at 1M+ messages/sec and would conflict with the per-conversation partitioning that lets Cassandra scale horizontally. For group chats, routing all messages for a group to the same Kafka partition gives "good enough" per-group ordering without a global bottleneck.

### Real-Time Delivery: WebSocket vs. HTTP Long Polling

**Option A: HTTP long polling** — the client issues a request that the server holds open until a message arrives or a timeout expires, then immediately reissues it.

**Option B: Persistent WebSocket connection (this design; WhatsApp keeps a TCP connection with its own protocol, §6)** — a single bidirectional TCP connection per online user, held open for the session.

**Decision**: WebSocket. Long polling can re-establish a TCP + TLS handshake on every cycle (prohibitively expensive at 500M concurrent users) and adds HTTP header overhead per round trip. A persistent WebSocket amortizes connection setup across the entire session and lets the server push messages with sub-100ms latency. The cost is operational: ~500M long-lived connections require careful connection-table management (the Redis routing table with TTL) and graceful draining during deploys.

### Presence Tracking: Redis TTL vs. Persistent Store

**Option A: Persistent presence store** — write every connect/disconnect/heartbeat event to a durable database, queryable for historical "last seen" analytics.

**Option B: Redis key with TTL (WhatsApp's approach)** — presence is "soft state": a Redis key with a 30-second TTL, renewed by a 10-second heartbeat; absence of the key means offline.

**Decision**: Redis TTL. Presence changes extremely frequently — every connect, disconnect, and 10-second heartbeat across 500M users — and persisting every transition would be an enormous write volume for a value only needed "right now." The trade-off is ~30 seconds of staleness after a crash: a Redis failover briefly shows everyone as "last seen unknown" until reconnections repopulate the table (see War Story 5 below).

---

## 6. Real-World Implementations

WhatsApp's architecture is unusually well-documented for a messaging system at this scale, in part because of the 2014 Facebook acquisition (for $19B) and the 2016 global rollout of end-to-end encryption to over 1 billion users — both events drew intense public technical scrutiny.

### Erlang/OTP and the Actor Model

WhatsApp's choice of Erlang/OTP at its founding (2009) is foundational to understanding how **32 engineers** served 450M users at the time of the 2014 acquisition — roughly **14M users per engineer**, an efficiency ratio unmatched in the industry.

#### Why Erlang?
- **Lightweight processes**: Each Erlang process consumes ~2KB of memory (vs ~1MB for a JVM thread or ~8MB for a native pthread). A single BEAM VM hosts millions of processes.
- **Share-nothing concurrency**: Processes communicate only via message passing. No shared mutable state means no locks, no deadlocks.
- **"Let it crash" philosophy**: Supervision trees restart failed processes within microseconds. The system self-heals rather than defensively coding against every error path.
- **Hot code reloading**: Deploy new code without dropping any of the ~2M long-lived TCP connections per server.

#### One Process Per Phone Number
At WhatsApp, each registered phone number maps to a long-lived Erlang process (an `ejabberd` user session). When a message arrives for user X, the routing layer:
1. Looks up the PID (process ID) of user X's session on whichever server hosts it (via Mnesia distributed table).
2. Sends an Erlang message `{deliver, MsgPayload}` to that PID.
3. The session process pushes the message over its TCP connection (or queues it if offline).

Each server (typically a FreeBSD box with 96GB RAM) handled **2M+ concurrent connections**. In 2012 WhatsApp announced a single server hitting 2M TCP connections — a benchmark few competitors matched.

#### Mnesia → Custom Storage Evolution
- **Early (2009–2012)**: Mnesia (Erlang's built-in distributed DB) held offline message queues. Excellent for sub-millisecond reads, but a `disc_only_copies` table caps out at **2 GB** — DETS stores file offsets as signed 32-bit integers — and past that limit DETS silently discards the write rather than erroring, so growth had to be handled by table fragmentation.
- **Mid (2012–2016)**: Sharded Mnesia, then custom on-disk storage built directly on raw block devices (bypassing the file system overhead).
- **Post-Facebook acquisition**: Migration to RocksDB-based stores on Meta's shared infrastructure.

### Protocol Internals: From XMPP to Binary Encoding

WhatsApp originally used a heavily modified XMPP (eXtensible Messaging and Presence Protocol). Standard XMPP uses verbose XML stanzas, which are wasteful on mobile networks.

Example standard XMPP message stanza:
```xml
<message from="alice@whatsapp.net" to="bob@whatsapp.net" type="chat" id="abc123">
  <body>Hello Bob</body>
</message>
```

WhatsApp's binary-encoded variant compresses a stanza like this to a few dozen bytes (illustrative — WhatsApp publishes no wire-format figures) using:
- **Dictionary-based token compression**: Common XML tag names ("message", "from", "to") are encoded as single-byte tokens.
- **Length-prefixed strings**: Avoids parser overhead.
- **Binary integer encoding** for IDs and timestamps.

The saving over verbatim XML is large — token-substituting every repeated tag name is close to a best case for dictionary compression — and it is critical for users on 2G/Edge in emerging markets where data costs are prohibitive.

#### Connection Establishment
1. Client opens a TCP connection on port 443 (which traverses restrictive firewalls) or the XMPP-standard port 5222.
2. Client and server run a **Noise Protocol Framework** handshake — Noise Pipes over Curve25519, AES-GCM and SHA-256 — which sets up the client-server encrypted channel and authenticates the client's long-term static key in the same round trips. There is no separate TLS layer and no password on the wire.
3. Noise Pipes is exactly the `IK` + `XX` pair: a returning client that already knows the server's static key completes the handshake in one round trip via `IK`, and a first-time or key-mismatched client falls back to `XX`.
4. Resume the previous session if a `<resume>` token is presented (avoids re-fetching state after a brief disconnect).
5. Server sends queued offline messages.

Note that this client-server channel is a *separate* layer from the Signal Protocol end-to-end encryption below: Noise protects the hop to the server, Signal protects the payload from the server.

#### Resumption and Reliability
- Each connection has a unique session ID; the server holds the session state for ~30s after a TCP disconnect.
- If the client reconnects within 30s with the resume token: no need to re-fetch the offline queue, no presence flap.
- This reduces "user went offline / back online" notifications during brief network blips (subway, elevator).

#### Message Receipts (Ticks)
- One tick (single grey): client sent the message to the server, server ACKed.
- Two ticks (double grey): server delivered to the recipient device.
- Two blue ticks: recipient client confirmed READ (sent only if the user has Read Receipts enabled).

Each receipt is a separate protocol stanza, so a single delivered-and-read message costs three stanzas on the wire rather than one — a material share of total message traffic, and the reason receipts are batched and coalesced rather than sent one per message.

#### Multi-Device Architecture (2021 Rewrite)
- Pre-2021: the phone was the source of truth; web/desktop clients were just mirrors that required the phone online.
- Post-2021: each device has its own Signal Protocol identity; messages are encrypted separately to each linked device.
- The phone can be offline; other devices function independently for up to 14 days.
- The server maintains a per-user **device list**; senders encrypt N copies of each message (one per recipient device, typically 1-4).

### Comparable Systems for Cross-Reference

| System | Similarity | Key Difference |
|--------|-----------|-----------------|
| **Signal** | Same E2E protocol (Signal Protocol), pioneered X3DH + Double Ratchet | Far smaller scale (Signal publishes no MAU figure; independent estimates put it in the tens of millions), minimal metadata retention by policy, fully open source |
| **Telegram** | Similar client/server chat architecture, custom binary protocol (MTProto) | Cloud chat history is NOT E2E by default — only "Secret Chats" are; the server can read regular chat content |
| **Facebook Messenger** | Shares post-acquisition infrastructure lineage (TAO, RocksDB) with WhatsApp | E2E ("Secret Conversations", later default) was added later; historically optimized for rich media and bots over minimal metadata |
| **iMessage** | Apple-ecosystem E2E messaging with a similar per-device key model | Falls back to SMS for non-Apple recipients; key directory historically less transparent than WhatsApp's Key Transparency |

---

## 7. Technologies & Tools

| Component | Technology | Why |
|-----------|-----------|-----|
| Connection layer | Erlang/OTP (BEAM VM), ejabberd-derived | Lightweight processes (~2KB each) support 2M+ concurrent connections per server with "let it crash" supervision |
| Real-time transport | WebSocket here; WhatsApp itself: a binary XMPP-derived protocol over TCP | Persistent bidirectional connection; ~30 bytes per message after binary encoding |
| Message queue | Kafka | Durable, ordered, replayable buffer between chat servers and the message store / push pipeline |
| In-flight message storage | Cassandra | Write-heavy (1.16M msgs/sec avg), TTL-based auto-expiry, naturally distributed |
| User profiles & social graph | PostgreSQL + Redis | ACID for infrequent profile writes; Redis for fast contact lookups |
| Presence & connection routing | Redis (key TTL) | Sub-millisecond lookups for "where is user X connected"; soft-state presence with a 30s TTL |
| Media storage | S3 + CloudFront | Encrypted blob storage with global CDN edge delivery |
| End-to-end encryption | Signal Protocol (X3DH + Double Ratchet + Sender Keys) | Industry-standard forward-secret E2E; the server never sees plaintext |
| Push notifications | APNs (iOS) / FCM (Android) | Wake backgrounded apps for offline message delivery |
| Voice/video | WebRTC + TURN/STUN | Peer-to-peer media with relay fallback for the ~20% of calls behind restrictive NATs |

---

## 8. Operational Playbook

### Multi-Region and Global Deployment

WhatsApp operates from multiple datacenters globally, with users "homed" to the closest region but able to communicate with users in any other region.

#### Active-Active with User Affinity
- Each user has a **home region** assigned at registration based on phone number country code (and updated on roaming).
- All sessions, presence, and offline queues for a user live in their home region.
- Cross-region delivery uses a global routing fabric: a chat server in the EU receives a message destined for a US user → forwards via the WAN link to a US chat server → the US server pushes to the recipient.

#### Data Residency and Regulatory Compliance
- Data-localization obligations are narrower than "store everything in-country" and vary by data class: India's RBI circular forces *payment* data for WhatsApp Pay to be stored in India, and several jurisdictions constrain where subscriber and law-enforcement-response records may sit. Design for a per-class residency policy, not a blanket one.
- E2E encryption **reduces** exposure but does not remove the data from scope: under GDPR, ciphertext that the controller can still tie back to an identifiable person is pseudonymised personal data (Art. 4(5)), and the EDPB's 2025 pseudonymisation guidelines are explicit that it remains fully subject to the Regulation. The right claim is "a breach or subpoena yields no message content", not "this is not personal data."
- In August 2024 a São Paulo federal court barred WhatsApp from sharing Brazilian users' data with other Meta companies for advertising, ordering its Brazilian data-processing rules aligned with the EU's — a reminder that the regulatory pressure on a messenger at this scale usually lands on *metadata flows between products*, not on message content.

#### Cross-Region Replication
- **Synchronous within a region**: Cassandra LOCAL_QUORUM for low-latency writes (~5ms).
- **Asynchronous across regions**: Cassandra EACH_QUORUM is too slow (cross-Atlantic ~80ms RTT). Replication is async via Cassandra's NetworkTopologyStrategy with eventual consistency.
- Typical cross-region replication lag: **50–200ms** under normal load; up to several seconds during peak.

#### Conflict Resolution
- E2E encryption means messages are immutable ciphertext blobs — no merge conflicts possible.
- Profile updates (display name, avatar) use **last-writer-wins** on the write timestamp. LWW needs no vector clock: it picks the later write and drops the other, which is acceptable for a display name.
- Group membership uses CRDT-like semantics: an "add member" event from region A and "remove member" from region B converge deterministically.

#### Failover Drill: Region Loss
If the EU region is fully lost (rare — earthquake, cable cut, AWS-style regional outage):
- DNS-based traffic steering (Route 53 / FB internal equivalent) redirects EU users to the closest healthy DC (typically US-East for Western Europe, Singapore for Eastern Europe).
- Users re-authenticate; sessions are rebuilt; offline queue replicas (async-replicated to US) are promoted.
- **Time to recovery**: 5–15 minutes for new traffic to be served; ~30 minutes for full state convergence.

### Deployment and Alerting

#### Critical Alerts

| Metric | Threshold | Why It Matters |
|--------|-----------|----------------|
| Message delivery p99 latency | > 2s | E2E user perception of "instant" breaks above 2s |
| WebSocket reconnect rate | > 5% of fleet/min | Indicates network or server health degradation |
| Kafka consumer lag (offline queue) | > 30s | Messages may not be delivered when user comes online |
| Cassandra read p99 | > 50ms | Will cascade to chat server timeouts |
| APNs / FCM push acceptance rate | < 95% | Provider issue; backgrounded users miss notifications |
| TURN relay CPU utilization | > 70% | Call quality degradation imminent |
| Erlang process count per node | > 80% of the `+P` limit | BEAM refuses to spawn past the `+P` process limit (default 1,048,576, so chat nodes start with a higher value) |
| Cross-DC replication lag | > 500ms | Recent messages may not failover cleanly |

#### Deployment Strategy
- **Hot code reload (Erlang)** for non-breaking changes: deploy without dropping connections — the BEAM VM swaps modules atomically.
- **Rolling restart with connection draining** for breaking changes: drain TCP connections gradually (5% of fleet at a time), forcing clients to reconnect to upgraded servers.
- **Canary fleet**: 1% of traffic served by the new build for 24h; auto-rollback on >0.1% error rate increase.
- **Feature flags** via centralized config service; staged rollout by country code and user_id hash bucket.

#### On-Call Runbooks

**Runbook: Sudden spike in message delivery latency**
1. Check Grafana for which DC is affected.
2. If single DC: check Cassandra cluster health (`nodetool status`) — node down, GC pause, or compaction storm.
3. Check Kafka consumer lag — if > 30s, scale out the consumer group.
4. If multi-DC: check cross-DC WAN link saturation (often a single tenant flooding).
5. Mitigation: shed load by rate-limiting new connections (allows the backlog to drain).
6. Escalate to Erlang infra on-call if BEAM scheduler utilization > 80%.

**Runbook: Chat server fleet capacity exhausted**
1. Verify by checking the connection-per-server metric in DataDog.
2. Trigger the auto-scaler to add 20% capacity (provisioning takes ~3 min for a warm fleet).
3. Update load balancer weights to direct new connections to fresh servers.
4. Investigate root cause: traffic spike (event-driven, e.g., World Cup goal) vs. mass disconnect causing a reconnect storm.

### Evolution and Future Improvements

#### At 10x Scale (20B Users — Hypothetical)
- **Erlang/OTP would still scale**, but per-server connection count (2M) becomes the bottleneck — would require 5,000+ chat servers vs. today's ~500. Operational complexity grows non-linearly.
- **Cassandra would need re-sharding** more aggressively; today's ~200-node clusters become 2,000-node clusters with significant gossip-protocol overhead.
- Consider migrating presence to a **CRDT-based distributed store** (Riak-style) to remove the Redis SPOF per shard.
- **Edge compute for message routing**: deploy chat servers in 50+ PoPs (vs. 5 DCs today) to reduce p99 latency from 50ms to <15ms globally.

#### Technical Debt
- **XMPP/ejabberd legacy**: the wire protocol is still a token-compressed binary form of XMPP stanzas (§6). The long tail of old clients makes a clean break to a new protocol slow.
- **Mnesia residuals**: Some metadata paths still hit Mnesia for legacy reasons; migration to RocksDB/Cassandra is multi-year.
- **Manual capacity planning**: Most scaling decisions are still operator-driven. Modern systems would use ML-based forecasting (Twitter's "Capacity Planner" or Netflix's "Scryer").

#### Future Capabilities
- **Phone-free accounts**: linked devices already run without the phone for up to 14 days (§6), but a new companion device is linked by scanning a QR code from the primary phone. Making a desktop or tablet the primary device needs an account-recovery path that does not assume a phone.
- **Third-party chat interoperability**: required by the EU's Digital Markets Act and now live — WhatsApp opened opt-in one-to-one third-party chats to European users in November 2025, with BirdyChat and Haiket as the first partners; partners must meet WhatsApp's E2E encryption bar. Group interoperability is the remaining obligation, and it is the harder one: sender keys (§4) assume a single provider owns the member list.
- **On-device AI features**: Smart reply and language translation running locally via a small on-device model (Llama 3.2 1B is the reference-scale example) — avoids server-side plaintext exposure but is constrained by phone compute and battery.
- **Quantum-resistant cryptography**: the Signal Protocol's post-quantum work has shipped in two stages — PQXDH replaced the classical X3DH handshake with a hybrid X25519 + ML-KEM key agreement, and in October 2025 Signal added the Sparse Post-Quantum Ratchet (SPQR), which combines with the Double Ratchet into a "Triple Ratchet" so that *ongoing* sessions, not just their setup, are quantum-resistant. Meta has a company-wide post-quantum migration underway (published April 2026); adopting the Triple Ratchet is the corresponding step for WhatsApp's E2E layer.

---

## 9. Common Pitfalls & War Stories

### Pitfall Summary

| Pitfall | Impact | Fix |
|---------|--------|-----|
| Treating server-side message storage as a backup | Users assume messages are recoverable from "the cloud" after losing a phone, but WhatsApp deletes messages after delivery | Default to (and clearly explain) encrypted local backups (iCloud/Google Drive) as a separate trust boundary |
| Naive write-time fanout to ALL group members, including offline ones | 1024x write amplification even for members who won't read for days, wasting Kafka/Cassandra capacity | Fan out only to online members; offline members pull from a group log on reconnect |
| Treating Redis presence as authoritative | A single Redis shard failure makes every affected user appear "offline" even though their WebSocket is still connected | Treat presence as soft state derived from chat-server connection tables; resync from source of truth on failover |
| Ignoring Cassandra hinted-handoff TTL | A node down for >3 hours misses writes permanently unless a manual repair runs | Alert on node-down duration approaching the 3-hour hint TTL and trigger `nodetool repair` proactively |
| Un-throttled push notification retries after a provider outage | When APNs/FCM recovers, a thundering herd of queued pushes can get the app's token rate-limited or blocklisted | Rate-limit push delivery on recovery (e.g., 10K/sec per app token) with exponential backoff |
| Removing a member from a large group without batching | Sender-key rotation is O(N²) — every remaining member re-distributes a new key to every other member | Batch admin removals and rotate/redistribute keys asynchronously rather than synchronously per removal |
| Verbose XML-based protocol on mobile networks | Repeated XML tag names dominate a small stanza's bytes — a real cost on 2G/Edge | Binary-encode the protocol with dictionary-based token compression |

### War Story 1: Chat Server Crashes Mid-Send

**What happened**: User A sends a message to User B. The chat server holding A's WebSocket crashes after receiving the message but before persisting it to Kafka.

**Impact**: The client never receives an ACK (server-side message_id) for the in-flight message. Its local send queue still shows the message as pending — to the user, it appears stuck behind a single grey clock icon.

**Fix**: The client detects the failure via a TCP RST or a missed heartbeat (5-second timeout), reconnects through the load balancer to a healthy chat server, and replays every unACKed message from its local queue. Each replayed message carries a client-generated UUID as an idempotency key, so even if the original message *did* reach Kafka before the crash, the server deduplicates and the recipient sees it only once.

**Lesson**: Durability for at-least-once delivery lives on the client, not the server. Because the client retains the message until it gets a server ACK, this entire failure mode resolves in 5–10 seconds with zero message loss — the source of truth for "was this sent?" is the client's local queue, not any server-side state.

### War Story 2: Cassandra Node Failure During Message Store

**Scenario**: Replication factor 3, consistency level LOCAL_QUORUM (writes need 2/3 acks). One Cassandra node in the local datacenter dies during a write.

**Behavior**:
- The coordinator still receives 2 acks → the write succeeds.
- Hinted handoff stores the missed write on a peer node; replayed when the failed node returns (default hint TTL: 3 hours).
- If the node is down > 3 hours: a repair (`nodetool repair`) is required to re-sync.
- Reads at LOCAL_QUORUM continue succeeding from the 2 live replicas.

**TTR**: Node restart ~2 minutes; full repair ~30 minutes for a single node's range.

### War Story 3: Cross-Datacenter Network Partition

**Scenario**: The WAN link between the US and EU datacenters fails. EU users cannot reach US-hosted chat sessions and vice versa.

**Behavior**:
- Each DC continues serving its local users; chat sessions for users whose "home" DC is unreachable get queued in the local DC's Kafka.
- Cross-DC message replication (using MirrorMaker or a custom Erlang dist mechanism) buffers writes.
- On partition heal: backlogged messages drain in arrival order; clients see a burst of "delayed" messages.

**TTR**: Depends on partition duration. WhatsApp's offline queue retains undelivered messages for **30 days** — a partition lasting hours produces zero user-visible message loss, only delay.

### War Story 4: Push Notification Provider (APNs/FCM) Outage

**Scenario**: Apple's APNs (Apple Push Notification service) has an outage; iOS users with backgrounded apps cannot be woken.

**Behavior**:
- WhatsApp's push notification service queues notifications with exponential backoff retry (1s, 2s, 4s, 8s … capped at 5 min).
- Messages still arrive instantly when the user opens the app (fetched from the offline queue).
- On APNs recovery, the resulting thundering herd of queued pushes is rate-limited (10K/sec per app token) to avoid being blocklisted by Apple.

**TTR**: User-visible impact = 0 for foregrounded apps; backgrounded apps see notifications delayed until APNs recovers (historically 1–6 hours for major APNs incidents).

### War Story 5: Redis Presence Store Loses a Shard

**Scenario**: A Redis shard storing presence state (online/offline + last_seen) crashes; a replica is promoted but the 30-second window of presence state is lost.

**Behavior**:
- Presence is "soft state" — derived from active TCP connections, not authoritative.
- After failover, presence resyncs from chat servers' connection tables within 60 seconds.
- During the gap, contacts see "last seen unknown" (graceful degradation).

**TTR**: 60–90 seconds, no message impact.

---

## 10. Capacity Planning

Back-of-envelope numbers for a WhatsApp-scale deployment. These are the numbers a principal engineer should be able to derive in an interview without referring to notes.

### Messaging Throughput
- **3B users, 100B messages/day** = 100,000,000,000 ÷ 86,400 = **~1.16M messages/sec average**.
- Peak factor 3× (evenings in populous timezones) = **~3.5M messages/sec peak**.
- Average message size on the wire = **~1KB** — the ciphertext of a short text message plus the protocol envelope and routing metadata. (Media never travels this path; see Media Storage below.)
- **Inbound bandwidth average**: 1.16M × 1KB = 1.16 GB/sec = **~100 TB/day** of message payload.
- Outbound fanout (0.2 of all messages go to groups, avg 5 recipients) = 0.8 × 1 + 0.2 × 5 = ~1.8× write-side fan-out.

### Storage Math
- **Server-side retention until delivery**: undelivered messages are held **30 days**, then dropped (§5, §9 War Story 3).
- Working set assumption: 5% of messages stay undelivered > 1 hour (recipient offline), and those wait 1 day on average. So 100B/day × 0.05 × 1 day = **5B messages resident**.
- 5B × ~1KB = **~5 TB** of in-flight queue storage.
- After Cassandra RF=3: **~15 TB** raw disk required. The ~200 Cassandra nodes are there for the write rate, not for the disk space.
- Compression buys almost nothing here, and that is a direct consequence of the E2E design: the payload column is ciphertext, which is incompressible by construction. Only the metadata columns compress, so do not plan on the 2-3× reduction a plaintext message store would enjoy.

### Media Storage
- **1B photo/video shares/day**, average 50KB after WebP/H.264 compression → **50 TB/day** ingest.
- Media retention: 30 days on server (clients download and keep locally).
- Hot storage: 30 × 50TB = **1.5 PB** in blob store (S3-equivalent with cross-region replication).

### Connection Capacity
- 2B users; ~500M concurrent online at peak (25% concurrency).
- Per server: 2M concurrent WebSocket connections (Erlang BEAM benchmark).
- **Servers needed for connection termination**: 500M ÷ 2M = **~250 chat servers** at peak.
- Add 50% headroom + multi-DC redundancy → ~500 physical chat servers.

### Voice/Video Calls
- **2B call minutes/day** = 2B ÷ 1,440 min/day = **~1.4M concurrent call legs averaged over the day**; evening peaks run several times higher, so size the TURN fleet off the peak, not off this figure.
- Voice call: ~32 kbps Opus = 4 KB/sec/leg.
- Video call: ~500 kbps VP9 = 62 KB/sec/leg.
- Most call traffic is **peer-to-peer (WebRTC)**; TURN relay needed for ~20% (NAT traversal failures).
- TURN bandwidth at average concurrency: 1.4M × 0.2 × 30 KB/sec avg = **~8 GB/sec relay throughput** across the TURN fleet, with peak provisioning a multiple of that.

### Cost Estimate (Order-of-Magnitude)
- Compute: 500 chat servers + 200 Cassandra nodes + 100 Kafka brokers + 50 Redis nodes ≈ **~1000 boxes** at ~$30k/year fully loaded = **$30M/year compute**.
- Message bandwidth: 100 TB/day inbound × 2 (egress fanout) = 200 TB/day egress; at $0.02/GB blended that is 200,000 GB × $0.02 × 365 = **~$1.5M/year** — lower still in practice, since most of it rides private peering on Meta's own network.
- Media bandwidth: 50 TB/day ingest plus roughly 1.5× that on download = ~75 TB/day CDN egress = **~$0.5M/year** at the same blended rate.
- Blob storage: 1.5 PB × $0.023/GB-month × 12 = **~$0.4M/year** for S3-equivalent.
- Total infra envelope for these components: **~$32M/year**. The counter-intuitive result is that at messenger scale **compute dominates and bandwidth is nearly free**: a 1KB text message is about 60 times smaller than a second of video (62 KB), so a service moving 100B of them a day still moves less data than a mid-sized video platform. The bill is driven by holding 500M idle TCP connections open, not by the bytes crossing them.

---

## 11. Interview Discussion Points

### How to Structure a 45-Minute Answer

1. **Clarify scope** (2-3 min): 1:1 messaging vs. groups vs. calls; confirm end-to-end encryption is in scope (it should be — it's WhatsApp's defining feature).
2. **Establish scale** (3-5 min): 3B users (2B+ daily), 100B messages/day -> derive ~1.16M messages/sec average, ~3.5M peak; note ~500M users online concurrently.
3. **Sketch the high-level architecture** (5 min): clients -> load balancer -> chat server fleet -> Redis (presence + connection routing) + Kafka (durability buffer) + Cassandra (in-flight message store) + S3/CDN (media).
4. **Deep dive on connection management and message flow** (8-10 min): persistent WebSocket per user, the Redis-based routing table, the three delivery states (sent/delivered/read), and the offline-recipient path via push notifications.
5. **Address group messaging fanout** (5 min): write-time fanout for online members, read-time pull for offline members; discuss the up-to-1024x write amplification trade-off.
6. **Cover end-to-end encryption** (5-8 min): at minimum, explain X3DH for session setup and the Double Ratchet for forward secrecy — interviewers reward candidates who can explain *why* the server can't read messages, not just *that* it can't.
7. **Justify the database choices** (3-5 min): Cassandra for write-heavy, TTL-bound message storage; PostgreSQL for relational user data; Redis for ephemeral presence.
8. **Discuss multi-region deployment** (3-5 min): home-region affinity, async cross-region replication, data residency for regulated markets.
9. **Walk through a failure mode** (3-5 min): pick one (a chat server crash is the most common follow-up) and trace the exact recovery path end-to-end.
10. **Close with capacity numbers and future evolution** (2-3 min): connection-server math, storage math, and what changes at 10x scale.

**Q: Why does WhatsApp delete messages from its servers after delivery, and isn't that a durability risk?**
It's an intentional trade-off, not an oversight. WhatsApp uses a transient-storage model — once a message is delivered to all of a recipient's devices, the server-side copy is deleted (capped at 30 days if undelivered). This is what makes end-to-end encryption meaningful: if the server retained long-term plaintext-equivalent copies, a legal subpoena or data breach would expose chat history regardless of how messages were transported in transit. The durability risk — losing history if a phone is lost — is pushed to the client, mitigated by optional encrypted cloud backups (iCloud/Google Drive) that are a separate trust boundary from the messaging pipeline itself.

**Q: How would you handle a message broadcast to 1 billion users?**
Broadcasting to 1B recipients is inherently expensive regardless of architecture, so the practical answer combines scope-limiting and tiered delivery. WhatsApp caps broadcast lists at 256 contacts, sends to online users immediately via the normal chat path, and queues offline users for push-notification-triggered pull on reconnect. For true platform-wide announcements, a CDN-based "pull" model (publish once, clients fetch on next connect) avoids a synchronous fanout entirely.

**Q: How do you guarantee message ordering in group chats?**
You don't: you get per-group ordering, not global ordering, and that is deliberate. Each message gets a server-assigned TIMEUUID (time-ordered) when written to Cassandra, and clients display by that timestamp — occasional reordering across different senders is acceptable and usually invisible to users. For stricter per-group ordering, all messages for a given group are routed to the same Kafka partition, which guarantees they're processed in send order by a single consumer — "good enough" ordering without a global sequencer.

**Q: Why is WhatsApp built on Erlang/OTP, and would you choose it today?**
Erlang's process model is an unusually good fit for "millions of mostly-idle, long-lived connections". Each Erlang process costs ~2KB of memory versus ~1MB for a JVM thread, so a single 96GB server can host 2M+ concurrent connections, each backed by its own process. The "let it crash" supervision model also means individual session crashes are isolated and self-healing rather than requiring defensive code everywhere. Whether you'd choose it *today* depends on team expertise: Go or Rust with an async runtime can approach similar connection density with a more mainstream hiring pool, but neither matches Erlang's decades-proven hot-code-reload story for zero-downtime deploys across millions of live connections.

**Q: Walk me through what happens, step by step, when Alice sends her very first message to Bob.**
This is the X3DH handshake. Alice fetches Bob's identity key, signed pre-key, and one of his one-time pre-keys from the server (Bob doesn't need to be online). Alice computes a shared secret by combining four Diffie-Hellman exchanges between her and Bob's various keys, then sends Bob her identity key, an ephemeral key, and the first encrypted message. Bob, when he comes online, looks up the one-time pre-key Alice consumed, performs the same DH computations to derive the identical shared secret, and decrypts. From here, both sides hold a shared session, and the Double Ratchet takes over for all subsequent messages.

**Q: How does the Double Ratchet provide forward secrecy, and why does that matter if a phone is compromised?**
Every message is encrypted with a unique key that is derived, used once, and then discarded, so a stolen key state can't unlock the past. The keys come from "ratcheting" forward a chain (RootKey -> ChainKey -> MessageKey), combining a DH ratchet renewed on each direction change with a per-direction symmetric chain ratchet. If an attacker compromises a device and extracts the current key state, they can decrypt messages going forward (until the next DH ratchet step) but *cannot* decrypt previously sent messages, because earlier message keys were already derived and discarded — they aren't recoverable from the current state. This is forward secrecy, and it limits the blast radius of a single compromised device to a narrow window of messages.

**Q: Why is removing a member from a 1024-person group an expensive operation?**
Group messages use per-member "sender keys" — each member encrypts once with their own sender key, which was distributed point-to-point to every other member at setup, so a message costs one encryption instead of N pairwise ones. But when a member is *removed*, every remaining member must rotate their sender key (so the removed member can no longer decrypt future messages) and re-distribute the new key to every other remaining member. That re-distribution is O(N²) in the group size, which is why WhatsApp batches admin removals rather than processing them synchronously one at a time.

**Q: How do you handle multi-device support given that encryption is per-device?**
Since the 2021 multi-device rewrite, each linked device (phone, web, desktop) has its own independent Signal Protocol identity. The server maintains a per-user device list, and a sender encrypts N separate copies of each message — one per recipient device, typically 1-4. The phone is no longer required to be online to relay messages to other devices (pre-2021 it was the single source of truth); each device can operate independently for up to 14 days before needing to resync.

**Q: How would you design the voice/video call feature?**
Keep it architecturally separate from messaging: signaling rides the existing connection, but media does not touch your servers. Call setup uses a signaling server (structurally similar to a chat server) to exchange SDP offers/answers over the existing WebSocket, and the media streams flow peer-to-peer via WebRTC. TURN servers provide a relay fallback for the ~20% of calls where NAT traversal fails directly. At WhatsApp's scale (2B call-minutes/day, ~1.4M concurrent call legs on average), the TURN relay fleet alone needs to handle roughly 8 GB/sec of throughput, and several times that at evening peak.

**Q: A user in Brazil messages a user in Germany. Walk through the cross-region path, and what happens if the transatlantic link drops mid-conversation.**
Each user has a "home region" assigned by phone country code — the Brazilian user's session lives in a São Paulo (or US) DC, the German user's in an EU DC. The Brazilian user's chat server forwards the message over the WAN link to the EU DC, which delivers it to the German user's chat server and WebSocket. If the transatlantic link drops, each DC keeps serving its local users normally; the message gets queued in the Brazilian DC's Kafka and cross-DC replication buffers the write. When the link heals, queued messages drain in arrival order — the German user sees a burst of "delayed" messages, but because the 30-day offline-queue retention vastly exceeds any realistic outage, there's no message loss, only added latency.

**Q: How does presence ("last seen") stay roughly accurate without writing to a database on every heartbeat?**
Presence is treated as soft, ephemeral state rather than durable state: each online user's connection is represented by a Redis key with a 30-second TTL, refreshed by a heartbeat every 10 seconds. No database write happens per heartbeat — only Redis TTL renewals. If the TTL expires (heartbeat stops, e.g., the user closes the app or their connection drops), the key disappears and the user is considered offline. The last-seen time therefore needs a second Redis key without this TTL, updated by the same heartbeat, so that it is still there after the presence key is gone.

**Q: How would you scale this design to 20 billion users (10x growth)?**
The connection layer scales roughly linearly, going from ~500 to ~5,000 chat servers, each still handling ~2M connections via Erlang/BEAM. Operational complexity (deploys, monitoring, capacity planning) grows non-linearly, though, and would push hard toward more automation. Cassandra clusters would grow from ~200 to ~2,000 nodes per region, where gossip-protocol overhead becomes a real concern and more aggressive re-sharding is needed. Presence would likely move off single-shard Redis to a CRDT-based distributed store to remove per-shard single points of failure, and message routing would push toward edge compute — 50+ points of presence instead of ~5 datacenters — to keep p99 latency under 15ms globally instead of today's ~50ms.

---

### Numbers to Remember

- MAU: 3B users, 2B+ daily actives; ~500M concurrently online at peak
- Messages/day: 100B (1.16M/sec avg, 3.5M/sec peak)
- Voice/video minutes/day: 2B minutes (~1.4M concurrent call legs on average; peak is a multiple of that)
- Concurrent connections per server: 2M+ (Erlang/BEAM)
- Chat server fleet: ~500 servers today, ~5,000 at 10x scale
- Cassandra cluster: ~200 nodes per region; LOCAL_QUORUM write latency ~5ms p99
- Message storage (in-flight, 30-day undelivered retention): ~5 TB (~15 TB at RF=3); media storage (30-day hot): ~1.5 PB
- Cross-region replication lag: 50-200ms typical
- E2E protocol: Signal (X3DH + Double Ratchet + Sender Keys)
- Group size limit: 1024 members per group; a Community links up to 100 groups but caps at 2,000 members total
- Offline queue retention: 30 days
- Push notification latency (APNs/FCM): 200-500ms typical, can spike to hours during provider outages

---

## Cross-References

- **Wide-column message storage** -> [`../../database/wide_column_databases/wide_column_databases.md`](../../database/wide_column_databases/wide_column_databases.md)
- **Redis for presence and connection routing** -> [`../../database/key_value_stores/key_value_stores.md`](../../database/key_value_stores/key_value_stores.md)
- **Kafka as the durability buffer** -> [`../../backend/kafka_deep_dive/kafka_deep_dive.md`](../../backend/kafka_deep_dive/kafka_deep_dive.md)
- **Eventual consistency and cross-region replication** -> [`../../database/consistency_models_and_consensus/consistency_models_and_consensus.md`](../../database/consistency_models_and_consensus/consistency_models_and_consensus.md)
- **Service decomposition (chat, group, push, media services)** -> [`../microservices/microservices.md`](../microservices/microservices.md)
- **WebSocket connection budgets, presence fan-out and resume after reconnect** -> [`../realtime_updates/realtime_updates.md`](../realtime_updates/realtime_updates.md)
- **Offline delivery queue, at-least-once delivery and dedup** -> [`../message_queues/message_queues.md`](../message_queues/message_queues.md)
- **"Let it crash" supervision and failure recovery** -> [`../../backend/fault_tolerance_patterns/fault_tolerance_patterns.md`](../../backend/fault_tolerance_patterns/fault_tolerance_patterns.md)
- **Media delivery via CDN** -> [`../../devops/cloud_networking_and_cdn/cloud_networking_and_cdn.md`](../../devops/cloud_networking_and_cdn/cloud_networking_and_cdn.md)
- **Partitioning by conversation_id and data residency sharding** -> [`../../database/sharding_and_partitioning/sharding_and_partitioning.md`](../../database/sharding_and_partitioning/sharding_and_partitioning.md)
- **Multiparty voice and video calls next to presence and 1:1 messaging** -> [`./design_video_conferencing.md`](./design_video_conferencing.md)
- **Chat after a match** -> [`./design_tinder.md`](./design_tinder.md)
- **A photo product that hands its direct messages to this design** -> [`./design_instagram_photo_sharing.md`](./design_instagram_photo_sharing.md)

