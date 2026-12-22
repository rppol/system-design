# Spring Testing

## 1. Concept Overview

Spring Testing is the comprehensive framework for writing automated tests against Spring Boot applications. It covers everything from unit tests of individual components to full integration tests that load the complete ApplicationContext, spin up embedded HTTP servers, and interact with real (or containerized) databases.

The testing pyramid in Spring Boot has three layers:
- **Unit tests**: No Spring context, pure Java, fast (milliseconds). Use Mockito for dependencies.
- **Slice tests**: Partial Spring context loading only the layer under test (web, JPA, JSON, etc.). Faster than full context.
- **Integration tests**: Full ApplicationContext with @SpringBootTest. Slow but comprehensive.

Spring Boot's test infrastructure provides:
- @SpringBootTest for full context integration tests
- Test slices (@WebMvcTest, @DataJpaTest, @WebFluxTest, @RestClientTest, @JsonTest) for narrow context loading
- @MockitoBean / @MockitoSpyBean for context-level mocking
- MockMvc for HTTP layer testing without a real server
- RestTestClient (servlet) and WebTestClient (reactive) for end-to-end HTTP testing
- Testcontainers integration for real external dependencies
- @Sql for test data management
- Context caching for performance optimization

---

## 2. Intuition

One-line analogy: Testing a Spring Boot application is like testing a car — unit tests check individual parts (a spark plug in isolation), slice tests check subsystems (the engine block without the transmission), and integration tests drive the whole car on a test track.

Mental model: Spring Boot's test framework answers the question "how much of the application do I need running to test this?" For a controller's routing and validation logic, you do not need the database or service layer — @WebMvcTest gives you just the web layer. For a JPA repository query, you do not need HTTP or services — @DataJpaTest gives you just the JPA stack. For end-to-end flows, @SpringBootTest loads everything.

Why it matters: Loading the full ApplicationContext takes 5–30 seconds depending on the application. A test suite with 200 tests that each load a fresh context is unusable. Spring Boot's context caching, slice tests, and @MockitoBean infrastructure exist to make large test suites run in seconds, not minutes.

Key insight: @MockitoBean is the single biggest performance enemy in test suites. Every @MockitoBean annotation creates a context variation that cannot be shared with other tests — it forces a new context load. Minimizing @MockitoBean usage (prefer constructor injection with interface types, test in isolation) is the most impactful test performance optimization.

---

## 3. Core Principles

**Test isolation**: Each test should be independent of others. Shared state (database, static variables, caches) between tests causes flakiness. Use @Transactional with auto-rollback or @Sql with cleanup scripts to ensure isolation.

**Fast feedback**: Tests should complete in seconds at the unit level and minutes at the integration level. Use the narrowest context that proves correctness.

**Context caching**: Spring caches the ApplicationContext between test classes that share the same configuration signature (same @SpringBootTest properties, same @MockitoBeans, same active profiles). @DirtiesContext bypasses the cache — use it only when state genuinely cannot be cleaned up.

**Real dependencies over mocks for integration tests**: Mocking a database in an integration test provides false confidence. Use Testcontainers to run real PostgreSQL, Kafka, or Redis in Docker containers, ensuring tests reflect production behavior.

**Behavior verification over state verification**: Test what the system does, not how it does it. Assert on HTTP responses, database state, or published events — not on internal method call counts (which couple tests to implementation).

---

## 4. Types / Architectures / Strategies

### @SpringBootTest Modes

| webEnvironment | Description | Use When |
|---------------|-------------|---------|
| MOCK (default) | Loads WebApplicationContext with MockServletEnvironment; no real server | Controller + full context integration |
| RANDOM_PORT | Starts real embedded server on random port; use RestTestClient | End-to-end HTTP tests |
| DEFINED_PORT | Starts real embedded server on server.port (8080) | Specific port required |
| NONE | Loads ApplicationContext without web environment | Service/repository integration, no HTTP |

### Test Slices

| Annotation | Context Loaded | Use For |
|-----------|---------------|---------|
| @WebMvcTest | MVC layer (controllers, filters, converters, security) | Controller unit/integration |
| @DataJpaTest | JPA (entities, repositories, H2 or configured DB) | Repository queries |
| @WebFluxTest | WebFlux layer | Reactive controllers |
| @RestClientTest | Beans built from RestClient.Builder or RestTemplateBuilder, plus MockRestServiceServer | HTTP client beans |
| @JsonTest | Jackson JsonMapper, @JacksonComponent, JacksonModule beans | JSON serialization/deserialization |
| @DataMongoTest | MongoDB repositories | Mongo repositories |
| @DataRedisTest | Redis repositories | Redis repositories |

### Mocking Strategies

- **Mockito.mock()**: Pure Mockito, no Spring context. Fast. Use in unit tests.
- **@Mock**: Mockito annotation, initialized by MockitoExtension. No Spring.
- **@MockitoBean**: Creates a Mockito mock AND registers it in the Spring ApplicationContext, replacing any existing bean of that type.
- **@MockitoSpyBean**: Creates a Mockito spy wrapping the REAL bean. Real methods execute unless stubbed.
- **@TestBean** (Framework 6.2+): Replaces a bean with the object returned by a static factory method in the test class. Pure Spring, no Mockito; use it for a hand-written fake (an in-memory gateway, a fixed `Clock`).
- **MockRestServiceServer**: Mocks RestClient and RestTemplate calls at the HTTP client level, without a real server.
- **WireMock**: Starts a real HTTP mock server. Use when testing HTTP client behavior including retries, timeouts.

---

## 5. Architecture Diagrams

### Spring Test Context Hierarchy

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph SBT["@SpringBootTest — full context"]
        sbt1["All beans\n@Configuration, @Component,\n@Service, @Repository"]
        sbt2["Real DataSource\nor Testcontainers"]
        sbt4["Real Kafka\nor EmbeddedKafka,\nTestcontainers"]
        sbt3["@MockitoBean\nreplaces single beans"]
    end

    subgraph WMT["@WebMvcTest — MVC slice"]
        wmt1["MVC beans\n@Controller, @ControllerAdvice,\nFilter, HandlerInterceptor,\nWebMvcConfigurer,\nSpring Security if present"]
        wmt2["Services\nNOT loaded,\nneed @MockitoBean"]
        wmt3["Repositories\nNOT loaded,\nneed @MockitoBean"]
    end

    subgraph DJT["@DataJpaTest — JPA slice"]
        djt1["JPA beans\n@Entity, @Repository,\nJPA auto-configuration"]
        djt2["Embedded H2\nby default, or the\nconfigured DataSource"]
        djt3["Services\nNOT loaded"]
        djt4["Web layer\nNOT loaded"]
    end

    class sbt1,sbt2,sbt4 train
    class sbt3 mathOp
    class wmt1 train
    class wmt2,wmt3 lossN
    class djt1,djt2 train
    class djt3,djt4 lossN
```

Every node is colored: green (`train`) marks what each slice actually loads, red (`lossN`) marks what is deliberately left out and must be filled with `@MockitoBean`, orange (`mathOp`) marks the explicit override mechanism.

### Context Caching

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A["Test Class A\n@SpringBootTest\n@MockitoBean(ServiceX)"] -->|"creates<br/>(slow: 8 s)"| C1["Context 1"]
    B["Test Class B\n@SpringBootTest\n@MockitoBean(ServiceX)"] -->|"cache hit<br/>(0 ms)"| C1
    D["Test Class C\n@SpringBootTest\n@MockitoBean(ServiceX,\nServiceY)"] -->|"different key,<br/>creates (slow: 8 s)"| C2["Context 2"]

    class A,B,D req
    class C1 train
    class C2 mathOp
```

Same set of `@MockitoBean`s plus the same `@SpringBootTest` config produces the same context key, so Test Class B gets a free cache hit; Test Class C's extra `@MockitoBean(ServiceY)` changes the key and forces an expensive second context.

### MockMvc Request Flow

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    T["Test method\nmockMvc.perform(\nget('/orders/123'))"] --> D["DispatcherServlet\nin memory,\nno HTTP socket"]
    D --> H["HandlerMapping"]
    H --> OC["OrderController\ngetOrder(123)"]
    OC --> OS["OrderService\nreal or @MockitoBean"]
    OS --> R["MockHttpServletResponse"]
    R --> E["Assertions\nandExpect(status().isOk())\nandExpect(jsonPath('$.id')\n.value(123))"]

    class T req
    class D,H mathOp
    class OC,OS train
    class R,E io
```

The entire chain runs in-process — no TCP socket is opened — which is why `MOCK` web environment tests are an order of magnitude faster than `RANDOM_PORT` tests.

### Testcontainers Lifecycle

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    S["Test Suite Start\n@Testcontainers @SpringBootTest"] --> DC["Start the container\nPostgreSQLContainer, once per class\nwith a static @Container"]
    DC --> DPS["@DynamicPropertySource\nsets spring.datasource.url\nto the container's port"]
    DPS --> CTX["ApplicationContext starts\nwith a real PostgreSQL connection"]
    CTX --> TM{"Each @Test method"}
    TM -->|"@Transactional:<br/>auto-rollback"| END["Test Suite End\nDocker stops the container"]
    TM -->|"@Sql: explicit<br/>cleanup"| END

    class S req
    class DC,DPS mathOp
    class CTX train
    class TM frozen
    class END req
```

---

## 6. How It Works — Detailed Mechanics

### @SpringBootTest with MockMvc

