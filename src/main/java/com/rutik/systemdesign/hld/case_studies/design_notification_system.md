# System Design: Notification System
## Intuition

> **Design intuition**: A notification system is a *fan-out and routing* problem dressed up as a messaging problem. Every other service in the company (Order, Chat, Marketing, Fraud, Payments) wants to tell a user "something happened" — but each user has different channels they're reachable on (push, SMS, email, in-app), different preferences (opt-in/out per category), different timezones (quiet hours), and different urgency tolerances (a fraud alert can't wait, a "30% off" promo can). The system's job is to take a flood of "something happened" events from dozens of producers and turn each one into the *right* message, on the *right* channel, at the *right* time, exactly once — without letting a slow SMS provider block a time-critical push, and without tripping a third-party rate limit when 100 million users need to hear about something at once.

**Key insight**: At 500M DAU with 5 notifications/user/day, the system handles ~29K notifications/sec on average and ~145K/sec at peak — but the *real* engineering constraint isn't your own infrastructure, it's the rate limits of FCM, APNs, Twilio, and SES, which you do not control and which will silently drop or throttle your traffic if you exceed them. Everything in this design — per-channel queues, token-bucket limiters per provider, idempotency keys, async delivery tracking — exists to convert "we have 145K events/sec to send" into "we have 145K events/sec, smoothly metered to whatever each downstream provider can actually absorb, with zero duplicates and full delivery visibility."

---

## 1. Requirements Clarification

### Functional Requirements

- **Multi-channel delivery**: Send notifications via push (FCM for Android, APNs for iOS), SMS (Twilio/SNS), email (SES/SendGrid), and in-app (websocket/polling-delivered messages shown inside the app).
- **Templated and localized messages**: Producers send a `template_id` + parameters (e.g., `order_shipped`, `{order_id, tracking_url}`); the system renders the final text in the user's preferred language and locale-specific formatting (dates, currency).
- **Per-user, per-channel preferences**: Users opt in/out of categories (e.g., "Order updates: push + email, but not SMS"; "Marketing: off entirely") and the system must honor these on every send.
- **Quiet hours by timezone**: Users can configure a "do not disturb" window (e.g., 10pm-8am in their *local* time); non-critical notifications are suppressed or deferred during this window.
- **Priority tiers**: Transactional (OTP, order shipped, payment failed, security alert) vs. marketing/broadcast (promotions, new-feature announcements, re-engagement campaigns) — these have fundamentally different latency and throughput SLAs and must never compete for the same resources.
- **Scheduled / delayed sends**: A producer can request "send this at 2026-06-15 09:00 user-local-time" or "send 24h after signup" — the system must hold the notification until the scheduled time without blocking a worker.
- **Delivery status tracking**: For every notification, track `queued -> sent -> delivered -> opened/clicked` (where the channel supports it), surfaced to producers via API/webhook and to internal dashboards.
- **Broadcast to large segments**: Marketing/Campaigns can target a segment ("all users in India who haven't opened the app in 7 days") of up to 100M+ users for a single campaign.

### Non-Functional Requirements

- **At-least-once delivery with deduplication**: A notification must never be silently dropped, but the *same logical event* (e.g., "order #123 shipped") must never result in two emails to the same user — even if the producer retries or a Kafka consumer rebalances mid-processing.
- **Low latency for transactional**: p99 < 5 seconds from "producer publishes event" to "message handed off to provider" for transactional notifications (OTP, security alerts, payment confirmations).
- **High throughput for broadcast**: A campaign targeting 100M users must complete in well under an hour (target: ~10-15 minutes), without overwhelming the system or any downstream provider.
- **Respect third-party provider rate limits**: FCM, APNs, Twilio (per sending number), and SES (per-account sending quota) all impose hard rate limits; exceeding them causes throttling, silent drops, or account suspension. Rate-limit awareness is a first-class architectural constraint, not an afterthought.
- **Durable queueing**: No notification is lost if a worker crashes mid-processing; Kafka with replication and consumer-group offset management provides this durability.
- **Horizontal scalability**: Each channel (push/SMS/email/in-app) must scale independently — a 10x spike in email volume (e.g., a billing-cycle email blast) must not affect push notification latency.

### Out of Scope

- Building a custom SMTP server, SMS gateway, or carrier-level push infrastructure — we integrate with FCM/APNs/Twilio/SES as black boxes.
- Client-side push SDK implementation (device token registration, notification rendering in the OS) — assumed to exist.
- A/B testing framework for campaign content — campaigns send pre-rendered or pre-selected variants; experimentation is a separate system that feeds `template_id` selection upstream.

---

## 2. Scale Estimation

### Traffic

- **500M DAU**, average **5 notifications/user/day** = **2.5B notifications/day**.
- Average rate: 2.5B / 86,400 sec ≈ **29,000 notifications/sec**.
- Peak (5x average, e.g., during a major sale event, breaking news push, or end-of-day digest window): **~145,000 notifications/sec**.

### Channel Mix (of the 2.5B/day)

| Channel | Share | Daily Volume | Avg/sec | Peak/sec (5x) |
|---|---|---|---|---|
| Push (FCM/APNs) | 70% | 1.75B | ~20,250 | ~101,250 |
| In-app | 20% | 500M | ~5,800 | ~29,000 |
| Email (SES/SendGrid) | 8% | 200M | ~2,300 | ~11,600 |
| SMS (Twilio/SNS) | 2% | 50M | ~580 | ~2,900 |

### Provider Rate-Limit Constraints (the real bottleneck)

- **FCM**: No hard documented cap on total throughput, but per-app and per-project quotas exist, and FCM applies its own server-side throttling if a single app suddenly spikes — practical safe ceiling for a well-behaved sender is in the tens of thousands of messages/sec. **There is no longer a batch-send HTTP endpoint**: the `/batch` endpoint that once packed up to 500 sends into one HTTP request was retired in June 2024, along with the `sendAll()` / `sendMulticast()` Admin SDK methods that called it. The replacements — `sendEach()` / `sendEachForMulticast()` — still accept a list of up to **500 messages per call**, but issue **one HTTP request per message**, multiplexed over the HTTP/2 connection pool. The 500 is now a client-side fan-out batch, not a network-level one; sizing must be done in requests/sec, not batches/sec (§4.5).
- **APNs**: HTTP/2-based, supports thousands of notifications/sec per connection, but Apple recommends connection pooling (multiple persistent HTTP/2 connections) rather than one-shot connections — connection churn itself becomes a bottleneck before raw throughput does.
- **Twilio**: SMS throughput is capped **per sending phone number**. A US **10DLC long code** starts at ~1 message/sec and rises to anywhere between **3 and 180 MPS** depending on the brand's Trust Score and registered campaign type; a **toll-free** number is **3 MPS** by default; a **short code** is **100 MPS**. To send 580 SMS/sec sustained you need roughly **6 short codes**, or a comparable pool of high-Trust-Score 10DLC numbers — in practice, a Twilio Messaging Service with a number pool that load-balances across them automatically.
- **SES**: Sending quota is account-level and **per AWS Region**. A sandbox account is capped at **1 email/sec and 200 emails per 24 hours**; once production access is granted, AWS sets the rate and daily quota per account based on the use case rather than publishing a fixed default, and raises them on request. Exceeding the granted rate returns `Throttling` errors — so the limiter in §4.4 must be configured from the account's *actual* granted quota, never from a remembered number.

**Conclusion**: at peak, push (101K/sec) and in-app (29K/sec) are absorbed by horizontally-scaled internal infrastructure (FCM/Kafka/workers scale linearly), but SMS (2.9K/sec) and email (11.6K/sec) are bottlenecked by *provider-side* per-account/per-number limits that don't scale just by adding more workers — this drives the per-provider token-bucket design in §4.

### Storage

- Notification record (sent log): `notification_id`, `user_id`, `channel`, `template_id`, `status`, `sent_at`, `delivered_at`, `provider_message_id`, `metadata` ≈ **500 bytes**.
- Daily volume: 2.5B records x 500 bytes = **1.25 TB/day**.
- 30-day retention (for delivery-status queries, support, debugging): 1.25 TB x 30 = **37.5 TB**.
- With replication factor 3 (Cassandra/DynamoDB): **~112.5 TB** total.
- Older data (>30 days) rolls into a cold analytics warehouse (Parquet on S3) at much lower cost.

### Dedup Cache (Redis)

- 2.5B notifications/day, each needing a dedup key with 24h TTL.
- Key string (`dedup:notif:` + a 64-char SHA-256 hex digest = 76 bytes) + a 1-byte marker value + Redis's per-key overhead (dict entry, object headers, and a second entry in the expires dict because every key carries a TTL) ≈ **~140 bytes/key**.
- 2.5B keys x ~140 bytes ≈ **~350 GB** — sized in detail in §10, where it drives the shard count.

---

## 3. High-Level Architecture

*Three producer classes enter through one validate-preference-dedup-route pipeline; the Priority Router then fans out to four isolated per-channel Kafka-and-worker pipelines, each calling its own provider, with async delivery-receipt webhooks converging back on the Status DB.*

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph Producers["Event Producers"]
        Order(Order Service<br/>transactional)
        Chat(Chat Service<br/>transactional)
        Campaign(Marketing/Campaign<br/>broadcast)
    end

    NotifAPI([Notification API<br/>returns 202 Accepted])
    PrefSvc{Preference Service<br/>opt-in/out + quiet hours}
    DedupChk{Idempotency/Dedup<br/>Redis SETNX}
    Router{Priority Router<br/>transactional vs marketing}

    subgraph PushCh["Push Channel"]
        KPush@{ icon: "logos:kafka", form: "square", label: "Kafka<br/>push", pos: "b", h: 44 }
        WPush(Push Worker Pool)
        KPush --> WPush
    end
    subgraph SmsCh["SMS Channel"]
        KSms@{ icon: "logos:kafka", form: "square", label: "Kafka<br/>sms", pos: "b", h: 44 }
        WSms(SMS Worker Pool)
        KSms --> WSms
    end
    subgraph EmailCh["Email Channel"]
        KEmail@{ icon: "logos:kafka", form: "square", label: "Kafka<br/>email", pos: "b", h: 44 }
        WEmail(Email Worker Pool)
        KEmail --> WEmail
    end
    subgraph InAppCh["In-App Channel"]
        KInApp@{ icon: "logos:kafka", form: "square", label: "Kafka<br/>in-app", pos: "b", h: 44 }
        WInApp(In-app Worker Pool)
        KInApp --> WInApp
    end

    subgraph Providers["Third-Party Providers"]
        FcmApns([FCM / APNs])
        Twilio([Twilio / SNS])
        Ses([SES / SendGrid])
        WsHub([WS Hub / Polling])
    end

    StatusDB[(Status DB<br/>Cassandra/DynamoDB)]
    Warehouse[(Data Warehouse<br/>open/delivery rates, CTR)]

    subgraph Supporting["Supporting Services<br/>consulted by API / Router / Workers"]
        TemplateSvc(Template Service<br/>render + localize)
        SchedulerSvc(Scheduler<br/>delayed sends)
    end

    Order --> NotifAPI
    Chat --> NotifAPI
    Campaign --> NotifAPI
    NotifAPI --> PrefSvc
    PrefSvc -->|passes filter| DedupChk
    DedupChk -->|not a duplicate| Router

    Router --> KPush
    Router --> KSms
    Router --> KEmail
    Router --> KInApp

    WPush -->|rate limiter + breaker| FcmApns
    WSms -->|rate limiter + breaker| Twilio
    WEmail -->|rate limiter + breaker| Ses
    WInApp -->|rate limiter + breaker| WsHub

    FcmApns -.->|async webhook| StatusDB
    Twilio -.->|async webhook| StatusDB
    Ses -.->|async webhook| StatusDB

    StatusDB -->|via Kafka| Warehouse

    class Order,Chat,Campaign io
    class NotifAPI req
    class PrefSvc,DedupChk,Router mathOp
    class WPush,WSms,WEmail,WInApp train
    class FcmApns,Twilio,Ses,WsHub frozen
    class StatusDB,Warehouse,TemplateSvc,SchedulerSvc base
