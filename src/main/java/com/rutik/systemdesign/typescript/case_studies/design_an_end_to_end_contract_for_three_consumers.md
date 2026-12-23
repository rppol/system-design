# Design an End-to-End Contract for Three Consumers

## Intuition

> **A TypeScript type is a promise the compiler checks inside one program. A contract is a
> promise that has to hold between programs that build, ship and break on different
> schedules.** When every consumer is TypeScript in the same repository, the type and the
> contract are the same object, and tRPC is the right tool. Add one consumer that is not
> TypeScript and one that you cannot redeploy, and the type stops being enough. Something has to
> exist outside the compiler, be read by other compilers, and be checked against the past.

**Key insight:** the hard consumer is not the one in another language. It is the one whose old
builds stay alive. A Kotlin service can be regenerated in an afternoon. A mobile build that
shipped four months ago cannot be changed at all. The contract design follows from that: one
source of truth in the server's Zod schemas, one published document generated from it, a
breaking-change check that runs against every client version still in use, and a set of
tolerance rules each consumer must prove it follows. TypeScript is the producer here, and one
of three readers.

[TypeScript for Node and Backend Services](../typescript_for_node_and_backend_services/typescript_for_node_and_backend_services.md)
section 4.2 compares tRPC and OpenAPI in a table, and its section 7 describes a team that kept
tRPC for its dashboard and published OpenAPI for a Kotlin team in eight lines of prose. This
study works that case through. It stops at the process boundary: the HTTP route design itself
belongs to [REST API Design](../../backend/rest_api_design/rest_api_design.md), and the
governance process to
[API Contracts and Schema Governance](../../backend/api_contracts_and_schema_governance/api_contracts_and_schema_governance.md).

---

## 1. Requirements Clarification

### Functional requirements

- **One Orders API, three consumers.** 38 operations and 61 schemas, served by a Fastify 5
  service written in TypeScript 7.1 with Zod 4.6.7 validation.
- **Consumer 1, the web dashboard.** Next.js, TypeScript, same pnpm monorepo as the server.
  It deploys with the server, about 12 times a day.
- **Consumer 2, the mobile app.** React Native, TypeScript, a separate repository. It releases
  every two weeks through app-store review, and users update when they choose to.
- **Consumer 3, the warehouse service.** Kotlin on the JVM, owned by the logistics team, uses
  kotlinx.serialization, deploys weekly. It reads orders and writes pick confirmations. When it
  cannot decode an order, pickers stop.
- **Each consumer gets compile-time types** generated from the same source, in its own language,
  with no hand-copied shapes.
- **The server can add fields, operations and enum values without coordinating a release**
  with any consumer, inside rules the contract states.
- **A breaking change is stopped in CI** before it merges, not discovered by the consumer it
  breaks.

### Non-functional requirements

- **Support window:** every mobile build released in the last 180 days. At two-week releases
  that is up to 13 builds live at once. Telemetry shows 18% of mobile sessions on builds older
  than 90 days, and 2.1% on builds older than 180 days, which get a forced-update screen.
- **Zero decode failures in the warehouse service** from additive server changes. The last one
  stopped picking for 47 minutes.
- **The server team's loop stays fast:** changing a schema and seeing every TypeScript consumer
  error must take under a minute locally.
- **The contract is reviewable.** A pull request that changes the API shows a diff of the
  published document that a person can read.

### Out of scope

- Authentication, rate limiting and route design.
- GraphQL and gRPC. Section 5 explains why OpenAPI won for this mix of consumers, and
  [gRPC and Protobuf](../../backend/grpc_and_protobuf/grpc_and_protobuf.md) covers the
  alternative.
- The mobile app's release process beyond the contract version it reports.

### What exists today, and what broke

| Consumer | How it gets types | Incident in the last two quarters |
|----------|-------------------|-----------------------------------|
| Web | `import type { AppRouter }` through tRPC | none, every rename was a compile error |
| Mobile | `src/api/types.ts`, copied by hand, 1,400 lines | blank order cards for 6 days after a new status value |
| Warehouse | Kotlin data classes written from example JSON | 47-minute picking stop after an added response field |

tRPC worked for the one consumer it was designed for. The other two each found a different gap
between "the type compiles" and "the bytes decode".

---

## 2. Scale Estimation

### Traffic and change rate

| Consumer | Peak requests per second | Operations used | Release cadence |
|----------|--------------------------|-----------------|-----------------|
| Web | 1,200 | 34 of 38 | about 12 deploys a day |
| Mobile | 3,400 | 19 of 38 | every 14 days, plus 1 to 3 days of store review |
| Warehouse | 90 | 7 of 38 | weekly |

Schema change rate over the last six months: 214 merged pull requests touched the contract.
191 were additive (new optional field, new operation). 17 added an enum value. 6 were real
breaking changes that the team made on purpose, each with a migration.

### Live contract versions

```
mobile builds in support window   = 180 days / 14 days per release  = 12.9, so 13 builds
contract changes per mobile build = 214 PRs / 13 releases           = about 16 per build
oldest live build lags main by    = 214 changes in the window
web lags main by                  = 0 (same deploy)
warehouse lags main by            = up to 7 days, about 8 changes
```

So the server must stay compatible with 15 distinct contract snapshots at any moment: main, the
warehouse's pinned version, and 13 mobile builds. A breaking-change check that compares only the
pull request with main covers one of the 15.

### The cost of a decode failure

