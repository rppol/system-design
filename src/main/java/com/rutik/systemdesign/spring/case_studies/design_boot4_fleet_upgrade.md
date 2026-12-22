# Design: Upgrade a Fleet of Spring Boot 3.5 Services to 4.2

> Upgrading one service is a code change. Upgrading 180 is a supply line: the same change passes through the same gates many times, and the design question is where it stops when something is wrong.

**Key insight:** the fleet runs two major versions side by side for months, so the hard requirement is that a Boot 3.5 service and a Boot 4.2 service keep understanding each other. Most upgrade plans test each service against its own tests. The failures that hurt sit between services: an enum written in a new form, a missing number that is now an error, a header that is now ignored.

Mental model: four stages in a fixed order.

1. **Ceiling:** find the highest version that every dependency of a service allows.
2. **Platform:** publish the BOM and the internal starters for both lines.
3. **Codemod:** let a pinned recipe make the mechanical change and open the pull request.
4. **Waves:** release in growing groups, with a halt rule that a machine applies.

Why it matters: this question tests whether a candidate can run a change across teams. The Java details matter, and the ordering, the gates, and the exception process matter as much.

See also: [Spring Boot 4 Migration](../spring_boot_4_migration/spring_boot_4_migration.md) for what changes in one service, such as starters, package moves, and test changes. This page covers the fleet around it. [Support Timelines and CVE Response](../spring_boot_4_migration/support_timelines_and_cve_response.md) owns the support dates and the general CVE runbook.

---

## Intuition

> A compiler finds the changes that break the build. A fleet upgrade is designed around the ones it cannot find.

Sort every breaking change by who finds it:

| Found by | Example | Cost when found |
|---|---|---|
| Compiler | A relocated package | Minutes |
| Startup | A removed dependency, a property in migrator fail mode | One CI run |
| A test in the same service | `MockMvc` no longer configured by `@SpringBootTest` | One CI run |
| Another service | An enum now written with `toString()` | An incident across two teams |
| Nobody, for weeks | A `catch (IOException)` that no longer catches | A slow data loss |

The first three rows are handled by a recipe and CI. This design spends its effort on the last two.

---

## 1. Requirements Clarification

### Fleet inventory

| Fact | Value |
|---|---|
| Services | 180, owned by 24 teams |
| Baseline | Boot 3.5.16, the last open source 3.5 release |
| JDK | 21 everywhere |
| Services that use Spring Cloud | 62 |
| Services in Kotlin | 22 |
| Services with Spring Batch | 14 |
| Services with RabbitMQ | 9 |
| Internal starters and libraries | 11 |
| Build tools | Maven in 131, Gradle in 49 |

### Why now, and why 4.2

| Boot line | Open source support ends | Commercial support ends |
|---|---|---|
| 3.5.x | 2026-06-30 | 2032-06-30 |
| 4.0.x | 2026-12-31 | 2027-12-31 |
| 4.1.x | 2027-07-31 | 2028-07-31 |
| 4.2.x | 2027-12-31 | 2028-12-31 |

The dates come from the Spring project's generations data. In December 2026 the fleet has had no open source patches for almost six months. A move to 4.0 would arrive on a line whose open source support ends on December 31, 2026. A move to 4.2 gives a full year.

### Functional requirements

1. Every service runs on Boot 4.2 and the matching portfolio versions, or has an approved exception with an end date.
2. Services on 3.5 and 4.2 exchange HTTP and Kafka messages without errors during the whole period.
3. Every upgrade is one pull request that the owning team reviews and can revert.
4. The platform team can state the version of every running service at any time.

### Non-functional requirements

| Requirement | Target |
|---|---|
| Customer-visible incidents caused by the upgrade | 0 of high severity |
| Rollback time for one service | 10 minutes at most |
| Median owner time per simple service | 3 hours at most |
| Calendar time | 16 weeks |
| Fixes for a critical CVE on either line | 72 hours to production |

### Out of scope

- A JDK upgrade. Boot 4.2 runs on Java 17 to 27, so Java 21 can stay. Change one variable at a time.
- Native images, AOT cache, and other performance work.
- Nullness clean-up beyond what the Kotlin compiler demands.

---

## 2. Scale Estimation

### Effort

| Class | Services | Hours each | Total hours | Typical content |
|---|---|---|---|---|
| Simple | 120 | 3 | 360 | Web, JPA, Kafka, no custom Jackson |
| Medium | 45 | 10 | 450 | Security customization, Spring Cloud, custom serializers |
| Hard | 15 | 40 | 600 | Kotlin with many null errors, Batch with failed jobs, old libraries |
| Libraries | 11 | 24 | 264 | Two release lines |
| Total | | | 1,674 | about 209 working days |

These are planning figures for this scenario. The shape is what to remember: 15 services take more hours than the 120 simple ones, so find them in week one.

### CI load

```
Pipeline time per service:        14 minutes
Runs per upgrade pull request:    6
Total:                            180 x 6 x 14 = 15,120 minutes = 252 hours
With 20 spare runners:            12.6 hours of wall time
```

CI is not the limit. Review is:

```
Review capacity:   24 teams x 2 upgrade reviews per week = 48 per week
Lower bound:       180 / 48 = 3.75 weeks, if every review passes the first time
```

### Contracts between services

```
HTTP and Kafka edges in the service graph:     640
Share of services on 4.2 at the midpoint:      50 percent
Edges with different versions on each side:    2 x 0.5 x 0.5 = 50 percent = 320
```

At the midpoint, about 320 edges join two Jackson major versions. That number is why section 4.6 exists.

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    inv([Inventory<br/>180 services]) --> ceil{Ceiling<br/>check}
    ceil -->|"blocked"| exc(Exception<br/>register)
    ceil -->|"clear"| mod(Codemod<br/>runner)
    bom(Platform BOM<br/>4.x line) --> mod
    lib(Internal starters<br/>4.x line) --> mod
    mod --> pr(Pull request<br/>to owner)
    pr --> gates(CI gates)
    gates -->|"fail"| fix(Fix recipe<br/>or code)
    fix --> mod
    gates -->|"pass"| wave(Canary<br/>and wave)
    wave --> done([On 4.2])
    exc -.->|"weekly recheck"| ceil

    class inv,done io
    class ceil,mod mathOp
    class exc,fix lossN
    class bom,lib base
    class pr,gates train
    class wave frozen