```java
@SpringBootTest
@AutoConfigureMockMvc
class OrderControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private PaymentService paymentService; // replace real bean

    @Test
    void createOrder_returnsCreated() throws Exception {
        // Given
        CreateOrderRequest request = new CreateOrderRequest("item-1", 3);
        given(paymentService.charge(any())).willReturn(PaymentResult.success("txn-123"));

        // When / Then
        mockMvc.perform(post("/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.orderId").isNotEmpty())
            .andExpect(jsonPath("$.status").value("CONFIRMED"))
            .andExpect(header().exists("Location"));
    }

    @Test
    void getOrder_notFound_returns404() throws Exception {
        mockMvc.perform(get("/orders/99999"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.error").value("Order not found"));
    }
}
```

### MockMvcTester: AssertJ-style MockMvc (Framework 6.2+)

`MockMvcTester` wraps the same `MockMvc` pipeline (no server, no socket) but returns a
result that AssertJ's `assertThat()` understands. No static imports of
`MockMvcRequestBuilders`/`MockMvcResultMatchers`, no `throws Exception`, and async requests
are complete before assertions run. Boot's `@AutoConfigureMockMvc` and `@WebMvcTest` inject
a `MockMvcTester` when AssertJ is on the classpath; outside Boot use
`MockMvcTester.from(wac)`, `MockMvcTester.of(controller)`, or `MockMvcTester.create(mockMvc)`.

```java
@WebMvcTest(OrderController.class)
class OrderControllerTesterTest {

    @Autowired
    MockMvcTester mvc;

    @MockitoBean
    OrderService orderService;

    @Test
    void createOrder_returnsCreated() {
        given(orderService.create(any())).willReturn(new Order(42L, "CONFIRMED"));

        assertThat(mvc.post().uri("/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"itemId":"item-1","qty":3}"""))
            .hasStatus(HttpStatus.CREATED)
            .bodyJson().extractingPath("$.status").isEqualTo("CONFIRMED");
    }

    @Test
    void getOrder_mapsToTypedObject() {
        assertThat(mvc.get().uri("/orders/{id}", 42))
            .hasStatusOk()
            .bodyJson().convertTo(OrderResponse.class)
            .satisfies(o -> assertThat(o.status()).isEqualTo("CONFIRMED"));
    }

    @Test
    void negativeId_isRejected() {
        assertThat(mvc.get().uri("/orders/{id}", -1))
            .hasFailed()                                  // handler threw, resolved to 400
            .hasStatus(HttpStatus.BAD_REQUEST)
            .failure().hasMessageContaining("positive");
    }
}
```

| | `MockMvc` | `MockMvcTester` |
|--|-----------|-----------------|
| Request | `perform(post(...))` | `mvc.post().uri(...)` |
| Assertions | `andExpect(status().isCreated())` Hamcrest matchers | `assertThat(...).hasStatus(...)` AssertJ chain |
| Checked exceptions | `throws Exception` on every test | None |
| Async (`DeferredResult`, `Callable`) | Needs `asyncDispatch(...)` | Result is complete before assertions |
| JSON to object | Manual `ObjectMapper` read | `bodyJson().convertTo(Type.class)` |

### @WebMvcTest — Controller Slice

```java
// Loads ONLY the web layer — OrderService must be @MockitoBean
@WebMvcTest(OrderController.class)
class OrderControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private OrderService orderService; // required — not loaded by @WebMvcTest

    @Test
    void getOrder_delegatesToService() throws Exception {
        Order order = Order.builder().id(1L).status("CONFIRMED").build();
        given(orderService.getOrder(1L)).willReturn(order);

        mockMvc.perform(get("/orders/1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(1))
            .andExpect(jsonPath("$.status").value("CONFIRMED"));

        then(orderService).should().getOrder(1L);
    }

    @Test
    void createOrder_invalidRequest_returns400() throws Exception {
        // Empty item ID — violates @NotBlank validation
        String invalidJson = "{\"itemId\": \"\", \"quantity\": 0}";

        mockMvc.perform(post("/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content(invalidJson))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors").isArray());

        then(orderService).shouldHaveNoInteractions();
    }
}
```

### @DataJpaTest — Repository Slice

```java
@DataJpaTest
// Default Replace.NON_TEST swaps a property-configured DataSource for embedded H2.
// Replace.NONE keeps it, for example a shared PostgreSQL test instance.
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class OrderRepositoryTest {

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private TestEntityManager entityManager;

    @Test
    @Transactional // auto-rollback after test
    void findByCustomerIdAndStatus_returnsMatchingOrders() {
        // Given: persist test data directly via EntityManager
        Order o1 = entityManager.persistAndFlush(
            Order.builder().customerId("cust-1").status("CONFIRMED").build());
        Order o2 = entityManager.persistAndFlush(
            Order.builder().customerId("cust-1").status("PENDING").build());
        Order o3 = entityManager.persistAndFlush(
            Order.builder().customerId("cust-2").status("CONFIRMED").build());
        entityManager.clear(); // detach all — force DB round-trip

        // When
        List<Order> result = orderRepository.findByCustomerIdAndStatus("cust-1", "CONFIRMED");

        // Then
        assertThat(result).hasSize(1).extracting(Order::getId).containsExactly(o1.getId());
    }
}
```

### @MockitoSpyBean — Partial Mock

```java
@SpringBootTest
class AuditServiceTest {

    @MockitoSpyBean
    private AuditService auditService; // wraps the REAL bean

    @Autowired
    private OrderService orderService;

    @Test
    void placeOrder_triggersAuditLog() {
        orderService.placeOrder(new CreateOrderRequest("item-1", 1));

        // Verify the real AuditService was called
        then(auditService).should().log(eq("ORDER_PLACED"), any());
    }

    @Test
    void placeOrder_withStubbedAudit() {
        // Override one method while keeping all others real
        doNothing().when(auditService).log(any(), any());

        orderService.placeOrder(new CreateOrderRequest("item-1", 1));
        // audit log call was intercepted but other AuditService methods run normally
    }
}
```

### @TestBean: replace a bean with a hand-written fake (Framework 6.2+)

```java
@SpringBootTest
class InvoiceSchedulerTest {

    @TestBean                        // overrides the Clock bean; field name picks the factory
    Clock clock;

    static Clock clock() {           // static, no args, same name as the field
        return Clock.fixed(Instant.parse("2026-01-31T23:59:00Z"), ZoneOffset.UTC);
    }

    @TestBean(methodName = "com.acme.test.Fakes#inMemoryPaymentGateway", enforceOverride = true)
    PaymentGateway paymentGateway;   // fail the test if no PaymentGateway bean exists

    @Autowired
    InvoiceScheduler scheduler;

    @Test
    void monthEndRun_bills() { /* ... */ }
}
```

`@TestBean`, `@MockitoBean`, and `@MockitoSpyBean` share one bean-override mechanism and
take part in the context cache key, so the same override set reuses a cached context.
A `@TestBean` or `@MockitoBean` override is a finished singleton, so the container's post-processing
does not run on it: no `@Transactional`, `@Cacheable`, `@Retryable`, or method-security
proxy wraps a `@TestBean` or `@MockitoBean` replacement. `@MockitoSpyBean` wraps the original
bean before proxy creation, so its spy still sits behind the AOP proxy.

### RestTestClient with RANDOM_PORT, end to end

```java
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureRestTestClient   // Boot 4: @SpringBootTest alone no longer provides a client
class OrderApiE2ETest {

    @Autowired
    private RestTestClient client; // bound to the random port, real HTTP over TCP

    @Test
    void fullOrderFlow_createsAndRetrieves() {
        CreateOrderRequest request = new CreateOrderRequest("item-1", 2);
        OrderResponse created = client.post().uri("/orders")
            .body(request)
            .exchange()
            .expectStatus().isCreated()
            .expectBody(OrderResponse.class)
            .returnResult().getResponseBody();

        client.get().uri("/orders/{id}", created.getOrderId())
            .exchange()
            .expectStatus().isOk()
            .expectBody(OrderResponse.class)
            .value(order -> assertThat(order.getStatus()).isEqualTo("CONFIRMED"));
    }
}
```

### WebTestClient — Reactive Testing

```java
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ReactiveOrderApiTest {

    @Autowired
    private WebTestClient webTestClient;

    @Test
    void streamOrders_returnsFlux() {
        webTestClient.get()
            .uri("/orders/stream")
            .accept(MediaType.TEXT_EVENT_STREAM)
            .exchange()
            .expectStatus().isOk()
            .expectBodyList(OrderEvent.class)
            .hasSize(5);
    }

    @Test
    void createOrder_returnsCreated() {
        webTestClient.post()
            .uri("/orders")
            .bodyValue(new CreateOrderRequest("item-1", 1))
            .exchange()
            .expectStatus().isCreated()
            .expectBody()
            .jsonPath("$.orderId").isNotEmpty()
            .jsonPath("$.status").isEqualTo("CONFIRMED");
    }
}
```

### Testcontainers — Real PostgreSQL

Reach for `@ServiceConnection` first. It reads the container and contributes every
connection property Boot needs — URL, username, password, and the properties the
migration tool reads — so there is nothing to keep in step by hand:

```java
import org.testcontainers.postgresql.PostgreSQLContainer;   // testcontainers-postgresql 2.x

@Testcontainers
@SpringBootTest
@ActiveProfiles("integration")
class OrderRepositoryContainerTest {

    @Container
    @ServiceConnection                       // Boot derives every connection property
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:19-alpine");

    @Autowired
    private OrderRepository orderRepository;
}
```

