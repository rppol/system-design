# Facade Pattern
## 1. Pattern Name & Category

**Pattern:** Facade
**Category:** Structural (GoF)
**GoF Classification:** Structural Design Pattern — Chapter 4 of "Design Patterns: Elements of Reusable Object-Oriented Software" by Gamma, Helm, Johnson, Vlissides.

---

## 2. Intent

Provide a unified, simplified interface to a complex subsystem of classes, making the subsystem easier to use without exposing its internal complexity.

---

## Intuition

> **One-line analogy**: A Facade is like a hotel concierge — instead of navigating a complex city yourself (booking tickets, finding restaurants, arranging transport), you make one call to the concierge who coordinates everything on your behalf.

**Mental model**: You have a complex subsystem with many interdependent classes and initialization sequences. Instead of making clients learn all that complexity, you create a Facade class with a few simple, high-level methods that coordinate the subsystem internally. The Facade doesn't add functionality — it simplifies the interface. Clients use the Facade; the subsystem remains available for advanced users who need direct access.

**Why it matters**: Facades reduce cognitive load for clients and enforce layering — the Facade is the "public API" of a module; internal classes are implementation details. Spring Boot starters are Facades (one dependency, preconfigured subsystem). AWS SDK's high-level clients (S3 Client) facade complex HTTP/auth mechanics.

**Key insight**: A Facade doesn't prevent access to the subsystem (it doesn't wrap it in the Decorator sense) — it just provides a simpler path. The subsystem classes remain available for direct use when needed, making Facade a "convenience" pattern that improves usability without restricting capability.

---

## 3. Problem Statement

### The Problem
Large systems are composed of many classes that interact in complex ways. When a client needs to use such a system, it must understand the intricate relationships, initialization order, and protocols between all those classes. This creates tight coupling between the client and the subsystem internals — any change in the subsystem forces changes in the client.

### Scenario
You are building a home theater application. To watch a movie, a user must:
1. Turn on the projector and set it to DVD mode
2. Lower the projection screen
3. Turn on the amplifier, set it to DVD input, set volume
4. Turn on the DVD player and start the disc
5. Dim the lights
6. Turn on the popcorn popper

Without a facade, every client that wants to "watch a movie" must know and invoke all these steps in the correct order. If the home theater hardware changes (e.g., a streaming device replaces the DVD player), every client must be updated. The subsystem is powerful but cumbersome to use directly.

---

## 4. Solution

Introduce a **Facade** class that knows the subsystem and provides high-level methods like `watchMovie(movie)` and `endMovie()`. The facade delegates to the appropriate subsystem classes in the right sequence. Clients only talk to the facade — they are decoupled from the subsystem internals. The subsystem classes still exist and can be used directly by sophisticated clients if needed.

---

## 5. UML Structure

```mermaid
classDiagram
    class Client

    class Facade {
        -ProjectorSubsystem projector
        -AmplifierSubsystem amplifier
        -DvdPlayerSubsystem dvdPlayer
        -LightsSubsystem lights
        +watchMovie()
        +endMovie()
    }

    class ProjectorSubsystem {
        +on()
        +setInput()
        +wideScreenMode()
        +off()
    }

    class AmplifierSubsystem {
        +on()
        +setDvd()
        +setVolume()
        +off()
    }

    class DvdPlayerSubsystem {
        +on()
        +play()
        +stop()
        +off()
    }

    class LightsSubsystem {
        +dim()
        +on()
        +off()
    }

    Client ..> Facade : uses
    Facade --> ProjectorSubsystem
    Facade --> AmplifierSubsystem
    Facade --> DvdPlayerSubsystem
    Facade --> LightsSubsystem
```

The client only sees and depends on `Facade`. All subsystem arrows are internal.

---

## 6. How It Works — Step-by-Step

1. **Client calls `facade.watchMovie("Inception")`.**
2. The Facade holds references to all subsystem objects (injected or created internally).
3. The Facade executes the necessary sequence of subsystem calls:
   - `lights.dim(10)`
   - `screen.down()`
   - `projector.on(); projector.setInput(dvdPlayer); projector.wideScreenMode()`
   - `amplifier.on(); amplifier.setDvd(dvdPlayer); amplifier.setVolume(5)`
   - `dvdPlayer.on(); dvdPlayer.play(movie)`
4. The client receives a ready theater with zero knowledge of the internals.
5. When `facade.endMovie()` is called, the facade reverses the sequence in the correct teardown order.