```

**Request flow (transactional)**: Order Service publishes "order shipped" -> Notification API validates and returns `202 Accepted` with a `notification_id` (async enqueue-ack, not synchronous send) -> Preference Service checks the user opted into "order updates" on push+email and that it's not within quiet hours -> Dedup check via Redis `SETNX` -> Priority Router places it on the **transactional** partition of the `push` and `email` Kafka topics -> Channel workers pick it up, apply the per-provider token-bucket rate limiter, call FCM/SES -> provider returns a message ID -> async webhook later confirms delivery -> Status DB updated.

**Request flow (broadcast)**: Campaign Service enqueues a segment definition -> a fan-out job resolves the segment to a user list (streamed, not materialized in memory) -> each user goes through the same Preference -> Dedup -> Router pipeline, but lands on the **marketing** partition of each Kafka topic, which has its own consumer group scaled independently so a 100M-user campaign never starves transactional traffic.

---

## 4. Component Deep Dives

### 4.1 Idempotency / Dedup Check

The core invariant: **the same logical event must never produce two sends on the same channel for the same user**, even under at-least-once delivery (Kafka redelivery after a consumer-group rebalance, a producer retry after a timeout that actually succeeded, etc.).

**Key construction**: `notification_id = hash(event_id + user_id + channel)`. The `event_id` comes from the producer (e.g., Order Service's `order_id + "shipped"`), so retries of the *same business event* always hash to the same key. Combining with `user_id` and `channel` ensures a single event that fans out to push+email+SMS gets three independent dedup keys (we *want* all three channels to fire — we just don't want the *push* channel to fire twice).

**Redis SETNX with 24h TTL**: `SETNX` (SET if Not eXists) is atomic — exactly one caller wins the race even if two workers process the "same" Kafka message concurrently after a rebalance. The 24-hour TTL bounds memory usage while comfortably covering the realistic window in which a duplicate redelivery could occur (Kafka consumer-group rebalances, retry queues, and producer retries all resolve within minutes to low hours, not days).

```java
import redis.clients.jedis.JedisPool;
import redis.clients.jedis.params.SetParams;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

public class NotificationDedupService {

    private static final long DEDUP_TTL_SECONDS = 24 * 60 * 60; // 24h
    private final JedisPool jedisPool;

    public NotificationDedupService(JedisPool jedisPool) {
        this.jedisPool = jedisPool;
    }

    /**
     * Returns true if this is the FIRST time we've seen this
     * (event_id, user_id, channel) combination -> caller should proceed.
     * Returns false if it's a duplicate -> caller should skip the send.
     */
    public boolean tryClaim(String eventId, String userId, String channel) {
        String notificationId = computeNotificationId(eventId, userId, channel);
        String key = "dedup:notif:" + notificationId;

        try (var jedis = jedisPool.getResource()) {
            // SET key value NX EX 86400 -> atomic "set if not exists, with TTL"
            SetParams params = SetParams.setParams().nx().ex(DEDUP_TTL_SECONDS);
            String result = jedis.set(key, "1", params);
            // Redis returns "OK" if the key was newly set, null if it already existed
            return "OK".equals(result);
        }
    }

