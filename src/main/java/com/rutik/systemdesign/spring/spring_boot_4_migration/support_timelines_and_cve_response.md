# Support Timelines and CVE Response for Spring Boot

Sub-file of [Spring Boot 4 Migration](spring_boot_4_migration.md), which owns the upgrade itself. This page answers two operational questions: until when does your Boot line get free security fixes, and what do you do on the day an advisory arrives?

> Support dates come from the Spring projects' own support data, read on **December 22, 2026**. Advisory facts come from [spring.io/security](https://spring.io/security), and the vulnerability database checks were made on the same day. Commands marked "measured" ran on Spring Boot 4.2.1 or 4.1.3 with JDK 25 and Maven 3.9.16. Dates and databases change, so read the source again before you plan.

## 1. Concept Overview

A Spring Boot version selects tested versions of many libraries, and one number names the whole set. When a library in that set has a vulnerability, you need a patched set. Whether you can get one free of charge depends on the date.

| Term | Meaning |
|---|---|
| Generation or line | A minor version, such as 4.1.x |
| OSS support | Fixes are released to Maven Central for everyone |
| Commercial support | Fixes are released to subscribers after OSS support ends |
| Managed version | A library version that the Boot BOM selects for you |
| SBOM | A list of the components in an application, in a machine-readable format |
| Advisory | The project's statement of affected and fixed versions |
| Purl | A package URL, the identifier that scanners match. Example: `pkg:maven/org.springframework/spring-web@7.1.1` |

Two processes follow. One is slow and planned: move each service to a supported line before its date. The other is fast and unplanned: find, decide, patch, and verify after an advisory. The second process is only possible when the first one worked.

General supply chain controls, such as signatures and provenance, are in [DevSecOps and Supply Chain Security](../../devops/devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md). Incident roles are in [Incident Management and On-Call](../../devops/incident_management_and_oncall/incident_management_and_oncall.md).

---

## 2. Intuition

**One-line analogy:** a support date is the date the repair shop stops taking your model. The car still drives. The next recall is your problem.

**Mental model.** Think of two clocks. The support clock runs in years, and you know its end from the day of the release. The advisory clock runs in hours, and starts without warning. If the first has expired, the second has no good answer: no patch exists that you can download.

**Why it matters.** An unsupported line gives no signal. Builds pass, and a scanner can report zero findings. "No known vulnerabilities" and "nobody checks this version" look the same in a report.

**Key insight.** The first question after an advisory is "which running services contain this version?" Teams that cannot answer it spend the first day on a search. The patch itself is often a change of one line.

---

## 3. Core Principles

1. **Plan from the end date.** Schedule the next upgrade when you adopt a line.
2. **Track the project's advisories directly.** Public databases can lag by days.
3. **Ask the running system.** The repository says what you could deploy. The SBOM of the running artifact says what you did deploy.
4. **Upgrade the set, not the part.** Take the Boot patch release instead of an override for one library.
5. **Verify the resolved version.** A change in the POM is not proof. The packaged jar is.
6. **Decide on exposure, then on speed.** Read the conditions of the advisory before you wake people up.
7. **Give each mitigation an end date.** A workaround without one becomes the permanent state.

---

## 4. Types / Architectures / Strategies

### 4.1 Support windows

| Boot line | Framework | OSS support ends | Commercial support ends |
|---|---|---|---|
| 2.7 | 5.3 | 2023-06-30 | 2029-06-30 |
| 3.3 | 6.1 | 2025-06-30 | 2026-06-30 |
| 3.4 | 6.2 | 2025-12-31 | 2026-12-31 |
| 3.5 | 6.2 | 2026-06-30 | 2032-06-30 |
| 4.0 | 7.0 | 2026-12-31 | 2027-12-31 |
| 4.1 | 7.0 | 2027-07-31 | 2028-07-31 |
| 4.2 | 7.1 | 2027-12-31 | 2028-12-31 |

Spring Security 6.5, 7.0, 7.1, and 7.2 have the same dates as Boot 3.5, 4.0, 4.1, and 4.2.

| Spring Cloud train | OSS support ends | Commercial support ends |
|---|---|---|
| 2024.0 | 2025-12-31 | 2026-12-31 |
| 2025.0 | 2026-06-30 | 2032-06-30 |
| 2025.1 | 2027-07-31 | 2028-07-31 |
| 2026.0 | 2027-12-31 | 2028-12-31 |