```

A failure that is likely to repeat goes back into the recipe and not only into the one service. By the third wave, the recipe should handle most of what the first wave found by hand.

### The version set

| Component | From | To |
|---|---|---|
| Spring Boot | 3.5.16 | 4.2.1 |
| Spring Framework | 6.2 | 7.1 |
| Spring Security | 6.5 | 7.2 |
| Spring Cloud | 2025.0.3 | 2026.0.1 |
| Spring Modulith | 1.4 | 2.2 |
| Spring Batch | 5.2 | 6.1 |
| Spring for Apache Kafka | 3.3 | 4.2 |
| Hibernate ORM | 6.6 | 7.4 |
| Jackson | 2.21 | 3.1, with 2.21 still managed |
| Testcontainers | 1.21 | 2.0 |

### Wave timeline

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    prep(Weeks 1 to 4<br/>platform, libraries) --> w0(Weeks 5 to 6<br/>3 pilots)
    w0 --> w1(Weeks 7 to 8<br/>12 services)
    w1 --> w2(Weeks 9 to 10<br/>40 services)
    w2 --> w3(Weeks 11 to 13<br/>60 services)
    w3 --> w4(Weeks 14 to 16<br/>65 services)
    w4 --> close([Close 3.x line])

    class prep base
    class w0,w1 mathOp
    class w2,w3,w4 train
    class close io
```

The pilots are chosen for coverage and not for ease: one service with Spring Cloud and Kafka, one in Kotlin, and one with custom Jackson code. The last wave holds the most critical services, because by then the recipe has been tested on 115 others.

---

## 4. Component Deep Dives

### 4.1 Inventory and dependency ceiling

A service's ceiling is the highest Boot line that all its dependencies support. Collect the resolved dependency tree of every service in CI, and store it in one table.

```sql
CREATE TABLE fleet_dependency (
    service      text NOT NULL,
    group_id     text NOT NULL,
    artifact_id  text NOT NULL,
    version      text NOT NULL,
    scanned_at   timestamptz NOT NULL,
    PRIMARY KEY (service, group_id, artifact_id)
);

-- Which artifacts carry their own Boot 3 auto-configuration, and who uses them?
SELECT group_id, artifact_id, count(*) AS services
  FROM fleet_dependency
 WHERE artifact_id LIKE '%spring-boot%'
   AND group_id NOT LIKE 'org.springframework%'
 GROUP BY 1, 2 ORDER BY 3 DESC;
```

The query returns the third-party and internal starters. Each one needs a Boot 4 build. Libraries often publish it under a different artifact id. Resilience4j, for example, ships `resilience4j-spring-boot4`; see [Resilience4j Patterns](cross_cutting/resilience4j_patterns.md) for the setup.

For the Spring projects themselves, read the published support data and not a wiki page:

```bash
curl -s https://api.spring.io/projects/spring-cloud/generations |
  jq -r '._embedded.generations[]
         | [.name, (.linkedGenerations["spring-boot"] // [] | join(",")), .ossSupportEndDate]
         | @tsv' | tail -4
```