`@DynamicPropertySource` is the escape hatch for what `@ServiceConnection` cannot know
— a property that is not a connection detail, or a container with no
`ConnectionDetails` support. Its cost is that the property list is hand-maintained: the
example below wires four properties, and the day someone adds a fifth to production
config the test silently keeps using the old value.

```java
@Testcontainers
@SpringBootTest
@ActiveProfiles("integration")
class OrderRepositoryDynamicPropsTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:19-alpine")
        .withDatabaseName("orders_test")
        .withUsername("test")
        .withPassword("test");

    // DynamicPropertySource runs before Spring context starts
    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        // Force Flyway/Liquibase to run against test container
        registry.add("spring.flyway.url", postgres::getJdbcUrl);
    }

    @Autowired
    private OrderRepository orderRepository;

    @Test
    @Sql("/sql/order_test_data.sql")          // insert before
    @Sql(scripts = "/sql/cleanup.sql",         // delete after
         executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD)
    void complexQuery_worksOnRealPostgres() {
        // Query uses PostgreSQL-specific features (jsonb, array operators)
        List<Order> orders = orderRepository.findOrdersWithJsonbFilter("CONFIRMED");
        assertThat(orders).isNotEmpty();
    }
}
```

### Testcontainers at development time: `SpringApplication.from(...).with(...)`

The same container definitions can back a local run of the app, so `./gradlew bootTestRun`
(or `mvn spring-boot:test-run`) starts PostgreSQL and Kafka in Docker and wires them in
through `@ServiceConnection`, with no local install and no `application-local.yml`:

```java
// src/test/java/com/acme/TestOrderApplication.java
public class TestOrderApplication {
    public static void main(String[] args) {
        SpringApplication.from(OrderApplication::main)       // reuse the real main()
            .with(DevContainers.class)                       // add test-only configuration
            .run(args);
    }
}

// src/test/java/com/acme/DevContainers.java
@TestConfiguration(proxyBeanMethods = false)
@ImportTestcontainers(SharedContainers.class)   // static @Container fields from an interface
class DevContainers {

    @Bean
    @ServiceConnection
    @RestartScope                                // DevTools restart keeps the container and its data
    KafkaContainer kafka() {
        return new KafkaContainer("apache/kafka-native:4.4.0");
    }
}

interface SharedContainers {
    @Container
    @ServiceConnection
    PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:19-alpine");
}
```

`@ImportTestcontainers` imports static `@Container` fields declared elsewhere, so the
integration tests and the dev launcher share one definition. Container beans start before
all other beans and stop after them. With Gradle, `@RestartScope` needs
`spring-boot-devtools` in `testAndDevelopmentOnly` instead of `developmentOnly`, otherwise
`bootTestRun` does not see code changes.

### @Sql — Data Setup and Teardown

```java
@DataJpaTest
class OrderQueryTest {

    @Autowired
    private OrderRepository repo;

    @Test
    @Sql("/test-data/orders.sql")  // runs BEFORE_TEST_METHOD (default)
    void findByStatus_returnsOrders() {
        List<Order> confirmed = repo.findByStatus("CONFIRMED");
        assertThat(confirmed).hasSize(3); // matches data in orders.sql
    }

    // Using @SqlGroup for multiple scripts with different phases
    @Test
    @SqlGroup({
        @Sql(scripts = "/test-data/reference_data.sql"),
        @Sql(scripts = "/test-data/orders.sql"),
        @Sql(scripts = "/test-data/cleanup.sql",
             executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD)
    })
    void complexScenario() { ... }
}
```

### @JsonTest — Serialization Testing

```java
@JsonTest
class OrderResponseJsonTest {

    @Autowired
    private JacksonTester<OrderResponse> json;

    @Test
    void serialize_producesExpectedJson() throws IOException {
        OrderResponse response = OrderResponse.builder()
            .orderId(1L)
            .status("CONFIRMED")
            .createdAt(Instant.parse("2024-01-15T10:00:00Z"))
            .build();

        assertThat(json.write(response))
            .hasJsonPathNumberValue("$.orderId")
            .extractingJsonPathStringValue("$.status").isEqualTo("CONFIRMED")
            .extractingJsonPathStringValue("$.createdAt").isEqualTo("2024-01-15T10:00:00Z");
    }

    @Test
    void deserialize_parsesJson() throws IOException {
        String jsonContent = """
            {"orderId": 1, "status": "CONFIRMED", "createdAt": "2024-01-15T10:00:00Z"}
            """;

        OrderResponse response = json.parseObject(jsonContent);
        assertThat(response.getOrderId()).isEqualTo(1L);
        assertThat(response.getStatus()).isEqualTo("CONFIRMED");
    }
}
```

---

## 7. Real-World Examples

**Controller validation testing**: @WebMvcTest loads only the controller layer. Tests verify that @Valid constraints on request bodies return 400 with structured error responses, and that valid requests are delegated to a @MockitoBean service. No database or service initialization needed — tests run in under 100ms each.

**JPA repository query testing with Testcontainers**: A reporting query uses PostgreSQL window functions and jsonb operators that do not work on H2. @DataJpaTest combined with a static `@ServiceConnection` PostgreSQLContainer in a base test class gives all repository tests a real PostgreSQL instance. Flyway migrations run automatically, matching production schema exactly.

**Kafka integration test**: @SpringBootTest + @EmbeddedKafka starts an in-process Kafka broker. Tests publish messages via KafkaTemplate and assert on database state (after giving the consumer time to process) or use a CountDownLatch in the listener to synchronize. KafkaContainer from Testcontainers is preferred when real broker behavior (e.g., exactly-once, schema registry) must be tested.

**Security testing**: @WebMvcTest includes Spring Security by default. Tests annotated with @WithMockUser(roles="ADMIN") verify secured endpoints return 200 for authorized users, while unauthenticated requests return 401 or 403. @WithSecurityContext creates complex security scenarios (multi-tenant, OAuth tokens).

---

## 8. Tradeoffs

### Test Slice vs Full @SpringBootTest

| Dimension | Slice Test | @SpringBootTest |
|-----------|-----------|----------------|
| Context load time | ~0.5–2s | ~5–30s |
| Context scope | Narrow (one layer) | Full application |
| @MockitoBean frequency | Necessary for missing beans | Optional — real beans available |
| Confidence level | Medium (layer isolation) | High (cross-layer integration) |
| Debugging complexity | Low | Higher |

### H2 vs Testcontainers for @DataJpaTest

| Dimension | H2 (embedded) | Testcontainers (PostgreSQL) |
|-----------|--------------|---------------------------|
| Speed | Very fast (no Docker) | Slower (container startup ~3–5s) |
| Fidelity | Low (dialect differences) | High (matches production) |
| PostgreSQL features | Not supported (jsonb, arrays) | Full support |
| CI dependency | None | Docker required |
| Recommendation | Simple CRUD queries | Complex/PostgreSQL-specific queries |

### @MockitoBean vs Interface Injection

| Dimension | @MockitoBean | Interface + Constructor Injection |
|-----------|----------|----------------------------------|
| Context cache impact | Dirties cache (new context per variation) | No impact |
| Test speed | Slower (new context per MockBean set) | Faster |
| Applicability | When Spring context must see the mock | Unit tests without Spring |
| Best for | Integration tests requiring Spring wiring | Unit tests of service logic |

---

## 9. When to Use / When NOT to Use

### Use @SpringBootTest when:
- Testing cross-layer integration (controller -> service -> repository flow)
- Verifying auto-configuration behavior
- Testing security configuration end-to-end
- Performing smoke tests on application startup

### Use @WebMvcTest when:
- Testing controller routing, validation, exception handling
- Verifying request/response serialization
- Testing Spring Security rules at the controller layer
- Keeping test context minimal for fast feedback

### Use @DataJpaTest when:
- Testing custom JPQL, @Query, derived query methods
- Verifying Flyway/Liquibase migrations (with Testcontainers)
- Testing entity lifecycle callbacks (@PrePersist, @PostLoad)

### Use Testcontainers when:
- Production uses PostgreSQL, MySQL, MongoDB, or Redis (not H2-compatible)
- Testing Kafka consumer/producer integration
- Any test that requires real broker or database behavior

### Do NOT use @DirtiesContext unless necessary:
- It forces a full context reload, typically costing 5–20 seconds
- Prefer @Transactional rollback or @Sql cleanup for test isolation
- Reserve @DirtiesContext for tests that mutate global Spring state (e.g., change ApplicationContext, test @ConditionalOnMissingBean behavior)

### Do NOT use @MockitoBean in a base class shared by many test classes:
- Every class that inherits the @MockitoBean declaration creates a unique context signature
- If 50 test classes share a base class with @MockitoBean(ServiceA), all 50 use the same cached context — this is acceptable
- But if 10 test classes have different @MockitoBean combinations, that is 10 different contexts

---

## 10. Common Pitfalls

### Pitfall 1 — @MockitoBean causes context cache miss, tests slow (broken)

```java
// BROKEN: every test class adds @MockitoBean for a slightly different set of beans
// Each unique combination of @MockitoBeans creates a separate ApplicationContext
// A test suite of 50 classes with varied @MockitoBean combos = 50 context loads = very slow

@SpringBootTest
class OrderServiceTest {
    @MockitoBean EmailService emailService;
    @MockitoBean InventoryService inventoryService;
    // context key: {SpringBootTest, MockBean[EmailService, InventoryService]}
}

@SpringBootTest
class PaymentServiceTest {
    @MockitoBean EmailService emailService;
    @MockitoBean InventoryService inventoryService;
    @MockitoBean AuditService auditService; // one extra MockBean = NEW CONTEXT
}
```

