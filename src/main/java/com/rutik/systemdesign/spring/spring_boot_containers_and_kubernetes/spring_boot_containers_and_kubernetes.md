# Spring Boot in Containers and on Kubernetes

> Baseline: **Spring Boot 4.2.1**, Spring Cloud **2026.0.1** (Spring Cloud Kubernetes 5.1.1), JDK 25 LTS. Each result marked "measured" comes from one laptop (Apple M5, macOS, Amazon Corretto 25) with no container. The cluster, buildpack, and Spring Cloud Kubernetes behaviour comes from the projects' documentation and source, read on December 22, 2026. It was not measured.

## 1. Concept Overview

A Spring Boot service becomes a container image, and Kubernetes starts and stops that image many times a day. Six decisions belong to the Spring side of that boundary:

| Decision | Options | What a wrong choice costs |
|---|---|---|
| How the jar becomes image layers | uber jar, extracted layers, buildpacks | Every release uploads and pulls all dependencies |
| Who writes the image recipe | Dockerfile, `spring-boot:build-image` | A shell you expected is absent, or a base image nobody patches |
| Startup optimization | none, AOT cache, native image | A cache that the JVM rejects without a failed start |
| Heap size | JVM default, percentage, buildpack calculator | A wasted pod, or an `OOMKilled` pod |
| Shutdown | graceful period, `preStop`, grace period | Failed requests on every deployment |
| Service discovery | Kubernetes DNS, Spring Cloud Kubernetes, Eureka | Two registries that disagree |

This page covers only the Spring part of each decision. The general material has other owners:

- [Container and Deployment Patterns](../../backend/container_and_deployment_patterns/container_and_deployment_patterns.md): multi-stage builds, probes, rolling updates, disruption budgets, and autoscaling
- [Containers and Docker](../../devops/containers_and_docker/containers_and_docker.md): image layers, the build cache, and image hardening
- [Kubernetes Workloads and Objects](../../devops/kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md): Deployments, Services, and ConfigMaps
- [AOT Startup and Class Data Sharing](../../java/aot_startup_and_class_data_sharing/aot_startup_and_class_data_sharing.md): how the AOT cache works in the JVM
- [Zero-Downtime Deploys and Config](../case_studies/cross_cutting/zero_downtime_deploys_and_config.md): the full deployment sequence with database migrations

---

## 2. Intuition

**One-line analogy:** an image is a stack of printed pages. If the page that changes every day is on the bottom, you reprint the whole stack every day.

**Mental model.** An uber jar is one file. One changed class changes the file, so the registry stores the file again and every node pulls it again. Spring Boot can split that file by rate of change. Released libraries change once a month, and your classes change several times a day. When they are in different layers, a release moves only the small one.

**Why it matters.** Containers add a second runtime contract. The JVM reads its memory and CPU from the cgroup. Kubernetes stops the process with a signal and a deadline. The image can lack a shell. Each of these is invisible on a laptop, so the defects appear first in production.

**Key insight.** Every optimization here binds things together. A layered image binds nothing. An AOT cache binds the image to one JDK build, one set of jars, and some JVM flags. A fixed heap binds the image to one memory limit. Know what each choice binds, and change those things together.

---

## 3. Core Principles

1. **Order layers by rate of change.** Dependencies go first and application classes go last.
2. **Run the extracted form.** The AOT cache works only with it. The Spring documentation also recommends it for production startup.
3. **Train the cache in the final image.** Use the same JDK, the same files, and the same JVM flags as production.
4. **Size the heap from the limit, then prove the rest fits.** The heap is one of several memory regions.
5. **Make every deadline contain the ones inside it.** The pod grace period must cover the `preStop` delay plus the Spring shutdown phases.
6. **Stop new traffic before you stop the server.** Clients learn about a terminated pod late, and client-side caches make it later.
7. **Use one source of truth for discovery.** On Kubernetes, the API server already has the list of ready pods.

---

## 4. Types / Architectures / Strategies

### 4.1 Ways to build the image

| Method | Needs | You control | You give up |
|---|---|---|---|
| Uber jar in a Dockerfile | Docker | Everything | Layer reuse and the AOT cache |
| Extracted layers in a Dockerfile | Docker | Base image, users, flags | You maintain the recipe in each repository |
| `spring-boot:build-image` | A Docker daemon | Builder, run image, environment | Direct control of the base image and the launcher |
| Native image through buildpacks | A Docker daemon, long builds | Reachability hints | JIT peak throughput. See [GraalVM Native](../spring_native_graalvm/spring_native_graalvm.md) |

### 4.2 The two extraction layouts

`java -Djarmode=tools -jar app.jar extract` writes one of two layouts:

| Layout | Command | Start command | Fits the AOT cache |
|---|---|---|---|
| Default | `extract` | `java -jar app/app.jar` | Yes |
| Launcher | `extract --launcher` | The Spring Boot launcher class | No, use the default layout |

In the default layout, a small jar holds your classes, and its manifest points to jars in `lib/`. The Spring Boot loader is not needed, so the `spring-boot-loader` layer directory is empty.

### 4.3 Discovery on Kubernetes

| Approach | Who picks the pod | Spring dependency |
|---|---|---|
| Service DNS name | kube-proxy or the mesh, per connection | None |
| Spring Cloud Kubernetes, `SERVICE` mode | kube-proxy, after a lookup of the Service | `spring-cloud-starter-kubernetes-client-loadbalancer` |
| Spring Cloud Kubernetes, `POD` mode (default) | Spring Cloud LoadBalancer in the client, per request | The same starter, plus read access to the API server |
| Eureka | Spring Cloud LoadBalancer in the client, per request | A Eureka server that you operate |