The warehouse decodes about 410,000 orders a day, peaking at 1,900 a minute during the morning
wave. At peak, a total decode failure delays 1,900 picks per minute. The 47-minute incident
delayed 2,300 orders past the carrier cut-off, and the logistics team estimated the re-shipping
and SLA credits at about 38,000 USD.

For mobile, a decode failure does not crash anything. A TypeScript type has no runtime, so a
new status value flows into a `switch` that has no case for it. The 6-day incident showed a
blank card on 4.1% of order views for builds older than 4.21.

### Artifact sizes

| Artifact | Size | Built in |
|----------|------|----------|
| `openapi.json` (3.1) | 212 KB, 6,900 lines formatted | 0.4 s |
| `openapi.3.0.json` (Kotlin projection) | 219 KB | 0.4 s |
| Generated TypeScript `schema.d.ts` | 3,100 lines | 0.9 s with openapi-typescript 7.13.0 |
| Generated Kotlin client | 74 files | 11 s with openapi-generator 7.28.0 |
| `oasdiff breaking` against 15 snapshots | - | 2.8 s total |

None of these is a capacity problem. The design is constrained by version skew, not by size.

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    classDef src  fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef art  fill:#2c313a,stroke:#d19a66,color:#abb2bf
    classDef gate fill:#2c313a,stroke:#56b6c2,color:#abb2bf
    classDef ts   fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef kt   fill:#2c313a,stroke:#c678dd,color:#abb2bf
    zod(["packages/contract<br/>Zod schemas"]) --> srv("Fastify server<br/>parses with Zod")
    zod --> build("build-openapi.mts")
    build --> d31("openapi.json<br/>OpenAPI 3.1")
    build --> d30("openapi.3.0.json<br/>projection")
    d31 --> diff("oasdiff breaking<br/>vs 15 snapshots")
    d31 --> fix("future fixtures<br/>unknown<br/>field, value")
    diff --> pub("publish on merge")
    pub --> tsgen("openapi-typescript<br/>plus openapi-fetch")
    tsgen --> web("web dashboard")
    tsgen --> mob("mobile app")
    d30 --> ktgen("openapi-generator<br/>kotlin")
    ktgen --> wh("warehouse<br/>service")
    fix --> mob
    fix --> wh
    class zod src
    class srv,web,mob ts
    class build,d31,d30,pub,tsgen art
    class diff,fix gate
    class ktgen,wh kt
```

**One source.** The Zod schemas in `packages/contract` are the only place a field is written.
The server imports them to parse requests and to check its own responses in tests.

**One published document, two renderings.** `build-openapi.mts` renders the same schemas as
OpenAPI 3.1 (the canonical, reviewed artifact) and as OpenAPI 3.0 for the Kotlin generator, whose
README lists 3.1 support as beta. Both come from one function call with a different version
argument, so they cannot drift.

**Two gates.** `oasdiff breaking --fail-on ERR` runs against every supported snapshot. The future
fixtures are example responses that contain a field and an enum value no consumer has seen. Each
consumer's CI must decode them.

**All three consumers read the document.** The web dashboard gives up `import type { AppRouter }`.
Section 5 explains why the consumer that could skip the document must not.

The second diagram shows the one flow that most designs get wrong: a value added after a client
was built.

```mermaid
sequenceDiagram
    participant M as Mobile build 4.18<br/>contract v12
    participant S as Orders server<br/>contract v14
    participant W as Warehouse<br/>contract v14
    M->>S: GET /orders/{id}<br/>x-contract-version 12
    S->>S: status is partially_refunded,<br/>added in v14
    S-->>M: 200 status refunded<br/>plus refunded total
    W->>S: GET /orders/{id}<br/>x-contract-version 14
    S-->>W: 200 status partially_refunded
    Note over M,S: an old build never receives a value it cannot name
    Note over W: unknown keys ignored, unknown enum maps to a fallback case
```

---

## 4. Component Deep Dives

### 4.1 The contract package

```ts
// packages/contract/src/order.ts
import { z } from "zod";                                     // zod 4.6.7
import "zod-openapi";                                       // types for .meta({ id }) only

export const OrderId = z
  .string()
  .regex(/^\d{1,19}$/)
  .meta({ id: "OrderId", description: "64-bit order id, sent as a decimal string" });

export const Money = z
  .object({
    amountMinor: z.int().nonnegative(),                      // safe-integer cents
    currency: z.string().length(3),
  })
  .meta({ id: "Money" });

export const ORDER_STATUS = [
  "pending", "paid", "picking", "shipped", "delivered", "refunded", "partially_refunded",
] as const;

export const OrderStatus = z.enum(ORDER_STATUS).meta({ id: "OrderStatus" });

export const Order = z
  .object({
    id: OrderId,
    status: OrderStatus,
    total: Money,
    refunded: Money.optional(),
    createdAt: z.iso.datetime(),
    fulfillmentNote: z.string().max(500).optional(),
  })
  .meta({ id: "Order" });

export type Order = z.output<typeof Order>;
```

Three choices in that file are contract decisions, not TypeScript decisions.

- **`OrderId` is a string.** The ids are 64-bit snowflakes. JSON has one number type, and every
  JavaScript consumer parses it into a double, which has 53 bits of integer precision. The
  Kotlin service would decode a `Long` without loss. The two TypeScript consumers would not.
  Section 4.4 shows the failure.
- **Money is integer minor units plus a currency code.** A float amount is a rounding bug in all
  three languages.
- **`fulfillmentNote` is `.optional()`, not `.nullable()`.** Optional means "may be absent".
  Nullable means "present, may be `null`". OpenAPI 3.1 renders them differently
  (`required` versus `type: ["string", "null"]`), Kotlin maps both to `String?`, and a change from
  one to the other is a breaking change that `oasdiff` reports as `response-property-became-nullable`.

### 4.2 One function, two renderings

```ts
// packages/contract/scripts/build-openapi.mts  (node build-openapi.mts)
import { writeFileSync } from "node:fs";
import { createDocument } from "zod-openapi";                // 6.0.3
import { z } from "zod";
import { Order, OrderId, OrderStatus } from "../src/order.ts";
import { CONTRACT_VERSION } from "../src/version.ts";        // integer, bumped per change