```mermaid
sequenceDiagram
    participant Client
    participant Facade
    participant Lights as LightsSubsystem
    participant Screen
    participant Projector as ProjectorSubsystem
    participant Amp as AmplifierSubsystem
    participant Dvd as DvdPlayerSubsystem

    Client->>Facade: watchMovie("Inception")
    Facade->>Lights: dim(10)
    Facade->>Screen: down()
    Facade->>Projector: on()
    Facade->>Projector: setInput(dvdPlayer)
    Facade->>Projector: wideScreenMode()
    Facade->>Amp: on()
    Facade->>Amp: setDvd(dvdPlayer)
    Facade->>Amp: setVolume(5)
    Facade->>Dvd: on()
    Facade->>Dvd: play(movie)
    Facade-->>Client: theater ready
    Note over Facade,Dvd: endMovie() replays this sequence<br/>in reverse teardown order
```

The client issues a single call; the Facade fans it out into the exact subsystem call order shown above, and reverses that same order for teardown on `endMovie()`.

---

## 7. Key Components

| Role | Description |
|------|-------------|
| **Facade** | The main class clients interact with. Knows which subsystem classes handle each request and delegates work. Does NOT implement subsystem logic itself. |
| **Subsystem Classes** | The actual workers. They handle the real work assigned by the facade. They have no reference back to the facade. |
| **Client** | Uses only the facade. Is shielded from subsystem complexity. |
| **Optional: Additional Facades** | For very large subsystems, you can layer facades (a facade of facades). |

---

## 8. When to Use

- **Simplifying a complex API**: When you want to provide a simple interface to a complex body of code (e.g., a library, a framework module, a legacy system).
- **Layered architecture**: Use facades to define entry points to each layer (e.g., service layer facade hides DAOs and domain objects from the presentation layer).
- **Reducing dependencies**: When you want to decouple client code from a subsystem so the subsystem can evolve independently.
- **Wrapping legacy systems**: Wrap a poorly-designed or legacy API behind a clean facade without rewriting it.
- **Third-party library isolation**: Wrap a third-party library so swapping it out later only requires changing the facade, not all callers.
- **Testing convenience**: A facade can be mocked in tests, hiding an entire complex subsystem behind a single mock.

---

## 9. When NOT to Use

- **When clients need fine-grained control**: If different clients need to customize the subsystem behavior in incompatible ways, a single facade becomes bloated with parameters or overloaded methods.
- **When you need to expose the full API**: A facade is a simplification — it hides features. Don't use it if clients routinely need capabilities the facade omits.
- **Do not use as a God Object**: A facade should delegate, not implement logic. If the facade grows to have its own complex business logic, it has become a God Object anti-pattern.
- **When there is no complexity to hide**: Adding a facade to a simple, already-clean API just adds an unnecessary indirection layer.

---

## 10. Pros

- **Simplicity**: Reduces the complexity clients must deal with — one class with a few high-level methods replaces dozens of low-level calls.
- **Decoupling**: Clients are decoupled from subsystem internals. The subsystem can be refactored without breaking clients.
- **Promotes layered architecture**: Enforces clear boundaries between system layers.
- **Easier testing**: Clients that depend on a facade interface are easy to test by mocking the facade.
- **Rapid onboarding**: New developers can use the system quickly without understanding every detail of the subsystem.
- **Single Responsibility**: The facade groups related use cases, giving them a dedicated place to live.
- **Encapsulation of initialization order**: Complex setup sequences are encoded once in the facade, not scattered across every caller.

---

## 11. Cons

- **Possible God Object**: If not disciplined, the facade accumulates logic and becomes a bloated, untestable monolith.
- **Incomplete API exposure**: Legitimate use cases may require bypassing the facade, leading to inconsistent usage patterns.
- **False sense of simplicity**: The subsystem complexity does not disappear; it is merely hidden. Debugging issues still requires understanding the subsystem.
- **Tight facade-to-subsystem coupling**: The facade itself is tightly coupled to the subsystem. Subsystem interface changes require facade updates.
- **Can become a bottleneck**: In large teams, every new feature requires a facade update — it becomes a merge conflict hotspot.
- **Hides useful errors**: Facades sometimes swallow or wrap exceptions too aggressively, making debugging harder.

---

## 12. Tradeoffs

| You Gain | You Lose |
|----------|----------|
| Simplified client code | Direct fine-grained access to subsystem |
| Reduced coupling between client and subsystem | Full visibility into what the subsystem is doing |
| Single place to enforce subsystem usage contracts | Flexibility for power users needing low-level control |
| Easier to swap or upgrade the subsystem | Transparency — problems are harder to trace through the facade |
| Faster time-to-productivity for new developers | One additional indirection layer in the call stack |

---

## 13. Common Pitfalls

