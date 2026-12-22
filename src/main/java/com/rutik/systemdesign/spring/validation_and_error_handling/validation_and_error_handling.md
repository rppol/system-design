# Validation and Error Handling in Spring

## 1. Concept Overview

Spring's validation and error handling stack combines the **Jakarta Validation** specification (3.1, implemented by Hibernate Validator 9.x) with Spring MVC's exception resolution pipeline and the RFC 9457 `ProblemDetail` error model. Two naming points, because both show up in older material and in interview questions: the constraint annotations live in `jakarta.validation.constraints`, not `javax.validation.constraints`; and the specification is versioned as Jakarta Validation 3.1, not as a JSR number — "JSR-380" named Bean Validation 2.0, the last release before the move to Jakarta EE, and no Jakarta-era version has a JSR.

Key components:
- **Jakarta Validation 3.1** — constraint annotations (`@NotNull`, `@Size`, `@Pattern`, custom constraints built from `@Constraint` + a `ConstraintValidator`)
- **`@Valid`** — triggers Jakarta Validation on a method parameter (Spring MVC, WebFlux)
- **`@Validated`** — Spring wrapper; adds validation groups + enables method-level validation on non-`@Controller` beans via AOP
- **`MethodValidationPostProcessor`** — enables `@Validated` method validation on services/repositories
- **`@ControllerAdvice` / `@ExceptionHandler`** — centralised exception-to-response mapping
- **`ProblemDetail`** — RFC 9457-compliant error response body (`org.springframework.http.ProblemDetail`)
- **`spring.mvc.problemdetails.enabled=true`** — auto-enables ProblemDetail for standard Spring exceptions

`ProblemDetail` is the standard error response format for Spring's built-in exceptions (`MethodArgumentNotValidException`, `HttpMessageNotReadableException`, and the rest), emitted as `application/problem+json`.

---

## 2. Intuition

> Validation is the API's contract enforcer: every public method should specify what it requires, and the contract should be checked at the system boundary — not scattered throughout the business logic with `if (x == null)` guards.

**Key insight:** Bean Validation moves contract enforcement from imperative code (`if (!valid) throw ...`) to declarative annotations. This has two effects: (1) constraints are documented alongside the field definition — no hunting through code for validation logic; (2) a single `@Valid` annotation triggers all constraints in one pass, returning all violations at once rather than failing on the first one.

**Why this matters:** Most teams apply `@Valid` only at the `@Controller` layer. Senior engineers understand that `@Validated` + `MethodValidationPostProcessor` extends this to the service layer — critical for internal APIs called programmatically (not via HTTP), where invalid input should fail fast rather than propagate to the database.

---

## 3. Core Principles

1. **Validate at the boundary**: validate HTTP request bodies, `@RequestParam`, path variables, and service method inputs — not deep inside domain logic.
2. **`@Valid` vs `@Validated`**: `@Valid` = standard Jakarta Validation without group support; `@Validated` = Spring extension with groups + method-level AOP validation on any Spring bean.
3. **All violations at once**: Bean Validation collects ALL constraint violations before throwing `ConstraintViolationException` (service) or `MethodArgumentNotValidException` (MVC). Clients can fix all errors in one round trip.
4. **`@ControllerAdvice` centralises error mapping**: `@ExceptionHandler` methods in a `@ControllerAdvice` class handle exceptions thrown by any controller, avoiding duplicated error-handling code.
5. **`ProblemDetail` (RFC 9457)**: Spring returns structured JSON error bodies (`type`, `title`, `status`, `detail`, `instance`) for its built-in exceptions once `spring.mvc.problemdetails.enabled=true`.
6. **Validation groups allow phased constraints**: annotate constraints with `groups` to apply different rules for CREATE vs UPDATE operations (e.g., `id` is forbidden on CREATE, required on UPDATE).

---

## 4. Types / Architectures / Strategies

### 4.1 @Valid vs @Validated

| Feature | `@Valid` (Jakarta Validation) | `@Validated` (Spring) |
|---|---|---|
| Standard | Jakarta Validation 3.1 | Spring Framework extension |
| Validation groups | No | Yes — `@Validated(Create.class)` |
| Usage in `@Controller` | Yes (parameter-level) | Yes (class-level for group selection) |
| Usage in `@Service` | No (no AOP proxy) | Yes — requires `MethodValidationPostProcessor` |
| Cascade to nested objects | Yes — `@Valid` on a field triggers nested validation | Yes |
| Method return value validation | No | Yes — `@Validated` + `@NotNull` on return type |

### 4.2 Built-in Constraint Annotations

| Annotation | Type | Description |
|---|---|---|
| `@NotNull` | Any | Not null |
| `@NotEmpty` | String, Collection, Map, Array | Not null and not empty |
| `@NotBlank` | String | Not null, not empty, not whitespace-only |
| `@Size(min, max)` | String, Collection, Array | Length/size within range |
| `@Min(value)` / `@Max(value)` | Integral types, BigDecimal, BigInteger | Numeric range |
| `@DecimalMin` / `@DecimalMax` | BigDecimal, String | Inclusive/exclusive decimal range |
| `@Pattern(regexp)` | String | Regex match |
| `@Email` | String | Valid email format |
| `@Positive` / `@PositiveOrZero` | Numeric | > 0 or >= 0 |
| `@Future` / `@Past` | Temporal | Date in future/past |
| `@Valid` | Object field | Triggers cascade validation on nested object |

---

## 5. Architecture Diagrams

### Request Validation Pipeline (Spring MVC)