---

## 5. Architecture Diagrams

### From jar to running pod

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    jar([Uber jar]) --> ext(jarmode<br/>extract)
    ext --> dep(dependencies<br/>54 MB)
    ext --> app(application<br/>52 KB)
    dep --> img(Final stage<br/>JRE 25)
    app --> img
    img --> run(Training run<br/>onRefresh)
    run --> aot(app.aot<br/>109 MB)
    aot --> pod([Pod])
    img --> pod

    class jar,pod io
    class ext,run mathOp
    class dep,img base
    class app train
    class aot frozen
```

The sizes are measured for a service with Spring MVC, JPA, H2, and Actuator. The application layer is about one thousandth of the dependencies. The AOT cache is twice the dependencies and changes with every build.

### Shutdown of one pod

```mermaid
sequenceDiagram
    participant A as API server
    participant K as Kubelet
    participant P as Spring Boot
    participant C as Caller
    A->>K: Pod is Terminating
    A-->>C: Pod leaves EndpointSlice (arrives later)
    K->>K: preStop sleep, 10 s
    C->>P: New requests still succeed
    K->>P: SIGTERM
    P->>P: Close the port, finish active requests
    C--xP: New connection fails
    P->>P: Close pools and context
    P-->>K: Exit code 143
    Note over K,P: SIGKILL if the grace period ends first
```

Removal from the EndpointSlice and the `preStop` hook start at the same time. The sleep gives callers time to learn that the pod is leaving while the pod can still answer.

<!-- clip keep-serving-until-the-news-arrives -->

### Where the memory goes in a 1 GiB pod

```mermaid
xychart-beta
    title "Buildpack memory calculator, 1024 MiB limit, 20,000 classes"
    x-axis ["Heap", "Stacks", "Code cache", "Metaspace", "Direct"]
    y-axis "MiB" 0 --> 650
    bar [400, 250, 240, 124, 10]
```

With the default count of 250 threads, the calculator leaves 400 MiB for the heap. That is 39 percent of the limit, which surprises teams that expect 75 percent.

---

## 6. How It Works - Detailed Mechanics

### 6.1 Layered jars

Boot packages a `layers.idx` file in the jar. It lists four layers in the order in which to add them. The `tools` jar mode reads that file. This output is measured on Boot 4.2.1:

```bash
$ java -Djarmode=tools -jar orders-1.jar list-layers
dependencies
spring-boot-loader
snapshot-dependencies
application

