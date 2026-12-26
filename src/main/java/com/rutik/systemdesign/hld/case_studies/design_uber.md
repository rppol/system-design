# System Design: Uber
## Intuition

> **Design intuition**: Uber's core challenge is real-time geospatial matching at scale — matching millions of driver locations (updating every 4 seconds) to millions of ride requests, with sub-second response time. The key data structures are geohashing (for proximity queries) and the dispatch algorithm (ETA-based matching).

**Key insight**: The matching problem is fundamentally a nearest-neighbor search in a constantly changing dataset. Geohashing divides the world into hierarchical grid cells — finding nearby drivers means querying the rider's cell + neighboring cells, then ranking by ETA. This makes proximity queries O(1) instead of O(N) where N = total drivers.

---

## 1. Requirements Clarification

### Functional Requirements
- **Request Ride**: Rider opens app, enters destination, sees fare estimate, requests ride
- **Match Driver**: System finds nearest available driver and assigns them to the ride
- **Real-time Tracking**: Both rider and driver can see each other's location on a live map
- **Payment**: Automatic payment at trip end via stored card (cashless in most markets)
- **Rating**: Both rider and driver can rate each other after trip completion
- **Surge Pricing**: Dynamic pricing based on real-time supply/demand in an area
- **Trip History**: Users can view past trips with details and receipts
- **Driver Registration**: Drivers can register, go online/offline, accept/reject rides

### Non-Functional Requirements
- **Low Latency**: The best driver is picked and has the offer within 500 ms of the request (p99). An accepted ride within ~30 seconds, because each driver has 10 seconds to answer (up to three offers)
- **High Availability**: 99.99% uptime — a failed ride request has direct revenue impact
- **Real-time**: Location updates must reflect within 1-2 seconds on both screens
- **Consistency**: Trip state must be consistent (a trip cannot be assigned to two drivers)
- **Durability**: Payment records must be durable and accurate
- **Globally Distributed**: Must work in 70+ countries with local regulations

### Out of Scope
- Uber Eats (food delivery)
- Uber for Business (corporate accounts)
- Driver onboarding and background checks

---

## 2. Scale Estimation