1. **Turning Facade into a God Object**: Every method of every subsystem class gets a delegation method in the facade. The facade explodes in size and defeats its own purpose.
2. **Putting business logic in the facade**: The facade should orchestrate subsystem calls, not contain domain logic. Domain logic belongs in the domain layer.
3. **Not using an interface for the Facade**: If the facade is a concrete class with no interface, it is difficult to mock in tests and impossible to swap implementations.
4. **Forgetting that subsystems can still be used directly**: Some developers enforce that all access must go through the facade via access modifiers or package-private visibility. This is fine intentionally, but accidentally preventing direct access removes a useful escape hatch.
5. **Creating a facade for every class**: Facade is for simplifying a complex *subsystem*, not individual classes. Wrapping single classes is just indirection for no benefit.
6. **Ignoring thread safety**: The facade often orchestrates stateful subsystem calls across multiple objects. If subsystems are not thread-safe, neither is the facade.

---

## 14. Real-World Usage

### Production Anchor: AWS SDK v2 S3Client

*The `S3Client` subsystem breakdown is real (see the AWS SDK v2 source); the surrounding usage story is a worked scenario — its operation counts, LoC figures, and PR-throughput numbers are illustrative for this one hypothetical platform, not published measurements.*

A data platform ingests ~50k S3 operations/day across 20 microservices: object puts (event logs), multipart uploads (backups), pre-signed URL generation (user uploads), and bucket listings. The AWS SDK v2 `S3Client` is a Facade over a complex subsystem: HTTP transport (Apache, URLConnection, or the AWS CRT client; Netty serves only the async `S3AsyncClient`), Sigv4 request signing, CRC-based checksum computation (CRC32 by default since SDK for Java 2.30.0; CRC32C or CRC64NVME on request), automatic retry with exponential backoff, multipart upload coordination, XML/JSON error parsing, and endpoint discovery. A caller writes `s3.putObject(req, body)` — one line that internally coordinates ~200 LoC of subsystem work. Quantified impact: feature teams previously wrote 400+ LoC of S3 integration code per use case; with the Facade, integrations average 40 LoC. p99 latency for a small put is 80ms (network-bound); facade overhead is <0.5ms.

```mermaid
classDiagram
    class S3Client {
        <<Facade>>
        +putObject()
        +getObject()
        +createMultipartUpload()
    }
    class HttpTransport
    class Sigv4Signer
    class RetryPolicy
    class Crc32Checksum
    class ErrorParser
    class EndpointResolver
    class CredentialsProviderChain

    S3Client --> RetryPolicy : retries
    S3Client --> HttpTransport : sends
    S3Client --> Sigv4Signer : signs
    S3Client --> Crc32Checksum : checks
    S3Client --> ErrorParser : parses errors
    HttpTransport --> EndpointResolver
    HttpTransport --> CredentialsProviderChain
    Sigv4Signer --> CredentialsProviderChain
```

*S3Client is the Facade; callers depend only on it while it internally coordinates transport, signing, retry, checksum, and error-parsing subsystems that in turn share endpoint and credential resolution.*

```java
// Caller-side: one line. The Facade hides the entire subsystem.
S3Client s3 = S3Client.builder().region(Region.US_EAST_1).build();
PutObjectRequest req = PutObjectRequest.builder()
    .bucket("ingest-events").key("2026/05/23/events.json.gz")
    .contentType("application/gzip").build();
PutObjectResponse resp = s3.putObject(req, RequestBody.fromBytes(payload));
String etag = resp.eTag();
```

```java
// Our own internal Facade — wraps S3Client to expose a domain-shaped API
public final class EventArchiveFacade {
    private final S3Client s3;
    private final String bucket;
    private final Clock clock;
    // subsystems intentionally PRIVATE — anti-pattern fix #1
    private final Compressor compressor;
    private final ChecksumVerifier verifier;
    private final MeterRegistry meters;

    public EventArchiveFacade(S3Client s3, String bucket, Clock clock,
                              Compressor c, ChecksumVerifier v, MeterRegistry m) {
        this.s3 = s3; this.bucket = bucket; this.clock = clock;
        this.compressor = c; this.verifier = v; this.meters = m;
    }

    /** High-level operation: archive a batch of events for the current hour. */
    public ArchiveReceipt archive(List<Event> events) {
        Timer.Sample sample = Timer.start(meters);
        byte[] compressed = compressor.gzip(serialize(events));
        String key = keyFor(clock.instant());
        try {
            PutObjectResponse resp = s3.putObject(
                PutObjectRequest.builder()
                    .bucket(bucket).key(key).contentType("application/gzip")
                    .checksumAlgorithm(ChecksumAlgorithm.CRC32_C)
                    .build(),
                RequestBody.fromBytes(compressed));
            verifier.verify(resp.checksumCRC32C(), compressed);
            return new ArchiveReceipt(key, resp.eTag(), events.size());
        } catch (S3Exception e) {
            throw new ArchiveFailure("S3 put failed for key=" + key, e);
        } finally {
            sample.stop(meters.timer("archive.put", "bucket", bucket));
        }
    }

    /** High-level operation: produce a pre-signed URL for a one-time upload. */
    public URI presignUpload(String userId, Duration ttl) {
        // ...uses S3Presigner internally; caller never touches it.
    }

    // Subsystems stay hidden — no getters that leak S3Client, Compressor, etc.
    private String keyFor(Instant t) {
        return DateTimeFormatter.ofPattern("yyyy/MM/dd/HH").withZone(ZoneOffset.UTC).format(t)
             + "/events-" + UUID.randomUUID() + ".json.gz";
    }
}
```