const ApiError = z
  .object({ code: z.enum(["not_found", "conflict", "invalid_body"]), message: z.string() })
  .meta({ id: "ApiError" });

function render(openapi: "3.1.0" | "3.0.0") {
  return createDocument({
    openapi,
    info: { title: "Orders API", version: String(CONTRACT_VERSION) },
    paths: {
      "/orders/{id}": {
        get: {
          operationId: "getOrder",
          requestParams: { path: z.object({ id: OrderId }) },
          responses: {
            "200": { description: "The order", content: { "application/json": { schema: Order } } },
            "404": { description: "No such order", content: { "application/json": { schema: ApiError } } },
          },
        },
      },
      "/orders": {
        get: {
          operationId: "listOrders",
          requestParams: {
            query: z.object({
              status: OrderStatus.optional(),
              limit: z.coerce.number().int().min(1).max(100).default(25),
              cursor: z.string().optional(),
            }),
          },
          responses: {
            "200": {
              description: "A page of orders",
              content: {
                "application/json": {
                  schema: z.object({ items: z.array(Order), nextCursor: z.string().nullable() }),
                },
              },
            },
          },
        },
      },
    },
  });
}

const stable = (doc: object) => JSON.stringify(doc, null, 2) + "\n";
writeFileSync("openapi.json", stable(render("3.1.0")));
writeFileSync("openapi.3.0.json", stable(render("3.0.0")));
```

The script runs in the contract package's build, and CI fails if the committed `openapi.json`
differs from a fresh render. That keeps the document reviewable: a pull request that renames a
field shows a 6-line JSON diff next to the Zod change. The `limit` parameter is a good test of the
renderer. Its input is optional (it has a default), and inside the server its output is always
present. zod-openapi renders request schemas from the input side and response schemas from the
output side, which is the correct split for a contract.

### 4.3 The TypeScript consumers

```bash
npx openapi-typescript ./node_modules/@acme/orders-contract/openapi.json -o src/api/schema.d.ts
```

```ts
// apps/web/src/api/client.ts  (mobile has the same file)
import createClient from "openapi-fetch";                    // 0.17.0
import type { paths, components } from "./schema";
import { CONTRACT_VERSION } from "@acme/orders-contract/version";

export type Order = components["schemas"]["Order"];

export const api = createClient<paths>({ baseUrl: "/api" });

api.use({
  onRequest({ request }) {
    request.headers.set("x-contract-version", String(CONTRACT_VERSION));
    return request;
  },
});

const { data, error } = await api.GET("/orders/{id}", { params: { path: { id: "7301234567890123456" } } });
if (error) throw new Error(error.code);                      // error is the ApiError union
console.log(data.status);                                    // "pending" | "paid" | ...
```

`paths` is the whole contract as a type. A wrong path, a missing parameter, or a misspelled field
is a compile error against the document, not against the server's source. The client sends the
contract version it was generated from on every request. The server uses that number in section
4.5. The mobile app pins `@acme/orders-contract` to an exact version per release, so the number is
the version that build will speak for the rest of its life.

### 4.4 The 64-bit id (BROKEN, then FIX)

```ts
// BROKEN: the id schema as first written
const OrderIdBroken = z.number().int();                     // renders as type: integer

// What a JavaScript consumer does with the server's bytes:
JSON.parse('{"id": 7301234567890123456}').id;               // 7301234567890124000
Number.MAX_SAFE_INTEGER;                                     // 9007199254740991
```

Every snowflake id is above `2^53`, so every id rounds to a nearby even value. On staging, every
order link created after the switch to snowflake ids returned 404 on the web dashboard within two
hours. The Kotlin client was fine, which is why the bug reached staging: the consumer that tested
the change was not the one it broke. TypeScript did not help. The generated type was `number`, the
value was a `number`, and the wrong value type-checked.

`z.bigint()` is not the fix either. `z.toJSONSchema(z.bigint())` throws, because JSON has no
representation for it.

```ts
// FIX: a string on the wire, a brand inside each TypeScript program
export const OrderId = z.string().regex(/^\d{1,19}$/).meta({ id: "OrderId" });

// apps/web/src/api/ids.ts
export type OrderIdT = string & { readonly __brand: "OrderId" };
export const toOrderId = (s: string): OrderIdT => {
  if (!/^\d{1,19}$/.test(s)) throw new Error(`bad order id ${s}`);
  return s as OrderIdT;
};
```

```kotlin
// warehouse: the generated model keeps a String. Arithmetic on ids is not a use case.
@Serializable
data class Order(
    @SerialName("id") val id: kotlin.String,
    // ...
)
```

X (Twitter) hit the same rule in 2010: its API added `id_str` next to every numeric id because
JavaScript cannot hold 64-bit integers, and its v2 API returns ids as strings by default. The
contract rule that came out of this case is short: any integer that can exceed `2^53 - 1` is a
string on the wire, with a pattern.

### 4.5 The added enum value (BROKEN, then FIX)

```tsx
// BROKEN: three readers, three different failures, one server change
// server: adds "partially_refunded" to ORDER_STATUS and starts returning it.