```mermaid
flowchart TD
    classDef req    fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef train  fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN  fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef io     fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold

    A["HTTP POST /orders with body"] --> B["DispatcherServlet"]
    B --> C["HandlerAdapter resolves @RequestBody"]
    C --> D["HttpMessageConverter\nreads JSON into\nCreateOrderRequest"]
    D --> E{"@Valid annotation present?"}
    E -->|Yes| F["Invoke Validator"]
    E -->|No| I["@RestController method executes"]
    F --> G{"All constraints pass?"}
    G -->|Yes| I
    G -->|"Violations found"| H["Validation fails"]
    I --> J["Response"]
    H --> K["Error handler\nin the advice class"]
    K --> L["ProblemDetail\nRFC 9457"]

    class A req
    class B train
    class C train
    class D train
    class E mathOp
    class F train
    class G mathOp
    class H lossN
    class I train
    class J io
    class K train
    class L io
```

A violation throws `MethodArgumentNotValidException`. A `@ControllerAdvice` class that extends `ResponseEntityExceptionHandler` turns it into the response.

Example `ProblemDetail` body produced on the violation path (`H` → `K` → `L`):

```json
{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "detail": "name: must not be blank; quantity: must be greater than 0",
  "instance": "/orders"
}
```

### Exception Handling Resolution Order

```mermaid
flowchart TD
    classDef req   fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef train fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef lossN fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold

    A("Exception thrown<br/>in controller") --> B("1. Same controller<br/>@ExceptionHandler")
    B -->|"not handled"| C("2. @ControllerAdvice<br/>@ExceptionHandler<br/>by @Order")
    C -->|"not handled"| D("3. Status resolver<br/>@ResponseStatus,<br/>ResponseStatusException")
    D -->|"not handled"| E("4. Default resolver<br/>MVC exceptions<br/>to 4xx or 5xx")
    E -->|"not handled"| F("5. Servlet container /error<br/>BasicErrorController, 500")

    class A req
    class B train
    class C train
    class D train
    class E train
    class F lossN
```

The resolver in step 3 is `ResponseStatusExceptionResolver`, and the one in step 4 is `DefaultHandlerExceptionResolver`. An advice class in step 2 can extend `ResponseEntityExceptionHandler` to handle the MVC exceptions itself.

---

## 6. How It Works — Detailed Mechanics

### 6.1 Basic @Valid on @RequestBody

```java
public record CreateOrderRequest(
    @NotBlank(message = "Product name is required") String productName,
    @Positive(message = "Quantity must be positive") int quantity,
    @NotNull @DecimalMin("0.01") BigDecimal price,
    @Valid @NotNull ShippingAddress address   // cascade: validates Address fields too
) {}

@RestController
@RequestMapping("/orders")
public class OrderController {

    @PostMapping
    public ResponseEntity<Order> create(@Valid @RequestBody CreateOrderRequest req) {
        // If any constraint fails: MethodArgumentNotValidException is thrown BEFORE
        // this method body executes. Controller code never runs with invalid input.
        return ResponseEntity.status(201).body(orderService.create(req));
    }
}
```

### 6.2 Validation Groups for CREATE vs UPDATE

```java
// Group marker interfaces
public interface OnCreate {}
public interface OnUpdate {}

public record ProductRequest(
    @Null(groups = OnCreate.class, message = "ID must be null on create")
    @NotNull(groups = OnUpdate.class, message = "ID required for update")
    Long id,

    @NotBlank(groups = {OnCreate.class, OnUpdate.class})
    String name,

    @Positive(groups = OnCreate.class)
    int initialStock
) {}

@RestController
public class ProductController {
    @PostMapping("/products")
    public ResponseEntity<Product> create(
            @Validated(OnCreate.class) @RequestBody ProductRequest req) {
        // id must be null; initialStock must be positive
        return ResponseEntity.status(201).body(service.create(req));
    }

    @PutMapping("/products/{id}")
    public ResponseEntity<Product> update(
            @Validated(OnUpdate.class) @RequestBody ProductRequest req) {
        // id must not be null; initialStock not validated
        return ResponseEntity.ok(service.update(req));
    }
}
```

### 6.3 Custom ConstraintValidator

```java
// Custom constraint annotation
@Documented
@Constraint(validatedBy = UniqueEmailValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER})
@Retention(RetentionPolicy.RUNTIME)
public @interface UniqueEmail {
    String message() default "Email address is already registered";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}

// Validator implementation — Spring-managed, injection supported
@Component
public class UniqueEmailValidator implements ConstraintValidator<UniqueEmail, String> {

    private final UserRepository userRepo;

    public UniqueEmailValidator(UserRepository userRepo) {
        this.userRepo = userRepo;
    }

    @Override
    public boolean isValid(String email, ConstraintValidatorContext context) {
        if (email == null) return true;  // let @NotNull handle null case
        return !userRepo.existsByEmail(email);
    }
}

// Usage
public record RegisterRequest(
    @UniqueEmail @Email @NotBlank String email,
    @NotBlank @Size(min = 8) String password
) {}
```

### 6.4 @Validated on @Service (Method-Level Validation)

```java
// Enable method validation for all @Validated beans
@Configuration
public class ValidationConfig {
    @Bean
    public MethodValidationPostProcessor methodValidationPostProcessor(
            jakarta.validation.Validator validator) {
        MethodValidationPostProcessor pp = new MethodValidationPostProcessor();
        pp.setValidator(validator);
        return pp;
    }
}
// Spring Boot auto-configures this; an explicit bean is only needed for customization.

// Service with method-level validation
@Service
@Validated  // wraps entire class in a validating AOP proxy
public class OrderService {

    public Order createOrder(@Valid @NotNull CreateOrderRequest req) {
        // ConstraintViolationException if req is null or any @Valid constraint fails
        return repository.save(req.toEntity());
    }

    @NotNull  // validate return value
    public Order findById(@Positive long id) {
        // ConstraintViolationException if id <= 0
        return repository.findById(id)
            .orElseThrow(() -> new ResourceNotFoundException(id));
    }
}
```

### 6.5 @ControllerAdvice with ProblemDetail