```java
// Splitting a fat Facade into focused ones (anti-pattern fix #2)
public final class OrderFulfillmentFacade {
    public OrderId placeOrder(NewOrder o) { /* payment + inventory + shipping */ }
    public void cancelOrder(OrderId id)   { /* refund + restock + notify */ }
    public ShipmentStatus ship(OrderId id) { /* carrier API + label printing */ }
}
public final class OrderQueryFacade {                          // separate facade, separate concerns
    public Optional<Order> findById(OrderId id) { ... }
    public Page<OrderSummary> search(OrderQuery q, Pageable p) { ... }
    public List<OrderEvent> history(OrderId id) { ... }
}
// Each facade has < 10 methods, one reason to change, and one team's worth of test surface.
```

### Famous Codebase Usages

- **AWS SDK v2** — `S3Client`, `DynamoDbClient`, `LambdaClient`, `SqsClient`. Each is a Facade over signing, retry, transport, marshalling, and endpoint resolution.
- **SLF4J `LoggerFactory.getLogger(Class)`** — Facade over backend provider discovery (Logback, Log4j 2, or JUL, found through `ServiceLoader` since SLF4J 2.0) and logger lookup.
- **Spring `JdbcTemplate.queryForObject(sql, RowMapper, args)`** — Facade over connection acquisition, prepared statement, parameter binding, result set iteration, exception translation, and connection release.
- **Spring `RestClient` / `WebClient`** — Facades over HTTP transport, message conversion, error handling.
- **Hibernate `Session`** — Facade over connection pool, first-level cache, dirty tracking, flush, transaction coordination.
- **`java.net.URL.openStream()`** — Facade over DNS, socket, TLS, HTTP protocol handling.
- **Apache Commons IO `FileUtils.copyFile(src, dst)`** — Facade over `Files.copy`, creation of the destination's parent directory, overwrite checks, and keeping the last-modified date.

### Anti-patterns

**1. Facade exposing subsystem internals**
```java
// BROKEN — getter leaks the underlying S3Client; callers now depend on AWS SDK directly
public class EventArchiveFacade {
    private final S3Client s3;
    public S3Client getS3Client() { return s3; }              // <-- leak
}
// Caller now does: archive.getS3Client().listBuckets(...) — defeating the abstraction.
// Migrating off AWS later requires touching every caller that grabbed the raw client.

// FIX — Facade exposes ONLY high-level domain operations
public final class EventArchiveFacade {
    private final S3Client s3;                                 // package-private at most
    public ArchiveReceipt archive(List<Event> events) { ... }
    public URI presignUpload(String userId, Duration ttl) { ... }
    // no S3Client getter; no Bucket getter; no Region getter
}
```

**2. God-Object Facade with 80 methods**
```java
// BROKEN — one OrderFacade does everything: place, cancel, search, ship, refund,
// notify, audit, recommend, score for fraud, generate invoices...
public class OrderFacade {
    public OrderId placeOrder(...) {...}
    public void cancelOrder(...) {...}
    public List<Order> search(...) {...}
    public ShipmentStatus ship(...) {...}
    public Refund refund(...) {...}
    public Invoice generateInvoice(...) {...}
    public FraudScore scoreFraud(...) {...}
    // ...75 more methods
}
// File is 4,000 LoC, three teams contend on it, every PR has merge conflicts.

// FIX — split by bounded context (see OrderFulfillmentFacade + OrderQueryFacade above).
// Each Facade has cohesive responsibilities and a single owning team.
```

**3. Facade bypassed by developers calling subsystems directly**
```java
// BROKEN — subsystem classes are public; teams skip the facade for "performance"
@Service public class PaymentService { public void charge(...) {...} }        // public
@Service public class InventoryService { public void reserve(...) {...} }     // public
@Service public class OrderFacade { public void placeOrder(...) {...} }       // public
// Team A uses the facade. Team B injects PaymentService and InventoryService directly,
// gets the ordering wrong, and bills customers for out-of-stock items.

// FIX — make subsystem classes package-private; only the Facade is public
package com.example.order;
class PaymentService { void charge(...) {...} }              // package-private; not exported
class InventoryService { void reserve(...) {...} }           // package-private
public class OrderFacade { public void placeOrder(...) {...} }   // the ONLY public entry point
// Or with JPMS: don't `exports` the internal package; only `exports` the facade package.
```

