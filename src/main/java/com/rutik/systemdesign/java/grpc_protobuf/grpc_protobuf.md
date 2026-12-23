# gRPC and Protocol Buffers in Java

> How gRPC actually works on the wire and in the generated Java stubs: the protobuf
> binary format and its schema-evolution rules, the four RPC modes, interceptors,
> deadlines/cancellation, the `Status` error model, and the HTTP/2 transport that
> makes streaming possible. Pure Java/`io.grpc` — the Spring-applied view lives in
> the section cross-links.

---

## 1. Concept Overview

gRPC is a contract-first RPC framework: you declare services and messages in a
`.proto` file, a code generator produces typed client stubs and server base classes,
and calls travel as **Protocol Buffers** (a compact binary serialization) over
**HTTP/2**. Two technologies are doing the work and it pays to keep them separate:

- **Protocol Buffers** — the *serialization format and IDL*. It defines how a
  message is described (`.proto`) and how it is encoded into bytes (tag-length-value
  with varints). Protobuf is usable entirely without gRPC — it is, in fact, one of
  the concrete "cross-platform structured-data representations" [Effective Java
  Item 85: "Prefer alternatives to Java serialization"] tells you to reach for
  instead of `java.io.Serializable`.
- **gRPC** — the *RPC layer*. It defines how a method call maps onto HTTP/2 streams,
  how metadata (headers) travel, how errors are reported (`Status`), and how
  streaming, deadlines, and cancellation behave.

The combination matters for senior interviews because it is the default for
internal service-to-service traffic at scale (Google, Netflix, most cloud-native
shops): it is faster and smaller than JSON/REST, strongly typed across language
boundaries, and supports bidirectional streaming that REST cannot express cleanly.
The tradeoffs — binary opacity, browser-unfriendliness, HTTP/2 requirement — are
the other half of the discussion.

---

## 2. Intuition

**One-line analogy.** REST/JSON is mailing a handwritten letter (verbose,
human-readable, anyone can open it). gRPC/protobuf is sending a pre-printed form
where each field has a numbered box — tiny, unambiguous, but you need the form
template (the `.proto`) to read it.

**Mental model.** The field *number*, not the field *name*, is the identity of a
field on the wire. The name exists only in your `.proto` and generated code; the
bytes carry `1`, `2`, `3`. This single fact explains almost every schema-evolution
rule: you can rename freely, but you can never reuse a number.

**Why it matters.** Most gRPC production incidents are schema-evolution mistakes
(reused field numbers, changed types, removed required fields) or deadline/cancel
omissions (a client gives up but the server keeps grinding). Understanding the wire
format and the deadline propagation model prevents both classes.

**Key insight.** A gRPC stream *is* an HTTP/2 stream. Everything gRPC offers —
multiplexing many calls on one TCP connection, client/server/bidi streaming, flow
control, cancellation — is HTTP/2's stream machinery exposed through a typed API.

---

## 3. Core Principles

1. **Contract first.** The `.proto` is the source of truth; clients and servers in
   any language generate from it. Compatibility is a property of the contract, not
   of any one implementation.

2. **Field numbers are forever.** Encoding keys on numbers makes the format compact
   and evolvable — but only if numbers are treated as immutable identities. Renaming
   is free; renumbering or reusing is corruption.

3. **Everything is optional on the wire.** An unset field is simply absent and
   decodes to its default (0, "", false). Whether the generated code can also tell
   "absent" from "set to the default" is a per-field feature, `field_presence`, in
   Protobuf Editions (`EXPLICIT` by default since Edition 2023; proto3 plain scalars
   behave as `IMPLICIT`). Robustness to missing fields is built in, which is what
   makes forward/backward compatibility possible.

4. **One call = one HTTP/2 stream.** Unary and streaming differ only in how many
   messages flow on that stream and in which direction(s). Many streams multiplex
   over one connection.

5. **Deadlines, not timeouts; and they propagate.** A deadline is an absolute point
   in time sent with the call and carried downstream, so the whole call tree shares
   one budget. Cancellation flows from client to server automatically.