```java
// Enable ProblemDetail for Spring's built-in exceptions
// application.yaml:
//   spring:
//     mvc:
//       problemdetails:
//         enabled: true

// Custom exception handler extending ResponseEntityExceptionHandler (Spring 6 base class)
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    // Override built-in handler for validation errors
    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {

        ProblemDetail pd = ex.getBody();   // ProblemDetail already populated by Spring 6
        pd.setProperty("violations",
            ex.getBindingResult().getFieldErrors().stream()
                .map(fe -> Map.of("field", fe.getField(), "message", fe.getDefaultMessage()))
                .toList());
        return ResponseEntity.status(status).body(pd);
    }

    // Handle custom application exceptions
    @ExceptionHandler(ResourceNotFoundException.class)
    public ProblemDetail handleNotFound(ResourceNotFoundException ex, HttpServletRequest req) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
        pd.setTitle("Resource Not Found");
        pd.setInstance(URI.create(req.getRequestURI()));
        pd.setProperty("resourceId", ex.getResourceId());
        return pd;
    }

    // Handle @Service-level ConstraintViolationException
    @ExceptionHandler(ConstraintViolationException.class)
    public ProblemDetail handleConstraintViolation(ConstraintViolationException ex) {
        ProblemDetail pd = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        pd.setTitle("Validation Failed");
        pd.setDetail("One or more fields failed validation");
        pd.setProperty("violations",
            ex.getConstraintViolations().stream()
                .map(cv -> Map.of(
                    "field", cv.getPropertyPath().toString(),
                    "message", cv.getMessage()
                ))
                .toList());
        return pd;
    }
}
```

### 6.6 BROKEN vs FIX — Validation Group Ordering Issue

```java
// BROKEN: applying two group annotations independently — both groups validate independently
// @Validated(OnCreate.class) AND @Validated(OnUpdate.class) on same method does NOT exist.
// You can only pass ONE @Validated(...) or multiple groups to the same annotation.

// BROKEN: using @Valid instead of @Validated for groups
@PostMapping
public ResponseEntity<Product> create(@Valid @RequestBody ProductRequest req) {
    // @Valid does NOT process groups — OnCreate.class constraint on 'id' is NOT checked
}

// FIX: use @Validated(OnCreate.class) for group selection
@PostMapping
public ResponseEntity<Product> create(@Validated(OnCreate.class) @RequestBody ProductRequest req) {
    // Only constraints in OnCreate.class group are active
}
```

### 6.7 Version Errors

API versioning raises its own client errors: a request with no version fails with `MissingApiVersionException`, and one naming a version no handler declares fails with `InvalidApiVersionException`. Both map to 400 and render as `ProblemDetail` like any other built-in exception. [Request Handling](../request_handling/request_handling.md) owns versioning itself: the resolver choice, `version = "1.2+"` baselines, and deprecation headers.

---|---|---|---|
| URI versioning | `/v1/orders`, `/v2/orders` | Explicit, cache-friendly | URL proliferation; clients must update |
| Header versioning | `Accept: application/vnd.myapi.v2+json` | Clean URIs | Harder to test in browser |
| Query param | `?version=2` | Simple | Pollutes query strings |
| No versioning (additive) | Add new fields, never remove | Zero breaking changes | Accumulates cruft; unclear deprecation |
| Content negotiation | Media type negotiation via `Accept` | RESTful | Complex content negotiation setup |

Spring MVC and WebFlux implement all of these natively rather than leaving you to hand-roll them. Pick the resolver once in `WebMvcConfigurer.configureApiVersion(...)` — `useRequestHeader("API-Version")`, `usePathSegment(n)`, `useQueryParam("v")` or `useMediaTypeParameter(...)` — then declare the version on the mapping itself: `@GetMapping(value = "/orders/{id}", version = "1.0")` for an exact match and `version = "1.2+"` for "1.2 and above". Versions are parsed semantically (`1.2` becomes major 1, minor 2, patch 0). A request naming a version no handler declares fails with `InvalidApiVersionException` and a request missing the version fails with `MissingApiVersionException` — both surface as 400, so an unknown version is a client error rather than a silent fall-through to the wrong handler. `StandardApiVersionDeprecationHandler` emits `Deprecation` (RFC 9745), `Sunset` (RFC 8594) and `Link` headers so clients learn a version is retiring from the response itself. `RestClient`, `WebClient`, HTTP service clients, MockMvc and `WebTestClient` all understand the same version, so the contract is testable end to end.

---

## 7. Real-World Examples

### 7.1 GitHub API Error Responses (RFC 9457 Style)

GitHub's REST API returns error bodies similar to RFC 9457:
```json
{
  "message": "Validation Failed",
  "errors": [{"field": "name", "code": "missing_field"}],
  "documentation_url": "https://docs.github.com/..."
}
```
Spring's `ProblemDetail` follows the same pattern but with the standardised RFC 9457 fields (`type`, `title`, `status`, `detail`, `instance`) plus custom extension fields via `setProperty()`.

### 7.2 Stripe API — Idempotency + Validation Error Codes

Stripe returns structured error codes (`"error_code": "invalid_number"`) allowing programmatic error handling. Spring's `ProblemDetail.setProperty("errorCode", "INVALID_CARD_NUMBER")` enables the same pattern — clients can branch on error codes rather than parsing human-readable messages.

### 7.3 Spring Boot Actuator Health as Implicit Validation

`HealthIndicator` is a form of operational validation: it checks system constraints (DB connectivity, disk space, cache availability) and returns structured results. This reuses the constraint-checking mindset at the operational level.

---

## 8. Tradeoffs

| Approach | Implementation Cost | Error Granularity | Client UX |
|---|---|---|---|
| Manual `if/throw` | Low | Fails on first error | Bad — must fix one at a time |
| Bean Validation (`@Valid`) | Low | All errors at once | Good — all violations returned |
| Custom `ConstraintValidator` | Medium | Per-field, rich messages | Good — domain-specific messages |
| `@ControllerAdvice` + `ProblemDetail` | Medium | Centralised, RFC 9457 | Good — machine-readable errors |
| GraphQL / gRPC validation | High | Schema-level | Excellent — typed errors |