    public static String computeNotificationId(String eventId, String userId, String channel) {
        try {
            String raw = eventId + ":" + userId + ":" + channel;
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            byte[] digest = sha256.digest(raw.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }
}
```

**Backstop**: Redis is fast but not infinitely durable (a Redis node could fail and lose recent writes if AOF/RDB persistence lags). The Status DB (Cassandra/DynamoDB) carries a **unique constraint / conditional write** on `notification_id` as a second line of defense — `INSERT ... IF NOT EXISTS` (Cassandra LWT) or a DynamoDB `ConditionExpression: attribute_not_exists(notification_id)`. If the Redis check somehow lets a duplicate through (rare, but possible during Redis failover), the DB write fails on the second attempt and the worker treats that as "already sent, skip."

---

### 4.2 Preference Service

**Schema** (channel x category opt-in, plus quiet hours):

```sql
CREATE TABLE user_notification_preferences (
    user_id      UUID,
    category     VARCHAR(50),   -- 'order_updates', 'security', 'marketing', 'chat_messages'
    channel      VARCHAR(20),   -- 'push', 'sms', 'email', 'in_app'
    opted_in     BOOLEAN DEFAULT TRUE,
    PRIMARY KEY (user_id, category, channel)
);

CREATE TABLE user_quiet_hours (
    user_id       UUID PRIMARY KEY,
    timezone      VARCHAR(64),   -- IANA tz name, e.g. "America/Sao_Paulo" -- NOT a raw UTC offset (see War Story 4)
    quiet_start   TIME,          -- e.g. 22:00 (10pm local)
    quiet_end     TIME,          -- e.g. 08:00 (8am local)
    enabled       BOOLEAN DEFAULT TRUE
);
```

**Filter logic**:

1. **Category opt-out check**: A `security` or `transactional_critical` category (OTP, fraud alert, payment failure) **bypasses opt-out entirely** — these are not subject to user preference, they're account-safety notifications. Everything else respects `opted_in`.
2. **Quiet hours check**: For non-critical categories, compute the user's current local time from `timezone` (an IANA name, e.g. `Asia/Kolkata`) and compare against `[quiet_start, quiet_end)`, handling the wrap-around case (e.g., 22:00-08:00 spans midnight). If inside quiet hours:
   - **Transactional but non-critical** (e.g., "your delivery is 10 minutes away"): hold and re-evaluate at `quiet_end`, OR downgrade to in-app-only (silent, no push sound/vibration).
   - **Marketing/broadcast**: defer to the next non-quiet window for that user (the Scheduler, §4.5, handles this).

The decision logic above forms a small branching flow, mirroring `PreferenceFilter.evaluate()` below:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Notif([Incoming notification])
    Critical{security or<br/>transactional_critical?}
    OptIn{opted in to this<br/>category + channel?}
    Quiet{currently in<br/>quiet hours?}
    Priority{transactional or<br/>marketing?}

    SendNow([Send now])
    Suppress([Suppress])
    Downgrade([Send now,<br/>downgrade to silent in-app])
    Defer([Defer until<br/>quiet hours end])

    Notif --> Critical
    Critical -->|bypass checks| SendNow
    Critical -->|not critical| OptIn
    OptIn -->|opted out| Suppress
    OptIn -->|opted in| Quiet
    Quiet -->|outside window| SendNow
    Quiet -->|inside window| Priority
    Priority -->|transactional| Downgrade
    Priority -->|marketing| Defer

    class Notif io
    class Critical,OptIn,Quiet,Priority mathOp
    class SendNow,Downgrade train
    class Suppress mathOp
    class Defer frozen
```

Critical categories bypass every check; everything else is subject to opt-out, then quiet hours — where marketing traffic defers to the next window but non-critical transactional traffic is instead downgraded to a silent in-app send, as implemented below.

```java
import java.time.*;
import java.time.temporal.ChronoUnit;

public class PreferenceFilter {

    public enum Decision { SEND_NOW, SUPPRESS, DEFER_TO_QUIET_HOURS_END }

    public Decision evaluate(UserPreferences prefs, NotificationRequest req) {
        // 1. Critical categories bypass everything
        if (req.category().equals("security") || req.category().equals("transactional_critical")) {
            return Decision.SEND_NOW;
        }

        // 2. Opt-out check
        if (!prefs.isOptedIn(req.category(), req.channel())) {
            return Decision.SUPPRESS;
        }

        // 3. Quiet hours check
        if (prefs.quietHoursEnabled()) {
            ZoneId zone = ZoneId.of(prefs.timezoneIana()); // IANA name, handles DST automatically
            LocalTime nowLocal = LocalTime.now(zone);
            LocalTime start = prefs.quietStart();
            LocalTime end = prefs.quietEnd();

            boolean inQuietWindow = isWithinWindow(nowLocal, start, end);
            if (inQuietWindow) {
                if (req.priority() == Priority.TRANSACTIONAL) {
                    // Non-critical transactional: still send, but downgrade
                    // to silent in-app only (no push alert sound).
                    return Decision.SEND_NOW; // caller downgrades channel separately
                }
                return Decision.DEFER_TO_QUIET_HOURS_END;
            }
        }
        return Decision.SEND_NOW;
    }

    /** Handles overnight windows like 22:00 -> 08:00 (wraps past midnight). */
    private boolean isWithinWindow(LocalTime now, LocalTime start, LocalTime end) {
        if (start.isBefore(end)) {
            return !now.isBefore(start) && now.isBefore(end);
        } else {
            // Wraps midnight: e.g., start=22:00, end=08:00
            return !now.isBefore(start) || now.isBefore(end);
        }
    }
}
```

Preferences are read on the hot path for every notification (145K/sec at peak), so they're cached in Redis (`prefs:{user_id}` -> serialized preference blob, TTL ~1h, invalidated on write) — a cache miss falls back to the preference DB, which is a low-write, high-read key-value store (DynamoDB or Cassandra, partitioned by `user_id`).

---

### 4.3 Priority Queueing

Transactional and marketing traffic are **physically separated** at the Kafka level — not just logically tagged:

```
Topic: notifications.push.transactional     (24 partitions, retention 24h)
Topic: notifications.push.marketing         (24 partitions, retention 6h)
Topic: notifications.sms.transactional      (8 partitions)
Topic: notifications.sms.marketing          (8 partitions)
Topic: notifications.email.transactional    (16 partitions)
Topic: notifications.email.marketing        (16 partitions)
Topic: notifications.inapp.transactional    (16 partitions)
Topic: notifications.inapp.marketing        (16 partitions)
```

Each `<channel>.<priority>` topic has its **own consumer group**, scaled independently:

- `push.transactional` consumer group: sized for low-latency p99 < 5s — over-provisioned relative to its average load so it never queues.
- `push.marketing` consumer group: sized for throughput — scales out aggressively during a campaign, scales back to near-zero between campaigns.

**Why this matters**: if a marketing campaign floods `push.marketing` with 100M messages, its consumer group's lag grows to hours — but `push.transactional`'s consumer group is on a completely separate topic with its own partitions and offsets, so a user's "your OTP is 482913" push is unaffected. Partitioning *within* a topic is by `user_id` (ensures per-user ordering — a user's notifications are processed in the order they were produced), but partitioning *across* topics by priority is what provides true isolation.

---

### 4.4 Channel Worker: Rate Limiter + Circuit Breaker per Provider

Each channel worker pool (push, SMS, email, in-app) consumes from its Kafka topics and calls the corresponding provider API. Two protections wrap every provider call:

1. **Token-bucket rate limiter** — proactively meters outbound calls to stay under the provider's rate limit (e.g., the per-number MPS Twilio has granted this long code, or the send rate SES has granted this account in this Region, §2). This is *our* enforcement, independent of whether the provider would reject us — and it is configured from the quota the provider actually granted, read at deploy time, not hard-coded.
2. **Circuit breaker** — reactively trips if the provider starts erroring (5xx, timeouts) so we stop hammering a degraded provider and can fail over (e.g., SES -> SendGrid). The breaker's state machine (closed -> open -> half-open) is the same one used throughout the codebase — see [`../resilience_patterns/resilience_patterns.md`](../resilience_patterns/resilience_patterns.md) for the full state-machine definition; it is not redefined here.

**Token-bucket rate limiter** (one instance per provider identity — e.g., one per Twilio sending number, one per SES account/region):

```java
import java.util.concurrent.atomic.AtomicLong;

/**
 * Thread-safe token-bucket rate limiter.
 * One instance per "rate-limited identity" (e.g., one per Twilio
 * sending number, or one per SES account+region).
 */
public class TokenBucketRateLimiter {

    private final long capacity;          // max burst size (tokens)
    private final long refillTokensPerInterval; // tokens added per refill interval
    private final long refillIntervalNs;  // how often refillTokensPerInterval tokens are added

    private final AtomicLong availableTokens;
    private volatile long lastRefillTimestampNs;

    /**
     * @param capacity        max tokens the bucket can hold (burst capacity)
     * @param refillTokens    number of tokens added every refillIntervalNs
     * @param refillIntervalNs interval, in nanoseconds, between refills
     */
    public TokenBucketRateLimiter(long capacity, long refillTokens, long refillIntervalNs) {
        this.capacity = capacity;
        this.refillTokensPerInterval = refillTokens;
        this.refillIntervalNs = refillIntervalNs;
        this.availableTokens = new AtomicLong(capacity);
        this.lastRefillTimestampNs = System.nanoTime();
    }

    /** Convenience factory: N permits per second, with burst = N. */
    public static TokenBucketRateLimiter perSecond(long permitsPerSecond) {
        return new TokenBucketRateLimiter(permitsPerSecond, permitsPerSecond, 1_000_000_000L);
    }

    /**
     * Attempts to acquire a single token (one provider call).
     * Returns true if allowed immediately, false if the caller
     * should back off / re-queue the message for later.
     */
    public boolean tryAcquire() {
        refillIfNeeded();
        long current;
        do {
            current = availableTokens.get();
            if (current <= 0) {
                return false;
            }
        } while (!availableTokens.compareAndSet(current, current - 1));
        return true;
    }

    private void refillIfNeeded() {
        long now = System.nanoTime();
        long last = lastRefillTimestampNs;
        long elapsed = now - last;
        if (elapsed < refillIntervalNs) {
            return;
        }
        long intervalsElapsed = elapsed / refillIntervalNs;
        long tokensToAdd = intervalsElapsed * refillTokensPerInterval;
        if (tokensToAdd > 0) {
            // Best-effort CAS update of the timestamp; if another thread
            // wins, we just skip this refill cycle (next call retries).
            if (compareAndSetTimestamp(last, last + intervalsElapsed * refillIntervalNs)) {
                long updated;
                long cur;
                do {
                    cur = availableTokens.get();
                    updated = Math.min(capacity, cur + tokensToAdd);
                } while (!availableTokens.compareAndSet(cur, updated));
            }
        }
    }

    private boolean compareAndSetTimestamp(long expect, long update) {
        synchronized (this) {
            if (lastRefillTimestampNs == expect) {
                lastRefillTimestampNs = update;
                return true;
            }
            return false;
        }
    }
}
```

**Usage in the SMS worker**:

```java
public class SmsChannelWorker {

    // One bucket per Twilio sending number, sized from the MPS actually
    // granted to that number (1 for an unregistered long code, up to 180
    // for a high-Trust-Score 10DLC campaign, 100 for a short code -- §2).
    private final Map<String, TokenBucketRateLimiter> perNumberLimiters;
    private final CircuitBreaker twilioBreaker; // see resilience_patterns/resilience_patterns.md

    public void processMessage(NotificationMessage msg) {
        String fromNumber = numberPool.assign(msg);
        TokenBucketRateLimiter limiter = perNumberLimiters.get(fromNumber);

        if (!limiter.tryAcquire()) {
            // Provider would reject this right now -- re-queue with a
            // short delay rather than blocking the consumer thread.
            redeliveryQueue.scheduleRetry(msg, Duration.ofMillis(200));
            return;
        }

        if (twilioBreaker.isOpen()) {
            // Twilio degraded -- fail over to SNS, or hold for SMS specifically
            snsChannelWorker.send(msg);
            return;
        }

        try {
            twilioClient.sendSms(fromNumber, msg.recipientPhone(), msg.renderedBody());
            statusDb.markSent(msg.notificationId());
        } catch (TwilioApiException e) {
            twilioBreaker.recordFailure();
            redeliveryQueue.scheduleRetry(msg, backoffWithJitter(msg.attempt()));
        }
    }
}
```

The rate limiter and the breaker answer different questions: the limiter asks "*am I about to exceed my contractual quota?*" (proactive, always-on shaping), while the breaker asks "*is the provider currently healthy?*" (reactive, only matters during incidents). Both are needed — a limiter alone won't help if Twilio itself is down, and a breaker alone won't prevent gradually creeping past the number's granted MPS cap during normal operation.

---

### 4.5 Broadcast Fan-Out Worked Example

**Scenario**: A campaign targets 100M users for a push notification ("Flash sale starts now").

1. **Segment resolution**: The Campaign Service streams the 100M `user_id`s from the segment query (e.g., a precomputed segment table or a query against the user warehouse) — never materializes the full list in memory. It writes them in batches to the `notifications.push.marketing` Kafka topic via a fan-out producer job.

2. **Throttled producer math**: The fan-out producer doesn't dump 100M messages into Kafka instantaneously — it paces itself to match what the *downstream* (FCM + workers) can sustain without tripping FCM's throttling.