### Performance and Correctness Numbers

- `S3Client.putObject` Facade overhead: <0.5ms (signing + checksum computation), vs. 80ms p99 network round-trip — 0.6% of total. Invisible.
- Integration LoC for a new S3 use case: 40 LoC with facade, vs. 400 LoC raw (transport setup, signer, retry policy, error parsing, multipart coordination). 10x productivity multiplier confirmed across 12 feature teams.
- Splitting the 80-method `OrderFacade` into the 3 focused facades of the migration story below: PR throughput on the order module rose from 8/week to 22/week (~3x), over the quarter after the split.
- Making subsystem services package-private caught 3 misuses at compile time during the migration that would otherwise have been data-corruption bugs.

### Migration Story

A 5-year-old order service had grown an `OrderManager` god-object (3,800 LoC, 78 public methods). The team introduced bounded-context facades (`OrderFulfillmentFacade`, `OrderQueryFacade`, `OrderReportingFacade`) in front of it without modifying `OrderManager`. Callers were migrated one PR at a time over 6 weeks. Once the last direct call to `OrderManager` was gone, the legacy class was made package-private; the next quarter, it was sharded into focused services aligned with the facades. Net: no big-bang refactor, two outages avoided (one in week 2: a fraud-scoring path was missing a transaction; the focused facade made the gap obvious), and onboarding time for new engineers fell from 3 weeks to 1.

---

## 15. Comparison with Similar Patterns

Side-by-side comparison: [Adapter vs Bridge vs Facade](../../pattern_comparisons/Adapter_vs_Bridge_vs_Facade.md).

| Pattern | Purpose | Key Difference |
|---------|---------|----------------|
| **Adapter** | Converts an interface into another interface a client expects | Adapter makes *incompatible* interfaces work together; Facade *simplifies* an existing interface |
| **Mediator** | Centralizes complex communication between many objects | Mediator is about *object communication*; Facade is about simplifying *client access to a subsystem* |
| **Decorator** | Adds behavior to objects dynamically | Decorator wraps *one* object to add behavior; Facade wraps *many* objects to simplify access |
| **Abstract Factory** | Creates families of related objects | Abstract Factory produces objects; Facade coordinates existing objects |
| **Proxy** | Controls access to a single object | Proxy wraps *one* object; Facade wraps an entire *subsystem* of objects |

**Quick decision aid** — when two rows above still feel similar, walk this tree top-down; the first "yes" wins:

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start(["Need to simplify how a client<br/>deals with something?"]) --> Q1{"Interfaces are incompatible —<br/>client expects a different shape?"}
    Q1 -->|yes| Adapter([Adapter])
    Q1 -->|no| Q2{"Adding behavior to<br/>ONE object at runtime?"}
    Q2 -->|yes| Decorator([Decorator])
    Q2 -->|no| Q3{"Controlling access to<br/>ONE object (lazy, remote, guarded)?"}
    Q3 -->|yes| Proxy([Proxy])
    Q3 -->|no| Q4{"Peer objects coordinate<br/>bidirectionally through a hub?"}
    Q4 -->|yes| Mediator([Mediator])
    Q4 -->|no| Q5{"Creating families of<br/>related objects?"}
    Q5 -->|yes| AbstractFactory(["Abstract Factory"])
    Q5 -->|no| FacadeNode(["Facade: simplify access<br/>to a many-class subsystem"])

    class Start io
    class Q1,Q2,Q3,Q4,Q5 mathOp
    class Adapter,Decorator,Proxy,Mediator,AbstractFactory,FacadeNode train