// mobile 4.18, generated from contract v12, where the union has six members:
function badge(o: Order) {
  switch (o.status) {
    case "pending": return <Pending />;
    case "paid": return <Paid />;
    case "picking": return <Picking />;
    case "shipped": return <Shipped />;
    case "delivered": return <Delivered />;
    case "refunded": return <Refunded />;
  }
}   // exhaustive at compile time, returns undefined at runtime for the 7th value
```

```kotlin
// warehouse, default Json: the enum has no PARTIALLY_REFUNDED case
val order = Json.decodeFromString<Order>(body)
// kotlinx.serialization.SerializationException: ... does not contain element with name 'partially_refunded'
```

The TypeScript build was correct at the moment it was built. Exhaustiveness checking proves a
`switch` handles every member the compiler knows about, and build 4.18 knows six. The type erased,
the new string arrived, and the function returned `undefined`, which rendered as a blank card.
`oasdiff` does flag this change: adding a value to a response enum is `response-property-enum-value-added`
at level `ERR`. The team had been suppressing that rule, because "adding a value is not breaking"
is true in a server's head and false in a client's.

The fix has two layers, one in the server and one in every client.

```ts
// FIX, layer 1: packages/contract/src/evolution.ts
// The server never sends a client a value newer than the contract that client was built from.
import type { z } from "zod";
import type { OrderStatus as S } from "./order.ts";

type Status = z.output<typeof S>;

const ADDED_IN: Partial<Record<Status, number>> = { partially_refunded: 14 };
const FALLBACK: Partial<Record<Status, Status>> = { partially_refunded: "refunded" };

export function statusFor(status: Status, clientVersion: number): Status {
  const added = ADDED_IN[status];
  if (added === undefined || clientVersion >= added) return status;
  const older = FALLBACK[status];
  if (older === undefined) throw new Error(`no fallback for ${status}`);
  return statusFor(older, clientVersion);
}
```

```ts
// server/src/routes/orders.ts
import { statusFor } from "@acme/orders-contract/evolution";

app.get("/orders/:id", async (req) => {
  const v = Number(req.headers["x-contract-version"] ?? 0);  // 0 means "oldest supported"
  const order = await repo.find(req.params.id);
  return { ...order, status: statusFor(order.status, v) };
});
```

A unit test asserts that every entry in `ADDED_IN` has a `FALLBACK`, and that `FALLBACK` chains end
at a value with no `ADDED_IN` entry. Adding an enum value without a fallback fails that test. The
build script also writes one line per `ADDED_IN` entry into the file that the gate passes to
`oasdiff --err-ignore`, so the gate lets through exactly the enum additions that have a fallback. That is the same idea as Stripe's version change modules, at the scale of one field.

```tsx
// FIX, layer 2a: TypeScript clients decode an open set, then narrow
type Known = Order["status"];
type Status = Known | "unknown";

const KNOWN = new Set<string>(["pending", "paid", "picking", "shipped", "delivered", "refunded", "partially_refunded"]);
export const readStatus = (s: string): Status => (KNOWN.has(s) ? (s as Known) : "unknown");

function badge(status: Status) {
  switch (status) {
    case "pending": return <Pending />;
    // ... one case per known member
    case "unknown": return <Generic />;
    default: { const never: never = status; return never; }
  }
}
```

```kotlin
// FIX, layer 2b: warehouse Json configuration and generator flags
val ApiJson = Json {
    ignoreUnknownKeys = true      // default is false: any added field throws
    coerceInputValues = true      // unknown enum value becomes the property's default
    explicitNulls = false
}
// generator: --additional-properties=serializationLibrary=kotlinx_serialization,enumUnknownDefaultCase=true
// each enum gains unknown_default_open_api, used as the default for status
```

Layer 1 protects clients that exist. Layer 2 protects clients from a server bug in layer 1, and
from values added by any path that skipped it. Either layer alone failed in a game-day test.
[Unions, Narrowing and Exhaustiveness](../unions_narrowing_and_exhaustiveness/unions_narrowing_and_exhaustiveness.md)
covers why an exhaustive `switch` is a compile-time proof only, and
[Runtime Validation and Parse, Don't Validate](../runtime_validation_and_parse_dont_validate/runtime_validation_and_parse_dont_validate.md)
covers parsing at the client's trust boundary.

### 4.6 The added field, and the fixture that proves tolerance

`oasdiff` classifies `response-optional-property-added` as `INFO`, not breaking. That
classification assumes the reader ignores keys it does not know. kotlinx.serialization does not do
that by default: `ignoreUnknownKeys` is `false`, and an unknown key throws. The 47-minute stop was a
new optional `fulfillmentNote` field, which the breaking-change tool correctly called non-breaking
and the default decoder correctly rejected.

A tolerance rule written in a wiki is not enforced. The contract package publishes fixtures that
break every rule a careless reader could depend on:

The fixture lives at `packages/contract/fixtures/order.future.json`:

```json
{
  "id": "7301234567890123456",
  "status": "status_from_the_future",
  "total": { "amountMinor": 4900, "currency": "GBP", "taxMinor": 0 },
  "createdAt": "2026-11-30T09:15:00.000Z",
  "fieldFromTheFuture": { "nested": [1, 2, 3] }
}
```

```kotlin
// warehouse: src/test/kotlin/ContractToleranceTest.kt
@Test
fun `decodes an order from a future contract`() {
    val body = javaClass.getResource("/contract/order.future.json")!!.readText()
    val order = ApiJson.decodeFromString<Order>(body)
    assertEquals("7301234567890123456", order.id)
    assertEquals(OrderStatus.unknown_default_open_api, order.status)
}
```

```ts
// mobile: src/api/contract.test.ts (Vitest)
import future from "@acme/orders-contract/fixtures/order.future.json";
import { readStatus } from "./status";