```java
// FIXED: create a shared base test class with all @MockitoBeans
// All subclasses share the same context because they have the same signature

@SpringBootTest
public abstract class BaseIntegrationTest {
    @MockitoBean protected EmailService emailService;
    @MockitoBean protected InventoryService inventoryService;
    @MockitoBean protected AuditService auditService;
    // All subclasses inherit these — same context key — one context load
}

class OrderServiceTest extends BaseIntegrationTest {
    // Uses shared context — no additional context load
}

class PaymentServiceTest extends BaseIntegrationTest {
    // Uses shared context — no additional context load
}
```

### Pitfall 2 — @DataJpaTest with H2 masks PostgreSQL-specific query failures (broken)

```java
// BROKEN: test passes on H2 but fails in production with PostgreSQL
// PostgreSQL uses different SQL syntax: boolean literals are 'true'/'false', not 1/0
// jsonb operators, array_agg, unnest, pg_trgm — none work on H2

@DataJpaTest  // uses H2 by default
class OrderRepositoryTest {

    @Test
    void findByJsonbAttribute_returnsOrders() {
        // This query uses PostgreSQL jsonb: WHERE metadata->>'type' = 'express'
        // On H2: passes because the JPQL falls back to a basic comparison
        // On PostgreSQL in production: native query uses ->> operator, which H2 doesn't support
        List<Order> orders = repo.findExpressOrders(); // silently broken
    }
}
```

```java
// FIXED: replace H2 with a real PostgreSQL via Testcontainers

@DataJpaTest
@Testcontainers
class OrderRepositoryTest {

    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:19-alpine");

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", postgres::getJdbcUrl);
        r.add("spring.datasource.username", postgres::getUsername);
        r.add("spring.datasource.password", postgres::getPassword);
    }

    @Test
    void findByJsonbAttribute_worksOnRealPostgres() {
        List<Order> orders = repo.findExpressOrders(); // tests against actual PostgreSQL
        assertThat(orders).isNotEmpty();
    }
}
```

### Pitfall 3 — @Transactional on test method but verifying state that relies on commit (broken)

```java
// BROKEN: test method is @Transactional, auto-rollback at end
// The OrderService.placeOrder() is also @Transactional
// Both run in the SAME transaction because of Spring's default REQUIRED propagation
// commit never happens during the test
// @AfterEach SQL that checks for ORDER in DB finds nothing because TX not committed

@SpringBootTest
class OrderServiceTest {

    @Autowired OrderService orderService;
    @Autowired OrderRepository orderRepo;

    @Test
    @Transactional // wraps entire test in a transaction — auto-rollback after
    void placeOrder_persistsToDatabase() {
        orderService.placeOrder(new CreateOrderRequest("item-1", 1));
        // orderService.placeOrder() runs in THIS test transaction (REQUIRED propagation)
        // The order IS in the EntityManager cache — findById returns it
        // But: if you verify from a DIFFERENT connection (e.g., Testcontainers container query),
        // it is NOT there — the transaction has not committed
        assertThat(orderRepo.findAll()).hasSize(1); // passes — but misleading
    }
}
```

```java
// FIXED option A: remove @Transactional from the test, use @Sql for cleanup
// The service method commits its own transaction; the test verifies committed state

@SpringBootTest
class OrderServiceTest {

    @Autowired OrderService orderService;
    @Autowired OrderRepository orderRepo;

    @AfterEach
    void cleanup() {
        orderRepo.deleteAll(); // explicit cleanup since no auto-rollback
    }

    @Test
    void placeOrder_persistsToDatabase() {
        orderService.placeOrder(new CreateOrderRequest("item-1", 1));
        // Service committed its transaction; we can now verify real DB state
        assertThat(orderRepo.findAll()).hasSize(1);
    }
}

// FIXED option B: use @Commit to force commit in test (then manual cleanup needed)
@Test
@Transactional
@Commit // commits the transaction — use only when you need to verify external DB state
void placeOrder_verifyFromExternalConnection() {
    orderService.placeOrder(new CreateOrderRequest("item-1", 1));
    // After @Commit, the data is visible to other connections
}
```

### Pitfall 4 — @WebMvcTest missing security configuration (broken)

```java
// BROKEN: @WebMvcTest includes Spring Security
// If SecurityConfig references UserDetailsService bean (not loaded by @WebMvcTest),
// context fails to start with NoSuchBeanDefinitionException

@WebMvcTest(OrderController.class)
class OrderControllerTest {
    @Autowired MockMvc mockMvc;
    // Missing: @MockitoBean UserDetailsService — SecurityConfig requires it
    // Result: ApplicationContext fails to initialize
}
```

```java
// FIXED: @MockitoBean all beans required by SecurityConfig within the test slice

@WebMvcTest(OrderController.class)
class OrderControllerTest {

    @Autowired MockMvc mockMvc;
    @MockitoBean OrderService orderService;
    @MockitoBean UserDetailsService userDetailsService; // required by SecurityConfig

    @Test
    @WithMockUser(username = "user", roles = "USER")
    void getOrder_authenticated_returns200() throws Exception {
        given(orderService.getOrder(1L)).willReturn(Order.builder().id(1L).build());
        mockMvc.perform(get("/orders/1"))
            .andExpect(status().isOk());
    }

    @Test
    void getOrder_unauthenticated_returns401() throws Exception {
        mockMvc.perform(get("/orders/1"))
            .andExpect(status().isUnauthorized());
    }
}
```

### Pitfall 5 — Slow tests due to @DirtiesContext overuse (broken)

```java
// BROKEN: @DirtiesContext on every test class forces a context reload for every class
// A suite of 30 classes with @DirtiesContext each + 10s context load = 300 seconds overhead

@SpringBootTest
@DirtiesContext // used carelessly "to ensure clean state"
class OrderServiceTest { ... }

@SpringBootTest
@DirtiesContext
class PaymentServiceTest { ... }
```

```java
// FIXED: use @Transactional for DB state isolation; @Sql for data cleanup
// Reserve @DirtiesContext ONLY for tests that genuinely mutate Spring context state
// (e.g., modifying application context beans, testing @RefreshScope, CacheManager eviction)

@SpringBootTest
@Transactional // auto-rollback: each test gets a clean DB state
class OrderServiceTest {
    // No @DirtiesContext needed — @Transactional rollback ensures isolation
    // Context is shared and reused across all test classes with matching configuration
}
```

---

## 11. Technologies & Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| spring-boot-test | Core Boot test support | @SpringBootTest, test slices, RestTestClient auto-configuration |
| `RestTestClient` | Fluent HTTP test client for the servlet stack | Framework 7's non-reactive `WebTestClient`; no reactive dependency needed |
| `@AutoConfigureMockMvc` | Adds MockMvc to a `@SpringBootTest` | **Required** in Boot 4 — `@SpringBootTest` alone no longer provides MockMvc |
| `@ServiceConnection` | Wires a Testcontainer's connection details into the context | Replaces hand-maintained `@DynamicPropertySource` for supported containers |
| `MockMvcTester` | AssertJ entry point for MockMvc | Framework 6.2+; injected by `@AutoConfigureMockMvc`/`@WebMvcTest` when AssertJ is present |
| `@TestBean` | Replace a bean with a static factory's result | Framework 6.2+; Spring-only, no Mockito |
| `SpringApplication.from` | Run the app locally against Testcontainers | `bootTestRun` / `spring-boot:test-run`; `@ImportTestcontainers`, `@RestartScope` |
| spring-test | MVC test, context management, bean overrides | MockMvc, @Sql, @DirtiesContext, @MockitoBean, @MockitoSpyBean |
| JUnit 6 (Jupiter) | Test runner | @Test, @ParameterizedTest, @BeforeEach, @ExtendWith |
| Mockito | Mocking and verification | @Mock, @Spy, BDDMockito; the inline mock maker is the default since 5.0, so `final` classes mock with plain mockito-core |
| AssertJ | Fluent assertions | Preferred over Hamcrest in Spring Boot tests |
| Testcontainers 2.x | Real external services in Docker | `testcontainers-postgresql` etc.; classes live in `org.testcontainers.<module>` (e.g. `org.testcontainers.postgresql.PostgreSQLContainer`); JUnit 4 support removed |
| WireMock | HTTP mock server | Mocking external REST APIs with real HTTP |
| H2 | Embedded in-memory DB | @DataJpaTest default; avoid for PostgreSQL-specific features |
| @EmbeddedKafka | In-process Kafka broker | Lighter than Testcontainers for basic Kafka tests |
| spring-security-test | Security testing utilities | @WithMockUser, @WithSecurityContext |
| JSONPath (json-path) | JSON assertion in MockMvc | .andExpect(jsonPath("$.field").value(...)) |

---

## 12. Interview Questions with Answers

**Q: What is the difference between @MockitoBean and @Mock in Spring Boot tests?**
**Short:** @Mock creates a plain Mockito mock with no Spring context; @MockitoBean also registers it into the context.
@Mock is a pure Mockito annotation that creates a mock object managed by MockitoExtension — it has no interaction with the Spring ApplicationContext. @MockitoBean creates a Mockito mock AND registers it as a Spring bean, replacing any existing bean of that type in the ApplicationContext. Use @Mock in pure unit tests with no Spring context. Use @MockitoBean in integration tests where the mock must be injected into Spring-managed beans via the context. The critical side-effect of @MockitoBean is that it changes the ApplicationContext configuration signature, preventing the test from sharing a cached context with tests that do not have that @MockitoBean.