   - Target throughput: **145,000 msgs/sec** (the system's overall peak design point — this campaign should not exceed the capacity already provisioned for peak load, since transactional traffic shares the same downstream FCM connection pool, just on different partitions).
   - 100,000,000 users / 145,000 msgs/sec = **~690 seconds ≈ 11.5 minutes**.

3. **Worker-side fan-out, not network batching**: `sendEachForMulticast` takes up to 500 messages per call, so a worker issues **290 SDK calls/sec** at 145,000 msgs/sec — but since the `/batch` endpoint's retirement (§2) each of those calls expands into 500 separate HTTP requests, so FCM still sees the full **~145,000 requests/sec**, multiplexed as HTTP/2 streams over a pooled set of connections. Size the connection pool and the worker's outbound concurrency against that request rate; the 500-message call is an ergonomics and error-handling boundary (it is what returns the per-message result list War Story 2 depends on), not a network-traffic reduction.

4. **Backpressure-aware pacing**: The fan-out producer monitors the `push.marketing` consumer group's lag. If lag grows beyond a threshold (e.g., 2 minutes of backlog), the producer slows its enqueue rate — there's no point producing faster than the workers (and FCM) can drain, since Kafka's disk is not infinite and a runaway producer just shifts the bottleneck from "FCM throttling us" to "Kafka disk filling up."

5. **Result**: 100M-user broadcast completes in ~11.5 minutes, FCM never sees more than its sustainable request rate, and the `push.transactional` topic — on separate partitions with its own consumer group — continues serving OTPs and trip alerts at p99 < 5s throughout.

```
Campaign: 100,000,000 users, push channel
Target rate: 145,000 msgs/sec  (shared peak budget with transactional)
SDK call size: 500 messages per sendEachForMulticast call
=> 290 SDK calls/sec, but ~145,000 HTTP/2 requests/sec on the wire
   (the /batch endpoint that once collapsed these was retired in 2024)
=> 100,000,000 / 145,000 = 689.7 sec ~= 11.5 minutes to fully drain
```

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Segment([100M-user segment<br/>streamed, not materialized])
    Producer(Fan-out Producer<br/>token bucket, 145K/sec cap)
    Topic@{ icon: "logos:kafka", form: "square", label: "Kafka<br/>push.marketing", pos: "b", h: 44 }
    Workers(Push Worker Pool)
    Fcm([FCM HTTP v1<br/>1 request per message])
    LagMonitor{consumer lag<br/>over 2 min?}

    Segment --> Producer
    Producer -->|paced enqueue| Topic
    Topic --> Workers
    Workers -->|145K req/sec<br/>over pooled HTTP/2| Fcm
    Topic -.->|lag reading| LagMonitor
    LagMonitor -.->|yes, slow down| Producer

    class Segment io
    class Producer mathOp
    class Workers train
    class Fcm frozen
    class LagMonitor mathOp
```

The fan-out producer's token bucket caps its enqueue rate at the shared 145,000 msgs/sec peak budget, and a feedback loop watching `push.marketing` consumer lag slows it further if a backlog builds — the exact mechanism War Story 2 (§9) shows the cost of skipping.

---

### 4.6 Delivery Tracking via Async Provider Webhooks

Providers don't deliver synchronously — `sendSms()` / FCM's send call returns a `provider_message_id` meaning "accepted for delivery," not "delivered to the device." Final delivery status arrives later via webhooks:

- **FCM**: delivery receipts are limited (FCM doesn't universally guarantee delivery callbacks), but client SDKs can report "notification received" / "notification opened" back to an analytics endpoint.
- **APNs**: no delivery receipts. The HTTP/2 response status for each request is the only signal: `200` means APNs accepted the notification, and `410 Unregistered` (with a timestamp) means the device token is dead and must be removed.
- **Twilio**: status callback webhook (`queued -> sent -> delivered -> failed/undelivered`) posted to a configured URL per message.
- **SES**: SNS-based notifications for `Delivery`, `Bounce`, `Complaint` events.

*Every channel's webhook vocabulary above collapses into one lifecycle: a notification enters at Queued (the API's `202 Accepted`), reaches Sent once a worker clears the rate limiter and calls the provider (§4.4), and from there either completes the happy path from §1 (`queued -> sent -> delivered -> opened/clicked`) or terminates early in a provider-reported Failed, Bounced, or Complaint state.*

```mermaid
stateDiagram-v2
    [*] --> Queued
    Queued --> Sent: worker calls provider
    Sent --> Delivered: provider confirms<br/>acceptance or delivery
    Sent --> Failed: permanent failure,<br/>e.g. invalid token
    Sent --> Bounced: SES bounce or<br/>Twilio undelivered
    Delivered --> Opened: user opens or clicks,<br/>if channel supports it
    Delivered --> Complaint: SES spam complaint
    Opened --> [*]
    Delivered --> [*]
    Failed --> [*]
    Bounced --> [*]
    Complaint --> [*]

    note right of Sent: rate limiter and circuit<br/>breaker already passed here
    note right of Delivered: terminal for channels with<br/>no open/click telemetry
```

*A stateless webhook receiver validates each provider's callback and republishes the status change onto Kafka; independent consumers update the Status DB and roll the same event into delivery/bounce/open-rate analytics.*

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Webhook([Provider Webhook Receiver<br/>stateless, behind LB])
    Consumer(Status DB Consumer<br/>validate + extract + lookup)
    StatusDB[(Status DB)]
    Analytics(Analytics Pipeline<br/>aggregate rates)
    Warehouse[(Data Warehouse)]

    Webhook -.->|publish status-change<br/>event via Kafka| Consumer
    Consumer -->|update notification_id,<br/>status + delivered_at| StatusDB
    StatusDB -.->|via Kafka| Analytics
    Analytics --> Warehouse

    class Webhook req
    class Consumer train
    class StatusDB base
    class Analytics mathOp
    class Warehouse base
```

The **Status DB** (Cassandra/DynamoDB, partitioned by `notification_id`) is the source of truth for "what happened to notification X" — used for support tickets ("did my order-shipped email go out?"), producer-facing delivery APIs, and feeding the analytics warehouse for dashboards (campaign open rates, channel-level delivery SLAs).

---

### 4.7 Platform Realities That Change the Numbers

Three platform behaviours sit outside this design's control and invalidate its arithmetic if
they are ignored. Each one changes either the addressable audience or the meaning of
"delivered", so each belongs in §2's estimation rather than as a footnote.

**RCS as a channel, not a better SMS.** RCS (Rich Communication Services) is the carrier
messaging successor to SMS: rich cards and carousels, images, suggested-reply chips,
branded sender identity with verification, and — the operationally important part — **typing
and read receipts**, so for the first time an SMS-class channel reports whether the message
was actually read. Apple added RCS support in iOS 18, so it is no longer Android-only, and
the GSMA's Universal Profile has since brought end-to-end encryption into scope for
cross-platform RCS. What it means for this design:

- It is a **third state per recipient**, not a replacement rail. Capability varies by device, carrier, and region, so the channel worker (§4.4) must resolve capability first and fall back: RCS if reachable, otherwise SMS. That fallback is a per-recipient lookup with its own cache and its own failure mode.
- **The delivery-tracking model in §4.6 changes shape.** SMS gives you "submitted to carrier"; RCS gives read receipts, which means the Status DB gains states SMS never had, and campaign metrics computed across a mixed RCS/SMS audience are comparing two different definitions of success unless you normalise them.
- Cost and rate limits differ per rail, so the per-provider rate limiter and circuit breaker in §4.4 need separate budgets for RCS and SMS rather than one "SMS provider" bucket.

**Android 13+ runtime notification permission.** Before Android 13, an installed app could
post notifications by default. Since Android 13, `POST_NOTIFICATIONS` is a **runtime
permission the user must grant**, exactly like camera or location. This materially changes the
denominator in every estimate in §2 — an app's push-addressable audience is no longer "users
with the app installed" but "users who granted the permission", and opt-in rates for a prompt
shown at a bad moment are substantially lower than the near-100% the pre-13 model implied. The
design consequences are concrete: the preference service (§4.2) must treat "OS permission
denied" as a distinct state from "user unsubscribed from this category", because they need
different handling and different re-engagement paths; the fan-out must not enqueue work for
devices that cannot receive it, which is wasted queue depth and distorted delivery metrics;
and the channel-selection logic needs an explicit fallback (email, SMS, or in-app) for users
who are push-unreachable rather than silently dropping them.

**iOS scheduled summary changes what "delivered" means.** iOS lets a user route
non-time-sensitive notifications into a **scheduled summary** delivered at chosen times rather
than on arrival. Such a notification is delivered — APNs accepted it, the device received it —
but the user may not see it for hours. Two implications: the interruption level
(`time-sensitive`, `active`, `passive`, `critical`) declared on the payload is now a
first-class field the notification API must expose and the priority queueing in §4.3 must
carry through, since it decides whether an OTP bypasses the summary; and a delivery-latency
SLA measured to the device is no longer a proxy for user-visible latency, so an "open rate
within 5 minutes" metric will look broken for passive notifications when nothing is wrong.
Declaring everything time-sensitive to escape the summary is the obvious abuse and the obvious
mistake — users turn the channel off entirely, which costs more than the summary ever did.

---

## 5. Design Decisions & Tradeoffs

### Push (Kafka -> Worker) vs. Pull/Poll

- **Choice**: Push model — Kafka delivers messages to worker consumer groups, which actively process and call providers.
- **Reason**: Pull/poll (workers periodically querying a "pending notifications" table) adds polling-interval latency to every notification (even with a 1-second poll interval, that's 1s of latency added to every single send) and wastes resources polling empty queues during quiet periods.
- **Trade-off**: Push requires careful consumer-group sizing to avoid over- or under-provisioning, whereas a poll-based system "naturally" self-throttles (at the cost of latency). For a system with a <5s p99 transactional SLA, push wins decisively.

### Per-Channel Queues vs. a Single Unified Queue

- **Choice**: Separate Kafka topics per channel (push/sms/email/in-app), further split by priority (§4.3).
- **Reason**: A single unified queue means a slow or degraded channel's messages sit interleaved with healthy channels' messages on the same partitions — if SMS workers fall behind because Twilio is degraded, push messages stuck behind SMS messages in the same partition would also be delayed (Kafka guarantees order *within* a partition, so a stuck consumer blocks everything behind it on that partition).
- **Trade-off**: More topics/partitions to operate and monitor (8 topics x up to 24 partitions in §4.3), but this is purely an operational cost — it buys complete failure isolation between channels, which is non-negotiable given push (101K/sec peak) and SMS (2.9K/sec peak, provider-throttled per sending number, §2) have wildly different sustainable rates.

### Async Enqueue-Ack API vs. Synchronous Send-and-Wait

- **Choice**: The Notification API returns `202 Accepted` with a `notification_id` immediately after the message passes validation and is durably written to Kafka — it does not wait for the provider call to complete.
- **Reason**: Provider call latency (FCM/Twilio/SES round-trips) is variable and occasionally slow (100ms-2s+ during provider-side issues). A synchronous API would tie up a producer-side request thread for that entire duration, multiplied by 145K/sec at peak — completely impractical.
- **Trade-off**: Producers don't get an immediate "delivered" confirmation; they must poll the Status API or subscribe to delivery-status webhooks/events for final outcome. This is the correct trade for a system whose own NFR (§1) is "at-least-once delivery," not "synchronous delivery."

### Redis SETNX Dedup + DB Unique-Constraint Backstop vs. DB-Only Dedup

- **Choice**: Redis `SETNX` as the primary, fast dedup check, with a DB-level conditional write (`IF NOT EXISTS` / `ConditionExpression`) as a backstop.
- **Reason**: A DB-only approach means every single notification (145K/sec peak) performs a conditional write to Cassandra/DynamoDB on the hot path *before* any other processing — adding DB round-trip latency (typically 5-15ms) to every send, and putting 145K/sec of write load on the DB just for dedup checks (most of which are non-duplicates and "wasted" in some sense). Redis SETNX is sub-millisecond and handles this volume trivially.
- **Trade-off**: Redis is in-memory and (despite persistence options) has a small window where a node failure could lose a very recent dedup key, theoretically allowing a duplicate through. The DB unique-constraint backstop catches this rare case at write time — the worker's write to the Status DB fails with a conflict, and the worker treats that as "already sent."

### At-Least-Once + Idempotent Consumer vs. Kafka Exactly-Once Transactions

- **Choice**: At-least-once delivery semantics throughout (standard Kafka consumer with manual offset commits after processing), with idempotency enforced at the application layer (§4.1) rather than relying on Kafka's exactly-once transactional API (`read_committed` isolation + transactional producers).
- **Reason**: Kafka's exactly-once semantics (EOS) add meaningful overhead — transactional producers have higher latency per write, transaction coordinators add a failure mode of their own, and EOS only guarantees exactly-once *within Kafka* (e.g., consume-transform-produce loops); it does **not** extend to the side effect of "we called the FCM/Twilio/SES API" — that's an external system EOS cannot make idempotent. Since we need application-level idempotency for the *external* call regardless, the marginal benefit of also paying for Kafka EOS internally is small.
- **Trade-off**: The application-level idempotency check (Redis SETNX + DB backstop) is mandatory, not optional — if it were ever removed "for simplicity," at-least-once delivery would immediately start producing user-visible duplicate notifications (War Story 1, §9). This coupling must be documented and tested, not assumed.

---

## 6. Real-World Implementations

- **Uber's notification platform**: Uber sends notifications for trip-status changes (driver assigned, driver arriving, trip started, trip completed, fare receipt) at a scale of **millions of push notifications per day** across rider and driver apps. Uber's architecture historically separates "trip-critical" notifications (driver arrived — must reach the rider within seconds) from "informational" ones (promo codes, ratings reminders) using distinct pipelines with different latency SLAs — directly mirroring the transactional-vs-marketing partitioning in §4.3. Uber also has to handle the geographic reality that a single trip event fans out to notifications across multiple channels (rider push, driver push, SMS fallback if push fails because the app is backgrounded and the OS has killed the push connection).

- **Amazon SNS / AWS End User Messaging**: AWS offers managed services that map almost directly onto this design's components. **SNS** (Simple Notification Service) is the pub/sub fan-out layer — a single publish to an SNS topic can fan out to SQS queues, Lambda functions, HTTP endpoints, email, and SMS subscribers, structurally similar to the Priority Router fanning out to per-channel Kafka topics in §3. **AWS End User Messaging** provides the SMS, voice and mobile-push delivery APIs, the managed counterpart of the per-channel workers in §4.4. **Amazon Connect** outbound campaigns and Customer Profiles cover the campaign layer: per-user profile data, templates, segments and delivery analytics, which overlaps §4.2, §4.5, and §4.6. **Amazon SES** enforces the same per-account sending-rate quotas described in §2.

- **Slack's per-channel fan-out**: When a message is posted to a Slack channel with N members, Slack must determine, for each member, whether to send a push notification (based on that member's notification preferences — "all messages," "mentions only," "nothing," each possibly overridden per-channel) and whether they're in a "do not disturb" window (Slack's quiet-hours feature, configurable per user with timezone awareness). For a channel with thousands of members, this is a fan-out of one event into thousands of independent preference evaluations — structurally identical to §4.2's per-user Preference Service filter, just triggered by a chat event instead of an order event. Slack also has to dedupe: a user active on both desktop and mobile shouldn't get a push notification for a message they're already actively viewing in the desktop client — a presence-aware variant of the dedup problem in §4.1.

- **Netflix's new-content push notifications**: Netflix sends "New episode available" or "New season of [show] is here" push notifications to subscribers who've watched related content — a recommendation-driven broadcast that can target tens of millions of users for a popular show's season premiere. Netflix's architecture throttles these sends to avoid overwhelming APNs/FCM during a single release window, and — notably — uses delivery-time optimization, sending each user's notification near *their* historically-observed app-open time rather than blasting all 50M+ users simultaneously, which is a more sophisticated variant of the quiet-hours-aware Scheduler in §3/§4.2 (instead of just avoiding a "do not send" window, it actively targets a "best send" time per user).

---

## 7. Technologies & Tools

| Component | Technology | Why |
|---|---|---|
| Event backbone | Kafka | Durable, partitioned, per-channel/per-priority topic isolation (§4.3); absorbs broadcast bursts without overwhelming workers |
| Dedup cache | Redis (Cluster) | Sub-millisecond `SETNX` for the idempotency check (§4.1); also caches user preferences |
| Preferences cache | Redis | `prefs:{user_id}` cached blob, ~1h TTL, avoids a DB round-trip on every send |
| Notification log / status DB | Cassandra or DynamoDB | High write throughput (145K/sec peak), partitioned by `notification_id`, conditional writes for dedup backstop (§4.1) |
| Push providers | FCM HTTP v1 (Android), APNs (iOS) | Industry-standard mobile push gateways; both are one-request-per-message over pooled HTTP/2 (§2, §4.5) |
| SMS providers | Twilio, AWS SNS (SMS) | Twilio for primary with number pools; SNS as a secondary/failover path |
| Email providers | AWS SES, SendGrid | SES primary (cost-efficient at scale), SendGrid as failover (§8 provider outage runbook) |
| Searchable history | Elasticsearch | Support and ops teams search "did user X receive notification about Y" across the notification log |
| Scheduler | Redis sorted set (ZADD by send-timestamp) or delayed Kafka topic | Holds scheduled/delayed sends until their send-time, then re-injects into the priority router |
| Analytics pipeline | Kafka -> Spark/Flink -> Data Warehouse (Snowflake/BigQuery) | Aggregates delivery rates, open rates, bounce rates per template/campaign |

---

## 8. Operational Playbook

### Monitoring (RED method per channel)

Following the RED method (Rate, Errors, Duration) — see [`../observability/observability.md`](../observability/observability.md) for the full framework — applied per channel and per priority tier:

| Signal | What it measures | Why it matters |
|---|---|---|
| **Rate**: enqueue rate vs. send rate per `<channel>.<priority>` topic | Is the producer outpacing the consumer? | A growing gap means queue lag is building (consumer-group lag metric) |
| **Errors**: provider error rate (4xx/5xx from FCM/Twilio/SES) | Is a provider degraded or are we sending malformed requests? | Sudden spike usually means a provider incident or a bad deploy (e.g., expired API credentials) |
| **Duration**: end-to-end latency, event-published -> provider-accepted | Are transactional notifications meeting the <5s p99 SLA? | Latency creep often precedes a queue-lag explosion |

### Alert Thresholds

| Condition | Threshold | Severity |
|---|---|---|
| `push.transactional` / `email.transactional` / `sms.transactional` consumer-group lag | > 5 minutes of backlog | **Page** (transactional SLA at risk) |
| Any provider error rate (5xx + timeouts) | > 5% over 5 minutes | **Ticket** (investigate; may need failover) |
| Any provider error rate | > 25% over 2 minutes | **Page** (likely provider outage — trigger failover runbook) |
| Dedup Redis cluster memory usage | > 80% of provisioned capacity | **Ticket** (plan shard addition before TTL-driven eviction starts dropping legitimate dedup keys early) |
| `*.marketing` consumer-group lag | > 2 hours | **Ticket** (campaign SLA degraded, but not user-facing-critical) |
| Webhook receiver error rate (delivery-status updates failing) | > 10% over 10 minutes | **Ticket** (Status DB going stale, support queries will show wrong status) |

### Runbook: Provider Outage (e.g., SES Down)

1. **Detect**: SES error rate alert fires (>25% 5xx/timeouts over 2 minutes) on the `email.transactional` and `email.marketing` workers.
2. **Confirm**: Check AWS Service Health Dashboard / SES status page to confirm it's a provider-side incident, not a credentials/config issue on our side.
3. **Failover**: Flip the email channel worker's provider-selection config from SES to SendGrid (pre-configured secondary provider, with its own token-bucket limiter sized to SendGrid's quotas, set up in advance rather than improvised. War Story 2 shows what happens when sends outrun a provider's quota). This is a config/feature-flag change, not a deploy — target: <5 minutes to execute.
4. **Verify**: Confirm `email.transactional` consumer-group lag stabilizes and provider error rate on SendGrid stays low.
5. **Backfill**: Messages that failed during the SES outage were re-queued by the retry mechanism (§4.4) — confirm they drain through SendGrid without hitting SendGrid's own rate limits (the token-bucket for SendGrid must be sized for "normal load + SES backlog" temporarily).
6. **Recovery**: Once SES recovers, decide whether to fail back immediately (lower cost) or stay on SendGrid until end of business day (avoid mid-day provider switches causing additional noise).

### Runbook: Queue Lag Spike on a Transactional Topic

1. **Detect**: `push.transactional` consumer-group lag > 5 minutes — page fires.
2. **Triage — is it a worker problem or a downstream problem?**
   - Check worker pool health (CPU, memory, pod restarts). If workers are healthy but lag is growing, the bottleneck is downstream (FCM/APNs).
   - Check the token-bucket limiter's reject rate (§4.4) — if it's near 100%, the limiter is correctly throttling but the *configured* limit may be too low relative to actual provider capacity, or the provider itself is degraded.
3. **Mitigate**:
   - If workers are under-provisioned: scale out the consumer group (Kafka partitions already provisioned for headroom — §10 — so this is a quick horizontal scale, not a repartitioning operation).
   - If the provider is degraded: check circuit-breaker state; if open, confirm failover path (e.g., FCM degraded has no clean failover for Android push — mitigation here is queueing and waiting, with user-facing impact communicated).
4. **Verify**: Lag trending back toward zero; p99 latency back under 5s.

*Triage branches first on worker health, then — only if workers are fine — on the circuit breaker's state (§4.4); both mitigation paths converge on the same lag-and-latency check the Verify step performs.*

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Page(["push.transactional<br/>lag over 5 min: page fires"])
    Triage{workers healthy?}
    Breaker{circuit breaker<br/>open?}
    ScaleOut([Scale out<br/>consumer group])
    Failover([Failover, or queue<br/>and wait if none exists])
    Verify([Lag to zero,<br/>p99 under 5s])