### Users and Traffic
- 25M rides per day globally (Uber reported 40M+ trips/day in Q4 2025 across Mobility *and* Delivery; Eats is out of scope here, so the rides-only figure is the design basis)
- ~9M drivers and couriers on the platform; assume ~1M rides-side drivers online in an average hour, ~1.5M at peak
- ~200M monthly active platform consumers (Uber's reported MAPC, Mobility + Delivery combined)
- Peak concurrent active trips: ~500K

### Location Update Load (Most Critical)
- Online drivers send location every **4 seconds**
- 1M online drivers / 4 sec = **250K location writes/sec** average; 1.5M at peak / 4 sec = **375K/sec**
- Riders in active trips also send location: ~500K / 4 sec = ~125K more
- **Total: ~375K location updates/sec on an average-hour basis, ~500K/sec at peak**

### Matching QPS
- 25M rides / 86,400 sec = ~290 ride requests/sec
- Each request triggers a nearby driver search = 290 geospatial queries/sec

### Storage
- Trip record: ~500 bytes
- 25M trips/day * 500 bytes = **12.5 GB/day** of trip data
- GPS trace for a trip (every 4 sec for 20 min avg): 300 points * 16 bytes = 4.8 KB per trip
- 25M * 4.8 KB = **120 GB/day** of GPS trace data
- 5-year storage: (12.5 + 120) GB/day * 365 * 5 = **~240 TB** for trips + GPS data

---

## 3. High-Level Architecture

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph Clients["Client Apps"]
        direction LR
        riderApp(["Rider App<br/>iOS / Android"])
        driverApp(["Driver App<br/>iOS / Android"])
    end

    gateway("API Gateway<br/>Auth · Routing · Rate Limit")

    subgraph Core["Core Services"]
        direction LR
        locationService("Location Service<br/>WebSocket receiver")
        matchingService("Matching Service<br/>Nearest driver search")
    end

    redisGeo@{ icon: "logos:redis", form: "square", label: "Redis Geo Index", pos: "b", h: 44 }
    tripService("Trip Service<br/>Trip state machine")

    subgraph Downstream["Downstream Services"]
        direction LR
        surgeService("Surge Pricing Service<br/>Supply vs demand")
        notificationService("Notification Service<br/>Push to apps")
        paymentService("Payment Service<br/>Post-trip billing")
    end

    riderApp --> gateway
    driverApp --> gateway
    gateway --> locationService
    gateway --> matchingService
    locationService --> redisGeo
    locationService -.->|"via Kafka"| surgeService
    matchingService --> tripService
    tripService --> notificationService
    tripService -.->|"via Kafka"| paymentService

    class riderApp,driverApp io
    class gateway req
    class locationService,matchingService,surgeService mathOp
    class tripService train
    class notificationService req
    class paymentService mathOp
```

Rider and Driver apps enter through the same API Gateway tier, which fans out to the two hot-path services (Location, Matching); Location Service owns the Redis geo index and feeds Surge Pricing asynchronously via Kafka, while Matching Service hands off to Trip Service, which in turn drives Notification and Payment (also async, via Kafka).

---

## 4. Component Deep Dives

### Real-time Location Tracking

### Why WebSocket (Not REST Polling)
- REST polling (driver app calls `/update_location` every 4 sec): works but creates overhead per request (TCP handshake, HTTP headers, auth check)
- **WebSocket**: persistent TCP connection, send data with minimal overhead
- At 1M drivers: 1M open WebSocket connections to Location Service servers
- Each connection server handles ~50K connections → need ~20 connection servers

### Location Update Pipeline
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    driverApp(["Driver App"])
    locationService("Location Service<br/>validate + geohash")
    redisGeo@{ icon: "logos:redis", form: "square", label: "Redis Geospatial Index", pos: "b", h: 44 }
    kafka@{ icon: "logos:kafka", form: "square", label: "Kafka", pos: "b", h: 44 }
    tripService("Trip Service<br/>relay to rider")
    analyticsService("Analytics Service<br/>GPS trace + ETA model")
    surgeService("Surge Pricing Service<br/>density recalculation")

    driverApp -->|"WebSocket frame:<br/>lat, lng, heading, speed"| locationService
    locationService --> redisGeo
    redisGeo --> kafka
    kafka --> tripService
    kafka --> analyticsService
    kafka --> surgeService

    class driverApp io
    class locationService,analyticsService,surgeService mathOp
    class tripService train
```

Every location ping lands in Redis first, then fans out from a single Kafka topic to the three independent consumers that each need it for a different reason — relay, analytics, and surge — instead of the driver app writing to each directly.

### Geohash for Spatial Indexing

Geohash encodes a lat/lng coordinate into a short string (the full precision table, S2 and H3 are in [Geospatial Indexing](../geospatial_indexing/geospatial_indexing.md)):
```
Precision 6: ~1.2 km × 0.6 km cell   (good for city-level density)
Precision 7: ~153m × 153m cell        (good for street-level matching)

Cells alternate shape with length: an even-length geohash splits longitude one
extra time and comes out 2:1 wide, an odd-length one comes out roughly square.

Example: New York Times Square
  Lat: 40.7580, Lng: -73.9855
  Geohash: dr5ru7
```

How Uber uses geohash for matching:
1. Rider requests ride at lat/lng → convert to geohash (precision 7)
2. Look up available drivers in this cell and its 8 neighbors at once, then sort by distance (the closest driver can be just across the cell edge)
3. If fewer than N drivers found, reduce precision by 1 (larger cells) and search again

### Redis Geospatial Commands
```bash
# Driver goes online / updates location
GEOADD drivers_available -73.9855 40.7580 "driver_abc"

# Find drivers within 2km of rider
GEOSEARCH drivers_available FROMLONLAT -73.9850 40.7575 BYRADIUS 2 km ASC COUNT 10

# Response: [driver_abc (0.3km), driver_xyz (0.8km), driver_def (1.4km)]

# Remove driver when they go offline or get matched
ZREM drivers_available "driver_abc"
```

### Handling 375K-500K Location Updates/Sec
- Partition location updates by geographic region (continent/country) across Redis clusters
- Each Redis instance handles a geographic partition
- Use Redis Cluster for horizontal scaling
- Expire a silent driver after 30 sec of no update (= went offline). A member of a geo set cannot carry its own TTL, so keep `driver:{id}` (with `last_update`) under `EXPIRE 30` and run a sweeper every few seconds that `ZREM`s drivers whose key has expired. The sweeper pauses when the updates of all drivers stop at once, because then the ingestion is down and not the drivers (§9, War Story 1)

---

### Driver-Rider Matching

### Matching Algorithm
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    rideRequest(["Ride Request<br/>rider, pickup, destination"])
    queryDrivers("Query GEOSEARCH<br/>within 2km, expand<br/>if under 3 found")
    scoreCandidates("Score candidates<br/>ETA + rating + vehicle tier")
    rankSelect("Rank & select top<br/>set PENDING_ACCEPTANCE")
    notifyDriver("Push request<br/>to driver")
    acceptDecision{"Driver accepts<br/>within 10s?"}
    createTrip("Create trip record<br/>notify rider")
    nextCandidate("Try next candidate")

    rideRequest --> queryDrivers --> scoreCandidates --> rankSelect --> notifyDriver --> acceptDecision
    acceptDecision -->|"accepted"| createTrip
    acceptDecision -->|"rejected / timeout"| nextCandidate
    nextCandidate -->|"next of the<br/>ranked list"| notifyDriver
    nextCandidate -.->|"list empty"| queryDrivers

    class rideRequest io
    class queryDrivers,scoreCandidates,rankSelect,acceptDecision mathOp
    class notifyDriver req
    class createTrip train
    class nextCandidate mathOp
```

A rejection or a 10-second timeout doesn't fail the request — it loops back to the ranked candidate list and tries the next driver, so the rider only sees a failure if the whole candidate pool is exhausted.

This flow serves one rider at a time. In a dense city the matcher can instead hold requests for a moment and pair several riders and drivers together (DISCO, §6).

<!-- clip wait-a-little-match-together -->

### Preventing Double-Booking
- Driver status stored in Redis with compare-and-swap (CAS):
```bash
# Broken: the status key always exists (it holds AVAILABLE), so NX never succeeds
SET driver:abc:status PENDING NX EX 15

# Fixed: claim a separate key that exists only while a request holds the driver
SET driver:abc:claim req_789 NX EX 15
# NX = only set if Not eXists, so exactly one racing request gets OK, the rest get nil
# EX 15 = expire in 15 seconds (auto-release if the driver does not respond)
```
- If two matching requests race to claim the same driver, only one will succeed (Redis is single-threaded for commands)

### Supply-Demand Balancing
- If demand > supply in an area: raise surge multiplier to incentivize more drivers to come online
- If supply > demand: lower surge, potentially prompt idle drivers to move to higher-demand zones
- Matching service factors in supply-demand balance when ranking candidates

---

### Surge Pricing

### Goal
Dynamically adjust prices to balance supply (drivers) and demand (ride requests) in real time.

### Calculation
```
For each H3 cell (resolution 7, ~5.16 km²) every minute:

  available_drivers = count of AVAILABLE drivers in cell
  pending_requests  = count of unmatched ride requests in last 5 min in cell

  demand_supply_ratio = pending_requests / max(available_drivers, 1)

  surge_multiplier:
    ratio < 0.5  → 1.0x (no surge)
    ratio 0.5-1  → 1.2x
    ratio 1-2    → 1.5x
    ratio 2-3    → 2.0x
    ratio 3-5    → 2.5x
    ratio > 5    → 3.0x (cap at 3x in most markets)
```

The same ratio-to-multiplier mapping, plotted as a step function, makes the flat-then-climbing shape easier to read than the table alone:

```mermaid
xychart-beta
    title "Surge multiplier vs. demand/supply ratio"
    x-axis ["under 0.5", "0.5-1", "1-2", "2-3", "3-5", "over 5"]
    y-axis "Surge multiplier" 0 --> 3.5
    bar [1.0, 1.2, 1.5, 2.0, 2.5, 3.0]
```

The multiplier stays flat at 1.0x while supply keeps pace with demand, then steps up in five increments and hard-caps at 3.0x in most markets — a deliberate ceiling so surge never becomes unbounded during extreme demand spikes.

### Implementation
- Surge Pricing Service subscribes to location updates and ride request events from Kafka
- Maintains a counter per H3 cell in Redis
- Runs a scheduled job every minute to recalculate surge per cell
- Stores current surge: `SET surge:872a100d6ffffff 1.5`, the H3 cell id of Times Square at resolution 7 (the schema below keys surge as a plain string, so `HSET` — which needs key/field/value — would be an arity error)
- API Gateway reads surge multiplier before showing fare estimate to rider

### Rider Experience
- Rider sees an upfront fare that already includes the surge, with a note that fares are higher because of demand. Uber stopped showing riders the multiplier itself when it moved to upfront pricing in 2016
- Accepting the upfront fare locks the price. It changes only if the trip changes (new destination, added stop, long detour)

---

### Trip State Machine

### States
```mermaid
stateDiagram-v2
    [*] --> REQUESTED
    REQUESTED --> DRIVER_ASSIGNED: driver accepts
    DRIVER_ASSIGNED --> DRIVER_ARRIVING: driver navigates to pickup
    DRIVER_ARRIVING --> DRIVER_ARRIVED: driver reaches pickup,<br/>waits for rider
    DRIVER_ARRIVED --> TRIP_STARTED: rider gets in
    TRIP_STARTED --> TRIP_ENDED: driver reaches destination
    TRIP_ENDED --> PAID: payment processed
    PAID --> COMPLETED: ratings exchanged, optional
    COMPLETED --> [*]

    REQUESTED --> CANCELLED: cancelled
    DRIVER_ASSIGNED --> CANCELLED: cancelled
    DRIVER_ARRIVING --> CANCELLED: cancelled
    CANCELLED --> [*]
```

### State Transitions (Trip Service)
- Each state transition is an atomic write to the database
- Kafka event emitted on each transition (consumers: notification service, billing service, analytics)
- Invalid transitions are rejected (e.g., cannot go from REQUESTED to TRIP_STARTED directly)

```python
# Broken: read-check-write. Two "start trip" taps from a flaky driver app both read
# DRIVER_ARRIVED, both pass the check, and both save, so the event fires twice.
def transition_trip(trip_id, new_state, actor_id):
    trip = db.get_trip(trip_id)
    if not is_valid_transition(trip.state, new_state):
        raise InvalidTransitionError
    trip.state = new_state
    db.save_trip(trip)
    kafka.emit("trip_state_changed", {"trip_id": trip_id, "state": new_state})
```

```python
# Fixed: the check and the write are one conditional update (Cassandra LWT).
# Only the caller whose expected state still matches gets applied = True.
TRANSITION = session.prepare(
    "UPDATE trips SET status = ?, updated_at = toTimestamp(now()) "
    "WHERE trip_id = ? IF status = ?"
)

def transition_trip(trip_id, expected_state, new_state, actor_id):
    if not is_valid_transition(expected_state, new_state):
        raise InvalidTransitionError
    result = session.execute(TRANSITION, (new_state, trip_id, expected_state))
    if not result.was_applied:
        raise StaleTransitionError  # someone else moved the trip first
    kafka.emit("trip_state_changed",
               {"trip_id": str(trip_id), "state": new_state, "actor": actor_id})
```

The emit after the write can still be lost if the process dies between the two calls. Production designs close that gap with an outbox table or by consuming the database change stream instead of emitting from the request path.

---

### Database Design

### Redis (Hot Data — Active Trips and Driver Locations)
```
driver:{driver_id}         HASH: {lat, lng, heading, status, last_update}
trip:{trip_id}             HASH: {rider_id, driver_id, state, pickup, dest, fare}
drivers_available          Geo sorted set (GEOADD)
surge:{h3_cell}            STRING: surge multiplier
driver:{driver_id}:status  STRING: AVAILABLE | PENDING | ON_TRIP
driver:{driver_id}:claim   STRING: request_id of the matcher holding the driver (SET NX EX 15)
```

### Cassandra (Trip History — Write-Heavy, Distributed)
```sql
-- Primary trip records
CREATE TABLE trips (
    trip_id     UUID PRIMARY KEY,
    rider_id    UUID,
    driver_id   UUID,
    status      TEXT,
    pickup_lat  DOUBLE,
    pickup_lng  DOUBLE,
    dest_lat    DOUBLE,
    dest_lng    DOUBLE,
    fare        DECIMAL,
    distance_km DOUBLE,
    duration_sec INT,
    surge       DOUBLE,
    created_at  TIMESTAMP,
    ended_at    TIMESTAMP
);

-- For rider's trip history (lookup by rider)
CREATE TABLE trips_by_rider (
    rider_id    UUID,
    trip_id     UUID,
    created_at  TIMESTAMP,
    fare        DECIMAL,
    PRIMARY KEY (rider_id, created_at, trip_id)
) WITH CLUSTERING ORDER BY (created_at DESC);

-- For driver's trip history (lookup by driver)
CREATE TABLE trips_by_driver (
    driver_id   UUID,
    trip_id     UUID,
    created_at  TIMESTAMP,
    fare        DECIMAL,
    PRIMARY KEY (driver_id, created_at, trip_id)
) WITH CLUSTERING ORDER BY (created_at DESC);

-- GPS trace (high write volume)
CREATE TABLE gps_traces (
    trip_id     UUID,
    recorded_at TIMESTAMP,
    lat         DOUBLE,
    lng         DOUBLE,
    speed       FLOAT,
    heading     FLOAT,
    PRIMARY KEY (trip_id, recorded_at)
) WITH CLUSTERING ORDER BY (recorded_at ASC);
```

### PostgreSQL (User and Driver Profiles)
```sql
CREATE TABLE users (
    user_id         UUID PRIMARY KEY,
    phone           VARCHAR(20) UNIQUE,
    email           VARCHAR(255),
    name            VARCHAR(100),
    rating          DECIMAL(3,2),  -- e.g., 4.87
    ride_count      INTEGER,
    created_at      TIMESTAMP,
    default_payment_method_id UUID  -- token id owned by the payments service
);

-- vehicles comes first: drivers holds a foreign key to it
CREATE TABLE vehicles (
    vehicle_id      UUID PRIMARY KEY,
    driver_id       UUID,
    make            VARCHAR(50),
    model           VARCHAR(50),
    year            INTEGER,
    plate           VARCHAR(20),
    tier            TEXT           -- UberX | UberXL | UberBlack
);

CREATE TABLE drivers (
    driver_id       UUID PRIMARY KEY,
    user_id         UUID REFERENCES users(user_id),
    license_no      VARCHAR(50),
    vehicle_id      UUID REFERENCES vehicles(vehicle_id),
    status          TEXT,          -- OFFLINE | AVAILABLE | ON_TRIP
    rating          DECIMAL(3,2),
    total_trips     INTEGER,
    approved_at     TIMESTAMP
);
```

---

### Payment Processing

### Flow
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    tripEnded(["Trip Ends<br/>TRIP_ENDED"])
    calcFare("Calculate final fare<br/>base + distance + time<br/>× surge + tolls")
    applyPromo("Apply promotions<br/>/ discount codes")
    chargeCard("Charge payment method<br/>via gateway")
    decision{"Charge<br/>succeeded?"}
    successNode("Transition to PAID<br/>send receipt")
    retryNode("Retry up to 3×")
    manualFlag("Flag for manual<br/>resolution")

    tripEnded -.->|"Kafka event"| calcFare
    calcFare --> applyPromo
    applyPromo --> chargeCard
    chargeCard --> decision
    decision -->|"success"| successNode
    decision -->|"failure"| retryNode
    retryNode -.->|"still failing"| manualFlag

    subgraph hold["Pre-authorization"]
        preAuth("Pre-authorize<br/>estimated fare + buffer<br/>at trip start")
        capture("Capture actual fare<br/>at trip end")
        preAuth --> capture
    end

    chargeCard -.->|"captures against"| capture

    class tripEnded io
    class calcFare,applyPromo,decision mathOp
    class chargeCard req
    class successNode,capture train
    class retryNode,manualFlag mathOp
    class preAuth frozen
```

The pre-authorization subgraph runs on a separate timeline from the main flow: pre-authorization happens back at trip start, and the charge step at trip end simply captures against that existing hold rather than opening a new authorization.

### Why Pre-authorization?
- Rider may have insufficient funds → catch this upfront, not after the trip
- Protects driver from unpaid trips
- The buffer covers fare changes the rider causes during the trip (added stop, new destination)

---

### Notifications

### Notification Types and Channels
| Event | Recipient | Channel |
|-------|-----------|---------|
| Driver found | Rider | Push notification |
| Driver arriving | Rider | Push notification |
| Ride request | Driver | Push notification + in-app alert |
| Trip started | Rider | Push notification |
| Payment receipt | Rider | Push notification + Email |
| Surge pricing active | Nearby riders | Push notification |

### Implementation
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    kafkaTopic@{ icon: "logos:kafka", form: "square", label: "Kafka topic<br/>trip_state_changed", pos: "b", h: 44 }
    notifService("Notification Service<br/>type + tokens + prefs")
    apns("APNs<br/>iOS push")
    fcm("FCM<br/>Android push")
    sms("SMS Gateway<br/>Twilio, critical alerts")
    email("Email<br/>SES / SendGrid")

    kafkaTopic --> notifService
    notifService -->|"iOS"| apns
    notifService -->|"Android"| fcm
    notifService -.->|"fallback"| sms
    notifService --> email

    class notifService mathOp
    class apns,fcm,sms,email frozen
```

One event fans out to four independent channels; SMS is reached only as a fallback path for critical alerts rather than every notification, which is why its edge is dashed.

---

### Maps and ETA

### Map Data Options
- **Google Maps Platform**: accurate, global coverage, expensive at scale
- **Mapbox**: cheaper, customizable, good for display
- **In-house (Uber's approach)**: Uber runs its own map data pipeline and routing engine, and open-sourced H3 for spatial indexing

### Uber H3: Hexagonal Grid System
- Uber divides the globe into hexagonal cells at multiple resolutions
- Hexagons (vs. squares/geohashes) have uniform distance to all 6 neighbors
- Used for: surge pricing zones, driver supply analysis, heat maps, demand prediction

```
Resolution 7:  ~5.16 km²  hexagons → surge pricing zones
Resolution 9:  ~0.105 km² hexagons → matching radius
Resolution 11: ~2,150 m²  hexagons → precise driver positioning
Resolution 13: ~44 m²     hexagons → pickup-point precision
```

### ETA Calculation
- Short distances: OSRM (Open Source Routing Machine) with local road graph
- Traffic-aware: Uber collects real-time GPS data from all active drivers to build live traffic model
- Machine learning ETA model:
  - Features: origin, destination, time of day, day of week, weather, historical travel times
  - Trained on millions of historical trips
  - Continuously updated as new trip data arrives
  - Uber's production version is DeepETA, a transformer model that predicts a correction on top of the routing engine's ETA

---

## 5. Design Decisions & Tradeoffs

### Geohash vs. H3 for Spatial Indexing
- **Choice**: Redis geospatial (internally uses sorted set with geohash) for matching; H3 for analytics/surge
- **Reason**: Redis `GEOSEARCH` is battle-tested and fast; H3 is better for analytical use cases
- **Trade-off**: Two spatial indexing systems to maintain

### WebSocket vs. HTTP Long Polling for Location
- **Choice**: WebSocket
- **Reason**: Lower overhead, true bidirectional, essential for real-time tracking
- **Trade-off**: Stateful connections (connection servers hold state); harder to scale horizontally

### Cassandra vs. PostgreSQL for Trip History
- **Choice**: Cassandra for trip history, PostgreSQL for profiles
- **Reason**: Trip data is high write volume and geographically distributed, and a finished trip does not change (a live trip does, so its state goes through LWT, below); profile data has complex queries and relationships
- **Trade-off**: Two databases, different query patterns

### Strong Consistency for Trip State
- **Choice**: Use Cassandra Lightweight Transactions (LWT) for trip state transitions (at the cost of latency)
- **Reason**: A trip double-assigned to two drivers is a terrible user experience; correctness is critical here
- **Trade-off**: LWT adds ~10ms latency to state transitions (uses Paxos internally)

Zooming out, the same strong-vs-eventual question recurs across every subsystem in this design — plotting how often each one changes against the cost of getting it wrong shows why trip state and payments land in the strong-consistency corner while the location index and surge pricing don't:

```mermaid
quadrantChart
    title "Consistency choice by subsystem"
    x-axis "Low update frequency" --> "High update frequency"
    y-axis "Low cost of being wrong" --> "High cost of being wrong"
    quadrant-1 "expensive to guarantee"
    quadrant-2 "strong consistency"
    quadrant-3 "low priority"
    quadrant-4 "eventual consistency"
    "Location Index": [0.9, 0.15]
    "Surge Pricing": [0.75, 0.3]
    "Trip State": [0.25, 0.85]
    "Payments": [0.1, 0.95]
```

Trip state and payments sit in the upper-left: they change only a handful of times per trip, but a wrong answer is a correctness failure, which is why they pay the ~10ms LWT/Paxos latency tax. The location index and surge multiplier sit in the lower-right: they change every few seconds, so a stale read for a moment is a suboptimal match, not a broken one.

### Pre-authorization vs. Post-payment
- **Choice**: Pre-authorize at trip start, capture at trip end
- **Reason**: Prevents unpaid trips, gives rider upfront commitment
- **Trade-off**: Temporary hold on rider's account; some payment methods don't support pre-authorization

---

## 6. Real-World Implementations

### Uber's Actual Stack

- **H3 (Hexagonal Hierarchical Geospatial Indexing System)**: Uber open-sourced H3 in 2018. It tessellates the globe into hexagonal cells across 16 resolutions (resolution 0 averages a 1,281 km edge, down to resolution 15 at ~0.58 m). DISCO uses H3 resolution 8-9 (~0.1-0.7 km²) for nearby-driver lookups and resolution 7 (~5 km²) for surge-pricing zones. The center of a hexagon has one distance to all 6 neighbors, where a square has two (edge and corner), so a ring of hexagons is close to a circle.
- **DISCO (Dispatch Optimization)**: Uber's matching service. Combines a fast geospatial candidate lookup (H3 ring search, < 10ms) with a scoring pass that factors in driver rating, vehicle type, and ETA — and, for batched dispatch in dense cities, a small assignment-problem solver (similar in spirit to the Hungarian algorithm) that matches several drivers to several riders simultaneously rather than greedily one-at-a-time.
- **Schemaless / Docstore**: Uber's original "Schemaless" datastore (2014) was a key-value abstraction sharded across MySQL instances, append-only with JSON blobs — it powered trip storage for years. Uber later built **Docstore**, a custom distributed database on top of MySQL and RocksDB, to replace Schemaless with stronger consistency guarantees and lower operational overhead.
- **Ringpop**: Uber's open-source library for building scalable, fault-tolerant services using consistent hashing plus a SWIM gossip protocol for membership — used to shard stateful pieces of DISCO across a cluster without a central coordinator.
- **TChannel -> gRPC**: Uber originally built TChannel, a custom RPC protocol with built-in multiplexing and tracing. Most services have since migrated to gRPC for ecosystem compatibility, while keeping the same tracing philosophy: every RPC carries trace context into Jaeger, which Uber also created and open-sourced.
- **Kafka**: Backbone for location-update ingestion, trip-event streaming, and feeding the data warehouse and fraud-detection pipelines — one of the largest Kafka deployments in the industry (trillions of messages/day across all use cases).
- **M3**: Uber's open-source metrics platform, purpose-built for the extremely high cardinality of per-city, per-driver, per-H3-cell metrics that a naive Prometheus deployment would choke on.
- **Gulfstream**: Uber's payments platform (since 2016), a set of microservices on Kafka with a double-entry ledger. It hides dozens of country-specific payment processors, currencies, and regulatory regimes behind a single "charge the rider, pay the driver" API.

### Comparable Systems for Cross-Reference

- **Lyft**: Solves the same core dispatch problem at smaller scale, but leans on AWS managed services (DynamoDB, Kinesis) rather than mostly self-built infrastructure, and uses Envoy-based service mesh (Lyft created Envoy) for inter-service communication — the same Envoy that became the data plane for Istio.
- **DoorDash**: A structurally similar dispatch problem (match a Dasher to a delivery), with an added two-sided matching constraint (restaurant prep time) that rider-matching doesn't have. DoorDash's dispatch system uses a similar real-time geospatial index plus an ML ETA model.
- **Grab (Southeast Asia)**: Faces extremely dense, GPS-unreliable urban environments (Jakarta, Manila), so Grab invests heavily in map-matching — snapping noisy GPS traces onto road segments — a problem Uber also solves but with lower relative GPS noise in its core US/EU markets.

---

## 7. Technologies & Tools

| Component | Technology | Why |
|---|---|---|
| Geospatial indexing | H3 (Uber open-source) | Hexagonal grid: one distance to all 6 neighbors, multi-resolution |
| Driver location stream | WebSocket + Kafka | Persistent low-latency client connection feeding a durable, replayable ingestion pipeline |
| Hot driver index | Redis Cluster (GEO commands) | Sub-millisecond `GEOSEARCH` queries for "nearest N drivers" |
| Matching/dispatch | DISCO (custom service) | Combines geospatial candidate search with a scoring/assignment solver |
| Trip storage | Schemaless / Docstore (MySQL-based) | High write throughput, horizontal sharding, append-only history |
| User profiles | PostgreSQL / MySQL | Relational queries and ACID guarantees for account data |
| Surge computation | Kafka Streams | Real-time supply/demand aggregation per H3 cell, refreshed every 60s |
| Service mesh / RPC | TChannel -> gRPC, Ringpop | RPC with built-in tracing; consistent-hash membership for stateful sharding |
| Payments | Gulfstream + per-country processors | Single internal API abstracting dozens of payment rails and currencies |
| Tracing & metrics | Jaeger, M3 | Distributed tracing across hundreds of microservices; high-cardinality metrics at city/H3-cell granularity |

---

## 8. Operational Playbook

### Multi-Region and Global Deployment

#### Per-City Domain Boundary
- Uber's elegant insight: each city is largely a self-contained system.
- A trip in San Francisco doesn't need to know about a trip in Singapore.
- Each city has its own DISCO instance, surge calculator, driver pool — all sharded by `city_id`.
- This sharding made geographic expansion linear in cost rather than O(N²) coordination overhead.

#### Active-Active Regional Architecture
- 3-4 super-regions (Americas, EMEA, APAC, India).
- Each region hosts the cities geographically near it.
- Failover plan: if one region's DC fails, traffic re-routes to the nearest region (with latency penalty: ~100ms vs <20ms in-region).
- Driver/rider sessions migrate to backup region; in-flight trips continue (driver app re-binds to backup gateway).

#### Cross-Region Replication
- Trip events: replicated via global Kafka (~1-5 sec lag) for analytics + fraud.
- User profile updates: async replication via Schemaless cross-DC.
- Payments: routed to specific payment processors per country; transaction records replicated to global ledger.

#### Data Residency
- **EU GDPR**: Trip data of EU users stored in EU.
- **India**: the RBI's 2018 payment-data rule requires payment-system data to be stored only in India, so payment records for Indian trips stay in-country.
- **Brazil**: LGPD does not require local storage, but a transfer of personal data out of Brazil needs a legal basis such as the ANPD's standard contractual clauses.

#### Conflict Resolution
- Trip state machine is single-writer (only the driver's home region writes to a trip).
- User profiles: last-writer-wins with vector clock detection.
- Pricing surge: computed independently per region; no conflicts.

### Deployment and Alerting

#### Critical Alerts
| Metric | Threshold | Why |
|--------|-----------|-----|
| Match success rate | < 95% (per city) | Riders failing to find drivers; revenue + UX hit |
| Match latency p99 | > 1s | DISCO bottleneck or driver index stale |
| Location update lag (Kafka) | > 10s | Driver locations stale; bad matches |
| Trip creation error rate | > 0.5% | Schemaless or payment service issue |
| Surge calculation lag | > 2 min | Stale pricing; demand spikes uncaptured |
| Cross-region replication lag | > 30s | Fraud detection blind spots |
| Payment authorization failure | > 1% | Provider issue or fraud spike |
| ETA accuracy MAPE | > 15% | ML model drift; affects trust |

#### Deployment Strategy
- **City-by-city canary**: Deploy new matching algorithm in one mid-tier city (e.g., Pittsburgh) for 1 week before global rollout.
- **Up** (Uber's deployment platform, successor to uDeploy): zone-by-zone rollouts with automatic rollback on SLO violation.
- **Feature flags via Flipr**: enable per-city, per-user-bucket; emergency kill switches for new features.
- **Shadow mode**: New matching algorithm runs alongside production, results compared offline before traffic shift.

#### On-Call Runbook: Match Success Rate Drop in a City
1. Check supply/demand dashboard for that city: is there a real-world event (concert, weather)?
2. Check DISCO instance health: any pods crashing, OOM?
3. Check driver count online: did drivers go offline en masse (app crash from bad deploy)?
4. If algorithmic: roll back recent matching changes.
5. If supply issue: enable "incentive" notifications to nearby drivers.

#### On-Call Runbook: Location Update Lag Spike
1. Check Kafka cluster: broker down? Disk full? Consumer lag growing?
2. Check H3 indexer service: GC pause? CPU saturation?
3. If single broker: rebalance partitions to healthy brokers.
4. If global: scale out indexer fleet; auto-scaler may need manual nudge.

### Evolution and Future Improvements

#### At 10x Scale (15M Drivers Online at Peak, 250M Rides/Day)
- The first limits are the WebSocket fan-in (15M driver connections, ~300 connection servers at 50K each) and the Redis geo index, which must take ~5M position writes/sec and needs smaller geographic partitions. Kafka takes ~5M updates/sec with ten times the brokers and partitions: the trillions of messages a day in §6 are already more than 11M/sec.
- DISCO would need to be split: a fast-path "nearby driver lookup" (sub-10ms) + slow-path "optimal assignment" (50ms with ML scoring).
- Trip state that must be consistent across regions moves to a globally consistent SQL store. Uber already did this for its fulfillment platform, which runs on Google Cloud Spanner.
- Surge calculation moves from per-minute to per-second granularity using stream processing (Flink with incremental aggregates).

#### Technical Debt
- **Schemaless**: clever in 2014, but its append-only, eventually consistent model constrained product features (e.g., showing real-time trip status across devices). That is why Uber built Docstore on top of it and moved fulfillment state to Spanner.
- **Tchannel RPC** (Uber's RPC framework): being phased out in favor of gRPC, but long migration.
- **Per-city sharding** breaks down for cross-city trips (long-distance rides, intercity routes). Hacks accumulate.
- **Maps stack**: Uber built much of its own mapping (Movement, traffic predictions) to avoid Google Maps fees; maintaining this is expensive.

#### Future Capabilities
- **Multimodal trips**: Single booking combining ride + bike + transit. Requires unified routing across providers.
- **Autonomous vehicles**: Robotaxi integration changes the supply model (no "driver going offline"; vehicles always available subject to range).
- **Aerial mobility (Uber Elevate, sold to Joby)**: 3D routing, vertiport scheduling.
- **Predictive pre-positioning**: ML predicts where demand will surge; nudges drivers toward those zones before requests arrive.
- **Driver-choice matching**: Real-time bidding marketplace between rider and driver (drivers see fare + ETA + rating, choose to accept or pass).

---

## 9. Common Pitfalls & War Stories

### Pitfall Summary

| Pitfall | Impact | Fix |
|---|---|---|
| 375K-500K location updates/sec hitting a single Redis node | Write hotspot, dropped location updates | Geo-partitioned Redis Cluster, partition by region/H3 cell |
| Naive "find nearest driver" via SQL `ORDER BY distance` | Full table scan, multi-second latency | Pre-built geospatial index (H3 + Redis GEO), `GEOSEARCH` < 1ms |
| Two riders assigned the same driver | Driver shows up to wrong rider, trip cancellation | Atomic claim via Redis SET NX or Schemaless compare-and-swap |
| Surge price recomputed synchronously per request | Stale or inconsistent multiplier shown to riders | Kafka Streams continuous aggregation per H3 cell, 1-minute refresh, cached |
| Trip state updated without coordination | Inconsistent trip state across driver/rider apps | Cassandra LWT / Schemaless CAS, optimistic locking |
| Payment captured before trip confirmed complete | Revenue loss on cancelled trips, rider disputes | Pre-authorization at trip start, capture at trip end, retry with backoff |
| No pre-provisioned capacity for known peak events | Cascading overload on New Year's Eve / major events | Horizontal auto-scaling + pre-provisioned capacity playbooks |

### War Story 1: Driver Location Service Outage

**What happened**: The location-ingestion service — consuming roughly 500K location pings/sec via Kafka at peak — failed in a region during a high-demand window.

**Impact**:
- DISCO's Redis GEO + H3 index went stale within seconds of the outage.
- The sweeper of §4 paused, because the updates of all drivers stopped at once. Without that pause it would have emptied the index after 30 seconds.
- Matching fell back to **last-known location with a staleness flag**: drivers whose last update was more than 30 seconds old were deprioritized but still matchable.
- Riders saw less accurate ETAs — the app showed each driver's last-known position, not their current one — and a handful of "dispatched" drivers turned out to be farther away than estimated.
- Driver apps buffered location updates locally (max 5 minutes of buffer) and replayed them once the ingestion service recovered.

<!-- clip one-outage-makes-every-driver-look-offline -->

**Fix**: Stateless ingestion pods restarted within 30-60 seconds. The index was fresh again after one or two rounds of pings (4-8 seconds), because each driver sends a new position every 4 seconds. The 2-3 minutes of replay filled only the trip history (GPS traces), old positions bring nothing to the index.

**Lesson**: A geospatial "nearest driver" index is a derived cache, not a source of truth. Every consumer — matching, ETA display, surge calculation — needs an explicit staleness threshold and a documented degraded-mode behavior, or an index outage silently becomes a correctness bug (the wrong driver shown as "closest").

### War Story 2: Schemaless / MySQL Shard Failure (Trip Data)
**Scenario**: One trip-storage shard (a MySQL primary with replicas) loses its primary. The shard runs semi-synchronous replication, so at least 1 replica acks each commit.

**Behavior**:
- A failover orchestrator (for example the open-source Orchestrator) promotes a replica within 30–60s.
- In-flight writes are retried by the application layer (idempotent via trip UUID).
- New trip creations in the affected shard pause for ~1 min.
- Reads continue from replicas during the gap (read-only mode).

**TTR**: 60–90 seconds for write recovery; no data loss while a replica acknowledges each commit. After `rpl_semi_sync_source_timeout` (10 s by default) without an answer the primary goes on alone, and a commit from then on can be lost.

### War Story 3: Surge Pricing Calculation Service Down
**Scenario**: The surge service (recomputes supply/demand ratio per H3 cell every minute) fails.

**Behavior**:
- Fallback: **freeze last computed surge multipliers** for up to 10 minutes.
- After 10 min stale: revert to no-surge baseline (1.0×) in all cells.
- Revenue impact during outage: potentially significant during peak demand events (e.g., concert end, storm).
- Riders see flat pricing; drivers may receive fewer high-paying trips.

**TTR**: 5–15 minutes for service restart + recomputation backfill.

### War Story 4: Geohash Boundary Edge Case (Pre-H3 Pitfall)
**Scenario**: A driver is 1 meter on the "wrong side" of a geohash boundary. The naive geohash lookup misses them, even though they're the closest driver.

**Original problem**:
- Geohash cells are rectangular and non-uniform near the poles.
- Boundary search required querying 9 cells (target + 8 neighbors). The 9 cells cover a square, not a circle: corner cells reach ~1.4x farther than edge cells, so results need a distance post-filter, and a radius larger than one cell still misses drivers.

**Fix: search the neighbors too, here with H3**:
- H3 uses hexagons; each hex has 6 neighbors at one center distance, where a square cell has two distances (edge and corner).
- "Overlapping rings" search: query the target hex + ring-1 (6 neighbors) + ring-2 (12 more) = 19 hexes. At resolution 9 that is 19 x 0.105 km² ~= 2 km², a circle of roughly **0.8 km radius** — widen the search by adding rings, or by dropping to a coarser resolution (19 hexes at resolution 7 covers ~98 km², about a 5.6 km radius).
- The ring search removes the boundary miss, on a geohash grid too. The hexagon only makes the searched area rounder. The area of a hex is not uniform: at resolution 9 the average is ~0.105 km², and the largest cell is about twice the smallest.

### War Story 5: Cross-Region Kafka Replication Lag
**Scenario**: Global Kafka mirror lag spikes; trip events in one region don't appear in the data warehouse / fraud detection pipeline in another region.

**Behavior**:
- Real-time fraud detection sees only local events; cross-region fraud patterns (e.g., a driver creating fake trips from multiple cities) detected with delay.
- Analytics dashboards show stale data; revenue numbers lag.
- Operational impact: low (trips still complete); analytical impact: medium.

**TTR**: Depends on lag root cause (network, broker capacity). Typically 5–30 min.

### War Story 6: Driver Double-Booking Race Condition
**Scenario**: Two rider requests come in simultaneously; both DISCO instances independently select the same driver.

**Prevention**:
- Each driver has a row in the driver-state store (MySQL) with a `current_trip_id` and version column.
- Assignment uses a compare-and-swap (CAS): `UPDATE drivers SET current_trip_id=X WHERE driver_id=Y AND current_trip_id IS NULL`.
- Loser of the race retries with a different driver candidate.

**TTR**: <500ms re-match latency; user sees no impact.

---

## 10. Capacity Planning

### Location Updates Ingestion
- **~9M drivers and couriers on the platform, ~1.5M rides-side drivers online at peak**, each pinging every 4 seconds.
- **Updates/sec**: 1.5M ÷ 4 = **375K driver updates/sec at peak**, plus ~500K in-trip riders ÷ 4 = 125K, for **~500K updates/sec at peak** (morning/evening commute spikes) against ~375K/sec on an average-hour basis.
- Update payload: ~200 bytes (lat, lng, heading, speed, accuracy, timestamp, driver_id, signed token).
- **Bandwidth**: 500K × 200 = **100 MB/sec ingestion** at peak.
- Kafka cluster: 500K events/sec / 50K/sec/broker = **~10 brokers** + replication factor 3 + headroom = **~30 brokers**.

### Trip Storage (Schemaless / MySQL)
- **25M rides/day** × ~5KB/trip (route polyline, timestamps, pricing, ratings) = **125 GB/day** raw.
- With RF=3 across multiple DCs: **375 GB/day**.
- Annual: **~135 TB/year** replicated; 7-year regulatory retention: **~1 PB**.
- Sharded by trip_id hash across ~100 MySQL shards.

### Matching Service (DISCO) Throughput
- 25M rides/day = **~290 requests/sec average**, ~1K/sec peak.
- Each match request queries ~10 H3 hexes for nearby drivers, each returning up to 50 candidates → ~500 driver records read per request.
- p99 target: <500ms to pick a driver and send the offer. The answer of the driver (up to 10 s for each offer) comes on top.
- Fleet: ~50 DISCO instances per region for HA.

### Surge Pricing Computation
- A city of 1,600 km² has ~310 H3 cells at resolution 7 (5.16 km² each) × 600 cities = ~190,000 cells globally.
- Recomputed every 60s = **~3,100 cell computations/sec**.
- Each computation: simple ratio (pending requests / available drivers) → trivial compute.
- One server can do this; run a few for availability.

### Cost Envelope
- Compute (DISCO, surge, location ingestion, gateway, payments, ...): ~3,000 cores at $5K/core/year = **~$15M/year**.
- Schemaless/MySQL: ~500 nodes at $30K/year = **~$15M/year**.
- Kafka: 30 brokers + supporting = **~$1.5M/year**.
- Storage (Schemaless + S3 cold + analytics warehouse): **~$10M/year**.
- Egress to client apps: 25M rides × 50KB UI assets per session = ~1.25 TB/day = trivial cost via CDN.
- **Total core infra**: ~$45M/year (excludes maps APIs, payments processor fees, Twilio for SMS, etc.).

---

## 11. Interview Discussion Points

### How to Structure a 45-Minute Answer
1. **Clarify requirements** (5 min): ride request, matching, real-time tracking, payment, surge pricing.
2. **Scale estimation** (5 min): 25M rides/day, ~9M drivers and couriers (~1.5M rides-side online at peak), ~375K location updates/sec average.
3. **High-level architecture** (5 min): client apps -> API gateway -> location ingestion (Kafka) -> DISCO matching -> trip service -> payment service.
4. **Location tracking deep dive** (10 min): WebSocket ingestion, H3 geospatial index, Redis `GEOSEARCH` — usually the most discussed component.
5. **Matching algorithm** (5 min): H3 ring search for candidates, atomic driver claim (SET NX / CAS), fallback ring expansion.
6. **Surge pricing** (5 min): supply/demand ratio per H3 cell, computed continuously via Kafka Streams.
7. **Trip state machine** (5 min): explicit states and transitions, Cassandra LWT or Schemaless CAS for consistency.
8. **Database design** (5 min): Redis (hot location index), Schemaless/Docstore (trips), PostgreSQL (profiles).

**Q: What's the single hardest scaling problem in this system, and why?**
A: Ingesting and indexing roughly 375K driver location updates per second (~500K/sec at peak) while keeping "find the nearest available driver" under a few milliseconds. Every other component — matching, surge, ETA — depends on this index being both fast and fresh, so it's the load-bearing piece of the whole design.

**Q: How do you prevent two riders from being matched to the same driver?**
A: Make the claim a single atomic operation, so "check then assign" can never interleave. That is either a Redis `SET NX` on a `driver:{id}:claim` key that exists only while a request holds the driver, or a compare-and-swap update in the trip-storage layer (`UPDATE drivers SET current_trip_id = X WHERE driver_id = Y AND current_trip_id IS NULL`). Whichever request wins the CAS gets the driver; the loser immediately retries with the next-best candidate from its ranked list. The key insight is that "check then assign" is a race condition — the check and the assignment must be a single atomic operation.

**Q: Why not just use a SQL database with a geospatial extension (e.g., PostGIS) for "find nearest drivers"?**
A: PostGIS answers the query correctly, but the write rate, not the read, is what breaks it. At 1.5M actively-moving drivers with sub-second freshness requirements a relational database becomes a write bottleneck, because every location ping is an UPDATE plus an index-maintenance operation. An in-memory geospatial index (Redis GEO or an H3-keyed hash map) absorbs that write rate and answers nearest-neighbor queries in under a millisecond, with the relational/wide-column store reserved for durable trip and account records that don't change every few seconds.

**Q: Why hexagons (H3) instead of geohash for spatial indexing?**
A: A hexagon has one distance to all six neighbors, while a square grid cell has two, a short one across the edges and a longer one across the corners. So a "ring" search (target cell + ring-1 + ring-2, etc.) covers a roughly circular area. The hexagon does not fix the boundary miss: on both grids a lookup of one cell misses a driver one meter across the edge, and on both a search of the neighbors finds that driver. Cell size varies on both grids too: geohash cells get narrower toward the poles, and the largest H3 cell is about twice the smallest at the same resolution. The trade-off is that hexagons can't perfectly tile a sphere (12 pentagons are unavoidable), but those sit over oceans in Uber's deployment and are a non-issue in practice.

**Q: How do you decide which parts of the system need strong consistency vs. eventual consistency?**
A: Anchor the decision to "what happens if this is wrong for a few seconds." A stale location index means a slightly suboptimal match — annoying but recoverable, so it's eventually consistent. A trip assigned to two drivers, or a payment captured twice, is a correctness and trust failure — so trip-state transitions and payment captures use Cassandra LWT (or Schemaless CAS), accepting the ~10ms Paxos-based latency cost for that guarantee.

**Q: Walk through the trip state machine — what states exist and what guards transitions?**
A: The states are `REQUESTED -> DRIVER_ASSIGNED -> DRIVER_ARRIVING -> DRIVER_ARRIVED -> TRIP_STARTED -> TRIP_ENDED -> PAID -> COMPLETED` (with `CANCELLED` reachable from the early states). Each transition is guarded by a conditional write (LWT/CAS) keyed on the current state, so a stale or duplicate transition request — e.g., two "trip started" events from a flaky driver app — is rejected rather than double-applied. The state machine is the single source of truth that the rider app, driver app, and payment service all converge on.

**Q: How does surge pricing actually get computed, and how often does it update?**
A: A streaming job recomputes the supply/demand ratio per H3 cell roughly every 60 seconds and writes the multiplier to a cache. Concretely, a Kafka Streams job continuously aggregates active-driver-count and pending-request-count per resolution-7 cell (5.16 km² hexagons), and the pricing service reads the cached multiplier on each fare quote. It's a streaming aggregation, not a per-request computation — recomputing from scratch for every ride request would be both slow and prone to showing different riders different prices for the same cell within the same second.

**Q: How do you handle a driver going offline mid-trip?**
A: A heartbeat timeout — no location update for ~30-60 seconds — flags the trip and starts a graduated response. The system notifies the rider ("we're checking on your driver's connection") and, if the gap persists past a threshold, offers reassignment or support escalation. The driver's app buffers GPS locally and replays on reconnect, so a brief tunnel/dead-zone doesn't trigger a false alarm — the threshold is tuned to distinguish "momentary GPS gap" from "driver actually offline."

**Q: How do you calculate ETA accurately?**
A: Combine a routing engine with an ML correction trained on historical trip telemetry. The routing engine gives a shortest/fastest path on the road graph; actual driver GPS traces give ground-truth travel times per road segment under different times of day, weather, and traffic conditions, which a static routing graph alone can't capture. The ML correction is what gets ETA error down from the 20%+ range of pure routing to Uber's targeted <15% MAPE.

**Q: How do you handle payments across countries with different payment methods and regulations?**
A: Put a payments-abstraction service (Gulfstream, in Uber's case) between the trip/pricing logic and the actual payment rails. The trip service then always calls one internal API — "authorize", "capture", "refund" — regardless of whether the underlying rail is a credit card processor in the US, a mobile wallet in Kenya, or cash settlement in markets where card penetration is low. Country-specific compliance (KYC, tax withholding, currency conversion) lives inside the abstraction layer, not scattered across trip logic.

**Q: How does surge pricing defend against manipulation — e.g., drivers colluding to go offline to trigger surge?**
A: Anomaly-detect on driver online/offline transition patterns per H3 cell and cap how fast the multiplier can rise. A coordinated mass "go offline" event in a small area produces a statistically unusual signature — many drivers, same cell, same few-minute window — that can be flagged and dampened before it reaches riders. This is a defense-in-depth problem more than a pure algorithm problem — Uber also relies on driver-account-level fraud signals built up over time.

**Q: At 10x scale (250M rides/day), what's the first thing that breaks?**
A: The WebSocket fan-in and the geo index break first. 15M drivers online at peak need about 300 connection servers at 50K connections each, and ~5M position writes/sec need far more, smaller geographic partitions of the Redis index. Kafka is not the limit: it needs ten times the brokers and partitions for ~5M updates/sec, and Uber's own clusters already carry trillions of messages a day, more than 11M/sec. The matching service (DISCO) would also need to split into a sub-10ms "candidate lookup" fast path and a separate, slightly slower "optimal assignment" path that can apply heavier ML scoring without blocking the fast path's latency budget.

---

### Numbers to Remember
- 25M rides/day, ~9M drivers and couriers, ~1.5M rides-side drivers online at peak.
- Location update every 4 seconds -> ~375K updates/sec average, ~500K/sec at peak.
- Offer sent in < 500ms (DISCO p99 target); accepted ride in ~30 seconds (up to three offers of 10 s).
- H3 resolution 8-9 (0.74 / 0.105 km²) for driver lookup; resolution 7 (5.16 km²) for surge zones.
- Redis `GEOSEARCH` typical latency: < 1ms.
- Cassandra LWT / Schemaless CAS adds ~10ms latency to trip-state transitions (Paxos-based).
- Trip storage: ~125 GB/day raw, ~375 GB/day with RF=3, ~1 PB over 7-year regulatory retention.
- Total core infrastructure cost: ~$45M/year (excludes maps APIs, payment processor fees, SMS).

---

## Cross-References

- **Geohash, S2 and H3 cells, neighbor search and hot cells** -> [`../geospatial_indexing/geospatial_indexing.md`](../geospatial_indexing/geospatial_indexing.md)
- **Consistent hashing theory** -> [`../consistent_hashing/consistent_hashing.md`](../consistent_hashing/consistent_hashing.md)
- **Wide-column trip storage (Cassandra/Schemaless-style sharding)** -> [`../../database/wide_column_databases/wide_column_databases.md`](../../database/wide_column_databases/wide_column_databases.md)
- **Redis internals for the hot driver-location index** -> [`../../database/key_value_stores/key_value_stores.md`](../../database/key_value_stores/key_value_stores.md)
- **Sharding and resharding strategy (per-city domain boundaries)** -> [`../../database/sharding_and_partitioning/sharding_and_partitioning.md`](../../database/sharding_and_partitioning/sharding_and_partitioning.md)
- **Kafka internals for the location-ingestion and event pipeline** -> [`../../backend/kafka_deep_dive/kafka_deep_dive.md`](../../backend/kafka_deep_dive/kafka_deep_dive.md)
- **Caching strategy for the hot geospatial index** -> [`../../backend/caching_strategies_deep_dive/caching_strategies_deep_dive.md`](../../backend/caching_strategies_deep_dive/caching_strategies_deep_dive.md)
- **LWT / Paxos-based consistency for trip-state transitions** -> [`../../database/consistency_models_and_consensus/consistency_models_and_consensus.md`](../../database/consistency_models_and_consensus/consistency_models_and_consensus.md)
- **Microservices decomposition (per-city services, DISCO, payments)** -> [`../microservices/microservices.md`](../microservices/microservices.md)
- **Multi-region failover patterns** -> [`../../backend/fault_tolerance_patterns/fault_tolerance_patterns.md`](../../backend/fault_tolerance_patterns/fault_tolerance_patterns.md)
- **Courier dispatch reused for dark-store deliveries** -> [`./design_local_delivery_service.md`](./design_local_delivery_service.md)
- **A contrasting use of geo cells: discovery instead of dispatch** -> [`./design_tinder.md`](./design_tinder.md)