**Q: How does Spring Boot test context caching work, and what breaks it?**
**Short:** Spring caches ApplicationContext instances keyed by config; identical keys let test classes reuse one context.
Spring caches ApplicationContext instances keyed by the set of configuration parameters: @SpringBootTest properties, @ActiveProfiles, @MockitoBean and @MockitoSpyBean overrides, @DynamicPropertySource methods, the configuration classes or locations, and any @ContextConfiguration overrides. The test class's own name and package are not part of the key. If two test classes have identical configuration keys, the second class reuses the first class's context — no new Spring startup. What breaks the cache: @DirtiesContext (explicitly invalidates the cached context), different @MockitoBean combinations (different key = different context), @ActiveProfiles differences, and adding @SpringBootTest(properties="...") with different values. In a large test suite, counting unique contexts is a key performance task: set `logging.level.org.springframework.test.context.cache=DEBUG` and the cache logs its size, hit count and miss count. Each miss is one more context startup. The cache holds 32 contexts by default (`spring.test.context.cache.maxSize`).

**Q: Explain the difference between @SpringBootTest(webEnvironment=MOCK) and RANDOM_PORT.**
**Short:** MOCK loads a mock servlet environment with no real socket; RANDOM_PORT starts a real embedded Tomcat.
MOCK (the default) loads the full WebApplicationContext but creates a MockServletEnvironment rather than starting a real embedded Tomcat server. No TCP socket is opened. MockMvc operates directly against the DispatcherServlet in memory — no real HTTP is involved. This is faster and simpler. RANDOM_PORT starts a real embedded Tomcat on a randomly selected available port (accessible via @LocalServerPort). HTTP requests go through real TCP sockets, through real Tomcat thread pools, through real HTTP parsing. Use MOCK for most integration tests. Use RANDOM_PORT when testing HTTP-level concerns (redirect handling, HTTPS, actual HTTP headers, WebSocket upgrades, RestTestClient calls).

**Q: What is the purpose of @WebMvcTest and what does it NOT load?**
**Short:** @WebMvcTest loads only the MVC layer and Security, leaving services, repositories, and unrelated auto-config unloaded.
@WebMvcTest loads the Spring MVC layer: @Controller, @ControllerAdvice, @JacksonComponent, Converter, Filter, and WebMvcConfigurer beans. It also loads Spring Security if present. It does NOT load @Service, @Repository, @Component beans, or auto-configuration unrelated to MVC (DataSource, JPA, Kafka, etc.). This makes @WebMvcTest contexts fast to initialize — typically under 2 seconds. Because services and repositories are not loaded, all dependencies of the controller must be provided as @MockitoBean. @WebMvcTest is the primary tool for testing controller routing, request validation, exception handler responses, and Spring Security rules at the HTTP layer.

**Q: How does @DataJpaTest configure the database, and when should you override it?**
**Short:** @DataJpaTest auto-configures an embedded H2 database and rolls back each test's transaction for isolation.
@DataJpaTest auto-configures an embedded H2 in-memory database by default. It loads JPA auto-configuration, @Entity classes, and Spring Data JPA repositories. It does NOT load @Service or web-layer beans. Each test method is wrapped in a transaction that is rolled back at the end, ensuring isolation. Use a real database when your queries use PostgreSQL-specific features (jsonb, window functions, pg_trgm, array operators) that H2 does not support. Since Boot 3.4 the default, Replace.NON_TEST, keeps a DataSource from a Testcontainers @ServiceConnection or @DynamicPropertySource, so no override is needed. Add @AutoConfigureTestDatabase(replace=NONE) only for a shared PostgreSQL instance set through plain properties.

**Q: What is @MockitoSpyBean and when should you use it instead of @MockitoBean?**
**Short:** @MockitoSpyBean wraps a real bean so only stubbed methods are intercepted while the rest delegate to the original.
@MockitoSpyBean wraps an existing real Spring bean with a Mockito spy. Unlike @MockitoBean (which replaces the bean with a pure mock that returns null by default), @MockitoSpyBean keeps the real implementation — only stubbed methods are intercepted, all others delegate to the real object. Use @MockitoSpyBean when you want to verify interactions on a real bean (verify it was called with specific arguments) but do not want to replace its behavior. Use it also when you want to override only one method of a complex real bean. The performance implication is the same as @MockitoBean — it creates a unique ApplicationContext configuration, potentially breaking context caching.

**Q: How do you test a @Transactional service method to verify that it actually commits to the database?**
**Short:** Remove @Transactional from the test (or add @Commit) since the annotation otherwise rolls back every change.
By default, if the test method is annotated with @Transactional, it participates in the same transaction as the service method (via REQUIRED propagation), and the entire transaction is rolled back at test completion. The data appears in the EntityManager cache during the test but is never committed. To verify a real DB commit: remove @Transactional from the test method (use @Sql or @AfterEach for cleanup instead), or add @Commit to force the transaction to commit. For critical tests that verify ACID properties or trigger database constraints (unique index violations, cascades), remove @Transactional from the test and rely on explicit cleanup. Use @Transactional on tests only when you explicitly want auto-rollback isolation.

**Q: How do Testcontainers containers integrate with Spring Boot's ApplicationContext startup?**
**Short:** A static @DynamicPropertySource method registers container-derived properties before the context starts.
@DynamicPropertySource is a static method annotated with @DynamicPropertySource that runs before the Spring ApplicationContext is created. It receives a DynamicPropertyRegistry where you can add properties whose values come from the container (getJdbcUrl(), getMappedPort(), etc.). Because the container is a @Container static field (lifecycle tied to the test class or suite), it starts before the @DynamicPropertySource method runs, and the Spring context starts after, using the correct container-assigned ports. For sharing containers across the entire test suite (avoiding restart per class), use a base test class with a @Container static field and inherit it. Spring Boot 3.1+ also supports a ServiceConnection abstraction that eliminates @DynamicPropertySource boilerplate.

**Q: What is the risk of using @MockitoBean in a base test class?**
**Short:** A base class's @MockitoBean is shared by all subclasses, maximizing cache hits but risking overly broad mocking.
When @MockitoBean is in a base class, every test class that extends that base shares the same @MockitoBean declaration. This is actually desirable — it means all those test classes use the same ApplicationContext key, which maximizes cache hits. The risk is that the base class's @MockitoBean declarations may be overly broad: mocking beans that some tests want to be real, forcing every subclass to work with mocked versions of those beans. A secondary risk is that adding @MockitoBean to the base class invalidates the cache for all existing tests that previously shared a context without that @MockitoBean. Design the base class carefully — it should contain the minimal set of @MockitoBeans that all subclasses require.

**Q: How do you test asynchronous behavior (e.g., @Async methods or Kafka consumers) in Spring Boot?**
**Short:** Block on the async result with Awaitility or a CountDownLatch instead of Thread.sleep, which makes tests brittle.
For @Async methods, inject the result as a CompletableFuture and call .get(timeout, TimeUnit) to block until completion, or use Awaitility (await().atMost(5, SECONDS).until(() -> condition)). Never use Thread.sleep() — it makes tests brittle. For Kafka consumers in @SpringBootTest with @EmbeddedKafka or Testcontainers, publish a message via KafkaTemplate and use Awaitility to poll the database or a CountDownLatch in the listener for up to a few seconds. The CountDownLatch approach: inject a test-controlled CountDownLatch into the listener bean, decrement it when a message is processed, and await it in the test. Reset the latch with @BeforeEach.

**Q: What is MockMvc's jsonPath() assertion and what library powers it?**
**Short:** jsonPath() applies XPath-like expressions to JSON via the Jayway JsonPath library to assert response fields.
jsonPath() uses the Jayway JsonPath library (json-path), which applies XPath-like path expressions to JSON documents. Common patterns: jsonPath("$.field").value("expected") for exact match, jsonPath("$.array").isArray() for type check, jsonPath("$.array", hasSize(3)) for collection size (using Hamcrest matcher), jsonPath("$.nested.field").exists() for presence check. For testing large or complex JSON structures, prefer ResponseBody.content().json("{}") with AssertJ or rest-assured's JsonPath. Avoid overly specific jsonPath assertions on fields that frequently change (e.g., timestamps, generated IDs) — use isNotEmpty() or exists() instead of exact value matching for volatile fields.

**Q: What does @Sql do and how does it differ from using @BeforeEach with JdbcTemplate?**
**Short:** @Sql declaratively runs a classpath SQL script at a given phase, while @BeforeEach with JdbcTemplate is imperative.
@Sql executes SQL scripts against the test database at a specified execution phase (BEFORE_TEST_METHOD by default, or AFTER_TEST_METHOD for cleanup). It is declarative — the script file is loaded from the classpath and executed as a unit. @BeforeEach with JdbcTemplate is imperative — Java code constructs and executes SQL statements. @Sql is preferred for complex test data setup (large INSERT scripts, schema changes) because the SQL is readable, version-controlled, and reusable across tests. @BeforeEach with JdbcTemplate is preferred when test data depends on runtime values or when you want type-safe construction of test records using repositories. Both approaches work — choose based on data complexity.

**Q: How does @RestClientTest differ from @WebMvcTest?**
**Short:** @WebMvcTest tests the server side of requests; @RestClientTest tests outbound calls via a MockRestServiceServer.
@WebMvcTest tests the server side — it loads the DispatcherServlet and tests how your controllers respond to incoming requests. @RestClientTest tests the client side — it loads beans that make outgoing HTTP calls through RestClient.Builder or RestTemplateBuilder, and provides a MockRestServiceServer to stub and verify those outbound calls. Use @RestClientTest when testing service beans that call external REST APIs, verifying that they construct the correct HTTP requests, handle error responses correctly (404 -> NotFoundException, 503 -> retry), and deserialize responses properly. It does NOT load controllers, services unrelated to the HTTP client, or the JPA layer.