```

Facade is the fallback when none of the more specific relationships apply: you simply want fewer, higher-level entry points into an existing multi-class subsystem that doesn't know or care who is calling it.

---

## 16. Interview Questions with Answers

**Q: What is the Facade pattern and when would you use it?**
**Short:** A Facade provides a simplified interface to a complex subsystem, as JdbcTemplate and SLF4J both do.

A: Explain the intent (simplified interface to a complex subsystem) and give a concrete example — JdbcTemplate or SLF4J are ideal because interviewers know them. A Facade is one class with a few high-level methods that calls the classes of a subsystem in the right order on the caller's behalf. Spring's `JdbcTemplate.queryForObject` replaces the connection, statement, result-set, exception-translation, and release sequence with one call, and SLF4J gives one logging API over Logback or Log4j 2. Use it when many callers repeat the same multi-step sequence against a subsystem, or when you want one stable entry point that lets the subsystem change behind it.

**Q: What is the difference between Facade and Adapter?**
**Short:** Facade is about simplicity, hiding complexity; Adapter is about compatibility, translating an incompatible interface.

A: Adapter is about *compatibility* — making incompatible interfaces work together. Facade is about *simplicity* — hiding complexity. The Adapter changes the interface signature; the Facade provides a higher-level interface on top of an existing one.

**Q: Can a Facade hurt you? What are the risks?**
**Short:** Yes, a Facade can become a God Object, hide important subsystem APIs, or turn into a merge-conflict hotspot.

A: Yes. It can become a God Object if business logic leaks in. It can hide important subsystem APIs. It can become a merge conflict hotspot in large teams. Show you understand the tradeoffs.

**Q: How do you make a Facade testable?**
**Short:** Extract a Facade interface and inject subsystem dependencies via constructor so both can be mocked in tests.

A: Extract an interface for the Facade. In tests, provide a mock implementation. Alternatively, inject subsystem dependencies via constructor so the subsystem can be mocked individually.

**Q: Is SLF4J a Facade?**
**Short:** Yes, SLF4J is literally named for the pattern: a clean logging API that delegates to any backend implementation.

A: Yes — this is a classic follow-up. SLF4J's name literally contains "Facade" and it demonstrates the pattern perfectly: a clean API that delegates to any logging backend.

**Q: Does using a Facade violate encapsulation if clients can still reach the subsystem classes directly?**
**Short:** No, Facade is an additive convenience layer, not an access-control mechanism, so it doesn't itself break encapsulation.

A: Not by itself — Facade is an *additive* convenience layer, not an access-control mechanism, so it does not by itself break encapsulation. However, if both the Facade and the raw subsystem classes are public, clients will inconsistently bypass the Facade, and the subsystem can drift out of the invariants the Facade was meant to enforce (e.g., calling `Inventory.reserve()` directly without going through `OrderFacade.placeOrder()` and skipping the payment-hold step). The fix is to keep subsystem classes package-private or module-internal so the Facade is the *only* public entry point — Java's module system (`module-info.java`, `exports` only the facade package) enforces this at compile time.

**Q: How is Facade related to the Law of Demeter ("only talk to your immediate friends")?**
**Short:** Facade applies the Law of Demeter by collapsing a chain of dot calls into a single message to one collaborator.

A: Facade is a direct application of the Law of Demeter at the subsystem boundary — instead of a client chaining calls like `homeTheater.getAmplifier().getTuner().setFrequency(...)`, the client calls `homeTheaterFacade.watchMovie()` and never touches the amplifier or tuner objects at all. This collapses a long chain of "dot calls" into a single message to one collaborator, reducing the client's knowledge of (and coupling to) the subsystem's internal object graph. The practical guidance: if you find yourself writing `a.getB().getC().doSomething()` across a module boundary, that is a signal to introduce a Facade method on `a`'s module that performs the operation internally.

**Q: How does Facade differ from Mediator — both seem to "centralize" interactions?**
**Short:** Facade gives outsiders a one-directional entry to a closed subsystem; Mediator centralizes bidirectional peer communication.

A: Facade provides a *one-directional, simplified entry point* for external clients into a subsystem the client doesn't own and usually doesn't change — the subsystem objects are unaware the Facade exists and don't talk back through it. Mediator centralizes *bidirectional* communication *between peer objects that do know about the mediator* — e.g., in a chat room, each `User` object calls back into the `ChatRoomMediator` to broadcast messages to other users. So Facade = "simplify access for outsiders to a closed subsystem"; Mediator = "decouple a set of collaborating peers from each other by routing their communication through a hub." If your "facade" object is also receiving callbacks from the subsystem classes it wraps, you have actually built a Mediator.

**Q: Can you give a business-domain example of a Facade, not just a library example?**
**Short:** An OrderService facade orchestrates InventoryService, PaymentService, and ShippingService behind one placeOrder call.

A: A common one is an `OrderService` facade that sits in front of `InventoryService`, `PaymentService`, and `ShippingService`. `OrderService.placeOrder(cart)` internally calls `inventoryService.reserveItems(...)`, then `paymentService.charge(...)`, then `shippingService.scheduleDelivery(...)`, and rolls back the reservation if payment fails. The controller layer (e.g., a REST `@RestController`) depends only on `OrderService`, never on the three subsystem services directly — this keeps the web layer thin and makes the three-step workflow independently testable behind one method.

**Q: How do you unit test code that depends on a Facade — do you mock the Facade or its subsystems?**
**Short:** Mock the Facade interface for its clients, and mock the injected subsystems when testing the Facade implementation itself.

A: For the *client* of the Facade (e.g., the controller calling `orderService.placeOrder()`), mock the Facade interface itself — the test only cares that the controller calls `placeOrder()` with the right arguments and handles the returned result/exception, not how the order is fulfilled internally. For the *Facade implementation itself* (`OrderServiceImpl`), mock the injected subsystem dependencies (`InventoryService`, `PaymentService`, `ShippingService`) via constructor injection and verify the orchestration logic — e.g., that `reserveItems` is called before `charge`, and that a `PaymentException` triggers `releaseReservation`. Keeping the Facade behind an interface (`OrderService`) is what makes both levels of mocking possible without a DI container.

**Q: When does a Facade turn into a God Object, and how do you split it?**
**Short:** A Facade becomes a God Object once it accumulates business logic for unrelated workflows; split it into one facade per use case.

A: A Facade becomes a God Object when it accumulates business logic, validation rules, and orchestration for unrelated workflows instead of just delegating — e.g., an `OrderFacade` that grows to also handle user authentication, report generation, and email templating because "it's already the entry point." The fix is to split by *workflow* or *bounded context*: keep one thin facade per cohesive use case (`OrderFacade`, `RefundFacade`, `ShippingLabelFacade`), each delegating to the same underlying subsystem services, rather than one mega-facade for the whole module. A practical signal: if a Facade's constructor needs more than 4-5 injected dependencies, or its class has methods that don't share the same subsystem collaborators, it is doing too much and should be decomposed.

**Q: Where does the transaction boundary belong when a Facade orchestrates several subsystems?**
**Short:** On the facade method, since it is the only place that knows the whole unit of work; per-subsystem transactions cannot be rolled back together.
A: On the facade method, because it is the one component that knows where the business operation begins and ends — annotating `placeOrder` with `@Transactional` gives the inventory reservation and the ledger write a single commit boundary, while transactions started inside each subsystem commit independently and leave you with stock reserved for an order that was never paid. Two caveats matter in practice. Anything not transactional must not be inside the boundary: sending an email or publishing to a broker inside the transaction either fires for a transaction that later rolls back, or holds a database connection open across a network call, so defer those to after-commit hooks. And a long facade method holds its connection for its entire duration, so keep external calls and expensive computation outside the annotated method. If subsystems span separate databases or services, a single transaction is not available at all and the facade needs an explicit saga with compensations.

**Q: What should a Facade do when one of three subsystem calls fails halfway through?**
**Short:** It must define and document the outcome, either compensating the completed steps or exposing partial success, because callers cannot see the subsystems.
A: It has to own the answer, because the caller made one call and cannot inspect or repair the intermediate state. Three defensible contracts exist and you must pick one explicitly: all-or-nothing, which requires a transaction or explicit compensation of the steps already applied; best-effort, where the facade continues past failures and returns a result describing what succeeded; and fail-fast with documented partial effects, which is the honest version of doing nothing but is only acceptable when the partial state is safe or self-healing. The same discipline applies to the exceptions themselves — a facade that lets `SQLException`, `IOException`, and a vendor SDK error all escape has published its subsystems' vocabulary as its own API, so translate them into a small, meaningful set and keep the originals as causes. Write the chosen policy into the facade's documentation, since nothing in the signature reveals it.

**Q: How does a Facade hide performance problems, and what do you do about it?**
**Short:** One convenient call can trigger many expensive subsystem calls, so add instrumentation and document the cost that the simplified signature conceals.
A: By design it hides how much work happens, so a caller reasonably assumes `getCustomerDashboard(id)` is one lookup when it fans out to six services, and calling it inside a loop over 200 customers produces the N+1 problem at the facade level with no visible cause at the call site. The cost is real but the answer is not to expose the subsystems again — it is to make the cost visible and to offer bulk entry points. Instrument the facade so each method reports its own latency and the number of downstream calls it made, which turns an invisible problem into a dashboard; add batch methods such as `getDashboards(ids)` that let the facade fan out efficiently instead of the caller iterating; and name expensive operations honestly, since a method called `loadFullHistory` sets expectations that `getDetails` does not. Where results are stable, caching inside the facade is legitimate precisely because the facade is the one place that knows the whole operation.

**Q: How does Facade map onto an API gateway or backend-for-frontend in a distributed system?**
**Short:** A gateway is a facade at the network edge, and a backend-for-frontend is one facade per client type rather than one shared for all.
A: Directly, and the same tradeoffs reappear a layer up. An API gateway gives external clients one endpoint, one authentication scheme, and one error format over many internal services, exactly as a facade gives one entry point over many classes — including the God Object risk, since a gateway that accumulates business logic becomes the distributed monolith everyone was avoiding. The backend-for-frontend pattern is the recognised fix for the other failure mode: rather than one facade serving a web app, a mobile app, and partners with a union of everything, each client gets its own facade shaped to its needs and owned by its team, which keeps each one small and lets them evolve independently. The cost is duplication across facades, which is acceptable because the alternative is a shared interface no team can change. Mention the parallel in an interview, then name the specific risk you would watch: logic creeping into the gateway.

**Q: What changes about a Facade once it is a published API that other teams depend on?**
**Short:** It becomes a compatibility contract, so changes must be additive and removals need a deprecation period rather than a coordinated edit.
A: It stops being a convenience you can refactor freely and becomes a contract. Internally, adding a parameter to a facade method is a compile error you fix in one commit; once other teams or external clients depend on it, the same change breaks builds you do not control, so evolution has to be additive — new overloads or new methods rather than changed signatures, new optional fields rather than required ones, and a published deprecation window before anything is removed. This also constrains the subsystems, since a facade method's semantics must survive a subsystem being replaced, which is the point but only holds if the facade's types are its own rather than the subsystems' types passed through. Practical measures are versioning the facade interface when a breaking change is unavoidable, keeping a contract test suite that any implementation must pass, and resisting the temptation to expose subsystem enums directly, because you have then published their evolution schedule too.

---

## Cross-Perspective: HLD Connections

**HLD View — Where Facade Appears in Distributed Systems**

- **API gateway** — The canonical HLD Facade: clients call one endpoint; the gateway internally routes to auth service, user service, order service, and product service, aggregates results, and returns a unified response. The backend complexity is completely hidden.
- **BFF (Backend for Frontend)** — A mobile BFF presents a single, mobile-optimized API that internally calls multiple microservices and aggregates/transforms data for the mobile client's specific needs — a Facade tailored per client type.
- **SDK clients** — AWS SDK, Stripe SDK, and Twilio SDK are Facades: they hide authentication, request signing, retry logic, response parsing, and error mapping behind simple `client.sendMessage(params)` calls.
- **Read-model service** — In CQRS, the read-model service is a Facade over the underlying materialized views and search indexes, presenting a unified query API that hides the denormalized storage structure.

---

## 17. Best Practices

1. **Always define a Facade interface**: `interface HomeTheaterFacade` with a concrete `HomeTheaterFacadeImpl`. This enables mocking and alternative implementations.
2. **Inject subsystem dependencies**: Pass subsystem objects into the Facade constructor rather than creating them inside. This makes the Facade testable.
3. **Keep the Facade focused**: Each Facade should cover one coherent subsystem. Multiple smaller Facades are better than one giant Facade.
4. **Do not replicate the entire subsystem API**: Expose only what clients actually need. If you find yourself adding a delegation method for every subsystem method, reconsider the design.
5. **Document what the Facade hides**: Comments in the Facade methods should describe the sequence of operations being performed, so developers who need to debug can understand the orchestration.
6. **Decide on purpose whether advanced users may bypass the Facade**: Keep the subsystem classes public for power users when no invariant spans several of them. Make them package-private or module-internal when a direct call can break an invariant that the Facade enforces, as in the order example in Section 14.
7. **Version and evolve the Facade**: When the subsystem changes, update the Facade in one place rather than hunting down all clients.

---

## 18. Technologies and Tools

| Technology | What it gives you | When to reach for it |
|-----------|-------------------|---------------------|
| SLF4J | The name is literal — a Simple Logging Facade over whichever backend is on the classpath | Every library that needs to log without imposing a backend |
| Spring `JdbcTemplate` / `JmsTemplate` / `RedisTemplate` | One method call instead of the acquire, execute, translate-exception, release sequence, with checked exceptions converted to a consistent unchecked hierarchy | Resource access where the boilerplate dwarfs the actual operation |
| Spring `RestClient` (Spring Framework 6.1+) | A fluent synchronous HTTP facade over the underlying client, message converters, and error handling | Outbound HTTP from a Spring application |
| `java.net.http.HttpClient` (JDK 11+) | HTTP/1.1, HTTP/2, TLS, redirects, and connection pooling behind a small builder-based API | HTTP without a framework dependency |
| Micrometer / OpenTelemetry API | A single instrumentation surface over many vendor SDKs | Observability code that must not be rewritten when the vendor changes |
| Spring Boot starters and auto-configuration | A facade over subsystem wiring: one dependency plus a handful of properties instead of a dozen bean definitions | Standing up a subsystem quickly, with `@ConditionalOnMissingBean` leaving the escape hatch open |
| AWS SDK for Java 2.x high-level clients (for example `S3TransferManager`) | Multipart upload, retry, and checksum mechanics behind a single `upload` call | Object-storage operations where the low-level protocol detail is noise |
| `javax.crypto.Cipher` | Provider selection, mode, and padding behind one API | Cryptographic operations, though the parameters still demand care |

The discipline that keeps a facade useful is **thinness plus an escape hatch**. A facade that starts making business decisions has become a service layer, and one that hides the subsystem completely becomes a bottleneck the first time a caller needs a capability you did not expose — which is exactly why Spring Boot's auto-configuration always backs off in the presence of a user-defined bean. Prefer one facade per client archetype over a single facade that grows a method for everyone.