$ java -Djarmode=tools -jar orders-1.jar extract --layers --destination target/layers
$ du -sk target/layers/*
52      target/layers/application
53888   target/layers/dependencies
0       target/layers/snapshot-dependencies
0       target/layers/spring-boot-loader
```

The extracted application jar keeps the name of the input file. If the input is `orders-1.jar`, the result is `application/orders-1.jar`. That is why the official Dockerfile renames the jar to `application.jar` first.

If your company publishes internal libraries every day, put them in their own layer. Define custom layers in the Maven or Gradle plugin, so that a daily internal release does not replace the layer with the 50 MB of public libraries.

### 6.2 The Dockerfile, broken and fixed

```dockerfile
# BROKEN
FROM eclipse-temurin:25-jdk AS builder
WORKDIR /builder
COPY target/*.jar application.jar
RUN java -Djarmode=tools -jar application.jar extract --layers --destination extracted
# The cache is trained here, with the JDK of this stage and G1
RUN cp -r extracted/dependencies/. extracted/application/. . \
 && java -XX:AOTCacheOutput=app.aot -Dspring.context.exit=onRefresh -jar application.jar

FROM bellsoft/liberica-openjre-debian:25-cds
WORKDIR /application
COPY --from=builder /builder/extracted/dependencies/ ./
COPY --from=builder /builder/extracted/application/ ./
COPY --from=builder /builder/app.aot ./
ENTRYPOINT java $JAVA_OPTS -XX:+UseZGC -XX:AOTCache=app.aot -jar application.jar
```

This image starts and passes its health checks, but it has three defects:

- The cache comes from a different JDK build than the one that runs. The JVM rejects it.
- The cache was trained with G1 and the service runs ZGC. The JVM rejects it for that reason too.
- The shell form of `ENTRYPOINT` puts `/bin/sh` between the container runtime and the JVM. Whether SIGTERM reaches the JVM depends on whether that shell replaces itself with the command.

```dockerfile
# FIX
FROM bellsoft/liberica-openjre-debian:25-cds AS builder
WORKDIR /builder
COPY target/*.jar application.jar
RUN java -Djarmode=tools -jar application.jar extract --layers --destination extracted

FROM bellsoft/liberica-openjre-debian:25-cds
RUN useradd --system --uid 10001 spring
WORKDIR /application
COPY --from=builder /builder/extracted/dependencies/ ./
COPY --from=builder /builder/extracted/spring-boot-loader/ ./
COPY --from=builder /builder/extracted/snapshot-dependencies/ ./
COPY --from=builder /builder/extracted/application/ ./
# One place for the flags that must be equal in training and in production
ENV JAVA_TOOL_OPTIONS="-XX:+UseG1GC -XX:MaxRAMPercentage=65"
RUN java -XX:AOTCacheOutput=app.aot -Dspring.context.exit=onRefresh \
         -Dspring.profiles.active=training -jar application.jar
# Fail the build if the JVM does not accept the cache
RUN java -XX:AOTMode=on -XX:AOTCache=app.aot -Dspring.context.exit=onRefresh \
         -Dspring.profiles.active=training -jar application.jar
USER 10001
ENTRYPOINT ["java", "-XX:AOTCache=app.aot", "-jar", "application.jar"]
```

The training run and the service now use the same image, files, and flags. The second `RUN` is the test. With `-XX:AOTMode=on`, a rejected cache ends the JVM with exit code 1. With the default mode, the JVM logs errors and continues without the cache.

These rejections are measured on JDK 25:

| Change after training with G1 | Default mode | `-XX:AOTMode=on` |
|---|---|---|
| None | Cache used | Exit 0 |
| `touch application.jar` (timestamp only) | Rejected: `timestamp has changed` | Exit 1 |
| A different vendor's build of JDK 25 | Rejected: `different version or build of HotSpot` | Not run |
| `-XX:+UseZGC` | Rejected | Not run |
| `-XX:+UseCompactObjectHeaders` | Rejected | Not run |
| `-XX:+UseSerialGC` | Opened with no rejection | Not run |
| Cache file missing | Error logged, start continues | Not run |

Do not set `-XX:AOTMode=on` in the `ENTRYPOINT`. It turns a slower start into no start.

### 6.3 What the cache gives and costs

The table gives the median of 10 starts for each form, interleaved, with `-Xmx512m`. The time is the "process running for" value in the Boot startup log.

| Form | Median start | Range | Resident memory after start |
|---|---|---|---|
| Uber jar | 1.65 s | 1.53 to 1.91 s | 266 MB |
| Extracted | 1.69 s | 1.52 to 2.17 s | 259 MB |
| Extracted with AOT cache | 0.72 s | 0.65 to 0.89 s | 286 MB |

Two results are easy to misread:

- Extraction alone gave no gain on this machine. The difference is inside the noise. The Spring documentation says that nested jars have a small cost that depends on the size of the jar. Extract because the cache and the layers need it.
- The `app.aot` file is 109 MB, against 54 MB of dependencies. Every build creates a new one. A release that moved 52 KB of application layer now moves about 109 MB before compression.

So the cache trades registry and pull traffic for startup CPU. It is a good trade for a service that scales out during traffic peaks. It is a poor trade for a service with two pods that restart once a week.

### 6.4 The training run must not need a database

`-Dspring.context.exit=onRefresh` stops the application after all singletons exist and before the lifecycle starts. Web servers and listeners do not start, but bean constructors run. Hibernate reads database metadata at that point, and no database exists during an image build. This is a training profile for JPA and Flyway:

```properties
# application-training.properties
spring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect
spring.jpa.properties.hibernate.boot.allow_jdbc_metadata_access=false
spring.jpa.hibernate.ddl-auto=none
spring.sql.init.mode=never
spring.flyway.enabled=false
```

Measured with an unreachable database URL: the run fails at `entityManagerFactory` without the JPA settings, and completes with them.

A failed run still writes a cache file. In the lab, the failed run left a 75 MB `app.aot` and ended with exit code 1. The exit code stops a Docker `RUN` step. A shell script that ignores it can ship a partial cache.

Set the property as a JVM system property with `-D`. As a program argument, `--spring.context.exit=onRefresh` had no effect in the lab, and the application kept running.

The [Spring Framework documentation](https://docs.spring.io/spring-framework/reference/integration/aot-cache.html) adds one more point for Java 25. The cache also stores method profiles. A training run that serves representative requests records more useful profiles than one that stops at refresh.

### 6.5 `spring-boot:build-image`

The Maven goal sends the application to a Cloud Native Buildpacks builder, which makes the image. No Dockerfile is necessary, but a Docker daemon is.

```xml
<plugin>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-maven-plugin</artifactId>
  <configuration>
    <image>
      <name>registry.example.com/orders:${project.version}</name>
      <env>
        <BP_JVM_VERSION>25</BP_JVM_VERSION>
        <BP_JVM_AOTCACHE_ENABLED>true</BP_JVM_AOTCACHE_ENABLED>
        <TRAINING_RUN_JAVA_TOOL_OPTIONS>-Dspring.profiles.active=training</TRAINING_RUN_JAVA_TOOL_OPTIONS>
      </env>
    </image>
  </configuration>
</plugin>
```

These defaults apply in Boot 4.2:

| Setting | Default | Consequence |
|---|---|---|
| Builder | `paketobuildpacks/ubuntu-resolute-builder:latest` | The tag moves. Pin a digest for a repeatable build |
| Run image | `paketobuildpacks/ubuntu-resolute-run-tiny:latest` | It has no shell |
| Pull policy | `ALWAYS` | Each build can get a newer base image |
| User | Not root | File writes need a writable volume |
| Created date | A fixed date | Equal inputs give an equal image. Do not use the date to judge image age |

Three traps come from the buildpack documentation:

- **Secrets in the image.** When the AOT cache is on, the build-time `JAVA_TOOL_OPTIONS` value is stored in the image and used at launch. A proxy or truststore password in that variable is then published with the image. Put such build-only options in `TRAINING_RUN_JAVA_TOOL_OPTIONS`, which applies only to the training run. When you set it, the image does not get the build-time value.
- **Spring AOT together with training options.** If `BP_SPRING_AOT_ENABLED` is `true` and `TRAINING_RUN_JAVA_TOOL_OPTIONS` is set, the build fails. Bean definitions that Spring AOT fixed at build time cannot change with different options.
- **Service bindings.** The buildpack adds Spring Cloud Bindings for Boot 3.x to 4.1. For Boot 4.2 and later it adds nothing unless you set `BP_SPRING_CLOUD_BINDINGS_VERSION`. Its documentation says that no released version supports Boot 4.2. A service that got its database URL from a mounted binding loses that URL after the upgrade.

### 6.6 Heap size in a container

The JVM reads the cgroup limit and gives the heap 25 percent of it by default. A 1 GiB pod gets a 256 MiB heap. There are three ways to change that:

| Method | Heap at a 1 GiB limit | Behaviour when the limit changes |
|---|---|---|
| `-Xmx700m` | 700 MiB | Fixed. A smaller limit causes `OOMKilled` |
| `-XX:MaxRAMPercentage=65` | about 665 MiB | Follows the limit |
| Paketo memory calculator | 400 MiB with 250 threads | Follows the limit and reserves the other regions first |

The calculator runs at container start. It subtracts fixed regions from the limit and gives the remainder to the heap:

```
metaspace = 14,000,000 bytes + 5,800 bytes x loaded class count
stacks    = 1 MiB x BPL_JVM_THREAD_COUNT      (default 250)
code      = 240 MiB
direct    = 10 MiB
heap      = limit - metaspace - stacks - code - direct - head room
```

For 20,000 classes, metaspace is 130,000,000 bytes, or 124 MiB. The result depends strongly on the thread count:

| Limit | Heap with 250 threads | Heap with 50 threads |
|---|---|---|
| 1024 MiB | 400 MiB | 600 MiB |
| 768 MiB | 144 MiB | 344 MiB |
| 512 MiB | Refuses to start | 88 MiB |

At 512 MiB, the fixed regions need 624 MiB, so the launcher stops with `fixed memory regions require ... which is greater than ... available`. This is a safe failure. The same service with `-XX:MaxRAMPercentage=75` starts, then can die under load.

The buildpack sets the count to 50 for a reactive application. It does the same for a servlet application on Java 21 or later when `spring.threads.virtual.enabled=true` is written literally in the main `application.properties` or YAML file. It does not see a value that comes from an environment variable or a profile file.

Two more limits affect the JVM. The CPU limit sets the processor count, so a pod with one CPU gets the Serial collector on JDK 25. In the lab, `-XX:ActiveProcessorCount=1` selected Serial and the default selected G1. Select the collector with an explicit flag, because the AOT cache also depends on it. The [backend page](../../backend/container_and_deployment_patterns/container_and_deployment_patterns.md) has the full collector rule and the JDK 27 change.

### 6.7 Graceful shutdown

Graceful shutdown is on by default for Tomcat, Jetty, and Reactor Netty. `spring.lifecycle.timeout-per-shutdown-phase` sets the time for each phase. In the lab, a request that takes 5 seconds was active when SIGTERM arrived one second later:

| Configuration | Active request | New connection after SIGTERM | Exit |
|---|---|---|---|
| Default | 200 after 5.1 s | Refused or reset | 143 after 4 s |
| `timeout-per-shutdown-phase=2s` | Connection closed with no response | Refused | 143 after 2 s |
| `server.shutdown=immediate` | Connection closed with no response | Refused | 143 after 1 s |

Two facts follow. First, Boot does not send 503 to new requests. It closes the port, so a caller sees a connection error. Only a delay before SIGTERM prevents that. Second, the JVM exits with 143 (128 + 15) after a correct shutdown. An alert on "exit code is not 0" fires on every deployment.

The pod specification must add the numbers:

```yaml
spec:
  terminationGracePeriodSeconds: 45      # more than 10 + 25
  containers:
    - name: orders
      image: registry.example.com/orders:1.4.0
      env:
        - name: SPRING_LIFECYCLE_TIMEOUT_PER_SHUTDOWN_PHASE
          value: "25s"
      lifecycle:
        preStop:
          sleep:
            seconds: 10                  # no shell or sleep binary needed
```

The grace period starts before the `preStop` hook, so the hook uses part of it. The timeout applies to each phase. A service with a Kafka listener container and a web server can use more than one phase, so count the phases that can wait.

**The missing shell.** This configuration is common and does not work on the default buildpack image:

```yaml
# BROKEN on a tiny or distroless run image: there is no sh to execute
lifecycle:
  preStop:
    exec:
      command: ["sh", "-c", "sleep 10"]
```

The hook fails, and Kubernetes emits a `FailedPreStopHook` event. The delay does not happen. The fix is the built-in `sleep` action shown above. Kubernetes enabled it by default in 1.30, and it is stable since 1.34.

### 6.8 Spring Cloud Kubernetes

Spring Cloud Kubernetes gives Spring Cloud interfaces to Kubernetes data. It has two client libraries, Fabric8 and the official Java client. You cannot combine their starters.

```yaml
spring:
  application:
    name: orders
  cloud:
    kubernetes:
      discovery:
        use-endpoint-slices: true       # default false
      loadbalancer:
        mode: SERVICE                   # default POD
```

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata: {name: discovery-reader, namespace: shop}
rules:
  - apiGroups: [""]
    resources: ["services", "pods"]
    verbs: ["get", "list", "watch"]
  - apiGroups: ["discovery.k8s.io"]
    resources: ["endpointslices"]
    verbs: ["get", "list", "watch"]
```

Four defaults need a decision:

- **Endpoints API.** The client reads the `Endpoints` API unless `use-endpoint-slices` is `true`. Kubernetes deprecated that API in 1.33. It also truncates the list at 1,000 addresses, so a client can miss pods of a large service.
- **Load balancer mode.** `POD` mode selects a pod in the client. `SERVICE` mode uses the Service address and leaves the choice to the cluster.
- **Permissions.** Each service account needs `get`, `list`, and `watch` on the resources. If the application also reads Secrets through the API, a compromised pod can list every Secret in the namespace. Mount configuration as files and use `spring.config.import=configtree:` where you can.
- **Reload.** The in-process reload feature is deprecated. The replacement is the Configuration Watcher, a separate controller that calls the `/refresh` actuator endpoint or sends a Spring Cloud Bus event. A rolling restart is often simpler, and it gives an immutable version to roll back to.

### 6.9 The client cache is longer than the `preStop` delay

Spring Cloud LoadBalancer caches the instance list for 35 seconds by default. In `POD` mode, or with a registry, this sequence follows from the defaults:

```
t = 0 s     Pod B is Terminating. It leaves the EndpointSlice.
t = 0 s     preStop sleeps for 10 s. Pod B still answers.
t = 10 s    SIGTERM. Pod B closes its port.
t = 10-35 s A caller with a list cached just before t = 0 still selects pod B.
            Each selection is a connection error.
```

```yaml
# BROKEN: POD mode with the default cache, and a 10 s preStop
spring.cloud.kubernetes.loadbalancer.mode: POD
spring.cloud.loadbalancer.cache.ttl: 35s
```

```yaml
# FIX A: let the cluster select the pod
spring.cloud.kubernetes.loadbalancer.mode: SERVICE
```

```yaml
# FIX B: keep per-request balancing, with a cache shorter than the preStop delay
spring.cloud.kubernetes.loadbalancer.mode: POD
spring.cloud.loadbalancer.cache.ttl: 5s     # preStop is 10 s
```

Add a retry on connection failure for idempotent calls in both cases. A refused connection never reached the application, so a retry on another pod is safe.

---

## 7. Real-World Examples

- **Spring team, startup figures.** The [Spring blog](https://spring.io/blog/2024/08/29/spring-boot-cds-support-and-project-leyden-anticipation) of August 29, 2024 reports about 1.5 times faster startup and 16 percent lower memory for a minimal Tomcat application with extraction and CDS on a MacBook M2. It reports about 3 times faster startup for early Project Leyden builds. The lab here gave 2.3 times with the JDK 25 cache.
- **Paketo Buildpacks.** The Paketo builder is the default for `build-image`. It is a good example of a central recipe: the memory calculator, a non-root user, and a base image without a shell arrive in each service without a line of Dockerfile.
- **Kubernetes, the Endpoints API.** The project deprecated `Endpoints` in version 1.33. The stated reasons include truncation of long lists and no support for dual-stack clusters. A Java client that keeps an old default inherits both limits.

---

## 8. Tradeoffs

### Dockerfile against buildpacks

| Dimension | Dockerfile with extracted layers | `build-image` |
|---|---|---|
| Base image patch | Each repository changes `FROM` | The builder supplies it at the next build |
| Heap sizing | Your flag | Memory calculator, conservative |
| Debug access | You can keep a shell | Default image has none, so use an ephemeral debug container |
| CI needs | Any OCI builder | Docker daemon access |
| Best for | A few services with special needs | A fleet that needs one recipe |

### Startup options

| Dimension | Plain JVM | AOT cache | Native image |
|---|---|---|---|
| Startup in the lab | 1.65 s | 0.72 s | Not measured here |
| Image cost | None | About 109 MB for each build | A different build pipeline |
| Peak throughput | Full JIT | Full JIT | No JIT |
| Behaviour when stale | Not applicable | Slower start, error in the log | Not applicable |
| Code restrictions | None | None | Reachability metadata |

### Discovery on Kubernetes

| Dimension | Service DNS | Spring Cloud Kubernetes | Eureka |
|---|---|---|---|
| Moving parts | None | A client library and RBAC | A server cluster |
| Failure detection | Readiness probe | Readiness probe | Lease: 30 s heartbeat, 90 s expiry by default |
| Balancing | Per connection | Per request in `POD` mode | Per request |
| Spans clusters and VMs | No | No | Yes |
| Non-Java callers | Yes | No | Client library needed |

---

## 9. When to Use / When NOT to Use

**Use the AOT cache when** startup time affects users. Examples are scale-out during a peak, scale-to-zero, and short jobs. The JDK must be 25 or later.

**Do not use it when** the pod count is stable, or when your pipeline cannot run the application during the build.

**Use `build-image` when** many teams need the same patched recipe and the builder has access to a Docker daemon.

**Do not use it when** the image needs system packages that the run image lacks, or when CI forbids a daemon.

**Use Spring Cloud Kubernetes when** you need request-level balancing for long-lived HTTP/2 connections without a mesh, or you have code that depends on `DiscoveryClient`.

**Do not use it when** a DNS name is enough. That covers most services.

**Keep Eureka when** callers or services run outside the cluster. Read [Spring Cloud Patterns](../spring_cloud_patterns/spring_cloud_patterns.md) for its server behaviour.

**Do not run Eureka and Kubernetes discovery for the same calls.** A pod can be ready in one and absent from the other.

---

## 10. Common Pitfalls

These are failure patterns that follow from the mechanics in section 6. They are not reports from a named company.

**1. The cache that nobody uses.** A team enables the AOT cache and sees faster starts. Months later, a platform change adds `-XX:+UseZGC` to every Deployment through `JAVA_TOOL_OPTIONS`. Every JVM now rejects the cache. Pods start, probes pass, and only startup time changes. Detection: count the log line `Unable to use AOT cache`, and alert on the startup time metric. Prevention: keep the training flags and the runtime flags in one variable.

**2. A 75 percent heap in a small pod.** At a 512 MiB limit, 75 percent leaves 128 MiB for metaspace, code cache, thread stacks, and buffers. A JPA service can use that much for metaspace alone. The pod dies with exit code 137 under load, and the Java heap shows nothing wrong. Use Native Memory Tracking to size the remainder, as shown in [JVM Tuning for Services](../../java/case_studies/cross_cutting/jvm_tuning_and_gc_for_services.md).

**3. A `preStop` hook that fails in silence.** A team moves from a Dockerfile to `build-image`. The new run image has no shell, so the `exec` hook fails. The deployment succeeds, and each rollout now drops a few requests. Watch for `FailedPreStopHook` events, and use the `sleep` action.

**4. Alerts on exit code 143.** After SIGTERM, a correct JVM exit is 143. Exclude it from crash alerts. Keep 137, which means SIGKILL: the grace period ended, or the kernel killed the process for memory.

**5. Liveness that checks the database.** A database outage makes every pod fail its liveness probe, and Kubernetes restarts the fleet. Put dependencies in readiness only if one pod can be unready while others serve. [Spring Boot Actuator](../spring_boot_actuator/spring_boot_actuator.md) covers the probe groups.

**6. Virtual threads that the calculator cannot see.** A team sets `SPRING_THREADS_VIRTUAL_ENABLED=true` in the Deployment. The buildpack reads only the packaged file, so it still reserves 250 MiB for stacks. Set `BPL_JVM_THREAD_COUNT` in the Deployment, or put the property in `application.properties`.

---

## 11. Technologies & Tools

| Tool | Role | Note |
|---|---|---|
| `spring-boot-jarmode-tools` | Extracts layers, lists layers, prints the SBOM | Part of the uber jar. The `sbom` command is available since Boot 4.2 |
| `spring-boot-maven-plugin` | `build-image` and `build-image-no-fork` | Use the second form when you bind the goal to a phase |
| Paketo Buildpacks | Default builder for `build-image` | Supplies the JRE, the memory calculator, and the AOT training run |
| Jib | Builds an image without a Docker daemon | A third-party plugin, useful when CI has no daemon |
| Spring Cloud Kubernetes 5.1 | Discovery, configuration, load balancer | Choose Fabric8 or the official Java client |
| Configuration Watcher | Refreshes applications after a ConfigMap change | Runs as a separate Deployment |
| `kubectl debug` | Adds a temporary container with a shell | Necessary for images without one |

---

## 12. Interview Questions with Answers

**Q: Why do users see connection errors during a rolling deployment when graceful shutdown is on?**
**Short:** Graceful shutdown closes the port at SIGTERM, but callers can still have the pod in their endpoint list. A preStop delay keeps the pod answering until they stop.

Kubernetes removes the pod from the EndpointSlice and starts the shutdown at the same time. The removal must then travel to each node and each client. Graceful shutdown protects requests that are already active. It does not help a caller that opens a connection after the port closed. Add a `preStop` sleep of about 10 seconds, and make the grace period longer than the sleep plus the Spring timeout.

**Q: The AOT cache is enabled but startup is not faster. What do you check first?**
**Short:** Check whether the JVM accepted the cache. A different JDK build, a changed jar timestamp, or a different collector makes the JVM log an error and start without it.

Run with `-Xlog:aot` and look for a rejection line. Then compare the training command with the production command. In JDK 25, a cache trained with G1 is rejected under ZGC, and also when compact object headers are switched on. Train in the final image stage, and verify with `-XX:AOTMode=on` in the build so that a mismatch fails the pipeline.

**Q: Why is copying the uber jar into an image a poor choice?**
**Short:** The jar is one file, so one changed class replaces the whole layer. Every release then uploads and pulls all dependencies again.

In the lab application, dependencies are 54 MB and application classes are 52 KB. With extracted layers, a normal release changes only the small layer. The extracted form is also the only form that the AOT cache supports. Use `java -Djarmode=tools -jar app.jar extract --layers` in a builder stage.

**Q: How much heap does a JVM get by default in a 1 GiB container?**
**Short:** 256 MiB, because the default MaxRAMPercentage is 25. The JVM reads the container limit, not the memory of the node.

The low default leaves most of the pod unused. Raise the percentage, but keep space for metaspace, code cache, stacks, and direct buffers. A value of 65 is a safer start than 75 for a pod of 1 GiB or less. Then confirm the remainder with Native Memory Tracking under load.

**Q: A pod is OOMKilled but the heap dump shows plenty of free heap. How is that possible?**
**Short:** The kernel counts all process memory, not only the heap. Metaspace, thread stacks, code cache, and direct buffers can exceed what the heap setting left free.

The heap setting limits one region. A Spring service with JPA can load 20,000 classes, which is more than 100 MiB of metaspace. Two hundred platform threads can reserve 200 MiB of stack. Lower the heap percentage or raise the limit, and measure each region with Native Memory Tracking.

**Q: Why can a buildpack image refuse to start with a 512 MiB limit?**
**Short:** The memory calculator reserves stacks for 250 threads, 240 MiB of code cache, and metaspace first. If those exceed the limit, it stops the launch.

For 20,000 classes the fixed regions need about 624 MiB. The launcher prints the regions and exits before the JVM starts. With virtual threads or a reactive stack, lower `BPL_JVM_THREAD_COUNT` to 50, which leaves about 88 MiB of heap. That is still very small, so raise the limit as well.

**Q: What does the preStop hook do that terminationGracePeriodSeconds does not?**
**Short:** The hook delays SIGTERM so that the pod keeps serving. The grace period is only the total deadline before SIGKILL, and the hook uses part of it.

A long grace period alone does not delay the shutdown. The JVM gets SIGTERM at once and closes its port. The two values work together: a 10 second hook and a 25 second Spring phase need a grace period above 35 seconds. If the hook is still running at the deadline, the kubelet adds only 2 seconds.

**Q: Your exec preStop hook worked with a Dockerfile and fails after a move to build-image. Why?**
**Short:** The default run image of build-image has no shell, so an exec hook with sh cannot start. Use the built-in sleep action instead.

Boot 4.2 uses the `ubuntu-resolute-run-tiny` image by default. Kubernetes reports a `FailedPreStopHook` event and continues with the termination, so the delay is lost. The `preStop.sleep` action runs in the kubelet and needs nothing from the image. It is on by default since Kubernetes 1.30.

**Q: Do you need Eureka on Kubernetes?**
**Short:** Usually not. A Kubernetes Service already gives a stable name and removes pods that fail readiness. Eureka helps when callers or services live outside the cluster.

Eureka adds a server that you operate and a second opinion about health. By default its lease is renewed every 30 seconds and expires after 90 seconds, while a readiness probe can remove a pod faster. Keep it for a mixed estate of virtual machines and clusters. During a migration, move callers to DNS names service by service.

**Q: What is the difference between POD and SERVICE mode in Spring Cloud Kubernetes?**
**Short:** POD mode, the default, picks a pod in the client for each request. SERVICE mode calls the Service address and lets the cluster pick the pod for each connection.

Client-side selection helps with long-lived HTTP/2 connections, where the cluster balances only at connection time. It also puts a cached instance list in each caller. The cache lives for 35 seconds by default, which is longer than a normal `preStop` delay. If you use `POD` mode, make the cache time shorter than that delay.

**Q: Why should you set use-endpoint-slices to true?**
**Short:** The default reads the Endpoints API, which Kubernetes deprecated in 1.33 and which truncates at 1,000 addresses. EndpointSlice is the supported replacement.

A client that reads a truncated list never sends traffic to the missing pods. The change needs a Role that permits `get`, `list`, and `watch` on `endpointslices` in the `discovery.k8s.io` group. If the cluster does not support the API, the application fails at startup, so test the setting in each cluster version.

**Q: How do you run AOT training in an image build when the application needs a database?**
**Short:** Stop at context refresh and use a training profile that sets the Hibernate dialect, disables JDBC metadata access, and turns off Flyway.

`-Dspring.context.exit=onRefresh` prevents the start of servers and listeners, but singletons are still created. Hibernate normally contacts the database at that point. Set `spring.jpa.database-platform` and `hibernate.boot.allow_jdbc_metadata_access=false`. Always check the exit code, because a failed run can still leave a cache file.

**Q: What does an AOT cache do to the benefit of layered images?**
**Short:** It adds a large file that changes with every build. In the lab the cache is 109 MB, against 52 KB for the application layer.

The dependency layer stays cached, but each release now ships the new cache file. Node pull time can then use up part of the startup gain, especially on a new node. Measure the time from pod scheduled to pod ready, not only JVM startup. Skip the cache for services that rarely start.

**Q: How can a build-time secret leak into a buildpack image?**
**Short:** With the AOT cache on, the buildpack stores the build-time JAVA_TOOL_OPTIONS value in the image and applies it at launch.

The buildpack does this so that the runtime flags match the training flags. Anyone who can pull the image can read the value, for example a truststore password. Move build-only options to `TRAINING_RUN_JAVA_TOOL_OPTIONS`, which the buildpack uses for the training run and does not store for launch.

**Q: A Spring Boot pod exits with code 143. Is that an error?**
**Short:** No. 143 is 128 plus signal 15, so the JVM ended after SIGTERM. In the lab a complete graceful shutdown gave exactly this code.

Code 137 is the one to investigate. It means SIGKILL, from an expired grace period or from the memory limit. The pod status shows `OOMKilled` in the second case. Configure alerts on 137 and on restarts, not on every nonzero code.

**Q: How do you apply a ConfigMap change to a running Spring Boot service?**
**Short:** Use a rolling restart that follows a ConfigMap hash in the pod template. The Spring alternative is the Configuration Watcher with the refresh endpoint.

A mounted ConfigMap file changes on disk after some time, but Spring Boot does not reread it. The reload feature inside Spring Cloud Kubernetes is deprecated in favour of the Configuration Watcher. That controller needs an exposed `/refresh` endpoint or a message broker. A restart gives you a version that you can roll back.

**Q: Which permissions does Spring Cloud Kubernetes need, and what is the risk?**
**Short:** It needs get, list, and watch on services, pods, and endpoints, plus ConfigMaps and Secrets if it loads configuration. Secret access lets a compromised pod read every Secret in the namespace.

Give each application its own service account and a namespaced Role. Grant discovery resources only when you use discovery. Load secrets from mounted files instead of the API, so the pod sees only its own. Avoid `all-namespaces`, which the project describes as a burden for the API server and the application.

**Q: When do you choose a Dockerfile over buildpacks?**
**Short:** Choose a Dockerfile when you need control of the base image, extra system packages, or a build without a Docker daemon. Choose buildpacks for one patched recipe across a fleet.

The main difference appears at the second year, not the first day. With Dockerfiles, a base image fix needs a change in each repository. With buildpacks, a rebuild picks it up, but you accept the defaults, such as no shell and a conservative heap. In both cases, rebuild on a schedule, because an image that is never rebuilt is never patched.

---

## 13. Best Practices

1. Extract layers in a builder stage, and copy them in the order dependencies, loader, snapshots, application.
2. Train the AOT cache in the final stage, as the last file added.
3. Verify the cache in the build with `-XX:AOTMode=on`. Use the default mode in production.
4. Keep the collector and header flags in one variable that both runs use.
5. Use the exec form of `ENTRYPOINT`.
6. Run as a user other than root, and give the pod a writable volume only where it writes.
7. Start with `-XX:MaxRAMPercentage=65` for small pods, or with the buildpack calculator. Then measure.
8. Use `preStop.sleep`, and calculate `terminationGracePeriodSeconds` from the parts.
9. Prefer DNS names for calls between services.
10. If you use `POD` mode, set the load balancer cache time below the `preStop` delay.
11. Set `use-endpoint-slices: true`.
12. Rebuild images on a schedule. [Support Timelines and CVE Response](../spring_boot_4_migration/support_timelines_and_cve_response.md) explains why.

---

## 14. Case Study

### Scenario: a checkout service that must scale out in less than one minute

This is a constructed exercise. The sizes and startup times come from the lab in section 6. The traffic numbers are assumptions.

**Problem.** A checkout service runs 6 pods, and needs 20 when a sale starts. Each pod has a 1 GiB limit and 1 CPU. New pods get ready too late, and each deployment causes a small number of connection errors. The service uses a Dockerfile with the uber jar, an `exec` `preStop` hook, and Eureka.

**Step 1: find where the time goes.** Split the time from "pod scheduled" to "pod ready" into image pull, JVM and Spring startup, and probe delay. With one CPU, the startup phase is much longer than on a laptop with 10 cores. Measure it in the cluster.

**Step 2: fix the image.** Extracted layers reduce a normal release from 55 MB to 52 KB of new content. Then decide on the AOT cache, which adds about 109 MB for each release:

| Situation | Effect of the cache |
|---|---|
| New pod on a node that has the image | Startup is less than half. Good |
| New pod on a new node | The pull grows by about 109 MB. At 100 MB/s, that is about one second |
| Deployment with the same replica count | Little benefit |

The peak needs 14 new pods, so startup CPU matters more than one second of pull time. The team turns the cache on.

**Step 3: fix the collector.** With 1 CPU, JDK 25 selects Serial. The build machine has more CPUs, so training selects G1. In the lab, a Serial JVM opened a cache that G1 made, but the pair is an accident. The team sets `-XX:+UseSerialGC` in `JAVA_TOOL_OPTIONS`, before the training step, so both runs are equal.

**Step 4: fix the shutdown.** The new values are a 10 second `preStop.sleep`, a 25 second Spring phase, and a 45 second grace period.

**Step 5: remove the second registry.** Callers use Eureka through Spring Cloud LoadBalancer. A stopped pod can stay in a cached list after its port closes. The team changes callers to `http://checkout` one at a time, then removes the Eureka client.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold

    a([Slow scale-out<br/>and errors]) --> m(Measure pull,<br/>start, probe)
    m --> l(Layers)
    l --> c(AOT cache<br/>same flags)
    c --> s(preStop sleep<br/>and grace period)
    s --> d(DNS names<br/>replace Eureka)
    d --> v{Errors in<br/>a rollout?}
    v -->|"yes"| s
    v -->|"no"| ok([Done])

    class a,ok io
    class m,l,c,s,d train
    class v mathOp
```

Each step has its own check, so a step that gives no gain can be removed.

**How to verify.** Send a constant load, then run `kubectl rollout restart deployment/checkout`. Count the client errors. Repeat with the `preStop` hook removed, so that you know that the test can detect the fault.

### Discussion points

- **Why not a native image?** It starts faster and uses less memory, but it needs reachability metadata and loses the JIT. The AOT cache needs no code change. Move only if measured startup is still too slow.
- **Why not keep spare pods?** Spare pods remove the startup wait completely, and the AOT cache does not. Compare the monthly cost of 14 idle pods with the engineering time.
- **What breaks at the next JDK patch?** Nothing, if the image build trains the cache again. A pipeline that caches the `app.aot` file between builds breaks at once.

---

## Related / See Also

- [Spring Performance](../spring_performance/spring_performance.md): startup options and JVM settings in general
- [Spring Boot Actuator](../spring_boot_actuator/spring_boot_actuator.md): probe endpoints and health groups
- [Spring Cloud Patterns](../spring_cloud_patterns/spring_cloud_patterns.md): Eureka, LoadBalancer, and Gateway
- [Spring Cloud Config](../spring_cloud_config/spring_cloud_config.md): configuration outside Kubernetes
- [Kubernetes Networking](../../devops/kubernetes_networking/kubernetes_networking.md): how a Service address reaches a pod
- [Kubernetes Scheduling and Autoscaling](../../devops/kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md): when new pods start
- [Service Mesh and Service Discovery](../../backend/service_mesh_and_service_discovery/service_mesh_and_service_discovery.md): balancing outside the application
- [Boot 4 fleet upgrade](../case_studies/design_boot4_fleet_upgrade.md): moving many services to this baseline