test("tolerates a future order", () => {
  expect(readStatus(future.status)).toBe("unknown");
  expect(() => renderOrderCard(future as unknown as Order)).not.toThrow();
});
```

The fixture travels with the contract package, so each consumer runs it on every upgrade. A
consumer that switches to a strict decoder, or adds an exhaustive `switch` with a throwing
default, fails its own CI with a message that names the rule.

### 4.7 The breaking-change gate against 15 snapshots

```bash
# ci/contract-gate.sh
set -euo pipefail
node packages/contract/scripts/build-openapi.mts
git diff --exit-code packages/contract/openapi.json     # committed document is fresh

for snap in contract/snapshots/*.json; do               # main, warehouse pin, 13 mobile builds
  oasdiff breaking --fail-on ERR --err-ignore packages/contract/allowed-changes.txt \
    "$snap" packages/contract/openapi.json \
    || { echo "breaks clients on $(basename "$snap")"; exit 1; }
done
```

Each mobile release job copies the document it shipped with into `contract/snapshots/`, and a
nightly job deletes snapshots older than 180 days. A change that breaks only build 4.20 fails
here even though it does not break main or the oldest build. Comparing against the oldest build
alone misses a field that was added in 4.20 and removed later.

---

## 5. Design Decisions & Tradeoffs

### Decision 1: code-first from Zod versus contract-first

| Option | Source of truth | Server validator | Cost |
|--------|-----------------|------------------|------|
| Code-first from Zod | `packages/contract` | the same schemas | the document is a build output, reviewed as a diff |
| Contract-first in YAML | `openapi.yaml` | generated, or written twice | YAML is hard to review and easy to drift from the code |
| Contract-first in TypeSpec 1.x | `.tsp` files | generated | a third language for a team that writes TypeScript |
| tRPC only | `AppRouter` type | Zod | no document, so mobile and warehouse cannot use it |

Code-first won because the server team already wrote Zod and the schemas already ran in
production as validators. The risk of code-first is that the document becomes an accident of the
implementation. The committed-and-diffed `openapi.json` is the control for that risk: every change
to the published shape appears in review as a change to the published shape.

### Decision 2: the web dashboard consumes the document too

The web app could keep `import type` from the contract package and skip codegen. It must not.
If the web app reads Zod output types and mobile reads the document, a server change that only
renders differently (a transform, a default, a refinement the renderer cannot express) passes
the web app's compile and breaks mobile. With one consumption path, the web app is the canary: it
deploys 12 times a day against the same types the mobile app gets every two weeks.

### Decision 3: OpenAPI 3.1 canonical plus a 3.0 projection

OpenAPI 3.2.0 was published in September 2025. Its tooling support among this consumer set's
generators was thinner than 3.1, and the Orders API uses none of its additions (streaming,
hierarchical tags). 3.1 aligns schemas with JSON Schema 2020-12, and openapi-typescript and oasdiff
read it. openapi-generator lists 3.1 as beta. Rendering 3.0 from the same Zod schemas costs one
extra `createDocument` call, so the Kotlin team gets the version its generator fully supports, and
the version argument is the only difference.

### Decision 4: server-side value gating versus versioned endpoints

| Option | Old builds | Server cost |
|--------|-----------|-------------|
| `/v2/orders` for every enum addition | safe | 17 new path versions in six months |
| Never add enum values, use a new field | safe | `status2`, `statusV3`, a schema nobody can read |
| Gate new values by `x-contract-version` | safe, with a fallback | one table and one test per added value |
| Tell clients to handle unknown values | safe only for builds written after the rule | nothing, and 13 builds that predate it |

Gating won, and client tolerance stays as the second layer. Path versions remain for the 6
deliberate breaking changes a year, which change meaning and need a migration anyway.

### Decision 5: OpenAPI over gRPC or GraphQL

gRPC with Protobuf has real evolution rules built in (field numbers, unknown-field preservation)
and good Kotlin support. It also needs a browser proxy or Connect for the web, a mobile client
library, and a second schema language beside Zod. GraphQL lets each consumer pick fields, which
helps mobile, and moves the evolution problem into the resolver layer. The team chose OpenAPI
because it is plain HTTP and JSON for all three readers and because Zod renders it directly. The
evolution rules gRPC gives for free had to be written down and enforced here, which sections 4.5
to 4.7 do.

---

## 6. Real-World Implementations

**Stripe.** Stripe publishes its OpenAPI specifications in the public `stripe/openapi` repository
and tells readers to use those files to generate SDKs and client libraries. Its 2017 post "APIs as
infrastructure: future-proofing Stripe with versioning" describes version change modules: each
backwards-incompatible change is a module with a transformation, and a request pinned to an older
version walks back through the modules until it reaches that version. Stripe says it has kept
compatibility with every API version since 2011. Since the `2024-09-30.acacia` release it ships
monthly API versions with no breaking changes. The `statusFor` table in section 4.5 is the same
mechanism for one enum.

**GitHub.** GitHub publishes its REST API description in `github/rest-api-description`, in OpenAPI
3.0 (`descriptions`) and 3.1 (`descriptions-next`). The repository says the description is used to
validate GitHub API requests and to power contract tests, which is the "document is the product"
position this design takes. Octokit's `@octokit/openapi-types` package (version 30.0.0) is
generated TypeScript from that description.

**X (Twitter).** In 2010 Twitter added `id_str` to its JSON responses because JavaScript cannot
represent 64-bit snowflake ids, and its v2 API returns ids as strings by default. Its developer
documentation still shows a 20-digit id rounding when parsed as a JavaScript number.

**Zalando.** Zalando's RESTful API guidelines introduced `x-extensible-enum` for response values
that may grow, and require clients to handle unknown values. oasdiff supports the extension and
treats additions to it as non-breaking. The Orders API kept `enum` plus gating instead, because 13
live mobile builds predate any client-side rule.

**oasdiff defaults.** In oasdiff's rule set, adding a value to a response enum is `ERR`, adding an
optional or required response property is `INFO`, a response property becoming nullable is `ERR`,
and a request property becoming required is `ERR`. The `INFO` on added properties is the one that
needs a matching client rule.

**kotlinx.serialization defaults.** `ignoreUnknownKeys` is `false`, so an unknown key throws.
`coerceInputValues = true` replaces an unknown enum value with the property's default. Both are
documented in the library's JSON configuration guide. A Kotlin consumer that keeps the defaults
treats every additive change as a breaking one.

---

## 7. Technologies & Tools

| Tool | Role | Relevance here |
|------|------|----------------|
| Zod | Schema validator, 4.6.7 | The single source of the contract |
| zod-openapi | Zod to OpenAPI renderer, 6.0.3 | Renders 3.1.0 and 3.0.0 from one call |
| OpenAPI Specification | API description format, 3.1 | The published artifact |
| openapi-typescript | OpenAPI to TypeScript types, 7.13.0 | `paths` and `components` for web and mobile |
| openapi-fetch | Typed fetch client, 0.17.0 | Checks path, params and body against `paths` |
| OpenAPI Generator | Multi-language client generator, 7.28.0 | Kotlin client with kotlinx.serialization |
| kotlinx.serialization | Kotlin serialization library | `ignoreUnknownKeys`, `coerceInputValues` |
| oasdiff | OpenAPI diff and breaking-change checker, 1.46.0 | The 15-snapshot gate |
| Fastify | HTTP framework, 5.x | Serves the API and parses with the shared schemas |
| Spectral | OpenAPI linter, 6.17.1 | Lints the rendered document for missing `operationId` and examples |
| TypeSpec | API description language, 1.19.0 | The contract-first option that lost |

---

## 8. Operational Playbook

### Adding a field

1. Add it to the Zod schema as `.optional()` in a response, or `.optional()` with a server default
   in a request.
2. Run `build-openapi.mts`. Review the JSON diff in the pull request.
3. The gate passes with `INFO`. The future fixtures already prove every consumer ignores unknown
   keys, so no consumer needs to ship first.

### Adding an enum value

1. Add the value to the Zod enum and bump `CONTRACT_VERSION`.
2. Add `ADDED_IN` and `FALLBACK` entries. The evolution test fails until both exist.
3. The gate reports `response-property-enum-value-added` at `ERR` for every snapshot. The build
   script writes the change into the `--err-ignore` file from `ADDED_IN`, so the gate allows it
   and nothing else.
4. Watch the per-version status histogram: builds below the `ADDED_IN` version must show zero
   occurrences of the new value.

### Making a breaking change

1. Add the new shape under a new operation or path version. Keep the old one.
2. Mark the old operation `deprecated: true` in the schema metadata. oasdiff reports deprecation,
   and generated TypeScript clients show it as a strikethrough in the editor.
3. Remove the old operation only after the oldest snapshot that uses it is past the 180-day window.
   The gate enforces this: the removal is `ERR` against any snapshot that still has it.

### Dashboards

| Signal | Source | Alert |
|--------|--------|-------|
| Requests by `x-contract-version` | server access log | a version below the support floor above 3% of mobile traffic |
| Missing `x-contract-version` | server access log | any non-zero rate from mobile or warehouse |
| Decode failures | warehouse metric `orders_decode_failed_total` | any failure in 5 minutes |
| `unknown` status renders | mobile analytics event | above 0.1% of order views |
| Gate overrides | CI audit log | any `--fail-on` change in the gate script |

### Game day

Once a quarter the team deploys, to staging, a server build that adds a random field and returns a
random new status to every client regardless of version. Every consumer's staging build must stay
green for an hour. The first game day failed: the mobile app's analytics wrapper had its own
strict parser that nobody knew about.

---

## 9. Common Pitfalls & War Stories

### Pitfall 1: the non-breaking field that stopped the warehouse

A product manager asked for a free-text `fulfillmentNote` on orders. The server added it as an
optional response field. oasdiff reported `INFO`. The warehouse service's hand-written Kotlin class
had no such property, its `Json` instance used the defaults, and every order containing a note threw
`SerializationException`. The first order with a note arrived at 07:52 during the morning wave.
Picking stopped for 47 minutes and 2,300 orders missed the carrier cut-off. Generated clients would
not have helped on their own: a generated class for contract v13 would also lack the property. The
fixes that stuck were `ignoreUnknownKeys = true` and the future fixture that fails the warehouse's
CI if anyone removes it.

### Pitfall 2: exhaustiveness that was only true at build time

The mobile `switch` on `status` had an exhaustiveness guard and passed review. It was correct for
the contract it was built from. When the server added `partially_refunded`, builds older than 4.21
rendered blank cards on 4.1% of order views for 6 days, until an analytics alert on empty renders
fired. The compiler proves what it can see, and build 4.18 could never see contract v14. Value
gating on the server is the only fix that reaches builds already on phones.

### Pitfall 3: the generated client nobody regenerated

The warehouse team generated their Kotlin client once and committed it. Four months later it was
on contract v6 against a server on v19. Nothing broke, because the tolerance rules worked, and that
was the problem: the warehouse silently ignored a `holdReason` field that told pickers to stop
shipping flagged orders. 31 held orders shipped. The fix was a weekly Renovate update of the
contract package in the warehouse repository, plus a gate that fails the warehouse's own build when
its contract version is more than 30 days behind main.

### Pitfall 4: comparing only against main

The first version of the gate compared each pull request with main. A field `giftWrap` was added in
contract v9 (shipped in mobile 4.17) and removed in v11, before any other consumer used it. Both
changes passed the main-to-PR comparison. Build 4.17 crashed on checkout for users who had selected
gift wrap, because the field it required in the response was gone. 1,140 checkouts failed over two
days. Comparing against every live snapshot found it in a rerun of the old pull request.

### Pitfall 5: the web app that read Zod directly

Before Decision 2, the web app imported `z.output<typeof Order>`. A refinement turned
`createdAt` into a `Date` inside the server through a Zod transform. The web app's types said
`Date`. The JSON said string. The rendered document, which mobile used, said string. The web
dashboard's date column showed `Invalid Date` for one deploy cycle. With all consumers on the
document, a transform that changes the wire type shows up as a document diff in review.

### Quantified impact

| Metric | Before | After |
|--------|--------|-------|
| Warehouse decode failures from server changes, per quarter | 3 (one 47-minute stop) | 0 in two quarters |
| Mobile blank renders from new enum values | 4.1% of order views for 6 days | 0, `unknown` path rendered 0.02% |
| Hand-written client type lines | 1,400 (mobile) plus 2,100 (Kotlin) | 0 |
| Breaking changes caught in CI | 0 of 6 | 6 of 6, plus 9 accidental ones blocked |
| Time from schema change to all TS consumers erroring locally | not possible for mobile | 38 s (render plus generate plus `tsc`) |
| Contract snapshots checked per PR | 1 | 15, in 2.8 s |
| Engineering cost | - | 3 weeks for the pipeline, 1 day per consumer to adopt |

---

## 10. Capacity Planning

### Snapshot growth

```
snapshots = 1 (main) + warehouse pins (1 to 2) + mobile builds in window
mobile builds in window = 180 days / release interval

release every 14 days -> 13 builds -> 15 snapshots, 2.8 s gate
release every 7 days  -> 26 builds -> 28 snapshots, about 5.2 s gate
```

oasdiff time is linear in snapshots and roughly linear in document size. At 28 snapshots the gate
stays under 10 seconds, so snapshot count is not the limit. The limit is the support window: a
longer window means more `FALLBACK` chains to keep and test.

### Fallback table growth

17 enum values added in six months means about 34 a year. Each value is one `ADDED_IN` and one
`FALLBACK` line. An entry can be deleted once its `ADDED_IN` version is older than the oldest
snapshot, because no live client predates it. The table holds at most the values added inside one
support window, about 17 entries.

### Header cost

`x-contract-version: 14` adds 22 bytes per request. At 4,690 peak requests per second across
consumers, that is 103 KB per second of request headers, under HTTP/2 header compression mostly
a one-byte index after the first request on a connection.

### When to split the document

At 38 operations one document is fine. The warehouse uses 7. If the API grows past about 150
operations, or the warehouse's generated client grows past a few hundred files, render a filtered
document per consumer from the same Zod source (zod-openapi renders whatever `paths` it receives)
and gate each filtered document against that consumer's snapshots only.

---

## 11. Interview Discussion Points

**Q: Why is tRPC not enough once one consumer is Kotlin, even if the other two are TypeScript?**
**Short:** tRPC's contract is a TypeScript type with no artifact, so a non-TypeScript consumer has nothing to generate from and nothing to diff.

The client in tRPC imports `typeof appRouter`, which only a TypeScript compiler can read. There is
no document for a Kotlin generator, no history to diff, and no way to mark a field deprecated. tRPC
is still a good fit for an internal TypeScript consumer in the same repository. Here the team chose
to route even the web app through the document, so every consumer sees the same contract.

**Q: Which consumer is the hardest to keep compatible, and why is it not the Kotlin one?**
**Short:** The mobile app, because shipped builds live for months and can never be regenerated, while Kotlin is regenerated and redeployed weekly.

A Kotlin service can pick up a new generated client in one deploy. A mobile build that shipped in
June still sends requests in November, with the types it was compiled with. At two-week releases and
a 180-day window, 13 builds are live, so the server must stay compatible with 13 frozen contracts at
once. That is why the gate checks every snapshot and why new enum values are gated per client version.

**Q: Why must 64-bit ids be strings on the wire?**
**Short:** JavaScript parses every JSON number into a double with 53 bits of integer precision, so 64-bit ids round silently in TypeScript consumers.

`JSON.parse('{"id": 7301234567890123456}').id` gives `7301234567890124000`. The type is still
`number`, so the compiler sees nothing wrong. Kotlin would decode a `Long` correctly, which is why the
consumer that tested the change was not the one it broke. Send the id as a decimal string with a
pattern, and brand it inside each TypeScript program. X made the same move with `id_str` in 2010.

**Q: oasdiff says adding an optional response field is not breaking. When is that wrong?**
**Short:** When a consumer rejects unknown keys, as kotlinx.serialization does by default, so the non-breaking label depends on a client rule.

oasdiff classifies `response-optional-property-added` as `INFO` on the assumption of a tolerant
reader. kotlinx.serialization's `ignoreUnknownKeys` defaults to `false`, and an unknown key throws.
The tool is right about the contract and the client is wrong about the contract, so the fix is to
make tolerance a tested consumer obligation: a fixture with unknown keys that every consumer's CI
must decode.

**Q: Why did an exhaustive `switch` produce a blank screen?**
**Short:** Exhaustiveness is checked against the union the build knew, and an old build cannot know a value the server added after it shipped.

TypeScript proves that a `switch` covers every member of `Order["status"]` as generated at build
time. Types erase, so at runtime a seventh string fell through every case and the function returned
`undefined`. The compiler did its job. The fix belongs in the server, which never sends a value newer
than the client's contract, and in the client, which reads the field as an open set with an `unknown`
case.

**Q: How does the server know which values a client can handle?**
**Short:** Each generated client sends the contract version it was built from in a header, and a table maps new values to older fallbacks below that version.

openapi-fetch middleware sets `x-contract-version` on every request. `ADDED_IN` records the version
that introduced each value, `FALLBACK` names the older value to send instead, and a test fails if a
new value lacks a fallback. This is Stripe's version-change-module idea, scoped to one enum. A request
with no header gets the oldest supported shape.

**Q: Why render both OpenAPI 3.1 and 3.0?**
**Short:** 3.1 is the canonical reviewed document for TypeScript tools and oasdiff, while openapi-generator lists 3.1 as beta, so Kotlin gets a 3.0 rendering.

Both renderings come from one `createDocument` call with a different `openapi` argument, so they
cannot drift. The differences are mostly nullability syntax (`type: ["string", "null"]` versus
`nullable: true`). OpenAPI 3.2.0 exists since September 2025, but the API uses none of its additions,
and generator support was thinner. Pick the version every reader fully supports.

**Q: Why should the web dashboard use generated types when it could import the Zod types directly?**
**Short:** Two consumption paths can disagree, so a server change could pass the web compile and break mobile; one path makes the web app a canary.

A Zod transform, default or refinement can make `z.output` differ from what the renderer puts in the
document. If the web app reads Zod and mobile reads the document, the web app type-checks against a
shape mobile never receives. Here a transform made `createdAt` a `Date` in the web types and a string
in the JSON. With one path, the web app deploys 12 times a day against the same contract mobile gets.

**Q: Why diff against every live snapshot and not only against main or the oldest build?**
**Short:** A field added and later removed between two snapshots breaks the builds in between, and only a per-snapshot diff sees it.

`giftWrap` was added in v9 and removed in v11. Main-to-PR saw a removal of something main had only
briefly, and the oldest build never had it. Build 4.17 had it and failed 1,140 checkouts. Fifteen
`oasdiff breaking` runs cost 2.8 seconds, which is cheap compared with reasoning about which
snapshot is the worst case.

**Q: What does code-first from Zod risk, and how do you control it?**
**Short:** The published shape can become an accident of the implementation, so the rendered document is committed and every change to it is reviewed as a diff.

With contract-first, the document is written on purpose. With code-first, a refactor of a Zod schema
can change the API without anyone meaning to. Committing `openapi.json`, failing CI when it is stale,
and requiring review of its diff turns each accidental change into a visible one. Spectral lint and
the oasdiff gate then judge the diff.

**Q: When would you choose gRPC instead?**
**Short:** When all consumers are services you control and want built-in evolution rules, since Protobuf field numbers and unknown-field handling solve much of this by design.

Protobuf gives tag-numbered fields, unknown-field preservation and mature Kotlin support. Against
that, the browser needs Connect or a proxy, the team gets a second schema language next to Zod, and
the mobile app needs another client library. With a browser and a phone among three consumers, plain
JSON over HTTP won, and the evolution rules gRPC provides were written and tested by hand instead.

**Q: What is the first thing you would build if you could build only one piece?**
**Short:** The future fixture with an unknown field and an unknown enum value, run in every consumer's CI, because it caught both production incidents.

The breaking-change gate stops changes that are breaking on paper. The two incidents came from
changes that were non-breaking on paper and broke strict readers. A 10-line JSON fixture and one test
per consumer turns "clients must be tolerant" from a guideline into a build failure, and it costs an
afternoon.

---

### Cross-references

- [TypeScript for Node and Backend Services](../typescript_for_node_and_backend_services/typescript_for_node_and_backend_services.md): tRPC versus OpenAPI, and typed errors across the wire
- [Runtime Validation and Parse, Don't Validate](../runtime_validation_and_parse_dont_validate/runtime_validation_and_parse_dont_validate.md): Zod 4 and parsing at each trust boundary
- [Unions, Narrowing and Exhaustiveness](../unions_narrowing_and_exhaustiveness/unions_narrowing_and_exhaustiveness.md): what an exhaustiveness check proves and when
- [Declaration Files and Library Authoring](../declaration_files_and_library_authoring/declaration_files_and_library_authoring.md): versioning a published type surface
- [TypeScript Patterns and Antipatterns](../typescript_patterns_and_antipatterns/typescript_patterns_and_antipatterns.md): branded ids at the boundary
- [Testing Typed Code](../testing_typed_code/testing_typed_code.md): type tests for the generated client
- [API Contracts and Schema Governance](../../backend/api_contracts_and_schema_governance/api_contracts_and_schema_governance.md): the governance process this pipeline enforces
- [gRPC and Protobuf](../../backend/grpc_and_protobuf/grpc_and_protobuf.md): the alternative with built-in evolution rules