6. **Errors are a `Status` code + message + optional details**, not exceptions on
   the wire. The 17-code `Status` enum is the universal vocabulary — a typed enum
   rather than raw integers, following [Effective Java Item 34: "Use enums instead
   of int constants"].

---

## 4. Types / Architectures / Strategies

### The four RPC modes

| Mode | Client sends | Server sends | Java stub signature shape | Example use |
|------|-------------|--------------|---------------------------|-------------|
| **Unary** | 1 | 1 | `Reply rpc(Request)` (blocking) | Fetch a user |
| **Server streaming** | 1 | many | `Iterator<Reply> rpc(Request)` | Stream search results / a feed |
| **Client streaming** | many | 1 | `StreamObserver<Request> rpc(StreamObserver<Reply>)` | Upload chunks, aggregate |
| **Bidirectional streaming** | many | many | `StreamObserver<Request> rpc(StreamObserver<Reply>)` | Chat, live telemetry |

### Generated Java stub flavors

- **Blocking stub** — synchronous; unary returns the value, server-streaming returns
  a blocking `Iterator`. Cannot do client/bidi streaming.
- **Async stub** — callback-based via `StreamObserver`; required for client/bidi
  streaming.
- **Future stub** — unary only; returns a `ListenableFuture` (Guava).

### Protobuf wire types (how the tag's low 3 bits pick a decoder)

| Wire type | Number | Used by |
|-----------|--------|---------|
| VARINT | 0 | int32/64, uint, bool, enum, sint (zigzag) |
| I64 | 1 | fixed64, sfixed64, double |
| LEN | 2 | string, bytes, embedded messages, packed repeated |
| I32 | 5 | fixed32, sfixed32, float |

### Protobuf Editions: the syntax line becomes a set of feature flags

`syntax = "proto2"` and `syntax = "proto3"` bundled many behaviors into one switch.
Editions replace that switch with `edition = "2023"` (first released in protobuf
v27.0, 2024-05-23) or `edition = "2024"` (protobuf v32.0, 2025-08-14), plus named
**features** that a file, message, or field can override. An edition is only a new
set of feature defaults, so the wire format does not change: a proto3 file migrated
to an edition encodes the same bytes once its features match the old behavior.

| Feature | proto2 behavior | proto3 behavior | Edition 2023/2024 default |
|---------|-----------------|-----------------|---------------------------|
| `field_presence` | `EXPLICIT` (`required` = `LEGACY_REQUIRED`) | `IMPLICIT` for plain scalars | `EXPLICIT` |
| `repeated_field_encoding` | `EXPANDED` | `PACKED` | `PACKED` |
| `enum_type` | `CLOSED` | `OPEN` | `OPEN` |
| `utf8_validation` | `NONE` | `VERIFY` | `VERIFY` |

Edition 2024 also changes Java codegen: the `java_multiple_files` option is removed
in favor of the `nest_in_file_class` Java feature, which generates each top-level
message in its own file by default. The `optional` and `required` labels do not exist
in editions; presence is set with `[features.field_presence = ...]`.

---

## 5. Architecture Diagrams

### Protobuf field encoding: the field number drives the wire format

```
.proto:                 message User { string name = 1; int32 age = 2; }
on the wire (name="Al", age=30):

  byte:   0x0A   0x02   'A'  'l'    0x10   0x1E
          ^^^^   ^^^^   ^^^^^^^^    ^^^^   ^^^^
  tag = (field<<3)|wiretype        tag = (2<<3)|0   value (varint 30)
  (1<<3)|2 = 0x0A  len=2  "Al"     = 0x10

The NAME "name"/"age" never appears. Field number 1 and 2 are the identity.
=> rename name->fullName: wire-compatible. reuse number 1 for a new field: CORRUPTION.
```

**What it means.** "Every protobuf field is one small integer that packs the field number
and the decoder choice into a single byte, followed by the value — which is why the format
is both self-describing enough to skip unknown fields and small enough to beat JSON."

<!-- clip old-reader-steps-over-the-new-field -->

That packing is the reason field numbers 1-15 are worth guarding for hot fields: they are
the only ones whose tag still fits in a single byte.

| Symbol | What it is |
|--------|------------|
| field number | The field's permanent identity, the only name the wire carries |
| wire type | 3-bit code (0, 1, 2, 5 from the Section 4 table) telling the decoder how to read the next bytes |
| `(field << 3) \| wiretype` | The tag byte — shift the number up 3 bits, drop the wire type into the vacated low 3 bits |
| varint | Value encoding: 7 payload bits per byte, top bit = "another byte follows" |

**Walk one example.** The exact `User { name = "Al", age = 30 }` bytes shown above:

```
  field 1, string "Al"   (wire type 2 = LEN)
    tag   = (1 << 3) | 2 = 8 + 2 = 10 = 0x0A
    len   = 2                          = 0x02
    data  = 'A' 'l'                    = 0x41 0x6C
    bytes spent = 1 + 1 + 2 = 4

  field 2, int32 30      (wire type 0 = VARINT)
    tag   = (2 << 3) | 0 = 16 + 0 = 16 = 0x10
    value = 30 < 128, so one varint byte = 0x1E
    bytes spent = 1 + 1 = 2

  protobuf total = 4 + 2                = 6 bytes
  JSON  total    = {"name":"Al","age":30} = 22 bytes
  saving         = 1 - 6/22             = 72.7%

  why field numbers 1-15 are special:
    field 15 -> tag = (15 << 3) | 0 = 120  -> fits in one byte (max varint byte = 127)
    field 16 -> tag = (16 << 3) | 0 = 128  -> needs TWO bytes
```

**Why the varint exists.** A fixed 4-byte int32 would spend 4 bytes on the value 30. The
varint spends 1 byte for anything under 128, 2 bytes up to 16,383, 3 up to 2,097,151, and
so on — so realistic small values (counts, ids, enums, booleans) cost the minimum. The cost
is that a genuinely large number can take 5 bytes instead of 4, which is exactly why
`fixed32`/`fixed64` exist for fields you know are always large, and why `sint32` (zigzag)
exists for negatives — two's-complement `-1` sign-extends to 64 one-bits, which at 7 payload
bits per varint byte is `ceil(64 / 7) = 10` bytes, the maximum length, every single time.

### One HTTP/2 connection multiplexes many gRPC streams

```mermaid
sequenceDiagram
    participant Client
    participant Server
    Note over Client,Server: single TCP + TLS connection (HTTP/2) carries all streams below
    par Stream 1 - GetUser (unary)
        Client->>Server: request
        Server-->>Client: response
    and Stream 3 - Search (server streaming)
        Client->>Server: request
        Server-->>Client: response
        Server-->>Client: response
        Server-->>Client: response
    and Stream 5 - Chat (bidirectional)
        Client->>Server: message
        Server-->>Client: message
        Client->>Server: message
        Server-->>Client: message
    end
    Note over Client,Server: no head-of-line blocking between streams, each has its own flow-control window
```
Three independent gRPC calls — unary, server-streaming, bidirectional — multiplex
over one HTTP/2 connection as separate streams with independent flow control.

REST/HTTP/1.1 would need one connection per concurrent call (or pipelining with
head-of-line blocking). HTTP/2 multiplexing is why gRPC streaming is cheap.

### Deadline propagation shares one budget across the call tree

```mermaid
sequenceDiagram
    participant Client
    participant A as Service A
    participant B as Service B
    Client->>A: call, deadline = now + 300ms
    Note right of Client: 300ms budget travels in the grpc-timeout header
    A->>A: spends 50ms
    A->>B: call, remaining deadline = 250ms
    Note over A,B: B spends 250ms, deadline hit
    B-->>A: DEADLINE_EXCEEDED
    A-->>Client: DEADLINE_EXCEEDED
    Note over A,B: cancellation propagates back up automatically, B stops work and A stops waiting
```
A single absolute deadline set by the client travels downstream and shrinks at each
hop; once it is exceeded, cancellation propagates back up the call tree so no
service keeps working for a caller that has already given up.

**Stated plainly.** "A deadline is one fixed pot of milliseconds that the whole call tree
spends out of, and every hop hands the next hop only what is left — so the budget shrinks
monotonically instead of resetting."

The contrast with per-hop timeouts is the point. Give each of three hops its own 300 ms
timeout and the worst case is 900 ms of work for a client who gave up at 300 ms.

| Symbol | What it is |
|--------|------------|
| deadline | An absolute instant (`now + budget`), computed once by the client, never re-derived downstream |
| `grpc-timeout` header | What actually travels: the *remaining* duration, recomputed at each hop from the shared deadline |
| `t_hop` | Time a service spends before calling the next one — pure subtraction from the remaining budget |
| remaining | `budget - sum(t_hop so far)`. When it reaches 0, every waiting hop gets `DEADLINE_EXCEEDED` |

**Walk one example.** The 300 ms client budget from the diagram, extended one hop further:

```
  client sets     budget    = 300 ms   -> deadline = T0 + 300ms
  hop A           t_hop     =  50 ms
                  remaining = 300 - 50 = 250 ms   <- what A sends to B
  hop B           t_hop     = 250 ms
                  remaining = 250 - 250 =  0 ms   -> DEADLINE_EXCEEDED at B
                  B stops, A stops waiting, client is told at T0 + 300ms

  total work done by the tree = 300 ms   (never more than the budget)

  contrast: per-hop 300ms timeouts, no propagation
    A waits up to 300ms, B waits up to 300ms, C waits up to 300ms
    worst-case work = 3 x 300 = 900 ms
    client gave up at 300 ms  -> 600 ms of pure waste per failed call
```

At the catalog service's 200 ms `GetProduct` budget in Section 14, that waste multiplies by
the request rate: every millisecond a downstream keeps grinding past the client's deadline
is a thread, a DB connection, and a pool slot held for a result nobody will read.

### Streaming flow control: where `isReady()` reads its answer

```mermaid
flowchart LR
    prod(["Service loop<br/>calls onNext"]) --> gate{"isReady()?"}
    gate -->|true| buf("Call send buffer<br/>onReady threshold 32 KiB")
    gate -->|false| park("Return, wait for<br/>setOnReadyHandler")
    buf --> win("HTTP/2 stream window<br/>Netty default 1 MiB")
    win --> net("Socket")
    net --> cli("Client reads and<br/>sends WINDOW_UPDATE")
    cli -.->|"window reopens"| win
    win -.->|"buffer drains"| park
    park -.->|"onReady fires"| prod
    classDef io fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef base fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef train fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef lossN fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    class prod,cli io
    class gate base
    class buf,win,net req
    class park req
```
`onNext` never blocks. It appends to the call's send buffer, and `isReady()` turns
false once more than 32 KiB (`DEFAULT_ONREADY_THRESHOLD` in grpc-java) is queued
because the client has not opened the HTTP/2 window. A loop that ignores the gate
keeps appending to heap until the JVM runs out of memory.

---

## 6. How It Works — Detailed Mechanics

### 6.1 The contract

```protobuf
syntax = "proto3";
package shop;
option java_package = "com.rutik.shop.grpc";
option java_multiple_files = true;

message GetUserRequest  { int64 id = 1; }
message User            { int64 id = 1; string name = 2; int32 age = 3; }
message SearchRequest   { string query = 1; }

service UserService {
  rpc GetUser   (GetUserRequest) returns (User);                 // unary
  rpc Search    (SearchRequest)  returns (stream User);          // server streaming
  rpc BulkAdd   (stream User)    returns (GetUserRequest);       // client streaming
  rpc Chat      (stream User)    returns (stream User);          // bidirectional
}
```

The `protoc` plugin (`protoc-gen-grpc-java`) generates `UserServiceGrpc` with the
base class and the three stub flavors, plus message classes with builders.

### 6.2 Server: implementing unary and server-streaming

`StreamObserver` is the universal callback: `onNext` emits a message, `onCompleted`
ends the stream, `onError` ends it with a `Status`.

```java
public class UserServiceImpl extends UserServiceGrpc.UserServiceImplBase {

    @Override
    public void getUser(GetUserRequest req, StreamObserver<User> obs) {
        User user = repository.find(req.getId());
        if (user == null) {
            // gRPC errors are a Status, not a thrown exception on the wire
            obs.onError(Status.NOT_FOUND
                .withDescription("no user " + req.getId())
                .asRuntimeException());
            return;
        }
        obs.onNext(user);     // exactly one message for unary
        obs.onCompleted();    // closes the stream
    }

    @Override
    public void search(SearchRequest req, StreamObserver<User> obs) {
        for (User u : repository.search(req.getQuery())) {
            if (Context.current().isCancelled()) return;  // honor client cancel
            obs.onNext(u);                                 // many messages
        }
        obs.onCompleted();
    }
}
```

### 6.3 Client: blocking unary and async bidi

```java
ManagedChannel channel = ManagedChannelBuilder
        .forAddress("user-svc", 50051)
        .usePlaintext()                       // TLS in prod; plaintext for demo
        .build();

// blocking unary with a deadline
UserServiceGrpc.UserServiceBlockingStub blocking =
        UserServiceGrpc.newBlockingStub(channel)
            .withDeadlineAfter(300, TimeUnit.MILLISECONDS);   // per-call deadline
User u = blocking.getUser(GetUserRequest.newBuilder().setId(42).build());

// async bidirectional
UserServiceGrpc.UserServiceStub async = UserServiceGrpc.newStub(channel);
StreamObserver<User> toServer = async.chat(new StreamObserver<>() {
    @Override public void onNext(User reply)    { handle(reply); }
    @Override public void onError(Throwable t)  { log.warn("chat failed", t); }
    @Override public void onCompleted()         { log.info("chat done"); }
});
toServer.onNext(User.newBuilder().setName("hi").build());
toServer.onCompleted();
```

### 6.4 Interceptors (the gRPC equivalent of filters)

Interceptors wrap calls for cross-cutting concerns — auth, logging, tracing,
metrics. Server side:

```java
public class AuthInterceptor implements ServerInterceptor {
    static final Metadata.Key<String> TOKEN =
        Metadata.Key.of("authorization", Metadata.ASCII_STRING_MARSHALLER);

    @Override
    public <Req, Resp> ServerCall.Listener<Req> interceptCall(
            ServerCall<Req, Resp> call, Metadata headers,
            ServerCallHandler<Req, Resp> next) {
        String token = headers.get(TOKEN);
        if (!isValid(token)) {
            call.close(Status.UNAUTHENTICATED.withDescription("bad token"),
                       new Metadata());
            return new ServerCall.Listener<>() {};   // no-op listener
        }
        return next.startCall(call, headers);        // proceed
    }
}
```

Metadata (the `Metadata` object) is gRPC's headers/trailers — this is where trace
ids and auth tokens ride, analogous to HTTP headers.

### 6.5 Schema evolution rules (the part that bites in production)

| Change | Safe? | Why |
|--------|-------|-----|
| Add a new field with a new number | Yes | Old code ignores unknown fields; new code reads default if absent |
| Rename a field (same number) | Yes | Name is not on the wire |
| Remove a field | Yes if you `reserve` the number | Prevents future reuse |
| **Reuse a deleted field's number** | **No** | Old data decodes new field as garbage |
| Change a field's type (e.g. int32→string) | No (mostly) | Wire type differs → decode error/garbage |
| int32 ↔ int64 ↔ bool ↔ uint32 (all varint) | Sometimes | Same varint wire type, but value truncation risk |
| Change field number | No | It is a different field |

```protobuf
message User {
  reserved 4, 7;                 // numbers of deleted fields - never reuse
  reserved "legacy_email";       // and the old name
  int64 id = 1;
  string name = 2;
}
```

`reserved` is the guardrail: it makes the compiler reject any future attempt to
reuse a retired number or name. This whole table is the protobuf-specific instance
of [Effective Java Item 21: "Design interfaces for posterity"] — Bloch's warning
that a published interface is nearly impossible to change safely applies just as
hard to a published `.proto` contract, and `reserved` is the mechanism that makes
a *removal* — the change most likely to silently corrupt a caller — fail loudly
at compile time instead.

### 6.6 Moving a proto3 file to an edition

The same `User` message in Edition 2024. The wire format does not change; what
changes is which Java accessors `protoc` generates.

```protobuf
edition = "2024";
package shop;
option java_package = "com.rutik.shop.grpc";

message User {
  int64 id = 1;
  string name = 2;
  int32 age = 3;                                              // EXPLICIT: hasAge() exists
  int32 score = 4 [features.field_presence = IMPLICIT];       // proto3 behavior, no hasScore()
}
```

```java
User u = User.parseFrom(bytes);
if (u.hasAge()) {            // true only if age was on the wire, even when it is 0
    validateAge(u.getAge());
}
```

A mechanical proto3 migration keeps old behavior by adding
`option features.field_presence = IMPLICIT;` at file level, then removes it field by
field where presence matters. Flipping a field from `IMPLICIT` to `EXPLICIT` changes
one encoding detail: an explicitly set default value (`age = 0`) is now written to
the wire instead of skipped. Old readers still decode it correctly, so it is safe.

### 6.7 grpc-java production knobs

**Server streaming with flow control.** Cast the observer to
`ServerCallStreamObserver` and produce only while `isReady()` is true. gRPC calls
the on-ready handler once when the call starts and again each time the transport
drains, always on the call's serialized executor.

```java
@Override
public void search(SearchRequest req, StreamObserver<User> responseObserver) {
    var obs = (ServerCallStreamObserver<User>) responseObserver;
    Iterator<User> users = repository.search(req.getQuery()).iterator();
    var finished = new AtomicBoolean();
    obs.setOnCancelHandler(() -> finished.set(true));        // client gone: stop producing
    obs.setOnReadyHandler(() -> {
        while (obs.isReady() && users.hasNext() && !finished.get()) {
            obs.onNext(users.next());
        }
        if (!users.hasNext() && finished.compareAndSet(false, true)) {
            obs.onCompleted();
        }
    });
}
```

For inbound streams (client or bidi streaming), `disableAutoRequest()` plus
`request(n)` is the mirror image: the server pulls `n` messages at a time instead of
letting gRPC deliver them as fast as they arrive.

**Retries and hedging via service config.** In grpc-java the retry subsystem is on
by default (`disableRetry()` turns it off), but no method is retried until a service
config gives it a `retryPolicy`. Without one, only transparent retries happen (an RPC
that never reached the server application). The config is a JSON-shaped `Map` whose
numbers must be `Double`:

```java
Map<String, Object> retry = Map.of(
        "maxAttempts", 4.0,
        "initialBackoff", "0.1s",
        "maxBackoff", "1s",
        "backoffMultiplier", 2.0,
        "retryableStatusCodes", List.of("UNAVAILABLE"));
Map<String, Object> hedge = Map.of(
        "maxAttempts", 3.0,
        "hedgingDelay", "0.05s",                             // send attempt 2 after 50 ms
        "nonFatalStatusCodes", List.of("UNAVAILABLE"));
Map<String, Object> serviceConfig = Map.of(
        "methodConfig", List.of(
                Map.of("name", List.of(Map.of("service", "shop.UserService", "method", "GetUser")),
                       "hedgingPolicy", hedge),
                Map.of("name", List.of(Map.of("service", "shop.UserService", "method", "BulkAdd")),
                       "retryPolicy", retry)),
        "retryThrottling", Map.of("maxTokens", 10.0, "tokenRatio", 0.1));

ManagedChannel channel = NettyChannelBuilder.forAddress("user-svc", 50051)
        .defaultServiceConfig(serviceConfig)
        .keepAliveTime(5, TimeUnit.MINUTES)                  // off by default
        .keepAliveTimeout(20, TimeUnit.SECONDS)              // the default
        .build();
```

| Knob | grpc-java default | What it bounds |
|------|-------------------|----------------|
| `maxAttempts` (retry or hedge) | capped at 5 by `maxRetryAttempts` / `maxHedgedAttempts` | Copies of one call, original included |
| Retry buffer | 16 MiB per channel, 1 MiB per RPC | Sent bytes kept for replay; past the limit the call is committed and no longer retried |
| `retryThrottling` | none | Pauses retries and hedges for a server once tokens drop below `maxTokens / 2` |
| Client `keepAliveTime` | off; values under 10 s are raised to 10 s | Ping interval on an idle connection |
| Client `keepAliveTimeout` | 20 s | Wait for the ping ACK before closing |
| Server `permitKeepAliveTime` | 5 min | Fastest client ping rate the server accepts |

A method gets either a `retryPolicy` or a `hedgingPolicy`, never both. Retry waits for
a failure; hedging sends the next copy after `hedgingDelay` and cancels the losers
when one succeeds, so only idempotent methods qualify. The call's deadline covers
every attempt.

**Executor choice.** The executor runs service methods (server) and stub callbacks
(client). gRPC serializes callbacks per call, so message order holds with any choice.

| Executor | Behavior | Use when |
|----------|----------|----------|
| Default (shared cached pool) | Unbounded threads, one per concurrent busy call | Prototypes; no bound on thread count under load |
| `directExecutor()` | Runs on the Netty event-loop thread, no thread hop | Handlers that never block; one blocking call stalls every RPC on that event loop |
| Fixed pool | Bounded threads, calls queue | You need a hard concurrency cap |
| `Executors.newVirtualThreadPerTaskExecutor()` [Java 21] | One virtual thread per task | Blocking handlers (JDBC, downstream blocking stubs) at high concurrency |

```java
Server server = NettyServerBuilder.forPort(50051)
        .addService(new UserServiceImpl())
        .executor(Executors.newVirtualThreadPerTaskExecutor())
        .permitKeepAliveTime(1, TimeUnit.MINUTES)            // allow clients pinging every 1 min
        .build()
        .start();
```

---

## 7. Real-World Examples

- **Google** — gRPC is the public face of Stubby, the internal RPC system that
  carries essentially all of Google's service traffic; protobuf is the lingua franca
  for inter-service data.
- **Netflix** — moved much internal service-to-service communication to gRPC for the
  typed contracts and bidi streaming; ties into their service mesh.
- **Kubernetes / etcd** — the entire etcd API and many K8s components speak gRPC;
  `kubectl`'s watch is a server-streaming RPC.
- **CockroachDB / TiKV** — node-to-node communication is gRPC streaming.
- **gRPC-Web + Envoy** — because browsers cannot speak raw HTTP/2 trailers, Envoy
  translates gRPC-Web (over HTTP/1.1/2) to backend gRPC — the standard answer to
  "how do I call gRPC from a browser."

---

## 8. Tradeoffs

| Dimension | gRPC/protobuf | REST/JSON | gRPC wins when… |
|-----------|---------------|-----------|-----------------|
| Payload size | Compact binary | Verbose text | Bandwidth/CPU matter at scale |
| Schema | Strong, enforced, codegen | Loose (OpenAPI optional) | Cross-language type safety needed |
| Streaming | Native 4 modes incl. bidi | Awkward (SSE/chunked) | Real-time / long-lived streams |
| Browser support | Needs gRPC-Web + proxy | Native | Public/browser APIs |
| Human-debuggability | Opaque (need `.proto`) | curl-able | Internal traffic where tooling exists |
| Transport | Requires HTTP/2 | HTTP/1.1 fine | Modern infra |

| Stub type | Pros | Cons |
|-----------|------|------|
| Blocking | Simple, sequential code | Ties up a thread per call; no client/bidi streaming |
| Async (StreamObserver) | All 4 modes; non-blocking | Callback complexity |
| Future | Composable for unary | Unary only; Guava dependency |

---

## 9. When to Use / When NOT to Use

**Use gRPC when** you control both ends (internal microservices), want strong typed
contracts across languages, need streaming, or are bandwidth/latency sensitive.
It shines in a service mesh with mTLS and HTTP/2 already in play.

**Avoid gRPC when** the consumer is a browser or third party expecting REST (use
gRPC-Web or a REST gateway), when human-readable debuggability/curl-ability is a
hard requirement, when your infra/proxies do not support HTTP/2 end-to-end, or for
simple public CRUD APIs where REST's ubiquity wins.

**Use protobuf without gRPC** for compact storage, Kafka message payloads (with a
schema registry), or any place you want a compact, evolvable binary format
independent of the RPC layer.

---

## 10. Common Pitfalls

1. **Reusing a field number.** A team deleted `email = 4` and later added
   `phone = 4`. Old clients sent strings into a field new servers now read
   differently → silent data corruption. *Fix:* always `reserved 4;` on deletion.

2. **No deadlines.** Clients called without `withDeadlineAfter`, so when a downstream
   hung, server threads piled up waiting indefinitely until the pool exhausted and
   the service fell over. *Fix:* every call gets a deadline; deadlines propagate.

3. **Ignoring cancellation on the server.** A server-streaming RPC kept producing
   into a stream whose client had long disconnected, burning CPU and DB. *Fix:*
   check `Context.current().isCancelled()` in the produce loop.

4. **Channel per call.** Creating a new `ManagedChannel` for every request (instead
   of reusing one) destroyed the whole point of HTTP/2 multiplexing and exhausted
   sockets. *Fix:* one long-lived channel, shared and reused.

5. **Treating proto3 defaults as "set".** Code checked `if (user.getAge() != 0)` to
   mean "age provided," but a real age of 0 and an unset field are indistinguishable
   for proto3 scalars. *Fix:* use `optional` (proto3 field presence) or a wrapper
   when you must distinguish unset from default.

6. **Giant unary instead of streaming.** Returning a 200 MB list in one unary
   message blew past the default 4 MB max message size and OOM'd. *Fix:* server
   streaming pages results instead of one huge message.

7. **Forgetting blocking stubs can't stream client/bidi.** Reaching for the blocking
   stub then discovering it cannot do client-streaming. *Fix:* use the async stub for
   anything beyond unary + server-streaming.

8. **An old protobuf runtime on a new JDK.** A service upgraded the JDK and found
   `sun.misc.Unsafe` memory-access warnings in its logs, coming from
   `protobuf-java`. Since JDK 24 (JEP 498) the first call to one of those methods
   prints a warning, and JEP 471 plans to make them throw and then remove them.
   protobuf v36.0 (2026-08-20) dropped `Unsafe` from standard generated Java code;
   `protobuf-javalite` still uses it. *Fix:* move to protobuf v36+ and regenerate
   the stubs before the JDK upgrade, and keep `--sun-misc-unsafe-memory-access=warn`
   visible in staging so a Lite dependency shows up there, not in production.

9. **Ignoring `isReady()` in a streaming server.** An export RPC looped over a
   10 million row cursor calling `onNext` as fast as JDBC returned rows. A slow
   mobile client kept the HTTP/2 window shut, `onNext` kept buffering on heap
   because it never blocks, and the server died with `OutOfMemoryError` after a few
   GB. *Fix:* produce inside `setOnReadyHandler` while `isReady()` is true (6.7).

10. **Client keepalive faster than the server permits.** A team set
   `keepAliveTime(10, SECONDS)` to detect dead load-balancer connections. Servers
   permit one ping per 5 minutes by default, so each server sent `GOAWAY` with
   `too_many_pings` and every in-flight call on that connection failed with
   `UNAVAILABLE`. *Fix:* agree the interval with the server owner and set
   `permitKeepAliveTime` on the server to match; gRPC guidance is to stay at or
   above 1 minute.

**The idea behind it.** On pitfall 6: "the 4 MB limit is not a size cap on your data, it is
a cap on how much memory one call may hold at once — so the fix is to change how many
messages carry the data, not to raise the number."

Framing it as a memory bound rather than a payload bound is what makes the streaming answer
obvious. Raising the limit does not remove the memory; it just moves the failure to OOM.

| Symbol | What it is |
|--------|------------|
| max inbound message size | Default 4 MB per message, enforced per call on the receiving side |
| `payload / max_size` | How many times over the limit a single unary response is — the multiple you would have to raise the cap by |
| chunk size | Bytes per message when server-streaming; sets the real peak memory per call |
| `ceil(payload / chunk)` | Number of streamed messages — memory stays flat at one chunk regardless of total size |

**Walk one example.** Pitfall 6's 200 MB list, both ways:

```
  one unary message
    payload        = 200 MB
    default limit  =   4 MB
    over by        = 200 / 4 = 50x
    to "fix" by raising the cap you must hold 200 MB per concurrent call:
      10 concurrent callers = 10 x 200 MB = 2,000 MB = 1.95 GB of live heap
      -> this is the OOM described in the pitfall

  server streaming, 1 MB chunks
    messages       = ceil(200 MB / 1 MB) = 200 messages
    peak memory    = 1 MB per call, regardless of the 200 MB total
    10 concurrent callers = 10 x 1 MB = 10 MB
    -> 200x less peak memory, and the client can start processing message 1
       before message 200 exists
```

The limit is doing exactly its job here: it converted an unbounded-memory design into a
loud, early failure instead of an OOM under production load.

---

## 11. Technologies & Tools

| Concern | Tools |
|---------|-------|
| Codegen | `protoc`, `protoc-gen-grpc-java`, `protobuf-maven-plugin`, Gradle protobuf plugin |
| Runtime | `io.grpc:grpc-netty`/`grpc-netty-shaded`, `grpc-protobuf`, `grpc-stub` |
| Versions (2026-10) | grpc-java 1.85.0 (2026-10-14); protobuf v36.2 (2026-09-17). grpc-java 1.84.0+ generates code for `edition = "2026"` when built against protobuf v35+ |
| Browser | gRPC-Web, Envoy, Connect (buf) |
| Debugging | `grpcurl`, `grpcui`, BloomRPC, Kreya, server reflection |
| Schema mgmt | Buf (`buf lint`, `buf breaking`), Protobuf schema registry |
| Observability | grpc interceptors + OpenTelemetry, channelz |
| Health/LB | grpc health checking protocol, xDS / service mesh |

---

## 12. Interview Questions with Answers

**Q: What is the difference between gRPC and Protocol Buffers?**
**Short:** Protobuf is the serialization format and IDL; gRPC is the RPC framework built on top of it.

Protocol Buffers is the serialization format and interface definition language — it
defines how messages are described in `.proto` and encoded to compact binary;
it is usable on its own for storage or messaging. gRPC is the RPC framework layered
on top: it maps service methods to HTTP/2 streams and defines metadata, the `Status`
error model, streaming modes, deadlines, and cancellation. Protobuf is the "what's in
the message"; gRPC is the "how the call travels."

**Q: Why are protobuf field numbers so important, and what are the rules around them?**
**Short:** A protobuf field's number, not its name, is its wire identity, so numbers must never be reused.

The field number, not the name, is the field's identity on the wire — the encoded
bytes carry the number, never the name. So you can freely rename fields (wire-
compatible), but you must never reuse or change a number, because old data encoded
under that number would be misinterpreted. When you delete a field you should mark
its number `reserved` so the compiler prevents anyone from reusing it later. This one
rule underlies almost all of protobuf's schema-evolution guidance.

**Q: What are the four gRPC RPC modes?**
**Short:** gRPC's four RPC modes are unary, server streaming, client streaming, and bidirectional streaming.

Unary (one request, one response — like a normal function call); server streaming
(one request, a stream of responses — e.g. a search feed); client streaming (a
stream of requests, one response — e.g. chunked upload with an aggregate); and
bidirectional streaming (independent request and response streams over the same
connection — e.g. chat). All four are HTTP/2 streams differing only in how many
messages flow in each direction.

**Q: How does gRPC use HTTP/2, and why does that matter?**
**Short:** Each gRPC call is an HTTP/2 stream, letting many calls multiplex over one TCP connection without head-of-line blocking.

Each gRPC call is an HTTP/2 stream, and many streams multiplex over a single TCP
connection with independent flow-control windows and no head-of-line blocking
between them. This is what makes streaming and high concurrency cheap — you do not
need a connection per concurrent call as you effectively do with HTTP/1.1. It also
means gRPC requires end-to-end HTTP/2 support, which is why browsers (no raw HTTP/2
trailer access) need gRPC-Web via a proxy.

**Q: What is the difference between a deadline and a timeout, and why does it matter?**
**Short:** A deadline is an absolute time propagated through the whole call chain, unlike a per-call relative timeout.

A timeout is a per-call relative duration; a deadline is an absolute point in time
that gRPC sends with the request (in the `grpc-timeout` header) and propagates
downstream, so the entire call tree shares one budget. If service A spends 50ms of a
300ms deadline, B sees only 250ms remaining. This prevents the classic waste where a
client times out but downstream services keep working — the deadline cancels the
whole chain. Always set deadlines; never call without one in production.

**Q: How does cancellation work in gRPC?**
**Short:** gRPC propagates cancellation down the call tree as a Context cancellation that server code should observe and honor.

When a client cancels (explicitly, or by hitting its deadline, or by disconnecting),
gRPC propagates the cancellation down the call tree as a `Context` cancellation.
Server code should observe it — e.g. check `Context.current().isCancelled()` in a
streaming produce loop — and stop work, releasing resources. Without honoring
cancellation, a server keeps computing results nobody will read, wasting CPU,
threads, and DB connections.

**Q: How are errors represented in gRPC?**
**Short:** gRPC represents errors as a Status with a code from a fixed set of about 17 values plus an optional message.

As a `Status`: a numeric code from a fixed set of ~17 (e.g. `NOT_FOUND`,
`INVALID_ARGUMENT`, `UNAVAILABLE`, `DEADLINE_EXCEEDED`, `UNAUTHENTICATED`), an
optional message, and optional structured details. Servers signal errors by calling
`onError` with a `Status` (e.g. `Status.NOT_FOUND.asRuntimeException()`), not by
letting arbitrary exceptions escape. Clients receive a `StatusRuntimeException`. The
fixed code set gives a portable, language-neutral error vocabulary — unlike the open-
ended world of HTTP status + JSON bodies.

**Q: What are the differences between the blocking, async, and future stubs?**
**Short:** The blocking stub is synchronous, the async stub uses StreamObserver callbacks, and the future stub returns a ListenableFuture.

The blocking stub is synchronous: unary returns the value directly and server-
streaming returns a blocking `Iterator`, but it cannot do client or bidirectional
streaming. The async stub is callback-based via `StreamObserver` and supports all
four modes — it is required for client/bidi streaming. The future stub returns a
Guava `ListenableFuture` and supports unary only. Choose blocking for simple
sequential code, async whenever you stream from the client side.

**Q: How do you tell an unset protobuf field from one set to its default value?**
**Short:** Only with explicit presence: the Edition 2023/2024 default or proto3 optional, which generates hasX(); proto3 plain scalars cannot.

It depends on the field's presence. A proto3 plain scalar has implicit presence: an
unset `int32` and one set to 0 both decode to 0 because a default-valued scalar is
never written to the wire, and there is no `hasAge()`. Marking it `optional` in
proto3, or using a wrapper such as `google.protobuf.Int32Value`, gives explicit
presence and a hasser. In Edition 2023 and 2024 explicit presence is the default
(`features.field_presence = EXPLICIT`), so `hasAge()` exists unless the field opts
back into `IMPLICIT`. This is a common bug: checking `!= 0` or `!isEmpty()` to mean
"provided" silently mishandles legitimate default-valued inputs.

**Q: What are Protobuf Editions and how do they relate to proto2 and proto3?**
**Short:** Editions replace the proto2/proto3 syntax switch with an edition year plus per-file, per-message or per-field feature flags; the wire format is unchanged.

An edition (`edition = "2023"`, protobuf v27.0; `edition = "2024"`, protobuf v32.0)
is a named set of feature defaults, and any file, message, or field can override a
feature: `field_presence` (`EXPLICIT`, `IMPLICIT`, `LEGACY_REQUIRED`),
`repeated_field_encoding` (`PACKED`, `EXPANDED`), `enum_type` (`OPEN`, `CLOSED`),
`utf8_validation`. proto2 and proto3 become two particular feature settings, so one
file can mix proto3-style implicit fields with explicit ones. The `optional` and
`required` labels are gone; `required` survives only as `LEGACY_REQUIRED`. Edition
2024 also replaces the `java_multiple_files` option with the `nest_in_file_class`
Java feature. Migrate a proto3 file by setting the edition plus file-level
`option features.field_presence = IMPLICIT;`, then drop the override per field where
you want `hasX()`.

**Q: Why is reusing one `ManagedChannel` important?**
**Short:** Reusing one ManagedChannel preserves HTTP/2 connection multiplexing instead of paying a new handshake per call.

A channel owns the HTTP/2 connection(s) and their multiplexing; creating a new
channel per call throws away connection reuse, forces a fresh TCP+TLS handshake each
time, and can exhaust sockets — defeating the main performance benefit of HTTP/2.
Channels are designed to be long-lived, thread-safe, and shared across the
application; create one per target service and reuse it.

**Q: Why can a grpc-java server-streaming RPC run out of memory with a slow client?**
**Short:** onNext never blocks; it buffers on heap, so a server that ignores isReady() keeps queueing while a slow client holds the HTTP/2 window shut.

`StreamObserver.onNext` appends the message to the call's send buffer and returns.
When the client reads slowly, the HTTP/2 stream window (1 MiB by default in Netty
grpc-java) fills, the buffer grows past the 32 KiB on-ready threshold, and
`isReady()` turns false, but nothing stops the loop from calling `onNext` again.
Cast the observer to `ServerCallStreamObserver`, register `setOnReadyHandler`, and
emit only `while (obs.isReady())`; gRPC calls the handler again when the buffer
drains. For inbound streams, `disableAutoRequest()` plus `request(n)` gives the
same pull-based control.

**Q: Why does a client with a 10-second keepalive get GOAWAY too_many_pings?**
**Short:** gRPC servers accept at most one keepalive ping per 5 minutes by default, so faster pings get the connection closed with GOAWAY too_many_pings.

Server-side `permitKeepAliveTime` defaults to 5 minutes and `permitKeepAliveWithoutCalls`
to false. A client pinging more often is treated as abusive: the server sends `GOAWAY`
with debug data `too_many_pings` and closes the connection, failing in-flight calls with
`UNAVAILABLE`. Client keepalive is off by default in grpc-java, values under 10 seconds
are raised to 10, and the ack timeout is 20 seconds. Set the client interval with the
server owner, lower the server's `permitKeepAliveTime` to match, and stay at
or above 1 minute as gRPC's keepalive guide recommends.

**Q: What are gRPC interceptors and what do you use them for?**
**Short:** gRPC interceptors apply cross-cutting concerns like auth, logging, and tracing without touching service logic.

Interceptors wrap calls to apply cross-cutting concerns without touching service
logic — authentication, logging, metrics, tracing, retry. A `ServerInterceptor`
inspects incoming `Metadata` (gRPC's headers) and can short-circuit (e.g. close with
`UNAUTHENTICATED`) or proceed; a `ClientInterceptor` can attach metadata like trace
ids or auth tokens. They are the gRPC analogue of servlet filters / middleware.

**Q: What is Metadata in gRPC?**
**Short:** gRPC Metadata is the key-value header and trailer mechanism that travels alongside the message payload.

Metadata is the key-value header/trailer mechanism that travels alongside the
message payload — the place auth tokens, trace context (`traceparent`), and custom
routing hints ride, analogous to HTTP headers. Keys ending in `-bin` carry binary
values; others are ASCII. Interceptors are the usual place to read/write metadata.

**Q: How do you configure retries and hedging in grpc-java?**
**Short:** Through the service config: a per-method retryPolicy or hedgingPolicy plus optional retryThrottling, set with defaultServiceConfig or delivered by the resolver.

The retry subsystem is on by default in grpc-java, but no method retries until a
service config gives it a `retryPolicy` (`maxAttempts`, `initialBackoff`,
`maxBackoff`, `backoffMultiplier`, `retryableStatusCodes`) or a `hedgingPolicy`
(`maxAttempts`, `hedgingDelay`, `nonFatalStatusCodes`); a method takes one or the
other. Attempts are capped at 5, the deadline covers all attempts, and replay is
bounded by a 16 MiB per-channel and 1 MiB per-RPC buffer. `retryThrottling`
(`maxTokens`, `tokenRatio`) pauses retries when more than half the tokens are spent,
which stops a retry storm during an outage. Hedge only idempotent methods, because
the losing copies may already have run.

**Q: Which executor should a grpc-java server use?**
**Short:** Virtual threads or a bounded pool for blocking handlers; directExecutor only when handlers never block, since it runs on the Netty event loop.

The default is a shared cached thread pool, which grows one platform thread per busy
call with no upper bound. `directExecutor()` skips the thread hop and runs handlers on
the Netty event-loop thread: lowest latency for purely async code, but one blocking
call stalls every RPC on that event loop. On Java 21+,
`Executors.newVirtualThreadPerTaskExecutor()` lets blocking handlers (JDBC, blocking
stubs to downstreams) scale to thousands of concurrent calls cheaply; a fixed pool is
the choice when you want a hard concurrency cap. gRPC serializes callbacks per call,
so per-call ordering holds with any executor.

**Q: How would you safely evolve a protobuf schema?**
**Short:** Safe protobuf evolution means only adding new field numbers and reserving retired ones, never reusing them.

Only add new fields with brand-new numbers; never reuse, renumber, or change the type
of existing fields. When removing a field, `reserved` its number (and optionally its
name) so it can never be reused. Avoid changing wire types (int32→string breaks);
varint-to-varint changes (int32↔int64↔bool) are technically wire-compatible but risk
value truncation. Tools like `buf breaking` mechanically enforce these rules in CI.

**Q: Why can't a browser call a gRPC service directly, and what's the fix?**
**Short:** Browsers can't call gRPC directly because fetch/XHR can't access raw HTTP/2 frames, so gRPC-Web via a proxy is used.

Browsers cannot access raw HTTP/2 frames and trailers (where gRPC carries its status)
through the fetch/XHR APIs, so they cannot speak native gRPC. The fix is gRPC-Web: a
browser-compatible variant that a proxy (Envoy, or the Connect/buf stack) translates
to/from backend gRPC. Alternatively, expose a REST/JSON gateway (e.g. grpc-gateway)
in front of the gRPC services for public consumption.

**Q: What is the default max message size and why does it matter?**
**Short:** gRPC defaults to a 4 MB max inbound message size, and large results should be streamed instead of raised.

gRPC defaults to a 4 MB max inbound message size to bound memory per call. Trying to
return a very large result in a single unary message exceeds it and fails (or OOMs if
raised carelessly). The right answer for large/unbounded results is server streaming
— page the data as many small messages — rather than inflating the limit. The limit
is a deliberate backpressure/safety guard, not an obstacle to remove.

**Q: How does protobuf encode an integer, and what is a varint?**
**Short:** A varint encodes an integer using 7 value bits and 1 continuation bit per byte, so small numbers take fewer bytes.

A varint is a variable-length encoding where each byte uses 7 bits for the value and
1 continuation bit, so small numbers take one byte and large ones take more — making
typical small integers very compact. Each field is encoded as a tag (the field number
shifted left 3 bits, OR'd with a 3-bit wire type) followed by the value. Signed
numbers use zigzag encoding (`sint32`/`sint64`) so small-magnitude negatives stay
small, because plain two's-complement negatives would otherwise always take the
maximum bytes.

---

## 13. Best Practices

- **Always set a deadline** on every client call and let it propagate; treat a
  deadline-less call as a bug.
- **Reuse one `ManagedChannel`** per target; never create one per request.
- **`reserved` deleted field numbers and names** — make schema breakage a compile
  error, and run `buf breaking` in CI.
- **Honor cancellation** in streaming servers via `Context.current().isCancelled()`.
- **Use `optional` (or wrappers)** when you genuinely must distinguish unset from
  default.
- **Stream large/unbounded results**; do not stuff them into one unary message.
- **Put cross-cutting concerns in interceptors**, not in every service method.
- **Use TLS/mTLS** in production; `usePlaintext()` is for local demos only.
- **Map exceptions to meaningful `Status` codes** rather than leaking `UNKNOWN`.
- **Gate streaming producers on `isReady()`** with `setOnReadyHandler`; `onNext` never
  blocks, so an ungated loop buffers on heap.
- **Configure retries in the service config**, not in hand-written loops: one
  `retryPolicy` or `hedgingPolicy` per method, plus `retryThrottling`.
- **Agree keepalive with the server owner**: client `keepAliveTime` at or above 1
  minute and server `permitKeepAliveTime` set to allow it.
- **Pick the executor on purpose**: virtual threads or a bounded pool for blocking
  handlers, `directExecutor()` only for code that never blocks.
- **Write new `.proto` files in an edition** and set `field_presence` per field
  instead of relying on proto3's implicit scalars.

---

## 14. Case Study

### Internal product-catalog service: REST→gRPC migration

**Problem.** A catalog service served three internal consumers over REST/JSON. At
peak, JSON (de)serialization dominated CPU, payloads were large, and a new
recommendations team needed a *live stream* of price changes — awkward over REST
(they were polling every 2s, hammering the service). The team migrated to gRPC.

**Requirements.**
- Cut serialization CPU and payload size for the high-volume `GetProduct` path.
- Provide a real-time price-change stream instead of polling.
- Strong typed contracts shared across Java and Go consumers.
- Bound resource use: no runaway calls, no giant responses.

**Design.**

1. **Contract.** `GetProduct` as unary; `WatchPrices` as server streaming:

```protobuf
service Catalog {
  rpc GetProduct  (GetProductRequest) returns (Product);
  rpc WatchPrices (WatchRequest)      returns (stream PriceUpdate);
}
message Product { int64 id = 1; string name = 2; int64 price_cents = 3;
                  reserved 4; reserved "legacy_currency"; }  // retired field guarded
```

2. **Deadlines + channel reuse.** Every consumer uses one shared `ManagedChannel`
   and `withDeadlineAfter(200, MS)` on `GetProduct`, propagated to the downstream
   pricing service so the whole chain shares a 200ms budget.

3. **Streaming replaces polling.** `WatchPrices` pushes updates; the server checks
   `Context.current().isCancelled()` so a disconnected recommender stops producing
   immediately.

4. **Interceptors.** One `AuthInterceptor` (validates a service token in metadata)
   and one tracing interceptor (propagates `traceparent`) applied to all methods.

**Broken → fixed (the schema-evolution bug that hit staging):**

```protobuf
// BROKEN: a later PR deleted currency=4 then reused number 4 for a new field
message Product {
  int64 id = 1; string name = 2; int64 price_cents = 3;
  bool on_sale = 4;            // <- number 4 was once 'currency' (a string)
}
// Old Go clients still sent a string into field 4; new Java servers read it
// as a bool -> garbage decode, intermittent wrong "on_sale" flags.

// FIXED: reserve the retired number, give the new field a fresh number
message Product {
  int64 id = 1; string name = 2; int64 price_cents = 3;
  reserved 4; reserved "currency";
  bool on_sale = 5;
}
```

**Outcomes (measured).**
- `GetProduct` payload size: **~4.1 KB JSON → ~900 B protobuf** (~78% smaller).
- Serialization CPU on the hot path dropped enough to remove **2 of 8** service
  instances at the same traffic.
- Recommendations polling (every 2s from 12 workers) was replaced by a single
  `WatchPrices` stream per worker — peak request rate on the catalog service fell by
  an order of magnitude, and price-change propagation latency went from up-to-2s to
  sub-100ms.
- The reserved-number discipline (enforced by `buf breaking` in CI) prevented any
  repeat of the staging corruption after it was caught.

**What the formula is telling you.** "Two independent wins are stacked here — each request
got ~4.5x smaller, and the number of requests collapsed because polling was replaced by a
push stream — so the bandwidth reduction is the product of the two, not the sum."

Separating them matters when you argue the migration. The payload win is protobuf; the
request-count win is HTTP/2 streaming. Either alone would have been worth far less.

| Symbol | What it is |
|--------|------------|
| payload ratio | `protobuf_bytes / json_bytes` — the per-message compression from dropping field names and text numbers |
| poll interval | Seconds between polls. Request rate is `workers / interval`, independent of whether anything changed |
| propagation latency | Worst case under polling is one full interval; under streaming it is one network hop |
| instances removed | CPU freed on the hot path, expressed as capacity you can hand back |

**Walk one example.** The three measured outcomes, each pushed through:

```
  payload
    JSON      = 4.1 KB = 4,100 bytes
    protobuf  =            900 bytes
    ratio     = 900 / 4,100 = 0.220
    saving    = 1 - 0.220   = 78.0%     <- matches the stated ~78%
    shrink    = 4,100 / 900 = 4.56x

  request rate from polling
    workers        = 12
    poll interval  = 2 s
    rate           = 12 / 2 = 6 requests/second
    per day        = 6 x 86,400 = 518,400 requests/day
    after migration = 12 long-lived streams, 0 polling requests

  propagation latency
    polling worst case = one full interval = 2,000 ms
    streaming          = sub-100 ms
    improvement        = 2,000 / 100 = 20x faster, worst case

  capacity
    instances before = 8
    instances after  = 6
    removed          = 2 / 8 = 25% of the fleet
```

Note what the 518,400 daily polls were mostly buying: nothing. Prices do not change 6 times
a second, so nearly every poll returned "no change." Streaming does not make those requests
faster — it deletes them.

**Tradeoffs accepted.** Loss of curl-ability (mitigated with `grpcurl` + server
reflection) and the need for an Envoy gRPC-Web hop for one browser-based internal
admin tool. Both were acceptable given the CPU, bandwidth, and streaming wins.

---

## See Also

- [networking_and_http_client](../networking_and_http_client/networking_and_http_client.md) — HTTP/2
  multiplexing and the `HttpClient` that underlies modern transports.
- [microservices_patterns](../microservices_patterns/microservices_patterns.md) — deadlines,
  cancellation, and context propagation in the broader resilience picture.
- [generics_and_type_system](../generics_and_type_system/generics_and_type_system.md) — generated
  stub generics and `StreamObserver<T>` typing.
- [gRPC & Protobuf (backend design)](../../backend/grpc_and_protobuf/grpc_and_protobuf.md) —
  gRPC at the architecture/design level (load balancing, mesh, API design).
- [Spring gRPC](../../spring/spring_grpc/spring_grpc.md) — the Spring Boot-managed
  channel/server lifecycle, interceptors as beans, and auto-configuration built on
  top of the pure-`io.grpc` mechanics covered here.