**Q: Explain the difference between a static @Container field and an instance @Container field in Testcontainers.**
**Short:** A static @Container field starts once per class and is shared; a non-static field restarts per test method.
A static @Container field is started once before any test in the class runs and stopped after the last test completes (lifecycle: test class). All test methods in the class share the same container instance. A non-static @Container field is started before each test method and stopped after each — creating and destroying a container per test. Non-static containers are slower but provide complete isolation. In practice, use static containers for performance, and rely on @Transactional rollback or @Sql cleanup scripts for data isolation between tests. For one container across multiple test classes, start it in a static initializer of a shared base class (the singleton container pattern) and let Ryuk remove it when the JVM exits.

**Q: What is @JsonTest and what does it actually configure?**
**Short:** @JsonTest loads only Jackson (or Gson/Jsonb) auto-configuration and @JacksonComponent beans for JSON assertions.
@JsonTest loads a minimal Spring ApplicationContext containing only Jackson (or Gson, or Jsonb) auto-configuration and any @JacksonComponent beans and JacksonModule beans you have defined. It does NOT load controllers, services, repositories, or any other infrastructure. It provides JacksonTester<T>, GsonTester<T>, etc. for fluent assertion on serialized and deserialized JSON. Use @JsonTest to verify custom serializers, custom deserializers, Jackson module configuration (e.g., a custom JacksonModule, mixins), and @JsonProperty mappings. This is far faster than loading a full context to test JSON behavior and catches serialization regressions early.

**Q: How do you use @WithMockUser and @WithSecurityContext in security tests?**
**Short:** @WithMockUser injects a preset authenticated principal; @WithSecurityContext builds a custom SecurityContext.
@WithMockUser populates the Spring Security SecurityContext with a UsernamePasswordAuthenticationToken containing the specified username, password, and roles before the test method executes. The roles are automatically prefixed with ROLE_ (so roles="USER" creates ROLE_USER). Use it to test secured endpoints in @WebMvcTest without an actual authentication flow. @WithSecurityContext is lower-level — you implement a WithSecurityContextFactory that builds a SecurityContext from a custom annotation. Use @WithSecurityContext when you need non-standard authentication types (OAuth2 tokens, JWT claims, multi-tenant principal objects) that @WithMockUser cannot express.

**Q: Why does an existing `@SpringBootTest` suddenly fail to inject MockMvc on Spring Boot 4?**
**Short:** Boot 4 stopped auto-providing MockMvc from @SpringBootTest; you must add @AutoConfigureMockMvc explicitly.

Because `@SpringBootTest` no longer provides any MockMvc support on its own — the migration guide is explicit about it — so a test class that was injecting `MockMvc` on Boot 3 gets a context that has no such bean. The fix is one annotation: add `@AutoConfigureMockMvc` alongside `@SpringBootTest`. The reason it is worth calling out rather than filing as a papercut is the failure's shape: it is an injection failure across potentially hundreds of test classes at once, arriving in the same upgrade as JSpecify compile errors and package relocations, so it reads as part of a much larger breakage than it is. The sibling change is that `@SpringBootTest` also no longer hands you an HTTP test client implicitly: add `@AutoConfigureRestTestClient` to inject a `RestTestClient`, the same one-annotation logic. A suite that keeps `TestRestTemplate` needs `@AutoConfigureTestRestTemplate` plus the `spring-boot-resttestclient` and `spring-boot-restclient` dependencies. The failure shows at runtime and not at compile time because the `MockMvc` type still exists on the classpath; only the bean is gone. Test slices such as `@WebMvcTest` are unaffected — they always configured MockMvc deliberately, which is exactly the explicitness Boot 4 is generalising.

**Q: What is `RestTestClient` and when would you use it over `WebTestClient` or `TestRestTemplate`?**
**Short:** RestTestClient is Framework 7's non-reactive WebTestClient — the same fluent API for a servlet app without dragging in a reactive dependency.

`RestTestClient` gives the servlet stack `WebTestClient`'s fluent, chained assertion style without the reactive machinery underneath. Before it existed, testing a Spring MVC endpoint over real HTTP meant either `TestRestTemplate`, whose API is the older imperative one and whose assertions read as a pile of `assertThat` calls on a `ResponseEntity`, or pulling `WebTestClient` and therefore Reactor into a project with no other reactive code just to get the nicer API. `RestTestClient` removes that trade. Keep `WebTestClient` for genuinely reactive applications, where it also tests the reactive pipeline; move `TestRestTemplate` suites to `RestTestClient`, because Boot 4.2 deprecates `TestRestTemplate` for removal in 4.4. For new servlet-stack HTTP tests on Framework 7, `RestTestClient` is the default. It sits alongside `MockMvc` rather than replacing it — `MockMvc` still tests the dispatcher without a server, `RestTestClient` tests over a real port.

**Q: When should `@ServiceConnection` replace `@DynamicPropertySource`, and when can it not?**
**Short:** Use @ServiceConnection for any supported container — it derives every connection property, where @DynamicPropertySource is a hand-maintained list that silently drifts.

Use `@ServiceConnection` whenever the container supports it, which covers the common ones — Postgres, MySQL, Redis, Kafka, Mongo. It reads the running container and contributes every connection detail Boot needs, so the test has no property list to maintain. `@DynamicPropertySource` is the older mechanism and its cost is precisely that hand-maintained list: a test that wires four properties keeps working while production config grows a fifth, and it fails silently by testing against the wrong value rather than failing loudly. Where `@DynamicPropertySource` is still correct is anything that is not a connection detail — a feature flag, a timeout, a bucket name computed at runtime — and any container with no `ConnectionDetails` support, where nothing can derive the properties for you. The two compose, so the practical pattern is `@ServiceConnection` for the connection and `@DynamicPropertySource` for the handful of extras, rather than one or the other.

**Q: What does `MockMvcTester` change compared with `MockMvc.perform(...).andExpect(...)`?**
**Short:** MockMvcTester (Framework 6.2+) builds requests fluently and asserts with AssertJ, with no throws Exception, completed async results, and typed JSON conversion.
`MockMvcTester` runs the same in-process `DispatcherServlet` as `MockMvc`; only the API differs. Requests are built with `mvc.get().uri(...)` and passed straight to `assertThat(...)`, which offers `hasStatusOk()`, `hasStatus(HttpStatus.CREATED)`, `bodyJson().extractingPath("$.x")`, and `bodyJson().convertTo(Order.class)`. Tests need no static Hamcrest imports and no `throws Exception`, and a `DeferredResult` or `Callable` handler is complete before assertions run, so no `asyncDispatch`. A failed request does not throw: assert `hasFailed()` and inspect `failure()`. That holds for an unresolved handler exception too, but then status and body assertions throw because the exchange never completed. Boot's `@AutoConfigureMockMvc` and `@WebMvcTest` inject a `MockMvcTester` when AssertJ is present; otherwise create it with `MockMvcTester.from(wac)` or `MockMvcTester.of(controller)`. Both APIs can live in one suite.

**Q: How do you run a Spring Boot app locally against the same Testcontainers your integration tests use?**
**Short:** Add a test-scoped main that calls SpringApplication.from(App::main).with(ContainersConfig.class) and run it with bootTestRun or spring-boot:test-run.
Create `src/test/java/.../TestMyApplication` whose `main` calls `SpringApplication.from(MyApplication::main).with(MyContainers.class).run(args)`. `MyContainers` is a `@TestConfiguration` with `@Bean @ServiceConnection` container methods, or `@ImportTestcontainers(SharedContainers.class)` to reuse static `@Container` fields that the integration tests already declare. Run it with Gradle `bootTestRun` or Maven `spring-boot:test-run`; Boot starts the containers before other beans and wires their connection details, so no developer installs PostgreSQL or Kafka and no `application-local.yml` drifts from test config. Mark container beans `@RestartScope` so a DevTools restart keeps the running container and its data; with Gradle that needs devtools in `testAndDevelopmentOnly`.

**Q: A `@TestBean` replaces a `@Transactional` service in a test, and its writes are no longer rolled back on exception. Why?**
**Short:** @TestBean and @MockitoBean register the replacement as a manual singleton that skips post-processing, so no transaction, cache, retry, or security proxy wraps it.
`@TestBean` and `@MockitoBean` (Framework 6.2+) use the `REPLACE` strategy and register their replacement directly as a manual singleton. That bypasses the bean post-processors that create AOP proxies, so `@Transactional`, `@Cacheable`, `@Retryable`, and `@PreAuthorize` on the replaced bean's class do nothing for the replacement. `@MockitoSpyBean` differs: its `WRAP` strategy runs before proxy creation, so the AOP proxy is still built and wraps the spy. A fake that writes through a repository therefore runs each repository call in its own transaction, and a later exception does not undo earlier writes. Keep `@TestBean` for leaf collaborators with no cross-cutting behavior (a `Clock`, a payment gateway, an HTTP client), and test transactional behavior against the real bean with Testcontainers. `@TestBean` finds a static no-arg factory named after the field, or the one named in `methodName` (including `com.acme.Fakes#method`), and `enforceOverride = true` fails the test when no bean of that type exists.

---

## 13. Best Practices

**Follow the test pyramid**: Write many unit tests (no Spring context, fast), fewer slice tests (@WebMvcTest, @DataJpaTest, medium speed), and even fewer full @SpringBootTest integration tests. The majority of test runtime should be at the unit level.