    Page --> Triage
    Triage -->|"no: under-provisioned"| ScaleOut
    Triage -->|"yes: bottleneck<br/>is downstream"| Breaker
    Breaker -->|"open: provider degraded"| Failover
    Breaker -->|"closed: limiter<br/>set too low"| ScaleOut
    ScaleOut --> Verify
    Failover --> Verify

    class Page lossN
    class Triage,Breaker mathOp
    class ScaleOut,Verify train
    class Failover frozen
```

---

## 9. Common Pitfalls & War Stories

*The four incidents below are **illustrative composites**. The failure modes — at-least-once duplicates through a rebalance, a batch API's per-message failures hidden behind an aggregate status, a shared-dependency outage fanning out as user-facing notifications, and a frozen UTC offset going stale across a DST change — are all real and recurrent, but the message counts, delivery percentages, ticket volumes and durations are constructed to make each mechanism legible, not quoted from any published post-mortem.*

### War Story 1: Triplicate "Your Order Has Shipped" Emails During a Kafka Rebalance

**What happened**: The email worker consumer group had 16 instances. During a routine deploy, a rolling restart triggered a consumer-group rebalance. The system was running **at-least-once Kafka consumption with offsets committed only after successful processing**, but with **no application-level idempotency check** — the assumption was "Kafka redelivery is rare, and resending an email isn't a big deal."

During the rebalance, three different consumer instances ended up processing the same message for the same "order #48213 shipped" event before offsets were committed and partition ownership stabilized — each one called SES successfully and each call succeeded (SES doesn't dedupe on our behalf). The result: **the customer received the same "Your order has shipped!" email three times within about 90 seconds**, each with a working tracking link. Customer support tickets ("is something wrong with my order? I got 3 emails") spiked for about 20 minutes — the duration of the rebalance plus the in-flight message backlog that had built up during it.

**Broken approach** (what was running):
```java
// BROKEN: no dedup -- at-least-once delivery means this can run
// multiple times for the "same" logical event during a rebalance.
public void processOrderShippedEvent(OrderShippedEvent event) {
    String renderedBody = templateService.render("order_shipped", event.toTemplateParams());
    sesClient.sendEmail(event.userEmail(), "Your order has shipped!", renderedBody);
    // offset committed after this returns -- but if THIS instance
    // crashes or loses partition ownership AFTER sendEmail() succeeds
    // but BEFORE the offset commit, another instance redelivers and
    // resends.
}
```

**Fix**: Added the Redis `SETNX` dedup check from §4.1 as the very first step, keyed on `hash(event_id="order_48213_shipped" + user_id + channel="email")`:

```java
// FIXED: claim the dedup key BEFORE calling the provider.
public void processOrderShippedEvent(OrderShippedEvent event) {
    boolean isFirstAttempt = dedupService.tryClaim(
        event.eventId(), event.userId(), "email");

    if (!isFirstAttempt) {
        // Already sent (or currently being sent by another instance).
        // Safe to skip -- commit the offset and move on.
        return;
    }

    String renderedBody = templateService.render("order_shipped", event.toTemplateParams());
    sesClient.sendEmail(event.userEmail(), "Your order has shipped!", renderedBody);
}
```

With the 24-hour-TTL `SETNX` claim taken *before* the SES call, the second and third redelivered copies of the same message find the key already claimed and skip the send entirely. The DB-level conditional-write backstop (§4.1) was added in the same change for defense-in-depth against a Redis-layer failure.

**Lesson**: "At-least-once + no idempotency = duplicates will happen, not might happen" — the only question is when (a rebalance, a retry, a timeout-that-actually-succeeded). Idempotency is not an optimization; it's a correctness requirement that must ship with the very first version of any at-least-once consumer.

---

### War Story 2: 50M-User Broadcast Got Silently Throttled by FCM

**What happened**: A marketing campaign targeting 50M Android users for a "Big Sale" push notification was launched. The fan-out producer (a batch job) had no rate limiting of its own — it read all 50M user IDs from the segment table and published to the `push.marketing` Kafka topic as fast as the producer client could serialize and send, which on the provisioned hardware was on the order of **300,000+ messages/sec** for short bursts.

The `push.marketing` consumer group drained this backlog quickly and called FCM's `sendEach()` in 500-message chunks at a correspondingly high rate. **FCM began silently rejecting a portion of the individual sends** — not with a hard error that would trip the circuit breaker, but with failures buried inside individual entries of the returned `BatchResponse` (some messages in a 500-message call reported success, others reported a transient `UNAVAILABLE` or `QUOTA_EXCEEDED` with no automatic retry on our side, since the worker's error-handling only checked that the SDK call returned without an exception, which it did).

The campaign's actual delivery rate, measured via client-side "notification received" telemetry over the following hours, came in at roughly **68% of the targeted 50M** — about 16M users never received the notification, and there was no alert, because from the worker's point of view, every `sendEach()` call "succeeded" (it returned normally and threw nothing).

**Broken approach** (what was running):
```java
// BROKEN: no producer-side throttling, and treats "the call returned"
// as "every message was sent" -- ignores the per-message results
// inside the BatchResponse.
public void sendBatch(List<PushMessage> batch) {
    try {
        BatchResponse response = fcm.sendEach(toFcmMessages(batch)); // up to 500 messages
        statusDb.markSentBatch(batch); // marks ALL 500 as sent, regardless
                                       // of per-message results inside response
    } catch (FirebaseMessagingException e) {
        retryQueue.enqueue(batch);
    }
}
```

**Fix**: Two changes, addressing producer-side and worker-side respectively:

1. **Producer-side token-bucket throttling**: The fan-out producer for broadcasts now uses the same `TokenBucketRateLimiter` (§4.4) — capped at the system's overall peak design budget (145,000 msgs/sec, shared with transactional traffic via Kafka's partition-level isolation, §4.3) — and additionally watches `push.marketing` consumer-group lag, backing off further if lag exceeds 2 minutes (the backpressure-aware pacing from §4.5).

2. **Worker-side per-message result handling**:
```java
// FIXED: inspect each per-message result inside the batch response;
// only mark individually-successful messages as sent, and re-queue
// the failed ones with backoff.
public void sendBatch(List<PushMessage> batch) throws FirebaseMessagingException {
    BatchResponse response = fcm.sendEach(toFcmMessages(batch));

    for (int i = 0; i < batch.size(); i++) {
        SendResponse result = response.getResponses().get(i);
        PushMessage msg = batch.get(i);

        if (result.isSuccessful()) {
            statusDb.markSent(msg.notificationId(), result.getMessageId());
            continue;
        }
        MessagingErrorCode code = result.getException().getMessagingErrorCode();
        if (code == MessagingErrorCode.UNAVAILABLE
                || code == MessagingErrorCode.INTERNAL
                || code == MessagingErrorCode.QUOTA_EXCEEDED) {
            retryQueue.scheduleRetry(msg, backoffWithJitter(msg.attempt()));
        } else { // e.g., UNREGISTERED -- invalid/expired token
            statusDb.markFailed(msg.notificationId(), String.valueOf(code));
            if (code == MessagingErrorCode.UNREGISTERED) {
                deviceTokenService.markTokenInvalid(msg.deviceToken());
            }
        }
    }
}
```

**Lesson**: "the call returned successfully" and "all messages in this batch were delivered" are **not the same claim** for any provider with a multi-message API — FCM's `sendEach()` and `sendEachForMulticast()` return a `BatchResponse` whose per-message `SendResponse` entries each carry their own success flag and error code, and SES (`SendBulkEmail`) and Twilio's bulk APIs are the same shape. Per-item results must be inspected individually; a single aggregate status is never the answer. Combined with producer-side throttling that respects the *system's* sustainable rate (not just "how fast can our Kafka producer serialize messages"), this closed the gap from 68% to >99.5% measured delivery on subsequent campaigns of similar size.

---

### War Story 3: Notification Storm During an Incident (Producer-Side Mirror of Alert Fatigue)

**What happened**: During a 20-minute partial outage of the Order Service's database, **every microservice that depended on order data** (Inventory, Shipping, Recommendations, Fraud Detection, and three others) independently detected the failure and — each per its own error-handling logic — fired a "something is wrong" notification: some to on-call engineers via the same notification system (treating PagerDuty-style alerts as just another "channel"), and some, more alarmingly, **directly to end users** ("We're having trouble processing your order, please try again"), because a few services interpreted "I can't reach the Order Service" as "the user's specific order has a problem" and notified the affected user.

Within about 90 seconds of the database issue starting, the `push.transactional` and `email.transactional` topics received a burst of **over 2 million notifications** — far exceeding the actual number of users with in-flight orders at that moment (most recipients had no active order at all; the notifications were false positives generated by services misinterpreting a shared dependency's failure as a per-user problem).

**This is the producer-side mirror of the alert-fatigue problem**: where [`../observability/observability.md`](../observability/observability.md)'s War Story 2 describes *internal* alert fatigue (340 alert rules, 22 pages/shift, the real page buried in noise), this incident is the same root cause — **causes treated as if they were independently-actionable signals, multiplied across many producers, with no shared circuit-breaker or coordination** — except the "page" being sent is a *user-facing notification*, and the "on-call engineer" who misses the signal in the noise is the *customer*, who now has 2M people receiving an alarming, mostly-false "your order has a problem" message.

**Mitigation** (cross-referencing rather than duplicating the observability fix): the underlying fix is the same pattern as the observability War Story 2 fix — alert (or in this case, notify) on the **symptom that directly affects the user** (their specific order is delayed/failed), not on the **shared-dependency cause** (Order Service DB is unreachable). Concretely: each producer service's error-handling was changed so that a *dependency* failure (Order Service unreachable) triggers an internal on-call page (via the existing alerting pipeline, not the user-notification system) and a circuit breaker that **suppresses user-facing notifications from that producer** until the dependency recovers — rather than each producer independently deciding "I should tell the user about this." A shared "is this a systemic incident?" flag (set by the on-call/incident-management tooling) is checked by the Notification API itself as an additional backstop: during a declared incident, non-critical user-facing notifications from affected producers are held (not dropped) and replayed once the incident is resolved and the root cause is confirmed not to be user-specific.

**Lesson**: A notification system's dedup and rate-limiting protects against *duplicate* sends of the *same* event, but does nothing to protect against *many different (false-positive) events* generated by *many different producers* during a shared-dependency outage — that requires the producers themselves to distinguish "my dependency is down" (an internal/ops concern) from "this specific user's request failed" (a user-facing concern), exactly as observability tooling must distinguish cause-based alerts from symptom-based alerts.

---

### War Story 4: DST Transition Caused 3am Notifications Across an Entire Region

**What happened**: The `user_quiet_hours` table (§4.2) was originally designed with a `utc_offset_minutes` integer column (e.g., `-180` for UTC-3) instead of an IANA timezone name — a seemingly simpler representation that avoided pulling in a timezone database dependency. For users in Brazil (which historically observed DST, shifting between UTC-3 and UTC-2 depending on time of year — and at the time this bug occurred, Brazil's DST rules had also been changed/abolished and reinstated more than once by government decree, a notoriously unstable case for timezone handling), the stored `utc_offset_minutes` value was set once at account-creation time and never updated.

When Brazil's DST rules shifted (the local UTC offset changed from what was stored), the quiet-hours calculation — `current_utc_time + stored_offset_minutes`, compared against `[quiet_start, quiet_end)` — was now off by one hour. For users whose quiet hours were configured as `22:00-08:00`, the off-by-one-hour calculation meant the system believed it was, say, 7am (just past `quiet_end`) when it was actually 6am local time — **marketing notifications that were supposed to be held until 8am started going out at 6-7am** for an entire region's worth of users, immediately following the DST transition, until each user happened to update their preferences (which recalculated and stored a fresh offset) or an engineer noticed the support-ticket spike ("why am I getting promotional notifications at 6am?!").

**Broken approach** (what was stored and computed):
```sql
-- BROKEN: raw UTC offset, captured once, goes stale across DST transitions
CREATE TABLE user_quiet_hours (
    user_id            UUID PRIMARY KEY,
    utc_offset_minutes INT,     -- e.g., -180 for UTC-3 -- frozen at creation time
    quiet_start        TIME,
    quiet_end          TIME
);
```
```java
// BROKEN: applies a possibly-stale fixed offset
Instant nowUtc = Instant.now();
LocalTime userLocalTime = LocalTime.ofInstant(
    nowUtc.plus(Duration.ofMinutes(prefs.utcOffsetMinutes())), ZoneOffset.UTC);
// If Brazil's actual current offset has changed since utc_offset_minutes
// was last written, userLocalTime is now wrong by exactly the DST delta.
```

**Fix**: Store the **IANA timezone name** (e.g., `America/Sao_Paulo`), not a raw offset — and compute the offset **at send-time**, using the platform's timezone database, which is updated independently of application deploys when DST rules change (the `tzdata` package is updated by the OS/JVM vendor):

```sql
-- FIXED: IANA timezone name -- the offset is derived at query time,
-- always correct even if DST rules change after this row was written.
CREATE TABLE user_quiet_hours (
    user_id     UUID PRIMARY KEY,
    timezone    VARCHAR(64),  -- e.g., "America/Sao_Paulo"
    quiet_start TIME,
    quiet_end   TIME
);
```
```java
// FIXED: ZoneId.of() + LocalTime.now(zone) resolves the CURRENT
// offset for this instant, including any DST rules in effect today --
// even if those rules changed after the user's row was written.
ZoneId zone = ZoneId.of(prefs.timezoneIana()); // "America/Sao_Paulo"
LocalTime userLocalTime = LocalTime.now(zone);
```

The fix also included a one-time backfill: for existing users with only a stored `utc_offset_minutes`, the migration mapped each user's *country/region* (already known from account data) to its primary IANA timezone (acknowledging this is imprecise for countries spanning multiple timezones, but vastly more correct than a frozen offset, and users could subsequently correct it via settings).

**Lesson**: A UTC offset is a *derived value*, valid only for a specific instant — it is never safe to store as if it were a stable property of a user. The IANA timezone *name* is the stable property; always store the name and compute the offset (including DST) at the moment it's needed, using the standard library's timezone database (`java.time.ZoneId`), which tracks real-world legislative timezone changes via routine `tzdata` updates independent of application releases.

---

## 10. Capacity Planning

### Kafka Partition Count

- Peak system throughput: **145,000 msgs/sec** (across all channels combined).
- A single Kafka partition, with reasonably-sized messages (notification payloads are small — a few hundred bytes to ~1KB for templated content with parameters) and a consumer doing modest processing (preference lookup from cache, dedup check, provider call dispatch), sustains roughly **~10,000 msgs/sec**.
- 145,000 / 10,000 ≈ **14.5**, round up to **15** as the bare minimum.
- **Provisioned: 24 partitions** per high-volume topic (push being the largest single channel at ~101K/sec peak alone already needs ~10-11 partitions on its own) — the extra headroom above the bare minimum absorbs:
  - Uneven partition assignment (consumer-group rebalances don't always distribute load perfectly).
  - Future growth (DAU growth, increased notifications/user/day) without a disruptive repartitioning operation.
  - Hot-key skew if `user_id`-based partitioning ever produces a "celebrity user" hotspot (rare for notifications, since each user generates roughly proportional notification volume, but provisioned for defensively).

### Worker Pool Sizing (Little's Law)

Per Little's Law, `L = λ * W` (number of in-flight items = arrival rate x average time in system). For the `push.transactional` worker pool targeting p99 < 5s:

- Arrival rate λ ≈ 20,250/sec average (push transactional share of 29K/sec average — see §2's channel mix applied to transactional volume), peaking at ~101,250/sec for push overall (transactional portion scales similarly).
- Average processing time W per message (preference cache lookup + dedup check + FCM call) ≈ 50-150ms under normal conditions.
- At λ = 100,000/sec and W = 0.1s: L = 100,000 x 0.1 = **10,000 messages in flight** at any instant during peak.
- If each worker thread handles one in-flight message at a time (synchronous provider call per thread) and a worker pod runs ~200 threads, that's `10,000 / 200 = 50` worker pods needed at peak — sized with headroom (e.g., 65-70 pods) to keep W from creeping upward as utilization approaches 100% (queueing theory: latency degrades sharply as utilization -> 1; see [`../resilience_patterns/resilience_patterns.md`](../resilience_patterns/resilience_patterns.md) for the broader treatment of load-shedding and backpressure when a pool approaches saturation).

### Redis Dedup Cache Footprint

- 2.5B notifications/day, each holding a dedup key for its 24h TTL — at steady state, the cache holds roughly one full day's worth of keys (~2.5B keys) at any given moment (older keys expiring as new ones are added).
- Per-key footprint, added up honestly: the key string is `dedup:notif:` + a 64-character SHA-256 hex digest = **76 bytes**, plus its `sds`/`robj` headers and main-dict entry (~50-70 bytes for a small string), plus a second entry in the **expires dict** — every one of these keys has a TTL, and the TTL is not free. That totals roughly **~140 bytes/key**, not the ~50 a "small key" intuition suggests. `OBJ_ENCODING_EMBSTR` and shared integers help the 1-byte *value*, which was never the expensive part.
- Total: 2.5B keys x ~140 bytes ≈ **~350 GB**.
- **The cheapest lever is the key itself.** Truncating the digest to 128 bits and storing it as 32 hex chars behind a 2-char prefix (`d:` + 32 = 34 bytes) cuts ~42 bytes/key, or **~105 GB**, at a collision probability that is still negligible over a 2.5B-key population — worth doing before buying RAM.
- **A single Redis instance cannot hold 350 GB comfortably**, and a single instance would be unacceptable regardless: it's a single point of failure for *every* dedup check across *all* channels and priorities, and 145K/sec of `SET NX` calls at peak against one instance risks CPU-bound throughput limits (Redis is single-threaded for command execution).
- **Provisioned: a sharded Redis Cluster** — e.g., 16 shards, each holding **~22 GB** of dedup keys, distributing both the memory footprint and the 145K/sec command rate (roughly **9K `SET NX`/sec per shard**) comfortably within a single Redis instance's single-threaded command-processing capacity, which handles 100K+ simple ops/sec — so the shard count here is driven by **memory, not throughput**, and should be revisited whenever DAU or the TTL changes, not whenever QPS does.

---

## 11. Interview Discussion Points

**Q: How do you prevent duplicate notifications when your consumers use at-least-once delivery?**
**Short:** Derive a deterministic notification ID from event, user and channel, claim it with Redis SETNX before the provider call, and back it with a conditional database write.
A: Compute a deterministic `notification_id = hash(event_id + user_id + channel)` so that redeliveries of the "same" logical event always produce the same key, then use Redis `SETNX` with a 24-hour TTL as an atomic "claim" — only the caller that successfully sets the key proceeds to call the provider; everyone else (redelivered copies after a rebalance, retried producer calls) sees the key already exists and skips the send. Back this with a DB-level conditional write (`IF NOT EXISTS` / `ConditionExpression`) on the same `notification_id` as a second line of defense in case a Redis failover loses a very recent key. War Story 1 (§9) shows what happens without this: triplicate "order shipped" emails during a routine consumer-group rebalance.

**Q: How do you implement quiet hours correctly across timezones, and what's the most common bug?**
**Short:** Store an IANA timezone name and compute local time at send time; the common bug is a stored UTC offset that goes stale when DST rules change.
A: Store each user's timezone as an **IANA timezone name** (e.g., `America/Sao_Paulo`), never as a raw UTC offset — then compute `LocalTime.now(ZoneId.of(timezone))` at send-time and compare against the user's `[quiet_start, quiet_end)` window (handling the midnight-wraparound case for windows like `22:00-08:00`). The most common bug is storing a frozen UTC offset captured at account-creation time: when DST rules change (or a country changes its DST policy, as Brazil has done multiple times), the stored offset goes stale and quiet-hours calculations become off by exactly the DST delta — War Story 4 (§9) describes this causing 6am marketing notifications across an entire region. The IANA name is the stable property; the offset is always a derived, point-in-time value.

**Q: A major push provider (FCM or APNs) goes down. What happens to your system, and how do you respond?**
**Short:** The provider's circuit breaker opens and messages wait durably in Kafka, because no other provider can deliver that platform's push; they drain when the breaker closes.
A: The circuit breaker for that provider (per §4.4, sharing the state machine defined in `resilience_patterns`) trips to open after the error-rate threshold is crossed, and the worker pool stops sending requests to the dead provider — preventing the thread/connection pool from being consumed by calls that will only time out. Unlike email (SES -> SendGrid failover) or SMS (Twilio -> SNS failover), there is typically **no clean failover for a specific platform's push provider** — if FCM is down, you cannot deliver Android push notifications through APNs. The mitigation is queueing: messages accumulate in `push.transactional`/`push.marketing` (Kafka retains them durably), the breaker periodically half-opens to test recovery, and once FCM recovers, the backlog drains — with the broadcast fan-out math (§4.5) and backpressure-aware pacing ensuring the backlog drain itself doesn't create a secondary throttling event.

**Q: Why push (Kafka -> worker) instead of a poll-based delivery model?**
**Short:** Polling adds the poll interval to every notification's latency and wastes work when idle, while Kafka consumers get each message as soon as it arrives.
A: A poll-based model — workers periodically querying a "pending notifications" table — adds the polling interval directly to delivery latency for every single notification (even a 1-second poll interval means every transactional notification incurs up to 1s of pure waiting before processing even starts), and wastes resources continuously polling during quiet periods. A push model (Kafka delivering to consumer groups) has near-zero added latency from the queue itself — workers are notified the instant a message is available — which is essential for the <5s p99 transactional SLA (§1). The trade-off is that push requires more careful consumer-group capacity planning (§10), since an under-provisioned consumer group accumulates lag rather than "naturally" self-throttling the way a slow poller would.

**Q: How do you prioritize transactional notifications over marketing/broadcast traffic?**
**Short:** Put transactional and marketing traffic on separate Kafka topics with separate consumer groups, so a marketing backlog can never delay a transactional message.
A: Physical separation at the Kafka topic level — `<channel>.transactional` and `<channel>.marketing` are different topics with different partition counts, different retention settings, and crucially **different consumer groups that scale independently** (§4.3). This isn't just a priority field on a shared queue (which would still let a transactional message get stuck behind millions of marketing messages on the same partition, since Kafka guarantees in-partition ordering) — it's complete infrastructure isolation, so a 100M-user marketing campaign growing `push.marketing` lag to hours has zero effect on `push.transactional`'s <5s p99.

**Q: How would you scale a notification to 100M users without tripping FCM's or Twilio's rate limits?**
**Short:** Throttle the fan-out producer with a token bucket at the system's sustainable rate and slow it further when consumer lag grows, so 100M sends take about 11.5 minutes.
A: Throttle at the producer (fan-out) side using the same token-bucket rate limiter that guards individual provider calls (§4.4), capped at the system's overall sustainable peak rate (145,000 msgs/sec in this design) — and additionally make the fan-out producer backpressure-aware, watching the target consumer group's lag and slowing down if a backlog starts building (§4.5). For FCM specifically, note what batching does and does not buy you today: `sendEachForMulticast` accepts 500 messages per call, but since the `/batch` endpoint's 2024 retirement each message is still its own HTTP/2 request, so the win is per-message error handling and connection reuse, not a 500x cut in request rate — size the connection pool for the full message rate. The math: 100,000,000 users / 145,000 msgs/sec ≈ 11.5 minutes to fully drain — comfortably "well under an hour" per the NFR (§1), without exceeding any provider's sustainable rate. War Story 2 (§9) shows the failure mode when this throttling is absent: ~32% of a 50M-user campaign was silently dropped by FCM with no top-level error.

**Q: What's the trade-off between at-least-once delivery with idempotent consumers vs. Kafka's exactly-once semantics (EOS)?**
**Short:** Kafka EOS cannot make the external provider call idempotent, so you need application-level idempotency anyway, and at-least-once plus that check gives the same result for less cost.
A: EOS adds real overhead (transactional producers have higher per-write latency, transaction coordinators are an additional failure mode) and only guarantees exactly-once *within Kafka itself* — it does not, and cannot, make the external side effect (calling FCM/Twilio/SES) idempotent, since those are systems Kafka has no visibility into. Since application-level idempotency (§4.1) is therefore mandatory regardless of whether you use EOS, the marginal value of also paying EOS's overhead is small — at-least-once + a Redis `SETNX`-based idempotency check achieves the same user-visible guarantee (no duplicate sends) at lower cost and complexity.

**Q: How do you implement scheduled or delayed sends (e.g., "send 24 hours after signup" or "send at 9am user-local-time")?**
**Short:** Keep due items in a Redis sorted set by send time, or in tiered delay topics, and compute a user-local send time once at enqueue from the IANA timezone.
A: Two common mechanisms: (1) a Redis sorted set keyed by send-timestamp (`ZADD scheduled_notifications <unix_ts> <notification_payload>`), with a background poller that periodically `ZRANGEBYSCORE`s for due items and re-injects them into the priority router; or (2) a "delayed Kafka topic" pattern, where a message is written with a target-send-time header and a consumer either holds it (if the delay is short) or re-publishes it to a series of topics with increasing TTLs (tiered delay queues) until it's due. For "9am user-local-time," the scheduled timestamp is computed once at enqueue time using the user's IANA timezone (§4.2) — converting "9am tomorrow in `Asia/Kolkata`" to a UTC instant — so the Scheduler itself only ever deals in absolute UTC timestamps.

**Q: How do you track delivery status when providers report it asynchronously, sometimes minutes later?**
**Short:** A webhook receiver checks each provider callback, maps it to the notification ID and publishes a status event to Kafka, and a consumer then updates the Status DB.
A: A stateless webhook receiver endpoint accepts provider callbacks (Twilio status callbacks, SES/SNS delivery/bounce/complaint notifications), validates the provider's signature, looks up the internal `notification_id` via a `provider_message_id -> notification_id` index, and publishes a status-change event to a Kafka topic (§4.6). APNs sends no callbacks, so the push worker writes its synchronous per-request HTTP/2 status to the same topic. A consumer updates the Status DB (Cassandra/DynamoDB, partitioned by `notification_id`) with the new status and timestamp. This decouples "the provider told us something" from "our system of record reflects it," so a slow or bursty webhook stream (e.g., a campaign's worth of delivery receipts arriving over several minutes) doesn't block anything on the send path.

**Q: A user opts out of marketing notifications while a 100M-user campaign is mid-flight. What happens to messages already in the pipeline for that user?**
**Short:** Messages not yet past the preference check are dropped, but messages already queued after it are still sent; the opt-out applies to future sends.
A: The Preference Service check (§4.2) happens once, early in the pipeline, before the message is placed on a channel-specific Kafka topic — so if the opt-out is recorded *before* that user's message reaches the Preference Service step, it's correctly suppressed. However, if the user's message has *already passed* the Preference check and is sitting in `push.marketing` waiting for a worker, the in-flight message will still be sent — the system does not retroactively scan queues for opted-out users (that would require an expensive scan of potentially millions of in-flight messages for a single user's opt-out). This is an accepted trade-off: the opt-out takes effect for all *future* notifications immediately (preference cache invalidation, §4.2), but a small window of "in-flight at the moment of opt-out" messages may still be delivered — generally acceptable for marketing content, and explicitly *not* acceptable to leave ambiguous for transactional/security categories (which bypass opt-out entirely, §4.2, so this scenario doesn't arise for them).

**Q: How do SLAs differ between transactional and marketing notifications, and how does that show up in the architecture?**
**Short:** Transactional traffic has a latency SLA of under 5 seconds p99 and marketing has a throughput SLA, so each gets its own topics and differently sized consumer groups.
A: Transactional notifications (OTP, order updates, security alerts) have a **latency SLA** (<5s p99, §1) because they're time-sensitive and directly tied to a user action the user is actively waiting on. Marketing/broadcast notifications have a **throughput SLA** (100M users in well under an hour, §1) but no meaningful per-message latency requirement — nobody notices if their promotional notification arrives 10 minutes after a campaign "starts." This difference drives the entire topic/consumer-group separation in §4.3: transactional consumer groups are over-provisioned relative to their average load specifically to protect the latency SLA (never queue), while marketing consumer groups are sized for sustained throughput and are allowed to build temporary backlogs measured in minutes-to-hours without violating any SLA.

**Q: How would you test a system like this — what's hard to test, and how do you approach it?**
**Short:** Use unit tests for dedup, quiet hours and the rate limiter, integration tests against provider sandboxes, and load or chaos tests that replay the section 9 failures.
A: Three layers: (1) **Unit/component tests** for the dedup logic, preference filter (especially DST/timezone edge cases — War Story 4 is exactly the kind of bug a property-based test sweeping across DST transition dates would catch), and rate limiter (verify token refill math under simulated clock advancement). (2) **Integration tests against provider sandboxes** — FCM, Twilio, and SES all offer test/sandbox modes that accept requests without actually delivering to devices/phones/inboxes, letting you verify the full pipeline (API -> Kafka -> worker -> provider call -> webhook -> Status DB) end-to-end. (3) **Load/chaos testing for the failure modes in §9** — specifically, inject a Kafka consumer-group rebalance mid-load-test and verify zero duplicate sends (catches War Story 1 regressions), and run a broadcast-scale load test against a provider sandbox with artificially low rate limits to verify the token-bucket + backpressure logic correctly throttles rather than silently dropping (catches War Story 2 regressions). The hardest part to test realistically is provider-side partial failures (a batch response where some items succeed and others fail) — this requires either a sophisticated sandbox/mock that can simulate partial-batch failures, or recorded real provider responses replayed in tests.

**Q: Walk through what happens, end-to-end, for a single "order shipped" transactional notification.**
**Short:** The API accepts the event, preferences and dedup run, the router puts it on transactional topics, workers send through FCM and SES, and receipts later mark it delivered.
A: (1) Order Service publishes an `OrderShippedEvent` with a stable `event_id` (e.g., `order_48213_shipped`) to the Notification API, which validates and returns `202 Accepted` after durably writing to an intake topic. (2) The Preference Service checks whether this user has opted into "order updates" on push and email, and whether it's currently within their quiet hours (it's a non-critical transactional category, so quiet hours can defer or downgrade it, §4.2). (3) Assuming it passes, the Idempotency check computes `hash(event_id + user_id + "push")` and `hash(event_id + user_id + "email")` and claims both via Redis `SETNX` (§4.1). (4) The Priority Router places both messages on the `*.transactional` partitions of `push` and `email` topics respectively (§4.3). (5) The Template Service renders the localized "Your order has shipped! Track it here: ..." text for both channels. (6) Each channel worker checks its token-bucket limiter and circuit breaker (§4.4) before calling FCM (push) and SES (email). (7) Both calls return provider message IDs; the Status DB records `sent`. (8) Minutes later, the app's client-side "notification received" telemetry (FCM sends no delivery callback) and SES's delivery notification via SNS update the Status DB to `delivered`. Total time from step 1 to step 7: well under the 5-second p99 target.

---

### Numbers to Remember

- 500M DAU x 5 notifications/user/day = 2.5B/day ≈ 29K/sec average, **145K/sec peak** (5x).
- Channel mix: ~70% push, ~20% in-app, ~8% email, ~2% SMS.
- Twilio per-number MPS: 10DLC long code 1 -> 180 (Trust Score dependent), toll-free 3, short code 100 — ~6 short codes for 580 SMS/sec sustained.
- FCM: `sendEachForMulticast` takes 500 messages/call but sends 1 HTTP request each (the `/batch` endpoint retired in 2024) -> 100M-user broadcast at 145K msgs/sec ≈ **11.5 minutes**.
- Dedup cache: 2.5B keys x ~140 bytes x 24h TTL ≈ **~350 GB** -> sharded Redis Cluster (16 shards, ~22 GB each).
- Notification log: 2.5B/day x 500 bytes x 30-day retention ≈ 37.5 TB (x3 replication ≈ 112.5 TB).
- Kafka partitions: 145K/sec / ~10K msgs/sec/partition ≈ 15 minimum -> **24 provisioned** for headroom.
- Transactional SLA: <5s p99 end-to-end. Broadcast SLA: 100M users in well under an hour.

### Cost Estimate (rough order of magnitude)

- **Provider fees dominate**: at Twilio's US list price of **$0.0083 per outbound message segment** (long code and short code price identically; carrier surcharges are additional) and 50M SMS/day (2% of 2.5B), SMS alone is **~$415K/day, ~$150M/year** before carrier fees -> this is why SMS is reserved for high-priority/transactional only, with push as the default channel.
- **Push (FCM/APNs) is effectively free** at this volume, so the infrastructure cost is dominated by Kafka, Redis, and the worker fleet -> low-to-mid six figures per year, an order of magnitude below the SMS provider bill.
- **Takeaway for interviews**: channel selection is a cost decision as much as a UX one — defaulting marketing/broadcast traffic to push and reserving SMS/email for transactional or opt-in cases is the single biggest lever on the provider bill.

---

## Cross-References

- **Per-channel Kafka topic isolation and consumer-group scaling (§4.3)** -> [`../message_queues/message_queues.md`](../message_queues/message_queues.md)
- **Token-bucket rate limiting and provider-quota enforcement (§4.4)** -> [`../rate_limiting/rate_limiting.md`](../rate_limiting/rate_limiting.md)
- **Circuit breaker state machine, retries with backoff, load shedding (§4.4, §8, §10)** -> [`../resilience_patterns/resilience_patterns.md`](../resilience_patterns/resilience_patterns.md)
- **RED-method monitoring, SLI/SLO framing, and the alert-fatigue war story referenced in §9** -> [`../observability/observability.md`](../observability/observability.md)
- **Async messaging patterns (pub/sub, DLQ, outbox) underlying the producer/consumer pipeline** -> [`../../backend/messaging_patterns/messaging_patterns.md`](../../backend/messaging_patterns/messaging_patterns.md)
- **Kafka internals (partitions, consumer groups, offset management, rebalancing)** -> [`../../backend/kafka_deep_dive/kafka_deep_dive.md`](../../backend/kafka_deep_dive/kafka_deep_dive.md)
- **The email channel in depth: SPF/DKIM/DMARC, bulk-sender rules, bounce and complaint suppression, provider failover, preference center** -> [`../../backend/email_and_notification_delivery/email_and_notification_delivery.md`](../../backend/email_and_notification_delivery/email_and_notification_delivery.md)
- **Outbid and won notifications** -> [`./design_online_auction.md`](./design_online_auction.md)
- **Match and like notifications** -> [`./design_tinder.md`](./design_tinder.md)