The same data is shown on [spring.io's generations page](https://spring.io/projects/generations). Each Spring Cloud train links to the Boot lines it supports:

| Train | Boot lines | Open source support ends |
|---|---|---|
| 2025.0.x | 3.5.x | 2026-06-30 |
| 2025.1.x | 4.0.x, and 4.1.x from 2025.1.2 | 2027-07-31 |
| 2026.0.x | 4.2.x | 2027-12-31 |

### 4.2 The Spring Cloud train gap

Spring Cloud releases after Spring Boot. Between the two dates, no supported pair exists for the new Boot line. For 4.2 the gap was one day: Boot 4.2.0 on November 19, 2026, and Spring Cloud 2026.0.0 on November 20, 2026. Do not plan on one day every time.

The rule for the fleet:

- A service without Spring Cloud can move when Boot is released and the platform BOM is ready.
- A service with Spring Cloud moves only when the train is released for that Boot line.
- If a deadline falls inside the gap, the 62 Spring Cloud services stop at Boot 4.1 with train 2025.1.x, which is a supported pair.

Do not override the check to get past it. Spring Cloud ships a compatibility verifier that stops startup when the Boot version is outside the train's list. In 2026.0.1 the default list is `4.2.x`. The property `spring.cloud.compatibility-verifier.enabled=false` turns the check off and leaves the incompatibility in place, so CI rejects it:

```bash
if grep -rn "compatibility-verifier" --include='application*' src/; then
  echo "Remove the Spring Cloud compatibility override, or file an exception." >&2
  exit 1
fi
```

Changes in the 2026.0 train that affect this fleet:

- Spring Cloud Bus is part of Spring Cloud Stream. An import of `spring-cloud-bus-dependencies` no longer resolves.
- Spring Cloud Contract is not in the train. Manage its version yourself, or change the contract test tool.
- Config Client retry uses Spring Framework's retry support and not Spring Retry.

### 4.3 The platform BOM

Every service imports one internal BOM. The BOM fixes the order of the others.

```xml
<project>
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.acme.platform</groupId>
  <artifactId>acme-platform-bom</artifactId>
  <version>4.2.1-1</version>
  <packaging>pom</packaging>

  <dependencyManagement>
    <dependencies>
      <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-dependencies</artifactId>
        <version>4.2.1</version>
        <type>pom</type>
        <scope>import</scope>
      </dependency>
      <dependency>
        <groupId>org.springframework.cloud</groupId>
        <artifactId>spring-cloud-dependencies</artifactId>
        <version>2026.0.1</version>
        <type>pom</type>
        <scope>import</scope>
      </dependency>
      <dependency>
        <groupId>com.google.cloud</groupId>
        <artifactId>libraries-bom</artifactId>
        <version>26.97.0</version>
        <type>pom</type>
        <scope>import</scope>
      </dependency>
      <dependency>
        <groupId>com.acme.platform</groupId>
        <artifactId>acme-starter-web</artifactId>
        <version>4.2.1-1</version>
      </dependency>
    </dependencies>
  </dependencyManagement>
</project>
```

The rule for "who wins" depends on the build tool:

| Build | When two BOMs manage the same artifact |
|---|---|
| Maven, imported BOMs | The first import wins |
| Gradle with the `io.spring.dependency-management` plugin | The last import wins |
| Gradle with `platform(...)` | The highest version wins, unless `enforcedPlatform` or `strictly` is used |

A team that copies the Maven order into a Gradle build with the Spring plugin gets the opposite result. The 49 Gradle services therefore import only `acme-platform-bom`, which has already settled the conflicts.

Which pairs really conflict? Resolve both BOMs and compare the managed versions. For Boot 4.2.1:

| Second BOM | Artifacts in common | Different version |
|---|---|---|
| `spring-cloud-dependencies` 2026.0.1 | 0 | 0 |
| `spring-modulith-bom` 2.2.0 | 0 | 0 |
| `opentelemetry-instrumentation-bom` 2.34.0 | 23 | 0 |
| `com.google.cloud:libraries-bom` 26.97.0 | 36 | 35 |

The Spring BOMs do not overlap. The Google BOM does, on gRPC (1.84.1 in Boot, 1.85.1 in Google's) and on protobuf. With Boot first, a Google client runs on an older gRPC than it was tested with. With Google first, Spring gRPC runs on a newer one. Pick one, write it down, and run an integration test for the side that lost.

Rerun the comparison for every BOM release, because these numbers change each month.

### 4.4 Two lines of internal starters

The Boot migration guide strongly discourages one artifact that supports both Boot 3 and Boot 4. Auto-configuration classes have moved to other packages, so one jar would need reflection or duplicate classes. Keep two lines:

| Line | Branch | Built against | Lives until |
|---|---|---|---|
| `acme-starter-web` 3.5.x | `3.x` | Boot 3.5.16 | The last exception closes |
| `acme-starter-web` 4.2.x | `main` | Boot 4.2.1 | Normal support |

Rules for the time in between:

1. A fix lands on `main` first, and is copied back to `3.x`.
2. No new feature goes to `3.x`. Teams that want it have a reason to upgrade.
3. The version number starts with the Boot line, so a wrong pairing is visible in a dependency list.

An internal starter must not hide a dependency that services rely on. If `acme-starter-web` brought Flyway in on 3.5, it needs `spring-boot-starter-flyway` on 4.2, because `flyway-core` alone no longer activates the auto-configuration.

### 4.5 The codemod

OpenRewrite makes the mechanical edits. Two facts shape how the fleet uses it.

**Distribution.** `rewrite-spring` 6.37.1 is the last version on Maven Central. Later versions are published only to the Code Genome Project repository, which needs an account, and the source-available modules there, including `rewrite-spring`, need a Moderne subscription. A command that asks for `RELEASE` from Central gets 6.37.1 without saying that newer ones exist. Pin the version, and make the choice to stay or subscribe on purpose.

**Coverage.** In that version the umbrella recipe is `UpgradeSpringBoot_4_0`. It chains Spring Cloud 2025.1, Spring Framework 7.0, Spring Security 7.0, Jackson 3, Batch 6, Hibernate 7.1, and Testcontainers 2. It has no recipe for Boot 4.2 or for Spring Cloud 2026.0. The platform team adds that last step in its own recipe:

```yaml
# rewrite.yml
type: specs.openrewrite.org/v1beta/recipe
name: com.acme.UpgradeToBoot42
displayName: Upgrade an Acme service to Spring Boot 4.2
description: Runs the public 4.0 recipe, then moves to the Acme 4.2 platform.
recipeList:
  - org.openrewrite.java.spring.boot4.UpgradeSpringBoot_4_0
  - org.openrewrite.maven.UpgradeParentVersion:
      groupId: org.springframework.boot
      artifactId: spring-boot-starter-parent
      newVersion: 4.2.1
  - org.openrewrite.java.dependencies.UpgradeDependencyVersion:
      groupId: org.springframework.cloud
      artifactId: spring-cloud-dependencies
      newVersion: 2026.0.1
  - org.openrewrite.java.dependencies.ChangeDependency:
      oldGroupId: org.springframework.boot
      oldArtifactId: spring-boot-starter-amqp
      newGroupId: org.springframework.boot
      newArtifactId: spring-boot-starter-rabbitmq
  - org.openrewrite.java.spring.ChangeSpringPropertyKey:
      oldPropertyKey: server.forward-headers-strategy
      newPropertyKey: server.request.header.forwarded.strategy
```

```bash
mvn -B org.openrewrite.maven:rewrite-maven-plugin:6.46.1:run \
  -Drewrite.recipeArtifactCoordinates=org.openrewrite.recipe:rewrite-spring:6.37.1 \
  -Drewrite.activeRecipes=com.acme.UpgradeToBoot42
```

The RabbitMQ step matters because the old name still resolves. In Boot 4.2, `spring-boot-starter-amqp` is the starter for generic AMQP 1.0. A RabbitMQ service that keeps it gets a valid build and no RabbitMQ auto-configuration. The `spring.rabbitmq.*` properties do not change.

A trial run on a small service shows the kind of result to expect. The recipe moved `flyway-core` and `spring-kafka` to their Boot starters, replaced `@MockBean` with `@MockitoBean`, and renamed the Spring Session key. It also did two things that a reviewer must see. It turned a hand-built `ObjectMapper` into `new JsonMapper()`, which has the new defaults. And it commented out `spring.jackson.parser.allow-comments` with a note, which silently drops the setting.

What the recipe cannot do: decide whether a catch block still makes sense, whether a JSON change is safe for a consumer, or whether a test failure is a bug. The pull request template asks the owner about those three.

The runner is a scheduled job. For each clear service it creates a branch, runs the recipe, builds, and opens a pull request. When the build fails, it still opens the pull request as a draft with the log, because a half-done change is a better start than an empty branch.

### 4.6 Jackson 3 across a mixed fleet

Boot 4 uses Jackson 3 by default. Its defaults differ from Jackson 2 in ways that are visible on the wire. This table shows the output of the same class under both. The Jackson 2 column uses the settings that Boot 3.5 applies.

| Case | Boot 3.5, Jackson 2.21 | Boot 4.2, Jackson 3.1 |
|---|---|---|
| Property order | Declaration order | Alphabetical |
| Enum with `toString()` overridden | `"PAID_IN_FULL"` | `"Paid in full"` |
| Reading `"PAID_IN_FULL"` into that enum | Works | `InvalidFormatException` |
| Missing `int` in a record | `0` | `MismatchedInputException` |
| Text after the JSON value | Ignored | `StreamReadException` |
| `Instant` from a hand-built mapper | `1796120130.000000000` | `"2026-12-01T10:15:30Z"` |
| Unknown property | Ignored | Ignored |

The enum row is the dangerous one. When a 4.2 service writes `"Paid in full"`, a 3.5 consumer cannot read it. When the 3.5 side writes `"PAID_IN_FULL"`, the 4.2 side cannot read it. Both sides pass their own tests.

**The bridge.** Boot has one property that restores the old behaviour:

```yaml
spring:
  jackson:
    use-jackson2-defaults: true
```

The fleet sets it in the platform configuration for every service in every wave. The wire format then stays the same while versions are mixed. After the last wave, teams remove it service by service, as a separate change with its own review.

The property configures the mapper that Boot builds. It does not reach a mapper that code builds by hand. For those, `JsonMapper.builderWithJackson2Defaults()` exists, with one difference from Boot's own settings: it fails on unknown properties, because that was plain Jackson 2's default. Boot turns that feature off, and hand-written code has to do it too:

```java
// billing: com/acme/billing/PartnerJson.java
final class PartnerJson {

    static final JsonMapper MAPPER = JsonMapper.builderWithJackson2Defaults()
            .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .disable(DateTimeFeature.WRITE_DATES_AS_TIMESTAMPS)
            .build();

    private PartnerJson() {}
}
```

**The gate.** Before the upgrade, each service records golden JSON for every published type. The test body is the same on both versions, and only imports change:

```java
// billing-test: com/acme/billing/InvoiceEventGoldenTests.java
@JsonTest
class InvoiceEventGoldenTests {

    @Autowired JacksonTester<InvoicePaid> json;

    @Test
    void wireFormatMatchesTheRecordedFile() throws Exception {
        var event = new InvoicePaid("inv-1", Status.PAID_IN_FULL, 1999,
                Instant.parse("2026-12-01T10:15:30Z"));

        assertThat(json.write(event)).isStrictlyEqualToJson("/golden/invoice-paid.json");
    }

    @Test
    void readsWhatAnOlderProducerSends() throws Exception {
        assertThat(json.readObject("/golden/invoice-paid-without-amount.json").amountCents()).isZero();
    }
}
```

The second test covers input. A partner that never sent `amountCents` worked for years because Jackson 2 filled in zero.

### 4.7 BROKEN then FIX: IOException and JacksonException in one try block

In Jackson 3 every exception is unchecked. `JacksonException` extends `RuntimeException`, and no longer `IOException`.

```java
// BROKEN after an import-only edit: compiles, because Files.newInputStream still throws IOException
Optional<Invoice> read(Path file) {
    try (InputStream in = Files.newInputStream(file)) {
        return Optional.of(mapper.readValue(in, Invoice.class));
    } catch (IOException e) {
        log.warn("Skipping unreadable invoice {}", file, e);
        return Optional.empty();
    }
}
```

On 3.5, a malformed file is logged and skipped. On 4.2, the parse exception passes the catch block and leaves the method. In a loop over a directory, one bad file now stops the whole import. The compiler stays silent, because another call in the block still declares `IOException`.

The recipe makes the opposite edit. In a test run on a class like this one, `UpgradeSpringBoot_4_0` changed `catch (IOException e)` to `catch (JacksonException e)`. Parse errors are caught again, and file errors are not. If the method declares no `throws IOException`, the build fails, which is the good outcome. If it does declare it, the code compiles and an unreadable file ends the loop.

```java
// billing: com/acme/billing/InvoiceFiles.java
class InvoiceFiles {

    private static final Logger log = LoggerFactory.getLogger(InvoiceFiles.class);

    private final JsonMapper mapper;

    InvoiceFiles(JsonMapper mapper) {
        this.mapper = mapper;
    }

    // FIX: name both failures
    Optional<Invoice> read(Path file) {
        try (InputStream in = Files.newInputStream(file)) {
            return Optional.of(mapper.readValue(in, Invoice.class));
        } catch (IOException | JacksonException e) {
            log.warn("Skipping unreadable invoice {}", file, e);
            return Optional.empty();
        }
    }
}
```

When the block contains only Jackson calls, both edits are easy to check: `catch (IOException e)` is then a compile error, because nothing throws it. The mixed block is the one to search for, on the 3.5 baseline and before the recipe hides the pattern:

```bash
rg -l --type java 'readValue|writeValue|readTree' src/main |
  xargs rg -n 'catch \((final )?IOException'
```

The runner adds the matches to the pull request as review comments. A person decides each one.

### 4.8 CI gates

| Gate | Catches | Blocks merge |
|---|---|---|
| Build and tests | Compile errors, test failures | Yes |
| Auto-configuration snapshot | A starter that no longer activates | Yes |
| Properties migrator in fail mode | Renamed and removed keys | Yes |
| Golden JSON | Wire format changes | Yes |
| Dependency policy | Two Boot lines, or a Boot 3 starter, in one tree | Yes |
| Jackson catch search | Section 4.7 | No, comment only |

**Auto-configuration snapshot.** In Boot 4, a library on the classpath is often not enough, because its auto-configuration lives in a separate module. The service still starts. This test compares the active auto-configurations with a list recorded on 3.5:

```java
// billing-test: com/acme/billing/AutoConfigurationSnapshotTests.java
@SpringBootTest
class AutoConfigurationSnapshotTests {

    @Autowired ConfigurableApplicationContext context;

    @Test
    void nothingFromTheOldBaselineIsMissing() throws IOException {
        Set<String> active = ConditionEvaluationReport.get(context.getBeanFactory())
                .getConditionAndOutcomesBySource().entrySet().stream()
                .filter(entry -> entry.getValue().isFullMatch())
                .map(entry -> entry.getKey().substring(entry.getKey().lastIndexOf('.') + 1))
                .filter(name -> name.endsWith("AutoConfiguration"))
                .collect(Collectors.toCollection(TreeSet::new));

        var baseline = new ClassPathResource("autoconfig-3.5.txt")
                .getContentAsString(StandardCharsets.UTF_8).lines().toList();

        assertThat(active).containsAll(baseline);
    }
}
```

It compares simple class names, because the packages changed. A few classes were also renamed or removed. The owner deletes those lines from the baseline file, and the diff of that file shows the reviewer exactly what was given up.

**Properties migrator.** Add `spring-boot-properties-migrator` at runtime scope. By default it only logs. In 4.2 it can fail the startup:

```yaml
# application-ci.yml
spring:
  properties:
    migrator:
      fail: on-warning     # never (default) | on-error | on-warning
```

CI uses `on-warning`, so a renamed key stops the build. Production never uses it. Two limits: the migrator does not see keys added late through `@PropertySource`, and it cannot see keys that live only in the config server, so run the check with the production configuration loaded. Remove the dependency after the upgrade.

**Classic starters as a bridge.** When a service loses many auto-configurations at once, `spring-boot-starter-classic` and `spring-boot-starter-test-classic` restore a classpath close to the old one. They are useful to separate "a module is missing" from "the code is broken". Give the bridge an end date in the pull request, because it also restores every module that the service does not use.

### 4.9 BROKEN then FIX: forwarded headers behind the gateway

Boot 4.2 replaces `server.forward-headers-strategy`, and it ignores `X-Forwarded-Prefix` unless you ask for it.

```yaml
# BROKEN on 4.2: the gateway strips /billing and sends it as X-Forwarded-Prefix,
# and the service now builds links without it
server:
  forward-headers-strategy: framework
```

The service answers normally. The links in its responses, such as `Location` headers and pagination URLs, lose the `/billing` part and return 404 when a client follows them.

```yaml
# FIX
server:
  request:
    header:
      forwarded:
        strategy: framework
        use-prefix: true
```

Two details for the review. If both the old and the new key are set, startup fails. And Tomcat's own handling does not support the prefix, so `use-prefix` needs the `framework` strategy there. A prefix from an untrusted client can change generated links, so enable it only where the gateway overwrites the header.

The fleet check is a synthetic request through the gateway that follows one `Location` header for each service.

### 4.10 Canary and waves

Each service goes out in the same steps: 5 percent of pods for 30 minutes, 25 percent for 30 minutes, then all. The rollout controller compares the canary with stable pods of the same service at the same time.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata:
  name: boot4-canary
spec:
  args:
    - name: service
  metrics:
    - name: error-ratio-delta
      interval: 2m
      count: 15
      failureLimit: 2
      successCondition: result[0] < 0.005
      provider:
        prometheus:
          address: http://prometheus.monitoring:9090
          query: |
            (
              sum(rate(http_server_requests_seconds_count{service="{{args.service}}",track="canary",status=~"5.."}[5m]))
              / sum(rate(http_server_requests_seconds_count{service="{{args.service}}",track="canary"}[5m]))
              or vector(0)
            ) - (
              sum(rate(http_server_requests_seconds_count{service="{{args.service}}",track="stable",status=~"5.."}[5m]))
              / sum(rate(http_server_requests_seconds_count{service="{{args.service}}",track="stable"}[5m]))
              or vector(0)
            )
```

Server errors are only half of the signal. A Boot 4 service that writes a new enum form returns 200, and its consumers fail. For each canary, also watch:

- 4xx and 5xx rates of its direct callers
- dead-letter messages in the consumer groups that read its topics
- its own 4xx rate, because stricter reading turns into 400 responses

Check the metric names on the first pilot. If a dashboard goes blank after the upgrade, the analysis has no data, and "no data" must count as a failure.

**Wave halt.** A wave stops, for every service, when one of these is true:

1. Two services in the wave rolled back for the same cause.
2. One incident of high severity had the upgrade as its cause.
3. A cause was found that also exists in services already released.

The wave starts again when the recipe or a gate covers the cause. See [Deployment Strategies](../../devops/deployment_strategies/deployment_strategies.md) for canary mechanics and [Zero-Downtime Deploys and Config](cross_cutting/zero_downtime_deploys_and_config.md) for schema order.

### 4.11 State that both versions share

During a canary, pods on 3.5 and 4.2 use the same Redis, the same database, and the same topics.

| Shared state | Risk | Rule |
|---|---|---|
| Redis cache values | Serialized form differs by Jackson version | Add the Boot line to the key prefix, accept a cold cache |
| HTTP sessions | Java serialization of Security classes | Test a login on 3.5 followed by a request on 4.2, and the reverse |
| Database schema | Hibernate 7 validates or maps a type differently | No migration in the same release as the upgrade |
| Spring Batch metadata | Batch 6 cannot restart a failed Batch 5 execution | Finish or abandon failed jobs before the upgrade |
| Session properties | `spring.session.redis.*` is now `spring.session.data.redis.*` | Migrator gate |

One more Redis change is easy to miss. In 4.2, `spring.data.redis.database` also applies to master and replica connections. In 3.5 those used database 0 whatever the property said. A service with that setup and a non-zero value starts to read a different, empty database.

### 4.12 The exception register

Some services cannot move in 16 weeks. The register makes that visible.

| Field | Example |
|---|---|
| Service and owner | `tax-export`, Finance Platform |
| Blocker | Vendor SDK with no Boot 4 build |
| Risk while waiting | No open source patches on 3.5 |
| Cover | Commercial support, or no external traffic plus a WAF rule |
| End date | 2027-03-31 |
| Approver | Head of platform |

An exception without an end date is rejected. The register is reviewed every week, and the ceiling check runs again for each entry, because the vendor may have released a build in the meantime.

---

## 5. Design Decisions & Tradeoffs

### One jump or three

| Path | For | Against |
|---|---|---|
| 3.5 to 4.2 directly | One review and one rollout per service | A failure can come from any of three releases |
| 3.5 to 4.0, 4.1, then 4.2 | Small steps, clear causes | Three rollouts for each of 180 services, and 4.0 leaves open source support on 2026-12-31 |
| 3.5 to 4.1, then 4.2 later | Useful when a Spring Cloud train is missing | A second project within the year |

Direct is chosen for production. Inside the pull request the change is still made in steps: the recipe goes to 4.0, the build runs, and then the platform moves to 4.2. The owner sees which step broke, and production sees one release.

Before that, each service must be on the latest 3.5 patch with no deprecated calls. That is the advice in the migration guide, and it moves work to a line where every change can still ship on its own.

### How to run the codemod

| Option | Fits when | Cost |
|---|---|---|
| Pinned open recipes from Maven Central, plus own recipes | The gap to the target is small, and you can write YAML recipes | No newer recipes, own maintenance |
| Moderne subscription | Many repositories, frequent upgrades | A licence |
| Build `rewrite-spring` from source | You want newer recipes for your own code | Read the source-available licence first, and own the build |
| An AI agent for each repository | Failures that need judgment | Every diff differs, so review takes longer |

This fleet pins the open recipes, and uses people for what remains. A deterministic recipe gives 180 similar diffs, and reviewers learn to read them quickly.

### Jackson 3 now, or Jackson 2 for a while

| Option | Wire format | Code change | End state |
|---|---|---|---|
| Jackson 3 with new defaults | Changes per service | Yes | Final |
| Jackson 3 with `use-jackson2-defaults` | Unchanged | Yes | One flag to remove later |
| `spring-boot-jackson2` module | Unchanged | Little | A deprecated module to leave later |

The middle option is chosen. It moves the code once and keeps the wire stable. The Jackson 2 module is allowed for a service whose third-party library needs a Jackson 2 `ObjectMapper`, with an entry in the exception register.

### Who does the work

| Model | Result |
|---|---|
| Platform team upgrades everything | Consistent, but reviewers do not know the services |
| Each team upgrades its own | Knowledge is right, but 24 teams solve the same problem |
| Platform opens the pull request, owner merges and deploys | Chosen |

The owner still decides when to deploy. The platform team owns the recipe, the gates, and the wave order.

### What the plan gives up

- Two starter lines for about four months, with each fix made twice.
- A cold cache on each service's rollout.
- One leftover flag for each service, and a second small project to remove it.

---

## 6. Real-World Implementations

**Netflix** began its move to Spring Boot 3 in June 2022, for a portfolio of 3,000 applications and 1,500 libraries, according to VMware Tanzu's write-up of the project. The article says that the company automated as much of the process as possible. ([How Netflix increased application performance with Spring Boot 3 and Java 17](https://blogs.vmware.com/tanzu/how-netflix-increased-application-performance-with-spring-boot-3-and-java-17/)) The ratio is worth noting: there was one shared library for every two applications, so the library line had to be planned as a project of its own.

**Picnic** presented its move from Boot 2 to Boot 3 in September 2023, with 27 of 58 services migrated at that point. The steps match this design. They first adopted JDK 17 and the latest 2.x releases and removed deprecated calls. Then they changed the shared parent POM with a minimal scope, preserving earlier behaviour where possible. They tested with a snapshot parent, and released varied batches of services. OpenRewrite did much of the version change, and Error Prone replaced deprecated internal calls. The safety net was about 30,000 unit tests and 4,000 black-box tests. ([Migrating Picnic to Spring Boot 3 at scale](https://speakerdeck.com/badbond/migrating-picnic-to-spring-boot-3-at-scale))

**Duolingo** described in December 2025 how it brings JVM services to one standard of Boot 3, JDK 21, and Gradle 8. Deterministic OpenRewrite recipes run first, and AI agents then fix what does not build. Each stage builds before it opens a pull request. The post also reports failures: one recipe added a conflicting dependency, and an agent went around in circles on deprecations it had missed. The tool was built for hundreds of repositories, and a handful had gone through at publication. ([Automating the JVM golden path](https://blog.duolingo.com/automating-jvm-golden-path/))

**Berlin Tech Blog** published a reusable GitHub Actions workflow that runs OpenRewrite across 14 services and had produced more than 40 merged pull requests. Kotlin projects and custom test matchers needed manual work. The author also warns that the newest Spring Boot recipes may be under a commercial licence. ([Automate your Java upgrades](https://dev.to/berlin-tech-blog/automate-your-java-upgrades-a-practical-case-study-with-openrewrite-and-github-actions-3od7), 2025)

| Lesson | Seen at | Where it appears here |
|---|---|---|
| Upgrade the old line fully first | Picnic | Section 5 |
| Shared parent changes before services | Picnic | Sections 4.3 and 4.4 |
| Deterministic recipe first, judgment second | Duolingo | Section 4.5 |
| Mixed batches instead of easy ones first | Picnic | Section 3, pilots |
| Kotlin needs its own estimate | Berlin Tech Blog | Section 2 |

---

## 7. Technologies & Tools

| Tool | Version | Role | Note |
|---|---|---|---|
| Spring Boot | 4.2.1 | Target | 4.2.0 was released on 2026-11-19 |
| Spring Cloud | 2026.0.1 | Target for 62 services | Built on Boot 4.2.1 |
| `spring-boot-properties-migrator` | Managed by Boot | Property gate | Remove after the upgrade |
| `spring-boot-starter-classic` | Managed by Boot | Short bridge | Also `-test-classic` |
| `rewrite-maven-plugin` | 6.46.1 | Runs recipes | Last version on Maven Central |
| `rewrite-spring` | 6.37.1 | Boot 4.0 recipe chain | Last version on Maven Central, source-available licence |
| Jackson | 3.1.9 and 2.21.9 | JSON | Both managed by Boot 4.2.1 |
| Maven Enforcer | 3.x | Ban mixed lines in one tree | `bannedDependencies` rule |
| Argo Rollouts | 1.x | Canary analysis | Any controller with metric analysis works |
| Testcontainers | 2.0.5 | Integration tests | Module artifact ids changed in 2.0 |

---

## 8. Operational Playbook

### (a) Fleet dashboard

Each service exposes its versions through `/actuator/info`, or through a constant gauge:

```java
// billing: com/acme/platform/PlatformVersionMetric.java
@AutoConfiguration
class PlatformVersionMetric {

    @Bean
    MeterBinder platformVersion() {
        return registry -> Gauge.builder("platform.version.info", () -> 1)
                .tag("boot", SpringBootVersion.getVersion())
                .tag("java", System.getProperty("java.specification.version"))
                .register(registry);
    }
}
```

```promql
count by (boot) (count by (service, boot) (platform_version_info))
```

The dashboard shows running versions and not merged pull requests. A service that merged and never deployed is still on 3.5.

### (b) Weekly loop

1. Take the monthly Boot patch into the platform BOM. Spring projects release their patches on one day each month, the Thursday after the third Monday.
2. Rerun the BOM comparison from section 4.3.
3. Rerun the ceiling check for the exception register.
4. Review rollbacks. Turn each repeated cause into a recipe step or a gate.
5. Publish the wave list for the next week, with a named owner for each service.

### (c) Runbook for one service

1. Confirm that the service is on 3.5.16 and that its deprecation log is empty.
2. Record golden JSON and the auto-configuration baseline on 3.5.
3. For a Batch service, finish or abandon every failed job execution.
4. Merge the upgrade pull request. Keep features out of the release.
5. Release to 5 percent. Watch the service, its callers, and its consumers for 30 minutes.
6. Continue to 25 percent, then to all pods.
7. Keep the 3.5 image ready for 7 days.
8. Remove the migrator and any classic starter within 14 days.

### (d) Rollback

Rollback is a redeploy of the previous image. It works only while nothing one-way has happened:

| Change | Effect on rollback | Rule |
|---|---|---|
| Database migration in the same release | Old code may not run on the new schema | Never in the upgrade release |
| Kafka messages written by 4.2 | Old consumers still read them | Safe while `use-jackson2-defaults` is on |
| Batch jobs started on version 6 | Not readable by version 5 with certainty | Upgrade outside the job window |
| Sessions written by 4.2 | Users may need to log in again | Accept, and announce |

### (e) A critical CVE during the project

The fleet is split, so there are two paths:

- **Services on 4.2:** take the patch release through the platform BOM, and roll it out in the normal way.
- **Services on 3.5:** no open source patch exists. Use the commercial 3.5 release where a subscription covers it. Otherwise move the service to the front of the queue, or put a mitigation in front of it.

Decide on commercial support before the project starts. During an incident is a bad time to begin a purchase. [DevSecOps and Supply Chain Security](../../devops/devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md) covers the scanning side.

### (f) Runbook: consumers fail after a producer's upgrade

- **Symptom:** the producer is healthy, and a consumer group's dead-letter topic grows.
- **Diagnose:** compare one failed message with the golden file. Look for enum text, date format, and missing fields.
- **Mitigate:** roll back the producer. Then replay the dead-letter topic after the bad messages are corrected or skipped.
- **Resolve:** check that the flag is set, and that the message is not written by a hand-built mapper. Add the type to the golden tests.

Tracing across the producer and the consumer makes this a short search. See [OTel Observability for Spring](cross_cutting/otel_observability_for_spring.md).

---

## 9. Common Pitfalls & War Stories

These scenarios use the numbers of this design.

### Scenario 1: the enum that only failed in the other service

**What happened.** In the first wave, `payments` moved to 4.2 before the platform configuration carried the Jackson flag. It wrote `"Paid in full"` to a topic that `ledger`, still on 3.5, reads.

**Impact.** 14,000 messages went to the dead-letter topic in 35 minutes. The canary analysis stayed green, because `payments` itself had no errors.

**Fix.** The flag moved into the platform starter, so no team can forget it. Dead-letter growth in consumer groups became part of every canary.

### Scenario 2: one bad file stopped the night import

**What happened.** A team migrated a file import by hand and changed only the imports. The block that opened and parsed each file still caught `IOException`, as in section 4.7.

**Impact.** One malformed file out of 6,200 ended the job at file 311. The remaining 5,889 invoices arrived a day late.

**Fix.** The two-type catch, and the search that comments on each such block. The search found 41 more places in 23 services.

### Scenario 3: a green service that did not consume

**What happened.** A RabbitMQ service kept `spring-boot-starter-amqp`. On 4.2 that name belongs to generic AMQP 1.0. The application started, its health check was `UP`, and no RabbitMQ health indicator existed to say otherwise.

**Impact.** The queue grew for 50 minutes, to 90,000 messages.

**Fix.** The recipe step in section 4.5 and the auto-configuration snapshot. The snapshot would have listed `RabbitAutoConfiguration` as missing in the pull request.

### Scenario 4: 180 pull requests on one Monday

**What happened.** The first plan opened every pull request at once.

**Impact.** After two weeks, 31 were merged. Most of the others had conflicts, and the recipe had changed twice, so reviewers were reading out-of-date diffs.

**Fix.** Open a pull request only for the current wave, with at most two open for each team. Regenerate the branch when the recipe changes and nobody has edited it.

### Scenario 5: the build that found an old recipe

**What happened.** A team ran OpenRewrite with the version `RELEASE`. They expected the newest recipes, and Central gave them 6.37.1. They concluded that no Spring Cloud 2026.0 step was needed, because the recipe had not made one.

**Impact.** The service had Boot 4.2 with train 2025.1. The compatibility verifier stopped it at startup in staging. The team lost a day.

**Fix.** One pinned command in the platform repository, and the custom recipe that sets the train.

### Scenario 6: the last 9 services

**What happened.** At week 16, 171 services were done. The last 9 had no active owner.

**Impact.** The 3.x starter line, its CI jobs, and its patches stayed alive for 9 services that nobody wanted to discuss.

**Fix.** Ownership is now part of the inventory in week one. A service without an owner is either adopted or scheduled for shutdown before the first wave.

---

## 10. Capacity Planning

### Calendar

| Weeks | Wave | Services | Total done | Owner hours |
|---|---|---|---|---|
| 1 to 4 | Platform and libraries | 0 | 0 | 264 |
| 5 to 6 | Pilots | 3 | 3 | 70 |
| 7 to 8 | Wave 1 | 12 | 15 | 120 |
| 9 to 10 | Wave 2 | 40 | 55 | 260 |
| 11 to 13 | Wave 3 | 60 | 115 | 420 |
| 14 to 16 | Wave 4 | 65 | 180 | 540 |
| Total | | 180 | | 1,674 |

```
Peak wave:       65 services in 3 weeks = 22 per week
Review limit:    48 per week
Use of capacity: 46 percent, which leaves room for reruns and normal work
```

```mermaid
xychart-beta
    title "Services on Boot 4.2 by week"
    x-axis ["W4", "W6", "W8", "W10", "W13", "W16"]
    y-axis "Services" 0 --> 180
    line [0, 3, 15, 55, 115, 180]
```

The slow start is deliberate. The first 15 services take four weeks and pay for the recipe that the other 165 use.

### Platform team

```
Recipe, BOM, gates:        2 engineers x 16 weeks
Library lines:             1 engineer  x 6 weeks
Support rota for teams:    1 engineer  x 12 weeks
Total:                     50 engineer-weeks
```

Add the owners' 1,410 hours, which is about 35 engineer-weeks. The platform side is the larger part, and it does not shrink much for a smaller fleet. For 10 services, skip the runner and the recipe library, and upgrade by hand with the same gates.

### Runtime capacity

```
Canary surge:       1 extra pod per service during a rollout
Rollouts per week:  22, each about 90 minutes
Extra pods at once: 3 to 5
Cache warm-up:      plan for the full miss load on the database for the first 15 minutes
```

The cold cache is the only real capacity risk. For a service with a 95 percent hit rate, a full miss sends 20 times the usual reads to its database. Roll those services out more slowly, and warm the new key prefix before the 25 percent step. Test memory and startup on the pilots too, because Boot 4 changes both the class set and the library versions. [Spring Performance](../spring_performance/spring_performance.md) shows how to measure them.

---

## 11. Interview Discussion Points

**Q: Why go directly from Boot 3.5 to 4.2 instead of stopping at 4.0?**
**Short:** Boot 4.0 leaves open source support on December 31, 2026, so stopping there means a second rollout of every service within months.

One production release per service is cheaper to review and to observe. The smaller steps still happen inside the pull request, where the recipe goes to 4.0 first and the build shows what broke. Stop at 4.1 only when a needed dependency, such as a Spring Cloud train, has no release for 4.2. In every case, start from the latest 3.5 patch with no deprecated calls.

**Q: What is the Spring Cloud train gap, and how do you plan around it?**
**Short:** It is the time between a Boot release and the first Spring Cloud train that supports it, when services using Spring Cloud must stay on the previous Boot line.

For Boot 4.2 the gap was one day, but a plan should not depend on that. Split the fleet by Spring Cloud use. Services without it can move first, and the others wait or stop at the last supported pair. Read the pairing from the generations data on spring.io. Do not disable the compatibility verifier, because it reports a real mismatch that would otherwise appear as a missing method at runtime.

**Q: Does the order of BOM imports matter?**
**Short:** It matters when two BOMs manage the same artifact: Maven keeps the first import, while Gradle with Spring's dependency management plugin keeps the last.

Resolve the BOMs and compare them before you argue about the order. Boot 4.2.1 and Spring Cloud 2026.0.1 have no artifact in common, so their order changes nothing. Google's libraries BOM and Boot disagree on 35 artifacts, mostly gRPC and protobuf. Put the decision in one internal BOM, so that 180 builds do not each make it.

**Q: What breaks between services when half of the fleet uses Jackson 3?**
**Short:** Enums with an overridden toString are written differently, missing primitive fields become errors, and dates from hand-built mappers change format.

Each service passes its own tests, because both of its sides use one version. The failure appears in a consumer on the other version. Set `spring.jackson.use-jackson2-defaults=true` for the whole migration, and pin the wire format with golden JSON tests recorded on 3.5. Then remove the flag as a separate project. Check hand-built mappers separately, because the property does not reach them.

**Q: How can a catch block be silently wrong after the upgrade?**
**Short:** Jackson 3 exceptions are unchecked, so a catch for IOException no longer catches a parse failure, and the code still compiles if anything else in the block throws IOException.

A typical case opens a file and parses it in one try block. On Boot 3.5 a bad file was skipped, and on 4.2 it ends the loop. The compiler reports the problem only when the block holds nothing but Jackson calls. OpenRewrite changes the catch to `JacksonException`, which then misses the file errors. Search the old code for files that use both a mapper and `catch (IOException`, and let a person decide each one. The fix is usually `catch (IOException | JacksonException e)`.

**Q: How do you detect that a service lost an auto-configuration?**
**Short:** Record the active auto-configurations on Boot 3.5 and compare them in a test after the upgrade, because the service still starts and reports healthy without them.

Boot 4 splits auto-configuration into modules, so `flyway-core` or `spring-kafka` on the classpath is no longer enough. The condition evaluation report lists what matched. Compare simple class names, because the packages changed. A dependency tree comparison helps too, but it shows jars and not behaviour. This gate is cheap and catches the failures that health checks miss.

**Q: Can an internal starter support Boot 3 and Boot 4 from one artifact?**
**Short:** Avoid it. The Boot migration guide strongly discourages it, because the auto-configuration classes moved and one jar would need reflection or duplicate code.

Keep two release lines, and put the Boot line in the version number. Fixes land on the 4.x line first and are copied back. New features go to 4.x only, which gives teams a reason to move. Set the end of the 3.x line at the start of the project. Otherwise the last few services keep it alive for a long time.

**Q: What does OpenRewrite do for you here, and what does it not do?**
**Short:** It makes the mechanical edits for Boot 4.0 across every repository, but the last version on Maven Central has no Boot 4.2 or Spring Cloud 2026.0 step.

`rewrite-spring` 6.37.1 is the last release on Central, and later ones need an account and a subscription. Pin that version, and add your own YAML recipe for the final step to 4.2, the new train, and renamed starters. Recipes do not judge semantics. Catch blocks, wire formats, and test failures still need the owner. The gain is 180 similar diffs that a reviewer can read quickly.

**Q: What signals halt a wave?**
**Short:** Halt when two services roll back for the same cause, when one severe incident comes from the upgrade, or when a found cause also exists in services already released.

A per-service canary protects one service. A wave halt protects the rest of the fleet from the same cause. The canary must also look outside the service, at callers and at dead-letter topics, because a changed message format leaves the producer healthy. Restart only when a recipe step or a gate covers the cause, so that the same failure cannot return.

**Q: How do you choose the pilots and the last wave?**
**Short:** Pick pilots that cover the risky features, such as Kotlin, Spring Cloud, and custom Jackson code, and keep the most critical services for the last wave.

Easy pilots give a false estimate. Three varied services show most kinds of breakage while the cost of a failure is low. Critical services go last because the recipe and the gates have then been used on more than a hundred others. They should not be left until the final week, though, since they also need the longest soak.

**Q: A critical CVE appears when half of the fleet is still on 3.5. What do you do?**
**Short:** Patch the 4.2 half through the platform BOM, and for the 3.5 half use a commercial release, an emergency upgrade, or a mitigation in front of the service.

Open source support for 3.5 ended on June 30, 2026, so there is no free patch. Commercial support runs to June 30, 2032. That choice has a price and needs a contract, so decide on it before the project. The version dashboard tells you which services are exposed, and it must report running versions and not merged code.

**Q: How do you keep rollback possible?**
**Short:** Ship the upgrade alone, keep the wire format and database schema unchanged, and keep the previous image ready for a week.

A rollback fails when the new version has written something that the old one cannot read. Leave database migrations out of the release. Keep the Jackson flag on, so old consumers can read new messages. Use a new cache key prefix for each line. Finish failed Batch jobs first, because the new version cannot restart them. If all of that holds, the rollback is a plain redeploy.

**Q: How would the plan change for 10 services instead of 180?**
**Short:** Drop the runner, the custom recipe library, and the waves, and keep the gates, the pinned recipe command, and the one-service pilot.

Automation pays back through repetition. With 10 services, one team can upgrade by hand in a few weeks. The failures between services are the same at any size, so the golden JSON tests, the snapshot test, and the migrator in fail mode stay. So does the rule that the upgrade ships alone.

---

## Related / See Also

- [Spring Boot 4 Migration](../spring_boot_4_migration/spring_boot_4_migration.md): starters, package moves, Jackson 3, and test changes in one service.
- [Design: Extract One Module from a Spring Modulith Monolith](design_modulith_to_microservices_extraction.md): another change that keeps two systems consistent for weeks.
- [Spring Cloud Patterns](../spring_cloud_patterns/spring_cloud_patterns.md): the components that the release train versions together.
- [Spring Batch](../spring_batch/spring_batch.md): the metadata and restart rules behind the Batch limit.
- [Spring Testing](../spring_testing/spring_testing.md): test slices and `@MockitoBean`.
- [Testcontainers and Test Strategy](cross_cutting/testcontainers_and_test_strategy.md): the integration tests that the gates run.
- [GitOps with Argo CD and Flux](../../devops/gitops_argocd_flux/gitops_argocd_flux.md): how the rollout state is declared and reverted.