**Maximize context cache hits**: Design test base classes with a canonical set of @MockitoBeans so that all integration tests sharing the same set reuse one context. Set `logging.level.org.springframework.test.context.cache=DEBUG` and read the miss count to count unique context loads.

**Never use H2 for PostgreSQL-specific features**: Discover query compatibility issues in tests, not production. Use a Testcontainers @ServiceConnection database whenever queries use database-specific syntax. Since Boot 3.4 @DataJpaTest keeps it without @AutoConfigureTestDatabase(replace=NONE).

**Use Awaitility for async assertions**: Replace Thread.sleep() with Awaitility's await().atMost(10, SECONDS).until(() -> assertion). This avoids test timing fragility and documents the expected completion window explicitly.

**Prefer AssertJ over Hamcrest**: AssertJ provides better IDE completion, better failure messages, and a fluent API consistent with modern Java. Spring Boot's starter-test includes AssertJ.

**Name test methods descriptively**: Follow the pattern `methodUnderTest_condition_expectedBehavior`: e.g., `placeOrder_insufficientInventory_throwsException`. This makes CI failure reports immediately actionable.

**Use @Sql over @BeforeEach for complex data setup**: SQL scripts are readable, version-controlled alongside the schema, and independent of Java object mapping. Reserve @BeforeEach for dynamic test data that depends on runtime-generated values.

**Test exception paths explicitly**: Verify that 400/404/500 responses include the correct error structure, not just the status code. Exception handlers are frequently broken silently when adding new error types.

**Verify MockMvc interactions on @MockitoBeans**: After asserting the response, verify that the service mock was called with the expected arguments using BDDMockito.then(service).should().methodName(argCaptor.capture()). This prevents controllers from returning hardcoded responses while ignoring service delegation.

**Separate integration tests from unit tests**: Use Maven Failsafe plugin with a naming convention (IT suffix) to run integration tests separately from unit tests. This allows fast local feedback (unit tests in <10s) and comprehensive CI validation (integration tests in 2–5 minutes).

---

## 14. Case Study

### Problem: Slow Test Suite Blocking CI Pipeline

A Spring Boot microservice had 180 test classes. The CI pipeline was taking 22 minutes to run the test suite, blocking developer productivity. The root causes were:

1. Every test class annotated with @SpringBootTest was creating its own ApplicationContext because each had a slightly different combination of @MockitoBeans — 47 unique context configurations across 180 test classes.
2. 15 @DataJpaTest classes used H2 but the service was running on PostgreSQL. Several queries with PostgreSQL-specific operators were passing on H2 but failing in production with syntax errors.
3. 8 test classes used @DirtiesContext to ensure clean state after tests, each forcing a context reload.
4. Async consumer tests used Thread.sleep(2000) to wait for Kafka message processing — adding 2 seconds per test.

### Analysis

The team ran the test suite with JVM test logging enabled and counted ApplicationContext creation events:
- 47 unique context keys were found
- 12 were caused by @MockitoBean(EmailService.class) appearing in some classes but not others
- 8 were caused by @DirtiesContext
- Context startup averaged 8 seconds: 47 * 8s = 376 seconds of context startup alone

**In plain terms.** "CI time is not driven by how many tests you have — it is driven by
how many *distinct context configurations* you have, because the cache key is the
configuration, not the class." 180 test classes cost nothing extra; the 47 unique keys
are the entire bill.

| Term | What it is |
|------|------------|
| `180` | Test classes. Does not appear in the cost formula at all |
| `47` | Unique context keys — distinct combinations of config, profiles, and `@MockitoBean` sets |
| `8s` | Measured average time to build one `ApplicationContext` |
| `47 x 8s` | Total context-building cost; every cache *miss* pays the full 8 seconds |
| cache hit | A class reusing an existing key pays `0s` — this is why key count is what matters |

**Walk one example.** Trace where the 22-minute pipeline actually goes:

```
                          keys   x  8s   =  context cost     share of 22 min (1320s)
  before consolidation      47      8      376 s               28.5%
  after  consolidation       3      8       24 s                1.8%
                                          -------
  saved by key reduction                  352 s   = 5.9 minutes

  plus Thread.sleep removal      46 s -> ~3 s     =   43 s
                                                  -------
  measured end result       22 min -> 4.5 min     = 79.5% reduction
```

Note that reducing 47 keys to 3 does not delete a single test — the same 180 classes
run, they just share three contexts. The saving is pure cache-hit rate.

**Why one stray `@MockitoBean` costs 8 seconds.** The context cache key includes the set of
mocked bean types, so `@MockitoBean(EmailService.class)` on some classes and not others
splits one key into two. That is the mechanism behind the 12 keys attributed to
`EmailService` above: a one-line annotation difference is indistinguishable, to the
cache, from a completely different application.

### Fix 1 — Consolidate @MockitoBeans in a base class

```java
@SpringBootTest
@ActiveProfiles("test")
public abstract class BaseIntegrationTest {
    @MockitoBean EmailService emailService;
    @MockitoBean NotificationService notificationService;
    @MockitoBean PaymentGatewayClient paymentGatewayClient;
    // All integration test classes extend this
}
// Result: 47 context variations reduced to 3 (base, slice tests, no-mock unit-style)
// Context loads: 3 * 8s = 24s instead of 376s
```

### Fix 2 — Replace H2 with Testcontainers PostgreSQL for repository tests

```java
// Single shared PostgreSQL container via base class
@DataJpaTest
public abstract class BaseRepositoryTest {
    @Container
    static final PostgreSQLContainer POSTGRES =
        new PostgreSQLContainer("postgres:19-alpine").withReuse(true); // Testcontainers reuse
    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        r.add("spring.datasource.username", POSTGRES::getUsername);
        r.add("spring.datasource.password", POSTGRES::getPassword);
    }
}
// Result: 5 query bugs discovered and fixed that were passing silently on H2
```

### Fix 3 — Remove @DirtiesContext, use @Transactional

All 8 tests using @DirtiesContext were using it to "ensure clean state." In 6 of 8 cases, @Transactional with auto-rollback achieved the same result. The remaining 2 tests were testing CacheManager eviction, which genuinely required context state changes — those were kept with @DirtiesContext and isolated in a separate test class.

### Fix 4 — Replace Thread.sleep() with Awaitility

```java
// Before: Thread.sleep(2000) in 23 Kafka consumer tests = 46 seconds
// After:
await().atMost(5, SECONDS)
       .pollInterval(100, MILLISECONDS)
       .until(() -> orderRepo.findByStatus("PROCESSED").size() == 1);
// Average actual wait: 150ms. No wasted time.
```

### Results

| Metric | Before | After |
|--------|--------|-------|
| CI pipeline duration | 22 minutes | 4.5 minutes |
| Unique context loads | 47 | 3 |
| Production query bugs caught by tests | 0 | 5 |
| Thread.sleep() wasted time | 46 seconds | ~3 seconds |
| @DirtiesContext invocations | 8 | 2 |

The key insight was that test performance is a first-class concern. Every @MockitoBean and @DirtiesContext annotation has a measurable cost in context load time. Treating the test architecture with the same intentional design as production code — shared base classes, canonical context configurations, realistic databases — reduced CI time by 80% without reducing test coverage.

---

**Expanded Case Study: Test Strategy for a Multi-Tenant Order Management System**

**Scenario:** An order management system (OMS) for a B2B marketplace has 14 Spring MVC controllers, 6 Spring Data JPA repositories, 2 Kafka listeners, 1 scheduled batch job, and 3 external REST integrations (inventory, shipping, payment). The team ships twice weekly. Full `@SpringBootTest` context starts in 45 seconds and takes 12 minutes for the full suite — CI is a bottleneck. The goal: restructure the test pyramid so CI finishes under 4 minutes without sacrificing coverage.

**Scale:** 14 controllers, 6 repos, 3 external clients, 1 batch job, 2 Kafka listeners → 3 test layers × ~150 tests each = ~450 tests total.

Test pyramid for the OMS:

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    E2E["E2E / Contract tests (5)\nTestcontainers (Postgres+Kafka full)\n~45s each, run nightly"]
    INT["Integration tests (120)\n@WebMvcTest, @DataJpaTest\nMockMvc + Testcontainers (single DB)\n~3s each"]
    UNIT["Unit tests (350)\nPlain JUnit 6 + Mockito\nno Spring context, ~20ms each"]

    E2E --> INT --> UNIT

    class E2E mathOp
    class INT train
    class UNIT io
```

Total CI target: (350 × 20ms) + (120 × 3s) + (5 × 45s) = 7s + 360s + 225s ≈ 10min. After slicing: (350 × 20ms) + (120 × 1.5s) + (5 × 45s) = 7s + 180s + 225s ≈ 6.9min. With context caching: reduces to ~4min.

**The idea behind it.** "Total suite time is the sum, per pyramid layer, of test count
times per-test cost — so the layer you must attack is whichever product is largest, not
whichever layer has the most tests." Here the 350 unit tests are 74% of the test *count*
(350 of 475) but 1% of the *time*.

| Term | What it is |
|------|------------|
| `350 × 20ms` | Unit layer: many tests, no Spring context, negligible per-test cost |
| `120 × 3s` | Integration layer: test slices. The dominant term before optimization |
| `5 × 45s` | E2E layer: few tests, full Testcontainers stack, expensive each |
| `3s → 1.5s` | Effect of slicing (`@WebMvcTest`/`@DataJpaTest` instead of `@SpringBootTest`) |
| the sum | Wall-clock only if tests run serially; parallel executors divide it |

**Walk one example.** Which layer is worth optimizing:

```
  layer          count   each      subtotal    share of 592s
  unit             350    0.020s       7 s        1.2%
  integration      120    3.000s     360 s       60.8%
  e2e                5   45.000s     225 s       38.0%
                                    -------
  total                              592 s  = 9.87 min  (~10 min)

  halving the integration layer (3.0s -> 1.5s):
    120 x 1.5s = 180 s   ->   total 412 s = 6.87 min  (~6.9 min)
    saved 180 s = 3.0 min for one change

  halving the unit layer instead (20ms -> 10ms):
    350 x 0.010s = 3.5 s ->   saved 3.5 s.  Not worth doing.