---

## 9. When to Use / When NOT to Use

### Use Bean Validation when:
- Input comes from HTTP (REST API, form submission, GraphQL arguments)
- Data crosses a service boundary (inter-service calls via REST, Feign clients)
- Internal service methods need contract enforcement (`@Validated` on `@Service`)
- You want validation rules co-located with the data class (not scattered in controller/service logic)

### Do NOT use Bean Validation when:
- Business rules are complex and stateful (e.g., "discount is valid only if the customer has purchased > $500 this year") — use a domain service with explicit validation logic
- Cross-field validation with complex interdependencies — consider a dedicated `Validator` class (Spring's `org.springframework.validation.Validator` interface, not a Jakarta constraint)
- Performance-critical paths with very high validation volume — Hibernate Validator is fast but not free; avoid validating in tightest inner loops

---

## 10. Common Pitfalls

### Pitfall 1: @Valid cascade not working for nested objects
```java
// BROKEN: nested Address is not validated
public record CreateOrderRequest(
    @NotBlank String productName,
    ShippingAddress address   // missing @Valid — Address fields are NOT validated
) {}

// FIX: add @Valid to cascade
public record CreateOrderRequest(
    @NotBlank String productName,
    @Valid @NotNull ShippingAddress address   // now Address fields are validated
) {}
```

### Pitfall 2: @Validated on a @Service bean not working (no proxy)
```java
// BROKEN: no MethodValidationPostProcessor → @Validated has no effect on @Service
@Service
@Validated
public class ProductService {
    public Product find(@Positive long id) { ... }
    // ConstraintViolationException is NEVER thrown even if id < 0
}

// FIX: ensure MethodValidationPostProcessor is registered. Spring Boot auto-configures it
// whenever a jakarta.validation provider is on the classpath (spring-boot-starter-validation);
// in plain Spring you must declare the MethodValidationPostProcessor bean yourself.
```

### Pitfall 3: Swallowing ConstraintViolationException at service layer
If `@ControllerAdvice` only handles `MethodArgumentNotValidException` (MVC-level), `ConstraintViolationException` from `@Validated` on a service will propagate as a 500. Add a separate `@ExceptionHandler(ConstraintViolationException.class)` to map it to 400.

### Pitfall 4: Validation in @Async method — no transaction context
If a `@Validated` service method is called via `@Async`, the validation AOP proxy runs on the async thread. Spring binds transactions to the thread, so the caller's transaction is not available there. If the validator needs a DB lookup (like `UniqueEmailValidator`), it must open its own — annotate the validator's repository method `@Transactional(readOnly = true)`, which uses the default `REQUIRED` propagation and therefore starts a transaction when none is bound. `SUPPORTS` would run non-transactionally instead, which is exactly the failure you are trying to avoid. [Spring Events and Scheduling](../spring_events_and_scheduling/spring_events_and_scheduling.md) covers `@Async` executors, and [Spring Transactions](../spring_transactions/spring_transactions.md) covers propagation.

### Pitfall 5: `@ControllerAdvice` never registered because it sits outside the component scan
A `@ControllerAdvice` with no attributes applies to every controller in the context. It fails when the advice class itself lives outside the `@SpringBootApplication` package tree: component scanning never creates the bean, so no controller gets its handlers and errors fall through to `/error`. `basePackages` on `@ControllerAdvice` only narrows which controllers the advice covers. It does not make the advice visible. Move the class under the application package, or `@Import` it.

---

## 11. Technologies & Tools

| Tool / Feature | Version | Purpose |
|---|---|---|
| Jakarta Validation 3.1 | Jakarta EE 11 | Constraint annotation specification |
| Hibernate Validator 9.x | Spring Boot 4.x default (4.2.0 manages 9.1.6.Final) | Jakarta Validation reference implementation |
| `@Valid` | Jakarta Validation 3.1 | Cascade validation trigger |
| `@Validated` | Spring Framework | Groups support + method-level validation |
| `MethodValidationPostProcessor` | Spring Framework | AOP proxy for service-level @Validated |
| `@ControllerAdvice` + `@ExceptionHandler` | Spring MVC | Centralised exception-to-response mapping |
| `ResponseEntityExceptionHandler` | Spring MVC | Base class for ProblemDetail error handling |
| `ProblemDetail` | Spring 6 / Boot 3 | RFC 9457-compliant error response object |
| `spring.mvc.problemdetails.enabled=true` | Spring Boot | Auto-enables ProblemDetail for built-in exceptions |
| `ErrorAttributes` / `BasicErrorController` | Spring Boot | Customise `/error` fallback endpoint |
| `spring-boot-starter-validation` | Spring Boot | Includes Hibernate Validator; required for Bean Validation |

---

## 12. Interview Questions with Answers

**Q: What is the difference between `@Valid` and `@Validated` in Spring?**
**Short:** @Valid is the Jakarta Validation standard with no group support; @Validated is Spring's extension adding group selection.

`@Valid` is the standard Jakarta Validation annotation (from `jakarta.validation`). It triggers constraint validation on the annotated parameter, including cascading to nested `@Valid` fields. It does not support validation groups. `@Validated` is Spring's extension (`org.springframework.validation.annotation.Validated`). It adds group selection — `@Validated(OnCreate.class)` activates only constraints in that group. At the class level, `@Validated` marks a bean for method-level validation via `MethodValidationPostProcessor` — enabling `@NotNull`, `@Size`, etc. on service and repository method parameters and return values. In Spring MVC controllers, both are interchangeable for non-group cases; only `@Validated` supports groups.

**Q: What exception is thrown for MVC validation failure vs service-layer validation failure, and how do you handle both?**
**Short:** MVC-level @Valid failures throw MethodArgumentNotValidException; service-level @Validated failures throw ConstraintViolationException.

When `@Valid` / `@Validated` fails on a `@Controller` `@RequestBody` parameter, Spring MVC throws `MethodArgumentNotValidException` (which extends `BindException`). When `@Validated` + `MethodValidationPostProcessor` fails on a service method parameter, Spring throws `ConstraintViolationException` (from `jakarta.validation`). Handle both in a `@ControllerAdvice`: `handleMethodArgumentNotValid()` via `ResponseEntityExceptionHandler` override for MVC-level errors, and a separate `@ExceptionHandler(ConstraintViolationException.class)` method for service-level errors. Map both to HTTP 400 with `ProblemDetail` bodies listing all violations.

**Q: Since Spring Framework 6.1, why can the same invalid `@Valid @RequestBody` raise a different exception depending on the other parameters?**
**Short:** If any parameter has a direct constraint like @Min, MVC runs method validation and reports body errors as HandlerMethodValidationException, not MethodArgumentNotValidException.

Spring MVC 6.1 added built-in method validation. It turns on when a handler method has `@Constraint` annotations such as `@Min` or `@NotBlank` declared directly on a parameter or on the return value. Spring then validates every argument in one pass, including `@Valid @RequestBody`, and reports all errors in one `HandlerMethodValidationException`. A handler with only `@Valid @RequestBody` and no direct constraints still raises `MethodArgumentNotValidException`. So adding `@PathVariable @Positive long id` to an endpoint changes which exception a body error throws, and a `@ControllerAdvice` that handles only `MethodArgumentNotValidException` lets those errors fall through to the default 400 with a different body shape. `ResponseEntityExceptionHandler` maps both to a 400 `ProblemDetail`; a custom error contract must handle both, as the handler in the case study below does.

**Q: How do validation groups work, and what is a common use case?**
**Short:** Validation groups are marker interfaces that let one class activate different constraint subsets for create versus update.

Validation groups are marker interfaces (empty, by convention). Each constraint annotation has a `groups` attribute — e.g., `@NotNull(groups = OnUpdate.class)`. Using `@Validated(OnUpdate.class)` activates only constraints whose `groups` include `OnUpdate.class`. The default group is `Default.class`. Use case: a `ProductRequest` record used for both `POST /products` (create) and `PUT /products/{id}` (update). For create: `id` must be `@Null` (not provided by client). For update: `id` must be `@NotNull` (must reference existing product). Without groups, you'd need two different request classes or manual `if` checks.

**Q: How would you write a custom `ConstraintValidator` that checks a DB-level uniqueness constraint?**
**Short:** A custom uniqueness ConstraintValidator is a Spring-managed bean that queries the repository inside isValid() and returns true for nulls.

Create an annotation (e.g., `@UniqueEmail`) with `@Constraint(validatedBy = UniqueEmailValidator.class)`. The validator class implements `ConstraintValidator<UniqueEmail, String>`. Spring's `LocalValidatorFactoryBean` creates each validator through `SpringConstraintValidatorFactory`, which autowires its constructor, so injection works inside it with or without `@Component`. The `isValid()` method calls `userRepository.existsByEmail(email)` — if the email exists, return `false` (violation). Important: return `true` for null values (let `@NotNull` handle null — compose constraints rather than duplicating logic). Gotcha: the validator runs inside a request transaction if invoked via Spring MVC, but from a non-transactional context (an `@Async` thread, a scheduled job) nothing is bound to the thread — mark the lookup `@Transactional(readOnly = true)` so the default `REQUIRED` propagation opens one.

**Q: Where does a `ConstraintViolationException` go when the `@Validated` method is also `@Async`?**
**Short:** The async interceptor runs first, so validation fails on the executor thread and the caller never sees the exception; a void method only logs it.

`AsyncAnnotationBeanPostProcessor` puts its interceptor at the front of the proxy's advisor chain, ahead of the method-validation interceptor. The call is handed to the executor first, and the constraints are checked there. For a `void` method the `ConstraintViolationException` goes to the `AsyncUncaughtExceptionHandler`, which by default only logs it, so the caller gets no error and the invalid input looks accepted. For a `CompletableFuture` return type the future completes exceptionally, and the caller sees the error only if it inspects the future. Validate before the async boundary: check the input in the synchronous caller, or put the constraints on a `@Validated` bean that then calls a separate `@Async` bean. [Spring Events and Scheduling](../spring_events_and_scheduling/spring_events_and_scheduling.md) covers `AsyncUncaughtExceptionHandler` and the `@Async` executor.

**Q: What is `ProblemDetail` and what problem does it solve?**
**Short:** ProblemDetail implements RFC 9457, giving every error response a consistent type, title, status, detail, and instance structure.

`ProblemDetail` (`org.springframework.http.ProblemDetail`) is Spring's implementation of RFC 9457 "Problem Details for HTTP APIs." Without it, error response bodies drift apart across a codebase — some APIs returned `{message: "..."}`, others returned `{error: "...", status: 400}`, with no standard structure. RFC 9457 defines: `type` (URI identifying the error kind), `title` (human-readable summary), `status` (HTTP status), `detail` (specific description for this occurrence), `instance` (URI of the specific request that failed), plus extensible custom properties. `ProblemDetail` lets `@ExceptionHandler` methods return a structured, machine-readable body without reinventing the format. Spring Boot auto-applies it to built-in Spring exceptions (`MethodArgumentNotValidException`, `HttpMessageNotReadableException`, etc.) when `spring.mvc.problemdetails.enabled=true`. Build one yourself with `ProblemDetail.forStatus(HttpStatus.NOT_FOUND)`, or throw `ResponseStatusException` or a subclass of `ErrorResponseException` and Spring renders the body for you.

**Q: How does `@ControllerAdvice` determine which controllers it applies to?**
**Short:** @ControllerAdvice applies globally by default but can be scoped to packages, specific controllers, or annotation types.

By default, `@ControllerAdvice` applies to all `@Controller` and `@RestController` beans in the application context (within the component-scan path). It can be scoped: `@ControllerAdvice(basePackages = "com.example.api")` — only controllers in that package; `@ControllerAdvice(assignableTypes = {OrderController.class})` — only that controller; `@ControllerAdvice(annotations = RestController.class)` — only REST controllers. Multiple `@ControllerAdvice` beans are ordered by `@Order` — lower order value = higher precedence. `ResponseEntityExceptionHandler` is typically extended as one `@ControllerAdvice`; additional specific handlers can be added with higher order priority.

**Q: Describe a scenario where Bean Validation alone is insufficient and a domain validator is needed.**
**Short:** Bean Validation cannot express cross-field or stateful rules, which require a class-level constraint or a domain-layer validator.

Bean Validation is field-level and stateless — it cannot express: "If `discountCode` is set, `orderTotal` must be > $50" (cross-field rule), or "A user can only place 5 orders per day" (stateful/DB rule), or "The `expiryDate` must be after `startDate`" (multi-field temporal rule). For cross-field rules, use a class-level custom `@Constraint` + validator that receives the whole object, or a Spring `org.springframework.validation.Validator` with `validate(Object, Errors)`. For stateful/domain rules (rate limiting, quota), use an explicit service-layer validation method called before the business logic. Bean Validation is for syntactic constraints; domain rules require semantic validation in the domain model.

**Q: What happens if an exception is thrown inside a `@ControllerAdvice @ExceptionHandler` method?**
**Short:** Spring logs and discards the handler's own exception, then resolves the original one through the remaining resolvers, usually ending in a 500 from /error.

If the `@ExceptionHandler` method itself throws an exception, `ExceptionHandlerExceptionResolver` logs it as a warning ("Failure in @ExceptionHandler") and discards it. Resolution then continues with the original exception: `ResponseStatusExceptionResolver` and `DefaultHandlerExceptionResolver` get a turn, and an application exception that neither maps reaches the container (Tomcat/Jetty), where Spring Boot's `/error` returns a 500 with a minimal body. To prevent this: wrap `@ExceptionHandler` bodies in try/catch; return a safe default `ProblemDetail` with status 500 if the handler itself encounters an unexpected error. This is particularly important for database calls inside exception handlers (e.g., `UniqueEmailValidator` calling the DB in response to a validation error).

**Q: How would you validate a `@RequestParam` or `@PathVariable` (not a request body)?**
**Short:** Put the constraint on the parameter; Spring MVC 6.1+ validates it itself and throws HandlerMethodValidationException, so drop class-level @Validated.

Request params and path variables are primitive or String types, not POJOs, so `@Valid` cascade does not apply. Put the constraint directly on the parameter: `public ResponseEntity<User> getUser(@PathVariable @Positive long id)`. Since Spring Framework 6.1, Spring MVC applies built-in method validation to any handler with constraint-annotated parameters. When `id <= 0` it throws `HandlerMethodValidationException`, which `ResponseEntityExceptionHandler` maps to a 400 `ProblemDetail`. The gotcha: class-level `@Validated` on the controller switches it back to AOP validation through `MethodValidationPostProcessor`, which throws `ConstraintViolationException` (a 500 unless you map it), so remove it from controllers. For type conversion failures (e.g., `"abc"` as a `long` path variable), add `@ExceptionHandler(MethodArgumentTypeMismatchException.class)`. With `spring.mvc.problemdetails.enabled=true`, type mismatch is handled automatically.

**Q: What is the difference between `@ResponseStatus` on an exception class and `@ExceptionHandler`?**
**Short:** @ResponseStatus on an exception class sets the status automatically but returns a default body, not a customizable ProblemDetail.

`@ResponseStatus(HttpStatus.NOT_FOUND)` on a custom exception class (e.g., `@ResponseStatus(HttpStatus.NOT_FOUND) class ResourceNotFoundException`) causes Spring to return the given status code automatically when that exception is thrown — no `@ExceptionHandler` needed. Limitation: the response body is the default error format (a `Map` with `timestamp`, `status`, `error`, `path`), not a `ProblemDetail`. `@ExceptionHandler` gives full control over the response body, status, and headers. For APIs that must return `ProblemDetail` or custom JSON bodies, `@ExceptionHandler` in a `@ControllerAdvice` is the correct approach. `@ResponseStatus` is useful for simple cases where only the status code matters.

**Q: How does Spring Boot's `/error` fallback endpoint work and how do you customise it?**
**Short:** Spring Boot's BasicErrorController serves the /error fallback endpoint for exceptions that escape every HandlerExceptionResolver.

When an exception escapes all `HandlerExceptionResolver` instances (or is thrown in a filter before the servlet dispatches), Tomcat/Jetty forward the request to `/error`. Spring Boot's `BasicErrorController` serves this endpoint, returning a `Map` of `{timestamp, status, error, message, path}`. Customise by: (1) extending `BasicErrorController` or implementing `ErrorController`; (2) implementing `ErrorAttributes` to change the attributes map; (3) adding a `DefaultErrorViewResolver` for HTML error pages (Thymeleaf). For REST APIs, override `error()` (and `errorHtml()` if you also serve browsers) in `BasicErrorController` to return `ProblemDetail` consistently. This is the last line of defence — errors from filters (`AuthenticationException`, `AccessDeniedException`) end up here if not handled by the security filter chain.

**Q: How do you write an integration test that verifies constraint violations return proper ProblemDetail responses?**
**Short:** A ProblemDetail integration test asserts the 400 status, the application/problem+json content type, and each violation's fields.

Post a deliberately invalid body through `MockMvc` and assert three things: the 400 status, the `application/problem+json` content type, and the individual violation entries in the body.

```java
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
class OrderControllerValidationTest {

    @Autowired MockMvc mockMvc;

    @Test
    void createOrder_blankName_returns400WithProblemDetail() throws Exception {
        mockMvc.perform(post("/orders")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"productName": "", "quantity": 1, "price": 10.0}
                """))
            .andExpect(status().isBadRequest())
            .andExpect(content().contentType("application/problem+json"))
            .andExpect(jsonPath("$.status").value(400))
            // the body also omits address, so there are two violations in no fixed order
            .andExpect(jsonPath("$.violations[*].field", hasItem("productName")))
            .andExpect(jsonPath("$.violations[*].message", hasItem("Product name is required")));
    }
}
```
Verify `Content-Type: application/problem+json` — the RFC 9457 media type. `ProblemDetail` serialises to this content type. For a faster test, `@WebMvcTest(OrderController.class)` loads only the web layer. [Spring Testing](../spring_testing/spring_testing.md) compares the slices with a full `@SpringBootTest`.

**Q: What is `@AssertTrue` / `@AssertFalse` and when is it useful for cross-field validation?**
**Short:** @AssertTrue on a boolean method gives lightweight cross-field validation without writing a full custom ConstraintValidator.

`@AssertTrue(message = "End date must be after start date")` on a method `isEndAfterStart()` that returns `boolean` provides lightweight cross-field validation without a custom `ConstraintValidator`. The method accesses `this.startDate` and `this.endDate`. This is appropriate for simple temporal and logical relationships. For complex cross-field rules (involving external lookups or multiple conditions), a class-level `@Constraint` validator is cleaner because it separates the validation logic from the data class. The `@AssertTrue` approach couples validation logic with the domain object, which violates separation of concerns in domain-driven designs.

**Q: How would you globally configure the message source for constraint violation messages?**
**Short:** Constraint violation messages come from ValidationMessages.properties, overridable per key or wired into Spring's MessageSource.

Jakarta Validation uses `ValidationMessages.properties` in the classpath root for constraint message templates (e.g., `{jakarta.validation.constraints.NotBlank.message}`). Override messages by creating `src/main/resources/ValidationMessages.properties`:
```properties
jakarta.validation.constraints.NotBlank.message=This field is required
com.example.UniqueEmail.message=This email is already taken
```
Spring Boot also integrates with `MessageSource`: its auto-configured validator resolves `{parameters}` in constraint messages from the application's `MessageSource`, so `messages.properties` (the standard Spring i18n file) can hold constraint messages with no extra wiring, and a `ValidationConfigurationCustomizer` bean adjusts the rest of the `ValidatorFactory` configuration. This enables locale-aware error messages for internationalised APIs.

---

## 13. Best Practices

1. **Annotate request models with Bean Validation constraints** — colocate constraints with the data definition, not scattered in controller/service code.
2. **Use `@Valid` for cascade on nested objects** — without it, nested constraints are ignored.
3. **Use `@Validated(Group.class)` for CREATE vs UPDATE** — avoids duplicate request record classes.
4. **Extend `ResponseEntityExceptionHandler`** in your `@ControllerAdvice` to inherit Spring's built-in exception handling + ProblemDetail integration.
5. **Enable `spring.mvc.problemdetails.enabled=true`** — auto-applies RFC 9457 to Spring's standard exceptions.
6. **Handle `ConstraintViolationException`** separately from `MethodArgumentNotValidException` — service-layer violations reach `@ControllerAdvice` as `ConstraintViolationException`, not `MethodArgumentNotValidException`.
7. **Return ALL violations at once** — populate `ProblemDetail.setProperty("violations", list)` with all `FieldError`s / `ConstraintViolation`s.
8. **Keep `@ExceptionHandler` methods exception-safe** — wrap with try/catch; never let a handler itself throw uncaught.
9. **Test validation in integration tests** (`@SpringBootTest` or `@WebMvcTest`) — unit tests of controllers don't activate the full Spring validation pipeline.
10. **Use `spring-boot-starter-validation`** explicitly in `pom.xml` / `build.gradle` — Hibernate Validator is not on the classpath by default; the starter adds it.

---

## 14. Case Study

See the Spring case study: [Design a Multi-Tenant API](../case_studies/design_multitenant_api.md)

### Scenario: One Validation Contract, Three Kinds of Client

**Context.** An enterprise SaaS platform exposes a single Orders API to three consumers
with incompatible expectations: a React SPA that renders errors inline next to form
fields, a partner integration that machine-parses failures to decide whether to retry,
and an internal batch job that submits 5,000 orders per run and must know exactly which
rows failed. One controller, one validation layer, three consumers who each need
something different out of a 400.

The naive version ships a different error shape per client and a `@ExceptionHandler`
per exception type, and drifts within a quarter. The design below ships **one**
contract — RFC 9457 `application/problem+json` — and lets each client read the part it
needs.

**Requirements.**

| Consumer | Needs from a 400 | Consequence if missing |
|---|---|---|
| SPA | Field path per violation, so it can highlight the input | Renders one generic banner; user cannot tell which field is wrong |
| Partner | A stable machine code, and retryable vs terminal | Retries a permanently invalid payload forever |
| Batch | **Every** violation in one response, with row identity | 5,000 submit-fix-resubmit round trips instead of one |

**The contract.**

```json
{
  "type": "https://api.acme.com/problems/validation-failed",
  "title": "Validation failed",
  "status": 400,
  "detail": "3 constraint violations",
  "instance": "/orders",
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
  "violations": [
    { "field": "items[0].quantity", "code": "Min",        "message": "must be at least 1" },
    { "field": "shippingAddress.postcode", "code": "Pattern", "message": "not a valid UK postcode" },
    { "field": "tenantId", "code": "ActiveTenant",       "message": "tenant is suspended" }
  ]
}
```

`type` is the partner's stable code — a URI that never changes even when the wording
does. `violations[].field` is the SPA's hook. Returning **all** violations rather than
the first is what makes the batch case one round trip instead of thousands.

**Implementation.**

```java
@RestControllerAdvice
class ValidationProblemHandler {

    private static final URI VALIDATION_TYPE =
            URI.create("https://api.acme.com/problems/validation-failed");

    // Request-body failures: @Valid on a @RequestBody
    @ExceptionHandler(MethodArgumentNotValidException.class)
    ProblemDetail onBodyInvalid(MethodArgumentNotValidException ex) {
        List<Violation> violations = ex.getBindingResult().getFieldErrors().stream()
                .map(fe -> new Violation(fe.getField(), fe.getCode(), fe.getDefaultMessage()))
                .toList();
        return problem(violations);
    }

    // Controller parameter failures: constraints on @RequestParam / @PathVariable
    @ExceptionHandler(HandlerMethodValidationException.class)
    ProblemDetail onMethodInvalid(HandlerMethodValidationException ex) {
        List<Violation> violations = ex.getAllValidationResults().stream()
                .flatMap(r -> r.getResolvableErrors().stream()
                        .map(e -> new Violation(r.getMethodParameter().getParameterName(),
                                                e.getCodes() == null ? null : e.getCodes()[0],
                                                e.getDefaultMessage())))
                .toList();
        return problem(violations);
    }

    private ProblemDetail problem(List<Violation> violations) {
        ProblemDetail pd = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        pd.setType(VALIDATION_TYPE);
        pd.setTitle("Validation failed");
        pd.setDetail(violations.size() + " constraint violations");
        pd.setProperty("violations", violations);     // the extension field
        pd.setProperty("traceId", currentTraceId());  // ties the 400 to the trace
        return pd;
    }

    record Violation(String field, String code, String message) {}
}
```

**The custom constraint that needs a database.** `tenantId` must reference a
non-suspended tenant, which is a lookup, not a regex:

```java
@Target({ ElementType.FIELD, ElementType.PARAMETER })
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = ActiveTenantValidator.class)
public @interface ActiveTenant {
    String message() default "tenant is suspended";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}

@Component
class ActiveTenantValidator implements ConstraintValidator<ActiveTenant, String> {

    private final TenantCache tenants;   // Caffeine, 60s TTL -- NOT a repository call

    ActiveTenantValidator(TenantCache tenants) { this.tenants = tenants; }

    @Override
    public boolean isValid(String tenantId, ConstraintValidatorContext ctx) {
        return tenantId == null || tenants.isActive(tenantId);   // null -> @NotNull's job
    }
}
```

Two rules are doing real work there. **`null` returns `true`** — nullability is
`@NotNull`'s concern, and a validator that also rejects null produces two violations for
one mistake. And the lookup goes through a **cache, not a repository**: a validator runs
on every request, so an uncached DB call inside one turns validation into a per-request
query on the hot path. The batch job submitting 5,000 orders would issue 5,000 tenant
lookups for a value that changes twice a year.

**Broken -> fixed: validating in the wrong place.**

```java
// BROKEN: validation as a service-layer if-statement
@Transactional
public Order place(OrderRequest req) {
    if (req.quantity() < 1) throw new IllegalArgumentException("bad quantity");
    // -> 500, no field path, no machine code, one violation at a time,
    //    and it fires INSIDE the transaction, so the rollback is pure waste
    ...
}

// FIXED: constraints declared on the type, enforced before the transaction opens
public record OrderRequest(
        @NotNull @ActiveTenant String tenantId,
        @NotEmpty @Valid List<Item> items) {

    public record Item(@NotBlank String sku, @Min(1) int quantity) {}
}

@PostMapping("/orders")
ResponseEntity<OrderResponse> place(@Valid @RequestBody OrderRequest req) { ... }
```

`@Valid` on the nested `List<Item>` is what makes `items[0].quantity` appear as a path
rather than the whole list being reported as one opaque failure — omit it and the SPA
loses its field highlighting for every nested object in the payload.

**Results.**

| Metric | Before | After |
|---|---|---|
| Batch round trips for a 5,000-row file with 40 bad rows | up to 40 submit-fix cycles | 1 |
| Tenant lookups per request | 1 (uncached DB call in the validator) | 0.0002 (60 s cache, ~1 per 5,000) |
| Partner retry storms on permanently-invalid payloads | recurring | none — `type` distinguishes terminal from retryable |
| Error-shape variants across the API | 6 | 1 |

**What still requires judgement.** `ProblemDetail` will happily serialise whatever you
put in an extension field, and a validation message is one of the easiest places to leak
data — "value `4111111111111111` does not match pattern" is a card number in a log
aggregator. Never interpolate the rejected value into a message for a field that could
hold a secret. And `type` is a **permanent** identifier: once a partner branches on
`.../problems/validation-failed`, changing that URI is a breaking API change even though
nothing about the code changed.

**Cross-links:**
- [Request Handling](../request_handling/request_handling.md) — `@RequestMapping`, `@ControllerAdvice`, MVC exception handling
- [Spring MVC Architecture](../spring_mvc_architecture/spring_mvc_architecture.md) — `HandlerExceptionResolver` chain
- [Spring Boot Autoconfiguration](../spring_boot_autoconfiguration/spring_boot_autoconfiguration.md) — how `spring-boot-starter-validation` auto-configures `MethodValidationPostProcessor`

---

## Related / See Also

- [Request Handling](../request_handling/request_handling.md): binding, API versioning
- [Spring MVC Architecture](../spring_mvc_architecture/spring_mvc_architecture.md) — HandlerExceptionResolver
- [Spring Testing](../spring_testing/spring_testing.md): `@WebMvcTest` and MockMvc for validation tests
- [Case Study: Multi-Tenant API](../case_studies/design_multitenant_api.md) — tenant-aware error responses
- [REST API Design](../../backend/rest_api_design/rest_api_design.md) — error response contracts, RFC 9457 in the broader REST API design context