The [support policy](https://spring.io/support-policy) states the minimums. A Boot minor line gets at least 13 months of OSS support, and at least 25 months with a subscription. The last minor of a major line gets five more years of commercial support. That is why 2.7 and 3.5 have distant commercial dates.

### 4.2 What the table means on December 22, 2026

| Line | State | Action |
|---|---|---|
| 3.4 and older OSS | No free fixes | Upgrade or buy support |
| 3.5 | No free fixes since June 30, 2026. Last OSS release is 3.5.16 | Upgrade, or subscribe until 2032 |
| 4.0 | Nine days of OSS support remain | Move to 4.1 or 4.2 |
| 4.1 | Supported until July 31, 2027 | Take patch releases |
| 4.2 | Supported until December 31, 2027 | Target for upgrades |

### 4.3 Ways to respond to an advisory

| Response | When | Risk |
|---|---|---|
| Take the Boot patch release | It exists for your line | Low. The set was tested together |
| Override one managed version | The library is fixed, but the Boot release is not out | Medium. You run an untested combination |
| Upgrade the minor line | Your line has no OSS fix | Higher, and under time pressure |
| Use a commercial patch | You have a subscription | Low, but needs repository credentials |
| Apply the advisory's workaround | You need hours, not days | Covers only the described path |
| Block at the edge | The attack has a clear request shape | Partial. Internal callers bypass it |
| Record "not affected" | A required condition is absent | Correct only while the condition stays absent |

---

## 5. Architecture Diagrams

### Support windows

```mermaid
xychart-beta
    title "OSS support left on December 22, 2026, in days"
    x-axis ["3.4", "3.5", "4.0", "4.1", "4.2"]
    y-axis "days" -400 --> 400
    bar [-356, -175, 9, 221, 374]
```

A negative bar means that the line gets no free fixes. A team that finishes a move from 3.5 to 4.0 this month has nine days of OSS support left.

### CVE response

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold

    a([Advisory]) --> f(Find versions<br/>in SBOMs)
    f --> x{Condition<br/>present?}
    x -->|"no"| n(Record reason<br/>and recheck date)
    x -->|"yes"| o{OSS fix for<br/>this line?}
    o -->|"yes"| p(Boot patch<br/>release)
    o -->|"no"| m(Mitigate now,<br/>then upgrade)
    p --> v(Verify in<br/>running SBOM)
    m --> v
    v --> c([Close])

    class a,c io
    class f,p,v,n train
    class x,o mathOp
    class m mathOp
```

The loop closes on the running artifact. A merged pull request does not close it.

### Sources of truth for a version

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    pom(pom.xml<br/>intent) --> tree(Dependency tree<br/>resolution)
    tree --> jar(Jar SBOM<br/>what was built)
    jar --> reg(Registry<br/>what can run)
    reg --> run([Actuator SBOM<br/>what runs])

    class pom base
    class tree,jar train
    class reg frozen
    class run io
```

Each step can differ from the one before it. Only the last one answers "are we exposed now?"

---

## 6. How It Works - Detailed Mechanics

### 6.1 Produce and read the SBOM

If a project uses `spring-boot-starter-parent`, declare the CycloneDX plugin. The parent supplies its version and configuration:

```xml
<plugin>
  <groupId>org.cyclonedx</groupId>
  <artifactId>cyclonedx-maven-plugin</artifactId>
</plugin>
```

The build writes the SBOM into the jar. There are two ways to read it:

```bash
# From an artifact, with no start of the application (Boot 4.2 and later)
java -Djarmode=tools -jar orders.jar sbom > orders.cdx.json

# From a running service
curl -s http://localhost:8081/actuator/sbom/application \
  | jq -r '.components[] | select(.name == "spring-context") | .purl'
# pkg:maven/org.springframework/spring-context@7.1.1?type=jar
```

These settings expose the endpoint on a separate port:

```yaml
management:
  server:
    port: 8081
  endpoints:
    web:
      exposure:
        include: health,sbom
```

In the lab, a small service with web, JPA, and Actuator has 83 components and an SBOM of about 215 KB. Keep the endpoint away from public traffic, because it tells an attacker which advisories apply. [Spring Boot Actuator](../spring_boot_actuator/spring_boot_actuator.md) covers endpoint security and additional SBOM files.

This SBOM has a limit. It lists the libraries in the jar. It does not list the JRE or the operating system packages of the image. Scan the image separately, or a flaw in OpenSSL or the JDK is invisible.

### 6.2 Find the affected services

Store the SBOM of each release in a location that you can query. This loop then searches the whole fleet with no access to source code:

```bash
# sboms/<service>.json, one file for each deployed version
for f in sboms/*.json; do
  jq -r --arg s "$(basename "$f" .json)" '
    .components[]
    | select(.group == "org.springframework" and .name == "spring-context")
    | [$s, .version] | @tsv' "$f"
done | sort -k2
```

Compare the versions with the affected ranges in the advisory. Read the ranges with care. Spring advisories list OSS versions, commercial versions, and hotfix versions with four parts, such as `7.2.0.1`. A script that parses three numbers gives a wrong answer for those.

### 6.3 Scanner data can lag the advisory

On December 17, 2026, the Spring team published at least 20 advisories in one day. On December 22, five days later, this was the state of one of them, CVE-2026-123897 in Spring Framework:

| Source | Result |
|---|---|
| spring.io/security | Published, severity High |
| OSV | Not found |
| GitHub Advisory Database | No entry |
| NVD | 0 results |
| CVE record at MITRE | Does not exist |

A scanner that reads only those databases reported nothing for five days. So a green scan during that time gave no information about this flaw. Subscribe to the Spring advisories, and treat the scanner as a second source.

Ranges can differ too. For CVE-2026-59281 in `spring-web`, the GitHub entry lists 6.1.0 to 6.1.21 as affected. The Spring advisory lists 6.1.0 to 6.1.28. Versions 6.1.22 to 6.1.28 are commercial releases, so a subscriber on one of them sees no alert from a tool that uses the GitHub range.

### 6.4 Read the conditions

CVE-2026-123897 shows why exposure comes before speed. It is a denial of service in data binding. The advisory's conditions are:

- The application calls `initDirectFieldAccess()` on a `DataBinder`, normally in an `@InitBinder` method.
- The bound object has an array or `List` field.

A search of the source answers the question:

```bash
grep -rn "initDirectFieldAccess" --include='*.java' --include='*.kt' .
```

No result in your code, and none in your shared libraries, means that the condition is absent. Record that with the date and the command. If the condition is present, the workaround is to stop the use of direct field access or to reject large indexes. The advisory says that turning off `autoGrowNestedPaths` is not sufficient. People often guess that setting, so read the text.

Now compare the dates. The fixed version, Framework 7.0.11, was released on November 19, 2026. The advisory came on December 17. A team that takes each Boot patch release had the fix 28 days before it knew about the problem:

| Boot | Framework | Released | State for this CVE |
|---|---|---|---|
| 4.1.3 and 4.0.10 | 7.0.11 | 2026-11-19 | Fixed |
| 4.1.4 and 4.0.11 | 7.0.12 | 2026-12-18 | Fixed |
| 4.2.0 | 7.1.0 | 2026-11-19 | Not listed as affected |
| 3.5.16 | 6.2 line | Last OSS release | Fix is in 6.2.22, for subscribers only |

The last row is the cost of an expired line.

### 6.5 Override a managed version, broken and fixed

Prefer the Boot patch release. Sometimes the library is fixed first, as here: Framework 7.0.12 appeared on December 17 and Boot 4.1.4 on December 18. For that day you need an override. The usual one works only with the parent POM:

```xml
<!-- BROKEN: no spring-boot-starter-parent, so nothing reads this property -->
<properties>
  <spring-framework.version>7.0.12</spring-framework.version>
</properties>
<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-dependencies</artifactId>
      <version>4.1.3</version>
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>
```

Maven resolves an imported BOM with the BOM's own properties. Your property has no effect, and Maven gives no warning. The pull request looks correct, the build passes, and the service still runs 7.0.11.

```xml
<!-- FIX: import the fixed BOM before the Boot BOM -->
<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.springframework</groupId>
      <artifactId>spring-framework-bom</artifactId>
      <version>7.0.12</version>
      <type>pom</type>
      <scope>import</scope>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-dependencies</artifactId>
      <version>4.1.3</version>
      <type>pom</type>
      <scope>import</scope>
    </dependency>
  </dependencies>
</dependencyManagement>
```

Measured results for `spring-core` with Boot 4.1.3:

| Setup | Resolved version |
|---|---|
| Imported BOM, property set | 7.0.11 |
| Framework BOM imported after the Boot BOM | 7.0.11 |
| Framework BOM imported before the Boot BOM | 7.0.12 |
| `spring-boot-starter-parent`, property set | 7.0.12 |

Verify with the resolved tree, then with the jar:

```bash
mvn dependency:tree -Dincludes=org.springframework:spring-core
unzip -l target/orders.jar | grep spring-core
```

Remove the override when you take the next Boot release. An old override later holds the library back, and the upgrade to Boot 4.1.5 then does not update it.

### 6.6 The runbook

Set your own times. The ones here are an example for a flaw that an outside caller can reach.

**Preparation, before any advisory**

1. Subscribe a team address to the Spring security advisories.
2. Store an SBOM for each deployed version.
3. Name an owner for each service and for the shared platform BOM.
4. Decide who can approve a release outside the normal window.
5. Decide on commercial support for each line past its OSS date.

**Hour 0 to 1: understand**

1. Read the project's advisory, not a summary.
2. Write down the affected ranges, the conditions, the fixed versions, and the workaround.
3. Check the [CISA list of exploited vulnerabilities](https://www.cisa.gov/known-exploited-vulnerabilities-catalog). An entry there means that attacks are real, so shorten all times.

**Hour 1 to 4: find and sort**

1. Search the SBOMs for the affected versions.
2. Check the conditions for each service.
3. Sort into three groups: exposed to the internet, internal, and not affected.

**Hour 4 to 24: act**

1. For exposed services, apply the workaround or an edge rule if the patch needs more than a few hours.
2. Release the Boot patch through the platform BOM.
3. Deploy to one service first. Watch errors and latency, then continue.
4. For a line with no OSS fix, use the commercial release or start the upgrade.

**Day 2 to 5: verify and close**

1. Query the running SBOM of each service. Do not use the merge status.
2. Look for old pods, scheduled jobs, and batch images that nobody redeployed.
3. Remove overrides and edge rules that are no longer needed.
4. Record the time to find and the time to patch.

---

## 7. Real-World Examples

- **Spring4Shell, CVE-2022-22965.** Details leaked before the planned publication. The [Spring announcement](https://spring.io/blog/2022/03/31/spring-framework-rce-early-announcement) came on March 31, 2022, with Framework 5.3.18 and 5.2.20, then Boot 2.6.6 and 2.5.12. The known exploit needed JDK 9 or later and a WAR on a servlet container. An executable jar was not vulnerable to that exploit, but the announcement warned that the flaw was more general. It shows both sides of a condition check: it sets the priority, and it does not cancel the patch.
- **Known exploited Spring flaws.** The CISA catalog lists five Spring entries: CVE-2022-22965, CVE-2022-22963, CVE-2022-22947, CVE-2020-5410, and CVE-2018-1273. Three of them are in Spring Cloud projects. An inventory that tracks only Boot and Framework misses those.
- **The December 17, 2026 batch.** One advisory concerned the `busenv` actuator endpoint in Spring Cloud Commons, which ignored a configured allow-list for environment changes. Two concerned the authorization server in Spring Security. For those, the 7.2 fix is 7.2.1, which Boot 4.2.1 contains.

---

## 8. Tradeoffs

### Stay current, pay, or accept the risk

| Dimension | Move to each minor line | Commercial support on 3.5 | Stay on an expired line |
|---|---|---|---|
| Security fixes | Free, on the day | For subscribers, until 2032 | None |
| Yearly work | One or two small upgrades | Patches only | None, then one large project |
| Money | Engineering time | Subscription | Incident cost |
| Third-party libraries | Follow the current line | Vendors slowly drop Boot 3 | Same |
| Fits | Services under active change | Stable systems with a retirement date | Systems with no network path, for a short time |

### Patch release against override

| Dimension | Boot patch release | Override one library |
|---|---|---|
| Tested combination | Yes | No |
| Speed | Wait for the release | Immediate |
| Cleanup | None | Must be removed later |
| Failure mode | A normal regression | No effect at all if it is placed wrongly |

---

## 9. When to Use / When NOT to Use

**Use the full runbook when** the flaw is remote, needs no login, and the condition is present in an exposed service.

**Use the normal patch cycle when** the condition is absent, or the flaw needs access that an attacker does not have. Record the reason.

**Buy commercial support when** a service must stay on 3.5 beyond a few months and handles outside traffic. Compare the price with the cost of the upgrade for all services that need it.

**Do not start a minor upgrade during an incident when** a patch or a workaround exists for the present line.

**Do not rely on an edge rule when** internal callers or message consumers can reach the same code.

**Do not move from 3.5 to 4.0 at the end of December 2026.** That line leaves OSS support on December 31. Choose 4.1 or 4.2.

---

## 10. Common Pitfalls

**1. A property override with an imported BOM.** Section 6.5 shows it. The pull request closes the ticket and the flaw remains. Check the version in the jar.

**2. "The scanner is green."** The database can lag, the range can be wrong, or the version can be outside support so that nobody evaluates it. Compare with the project's advisories.

**3. The wrong end of the table.** A team reads "3.5: 2032" and stops the upgrade. That date is for subscribers. The OSS date was June 30, 2026.

**4. Spring Cloud forgotten.** The Boot line is current, but the train is past its date. Check both. Also check libraries outside the BOMs, since no Spring date applies to them.

**5. The patched image that is not running.** The service is patched, but a nightly `CronJob` uses an image tag from last quarter. Search what the cluster runs, not only what the pipeline built.

**6. A workaround with no end date.** An edge rule blocks one parameter name. A year later, someone changes the rule set and removes it. The library was never upgraded. Put an end date and an owner on each one.

**7. No restart after a rebuilt base image.** A patched JRE reaches a service only through a new image and a new pod. Rebuild on a schedule. [Spring Boot in Containers and on Kubernetes](../spring_boot_containers_and_kubernetes/spring_boot_containers_and_kubernetes.md) covers the build.

---

## 11. Technologies & Tools

| Tool | Use | Limit |
|---|---|---|
| spring.io/security | Advisories from the project | Read or subscribe. It does not know your services |
| spring.io/projects, Support tab | Support dates for each line | Dates can change |
| CycloneDX Maven plugin | Builds the SBOM into the jar | Libraries only |
| `jarmode=tools ... sbom` | Prints the SBOM of a jar | Boot 4.2 and later |
| `/actuator/sbom` | SBOM of a running service | Needs access control |
| Dependency-Track | Stores SBOMs and matches advisories | Depends on its data sources |
| Trivy or Grype | Scans images, including OS packages | Same database lag |
| Renovate or Dependabot | Opens pull requests for patch releases | Does not check that an override works |
| OpenRewrite | Automates a line upgrade | See the [parent page](spring_boot_4_migration.md) |

---

## 12. Interview Questions with Answers

**Q: You set spring-framework.version to a fixed release, but the service still has the old version. Why?**
**Short:** The project imports spring-boot-dependencies as a BOM, and Maven resolves an import with the BOM's own properties. The override works only with the Boot parent POM.

Import `spring-framework-bom` with the fixed version before the Boot BOM, because the first declaration wins. In a test with Boot 4.1.3, the property and the wrong order both left 7.0.11 in place. Maven prints no warning. Always confirm with `mvn dependency:tree` and with the contents of the jar.

**Q: Your scanner shows no findings the day after a Spring advisory. Are you safe?**
**Short:** You cannot conclude that. Public databases can lag the project by days, so compare your versions with the advisory on spring.io yourself.

On December 22, 2026, a High severity Spring Framework advisory was five days old and still absent from OSV, the GitHub database, and NVD. Scanners that read those sources had nothing to match. Subscribe to the project's advisories and search your SBOMs directly. Use the scanner to catch what you missed.

**Q: Is Spring Boot 3.5 still supported?**
**Short:** Only commercially. Its open source support ended on June 30, 2026, and commercial support runs until June 30, 2032.

It is the last 3.x line, so it gets extended commercial support. Without a subscription, new fixes for Boot 3.5 and Framework 6.2 do not reach you. Plan the move to 4.1 or 4.2, or buy support for the services that cannot move. Do not quote the 2032 date without the word commercial.

**Q: Should a team on Boot 3.5 upgrade to 4.0 first?**
**Short:** Not as a resting point. Open source support for 4.0 ends on December 31, 2026, so a second upgrade follows at once. Target 4.1 or 4.2.

You can still use 4.0 as a step on a branch to separate the types of change. Do not deploy the fleet on it. Line 4.2 has the latest date, December 31, 2027. If a library supports only 4.1, that line gives you until July 31, 2027.

**Q: An advisory arrives. What is the first question?**
**Short:** Which running services contain an affected version? You need stored SBOMs or an endpoint to answer that in minutes instead of a day.

Then ask whether the conditions of the advisory are present. Only after that do you choose between a patch, a workaround, and no action. Teams that start with the patch often fix the well-known services and miss a batch job.

**Q: What does the Spring Boot SBOM leave out?**
**Short:** It lists the libraries in the jar. It does not list the JRE, the operating system packages, or a sidecar, so you must scan the image as well.

The CycloneDX plugin sees the build's dependencies and nothing else. A flaw in OpenSSL or in the JDK is therefore invisible in it. Boot can serve additional SBOM files, such as one for the base image. An image scanner in the pipeline is the usual second source.

**Q: Why ask the running service for its SBOM when the repository has the versions?**
**Short:** The repository shows what the next build will contain. Old pods, failed rollouts, and scheduled jobs can run something else, and those are the ones you miss.

`/actuator/sbom/application` returns the file that was built into the running jar. For services without the endpoint, map the image digest to a stored SBOM. Close the incident on that data. A merged pull request is only a start.

**Q: Should the SBOM endpoint be public?**
**Short:** No. It lists exact library versions, which tells an attacker which advisories apply. Expose it on the management port with authentication.

It is not exposed over HTTP by default. Add it to `management.endpoints.web.exposure.include` and set `management.server.port`. If an auditor or a customer needs an SBOM, send the file through a controlled process.

**Q: How do you decide that a service is not affected?**
**Short:** Show that a condition in the advisory is absent, with a command that others can repeat. Record the evidence, the date, and when to check again.

For the DataBinder flaw of December 2026, the condition is a call to `initDirectFieldAccess()`. A search of the code and the shared libraries gives the answer. The conclusion is true only for that code, so still take the patch in the normal cycle. Someone can add the call next month.

**Q: Override one library or wait for the Boot patch release?**
**Short:** Wait if the release is a day away or the risk is low. Override if the flaw is exposed now, then remove the override when you take the Boot release.

The Boot release is a tested combination. An override is not, although a patch version in the same line is a small risk. In December 2026, Framework 7.0.12 came out one day before Boot 4.1.4. An override that stays in place later blocks newer fixes.

**Q: What do you do for a service on a line with no open source fix?**
**Short:** Reduce exposure now with the advisory's workaround or an edge rule, then use a commercial patch or upgrade the line. Set an end date for the workaround.

Do not backport the fix yourself unless you accept the ownership of a private fork of Spring. An upgrade from 3.5 to 4.x during an incident is slow and can cause its own outage. This is why the support decision belongs before the incident. Move such services to the front of the upgrade queue.

**Q: Why do frequent small upgrades reduce CVE work?**
**Short:** The fix is often released before the advisory. A team on the latest patch can already have it when the advisory is published.

Framework 7.0.11 fixed a DataBinder flaw on November 19, 2026, and the advisory came 28 days later. Teams on Boot 4.1.3 had nothing to do. The other advantage is practice: a weekly patch release makes the emergency release a normal one.

**Q: How does Spring Cloud change the support plan?**
**Short:** Each release train has its own dates and supports only certain Boot lines, so the earlier date of the two is your real deadline.

Train 2025.0 lost open source support together with Boot 3.5. Train 2025.1 pairs with 4.0 and 4.1, and 2026.0 pairs with 4.2. Three of the five Spring entries in the CISA list of exploited flaws are in Spring Cloud projects. Include the train in the inventory.

**Q: How do you measure the response process?**
**Short:** Measure the time from advisory to a complete list of affected services, the time to patch exposed ones, and the share verified in the running system.

The first number shows the quality of the inventory. The second shows the quality of the release pipeline. The third finds forgotten jobs. Also track how many services are within 90 days of their support date, because that number predicts the next bad incident.

**Q: What can go wrong with version matching in advisories?**
**Short:** Ranges can differ between sources, commercial versions can be absent, and four-part hotfix versions can break simple parsers.

For one 2026 flaw in `spring-web`, the GitHub range ended at 6.1.21 and Spring's ended at 6.1.28. A subscriber on 6.1.25 got no alert. Use the project's range as the authority. Test your matcher with a version such as `7.2.0.1`.

**Q: How do you justify commercial support to a finance team?**
**Short:** Compare the subscription for the services that must stay with the cost and date of their upgrade, and name the exposure during the gap.

Count only services on an expired line that handle outside traffic. For a system with a retirement date in two years, support is often cheaper than an upgrade. For services under active change, the upgrade must happen anyway, so support only moves the date. Present it as a time-limited purchase with an exit plan.

---

## 13. Best Practices

1. Put the OSS end date of each service in the service catalog, for Boot and for the Spring Cloud train.
2. Start the upgrade at least two quarters before that date.
3. Subscribe to the Spring advisories with a team address.
4. Build the SBOM into each jar, and store it with the release.
5. Take each Boot patch release within a week or two.
6. Use one platform BOM, so that a fleet needs one change.
7. Fail the build if a managed version is overridden with no comment and end date.
8. Verify with the jar and the running SBOM.
9. Scan the image for the JRE and the operating system.
10. Practice the runbook once a year with an old advisory.
11. Decide on commercial support while no incident is active.

---

## 14. Case Study

### Scenario: the December 17 batch in a mixed fleet

This is a constructed exercise with real advisory and release dates. The fleet and its numbers are assumptions.

**Fleet.** 60 services: 25 on Boot 4.2.0, 20 on 4.1.3, and 15 on 3.5.16 with no subscription. A platform BOM imports `spring-boot-dependencies`.

**Thursday, December 17.** The team address receives the advisories. The on-call engineer lists each one with its project, range, and condition. The search over 60 SBOMs gives three groups.

| Group | Data binding flaw (CVE-2026-123897) | Authorization server flaws (CVE-2026-59402 and CVE-2026-59423) |
|---|---|---|
| 25 on 4.2.0 | Not listed as affected | Affected if the service is an authorization server |
| 20 on 4.1.3 | Already fixed in Framework 7.0.11 | Affected if the service is an authorization server |
| 15 on 3.5.16 | Version affected, no OSS fix | The advisories list 7.x lines |

**Conditions.** A code search finds `initDirectFieldAccess()` in 2 of the 15 services on 3.5. One service in the fleet is an authorization server, on 4.2.0.

**Friday, December 18.** Boot 4.2.1 and 4.1.4 are released. The team changes one version in the platform BOM.

- The authorization server goes first, to 4.2.1.
- The other 44 services on 4.x follow in the normal rollout.
- The 2 services on 3.5 with the condition remove the direct field access. That is a code change of a few lines, and it follows the advisory's workaround.
- The other 13 on 3.5 get a "condition absent" record and a place at the front of the upgrade queue.

**Monday, December 21.** The query of running SBOMs shows 43 of 45 services on the new version. The two others are a scheduled job with a pinned image tag, and a service with a rollout that stopped at the canary.

**Result.** The two outliers justify the last step of the runbook. By merge status, the work was complete on Friday.

### Discussion points

- **What if the fleet had waited for the scanner?** On December 22, the public databases still had no entry for the data binding flaw. The two services on 3.5 would have remained open with no ticket.
- **Is the 3.5 group acceptable?** For this advisory, yes. The next one can have a condition that all 15 services meet. This is the argument to fund the upgrade or the subscription now.
- **Why not upgrade the 15 at once?** The [fleet upgrade case study](../case_studies/design_boot4_fleet_upgrade.md) shows the changes in JSON, properties, and starters. They need tests and a canary, which an incident does not allow.

---

## Related / See Also

- [Spring Boot 4 Migration](spring_boot_4_migration.md): how to leave an expired line
- [Boot 4 fleet upgrade](../case_studies/design_boot4_fleet_upgrade.md): waves, gates, and rollback for many services
- [Spring Boot Actuator](../spring_boot_actuator/spring_boot_actuator.md): endpoint exposure and security
- [Artifact and Registry Management](../../devops/artifact_and_registry_management/artifact_and_registry_management.md): where images and SBOMs are stored
- [DevSecOps and Supply Chain Security](../../devops/devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md): scanning, signing, and provenance