```

The integration row is 60.8% of the budget on 25% of the tests — that is where slicing
pays. Optimizing the 350 unit tests, the layer that *looks* biggest, would buy back
three and a half seconds.

**Controller layer — @WebMvcTest with @MockitoBean:**

```java
@WebMvcTest(OrderController.class)
@AutoConfigureMockMvc
class OrderControllerTest {

    @Autowired
    MockMvc mockMvc;

    @Autowired
    ObjectMapper objectMapper;

    @MockitoBean
    OrderService orderService;

    @MockitoBean
    JwtDecoder jwtDecoder;      // collaborator SecurityConfig needs; never mock the @Configuration itself

    @Test
    @WithMockUser(roles = "BUYER")
    void createOrder_validRequest_returns201() throws Exception {
        var request = new CreateOrderRequest("tenant-1", List.of("sku-42"), 2);
        var response = new OrderResponse(UUID.randomUUID(), "PENDING");

        given(orderService.createOrder(any())).willReturn(response);

        mockMvc.perform(post("/orders")
                   .contentType(APPLICATION_JSON)
                   .content(objectMapper.writeValueAsString(request)))
               .andExpect(status().isCreated())
               .andExpect(jsonPath("$.status").value("PENDING"));

        verify(orderService).createOrder(argThat(r ->
            r.tenantId().equals("tenant-1") && r.quantity() == 2));
    }

    @Test
    void createOrder_unauthenticated_returns401() throws Exception {
        mockMvc.perform(post("/orders").contentType(APPLICATION_JSON)
                   .content("{}"))
               .andExpect(status().isUnauthorized());
    }
}
```

**Repository layer — @DataJpaTest with Testcontainers:**

```java
@DataJpaTest
@Testcontainers
class OrderRepositoryTest {

    @Container
    static PostgreSQLContainer postgres =
        new PostgreSQLContainer("postgres:19")
            .withDatabaseName("oms_test");

    @DynamicPropertySource
    static void configure(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", postgres::getJdbcUrl);
        r.add("spring.datasource.username", postgres::getUsername);
        r.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired OrderRepository repo;
    @Autowired TestEntityManager em;

    @Test
    void findByTenantId_returnsOnlyTenantOrders() {
        em.persistAndFlush(new Order("tenant-A", "PENDING"));
        em.persistAndFlush(new Order("tenant-B", "SHIPPED"));

        List<Order> result = repo.findByTenantId("tenant-A");

        assertThat(result).hasSize(1)
            .extracting(Order::getTenantId).containsOnly("tenant-A");
    }
}
```

**Kafka listener — @SpringBootTest with EmbeddedKafka:**

```java
@SpringBootTest
@EmbeddedKafka(partitions = 1, topics = {"order-events"})
@TestPropertySource(properties = {
    "spring.kafka.bootstrap-servers=${spring.embedded.kafka.brokers}",
    "spring.kafka.consumer.auto-offset-reset=earliest"
})
class OrderEventListenerTest {

    @Autowired KafkaTemplate<String, OrderEvent> template;
    @Autowired OrderRepository repo;

    @Test
    void onOrderShipped_updatesOrderStatus() throws Exception {
        var orderId = UUID.randomUUID();
        repo.save(new Order(orderId, "PENDING"));

        template.send("order-events",
            new OrderEvent(orderId, "SHIPPED", Instant.now()));

        // Poll up to 5s for async listener to process
        await().atMost(5, SECONDS)
               .until(() -> repo.findById(orderId)
                                .map(o -> "SHIPPED".equals(o.getStatus()))
                                .orElse(false));
    }
}
```

**BROKEN→FIX: @MockitoBean causes ApplicationContext cache miss**

```java
// BROKEN: three test classes each use @MockitoBean for different beans
// Spring cannot reuse the same context; starts 3 full contexts = 3 × 45s = 135s

@SpringBootTest
class OrderServiceTest {
    @MockitoBean InventoryClient inventoryClient;    // different mock set A
}

@SpringBootTest
class ShippingServiceTest {
    @MockitoBean ShippingClient shippingClient;      // different mock set B
}

// FIX: declare one canonical mock set on a shared base class. Bean-override annotations are
// only honoured on test classes (and their supertypes / @Nested enclosing classes) — putting
// them on a @TestConfiguration does nothing, so the type-level form on a base class is the
// way to share them.

@SpringBootTest
@MockitoBean(types = {InventoryClient.class, ShippingClient.class, PaymentClient.class})
abstract class BaseIntegrationTest { }

class OrderServiceTest extends BaseIntegrationTest { }
class ShippingServiceTest extends BaseIntegrationTest { }
// Result: single context for all integration tests → 45s → 45s (not 45s × N)
```

**BROKEN→FIX: Testing @Transactional service with @Rollback vs real commit**

```java
// BROKEN: @Transactional on test class auto-rolls back;
// Kafka outbox message (saved in a committed tx) is never sent — test passes
// but production fails because Kafka listener never sees the event

@SpringBootTest
@Transactional  // rolls back — outbox never committed!
class OrderServiceIntegrationTest {
    @Test
    void createOrder_sendsKafkaEvent() { /* always passes, outbox not checked */ }
}

// FIX: don't annotate test class with @Transactional; instead,
// use @Sql to set up and tear down data explicitly
@SpringBootTest
@Sql("/sql/clean.sql")    // before each test
class OrderServiceIntegrationTest {
    @Test
    void createOrder_sendsKafkaEvent() {
        service.createOrder(request);
        // tx commits → outbox row committed → poll Kafka for the event
        await().atMost(3, SECONDS).until(() -> kafkaConsumer.hasReceived("order-events"));
    }
}
```

**Context caching results after restructure:**

| Phase | Before | After |
|---|---|---|
| Unit tests (350) | 7s | 7s |
| @WebMvcTest (60) | 180s (3 contexts × 45s) | 45s (1 shared context) |
| @DataJpaTest (40) | 120s | 60s (Testcontainers reused) |
| @SpringBootTest (20) | 300s | 90s (1 context, @MockitoBean consolidated) |
| Total CI | ~607s | ~202s |

**Interview discussion points:**

**What is the ApplicationContext cache in Spring tests and how do you maximize reuse?** Spring caches `ApplicationContext` instances keyed by: the set of configuration classes, active profiles, context customizers, and the set of `@MockitoBean`/`@MockitoSpyBean` declarations. Any difference in this key starts a new context. Declaring one canonical `@MockitoBean(types = {...})` set on a shared abstract base test class — bean overrides are not honoured on `@Configuration` classes — and using the same profile everywhere maximizes cache hits.

**When should you use @WebMvcTest instead of @SpringBootTest for controller tests?** `@WebMvcTest` loads only the web layer: controllers, filters, `@ControllerAdvice`, message converters. It skips JPA, Kafka, and scheduling, and it keeps the Spring Security filter chain, so security rules apply. Tests start in ~1s vs 45s for full context. Use `@WebMvcTest` whenever you're testing request mapping, serialization, validation, or authentication; use `@SpringBootTest` only when you need the full wiring.

**How do you test a @KafkaListener without a real Kafka broker?** Use `@EmbeddedKafka` from `spring-kafka-test`. It starts an in-process Kafka broker, overrides `spring.kafka.bootstrap-servers` via `@TestPropertySource`, and runs at full speed. Alternatively use Testcontainers with a real Kafka image for higher fidelity (catches version-specific behavior). Always set `auto.offset.reset=earliest` in tests so the consumer sees messages published before it started.

**What is @DynamicPropertySource and when is it essential?** It registers property overrides after the Testcontainers container has started and its random port is known. Without it, you'd need to hard-code ports in `@TestPropertySource` or use fixed-port containers. Use it whenever a test infrastructure component (Postgres, Redis, Kafka) binds to a random port.

**How do you test security — authentication and authorization — without a real auth server?** Use `@WithMockUser` for simple role-based tests. For OAuth2, use `SecurityMockMvcRequestPostProcessors.jwt()` or `oidcLogin()` from Spring Security Test to inject a synthetic JWT claims set. Never start a real Keycloak or auth server in unit/integration tests — mock the token validation boundary instead.

---

## Related / See Also

- [Spring Boot Auto-Configuration](../spring_boot_autoconfiguration/spring_boot_autoconfiguration.md) — test slices
- [Spring Data JPA](../spring_data_jpa/spring_data_jpa.md): the repositories `@DataJpaTest` exercises
- [Database Migrations](../database_migrations/database_migrations.md): running Flyway against a Testcontainers database in CI
- [Spring Security Architecture](../spring_security_architecture/spring_security_architecture.md): the filter chain that `@WithMockUser` tests run through
- [Case Study: Testcontainers & Test Strategy](../case_studies/cross_cutting/testcontainers_and_test_strategy.md) — @ServiceConnection, integration tests
- [Backend Testing Strategies](../../backend/backend_testing_strategies/backend_testing_strategies.md) — test pyramid theory, contract testing, flaky-test triage outside the Spring-specific tooling
