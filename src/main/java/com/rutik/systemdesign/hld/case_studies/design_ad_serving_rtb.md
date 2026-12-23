# System Design: Ad Serving with Real-Time Bidding
## Intuition

> **Design intuition**: Each time a page loads, an auction runs while the user waits. The exchange asks many bidders for a price, takes the answers that arrive in about 100 ms, and picks a winner. The auction is the simple part. The hard part is money: thousands of machines spend from one budget, and they learn what they spent seconds or minutes later.

**Key insight**: A bid is a promise to pay, and the bill comes later or never. A design that checks "is there budget left?" against a spend total is always wrong by the spend that is still in flight. The fix is to reserve money at bid time, release it when the bid is known to be lost, and book it when the impression is billed. The same pattern of hold, release, and confirm also solves frequency caps.

**Boundary.** This study covers the path from an ad request to a correct bill: fan-out to bidders, the auction, pacing, budget, frequency caps, and the booking of impressions and clicks. It covers both sides of the protocol, the exchange and one bidder that we own. These topics have other owners:

| Topic | Owner |
|---|---|
| Counting events at a million per second: windows, watermarks, rollups, HyperLogLog | [Ad Click Event Aggregation](design_ad_click_aggregation.md) |
| CTR model training, calibration, feature serving | [Ads Click Prediction](../../ml/case_studies/design_ads_click_prediction.md) |
| Why the slowest of many calls decides the wait | [Tail Latency and Fan-Out](../../backend/tail_latency_and_fan_out/tail_latency_and_fan_out.md) |
| Fan-out that copies one event to many readers | [Fan-Out and Feeds](../fan_out_and_feeds/fan_out_and_feeds.md) |
| Auctions with a long bidding period and people as bidders | [Online Auction](design_online_auction.md) |
| Cards, invoices, ledgers in general | [Payment System](design_payment_system.md) |

Protocol facts are from the [OpenRTB 2.6 specification](https://github.com/InteractiveAdvertisingBureau/openrtb2.x/blob/main/2.6.md) and its [implementation guide](https://github.com/InteractiveAdvertisingBureau/openrtb2.x/blob/main/implementation.md), release 2.6-202611. Traffic, prices, and incidents without a link are illustrative.

---

## 1. Requirements Clarification

### Functional Requirements

- **Serve**: a publisher page or app sends an ad request and gets one ad, or no ad, before its deadline.
- **Fan out**: the exchange sends an OpenRTB bid request to the bidders that may want this impression.
- **Auction**: apply floors and blocks, choose the winner, and calculate the clearing price.
- **Bid**: our bidder selects a campaign and a price for each request that it receives.
- **Budget and pacing**: each campaign has a daily budget, spent along a curve and not in the first hours.
- **Frequency cap**: a user sees a campaign at most N times in a window.
- **Count and bill**: each billable impression or click is booked once, at the correct price, and can be explained later.

### Non-Functional Requirements

- **Deadline**: 200 ms from ad request to response at p99, of which bidders get 120 ms including the network.
- **Isolation**: one slow bidder never delays an auction.
- **Budget bound**: spend is at most the released budget plus bills that arrive after their hold was released (§4.5). The advertiser never pays more than the budget.
- **Billing**: no double charge, no lost billable event, and a daily reconciliation with each partner.
- **Availability**: if budget or cap data is unavailable, serve other campaigns. Do not stop the page.

### Out of Scope

- Creative review, audience building, and the advertiser's console.
- Attribution of purchases to ads.
- Fraud models. This design records their decision (§4.8).

### Clarifying Questions Worth Asking the Interviewer

- **"Are we the exchange, the bidder, or an ad network with both?"** Each one has a different hard part. Here we build both.
- **"What is the billable event?"** Render, viewable, or click. The answer sets how long money stays in flight.
- **"Is a small overspend acceptable, and who pays for it?"** Zero is possible only if you underspend. This is the central trade.
- **"First price or second price?"** It changes the clearing price, the bidder's strategy, and nothing in the infrastructure.
- **"Which user identifier do we get?"** Without one, a frequency cap cannot be enforced.

---

## 2. Scale Estimation

### Requests

| Quantity | Average | Peak |
|---|---|---|
| Ad requests | 100,000/s | 200,000/s |
| Bidders connected | 60 | 60 |
| Bidders asked per request, after selection | 15 | 15 |
| Bid requests sent | 1.5M/s | 3M/s |
| Bids received, 20% of requests | 300,000/s | 600,000/s |
| Auctions with a winner, 80% | 80,000/s | 160,000/s |
| Billable impressions, 85% of wins | 68,000/s | 136,000/s |
| Clicks, 0.3% of impressions | 204/s | 408/s |

Fan-out multiplies the load by 15. Everything else in the exchange is smaller than this one line.

### Bandwidth

- Bid requests at 1.2 KB compressed: 3M x 1.2 KB = 3.6 GB/s, about 29 Gbps outbound at peak.
- Bids with markup at 1 KB: 600,000 x 1 KB = 0.6 GB/s inbound.
- If the exchange sent each request to all 60 bidders, the outbound figure would be 115 Gbps. Selection (§4.2) pays for itself.

### Money

- 68,000/s x 86,400 = 5.9 billion impressions per day. At an average price of $2 per thousand, that is $11.8M per day.
- A counting error of 1% is $118,000 per day. This is why §4.8 exists.
- One large campaign spends $100,000 per day, or $1.16 per second on average.

### Money in Flight

For that campaign, a bill arrives up to 10 minutes after the win. The value of wins that are not billed yet is at most $1.16 / 0.85 x 600 s = $819, or 0.8% of the daily budget. A system that ignores money in flight can overspend by about this amount when the budget ends. A campaign that spends its budget in one evening hour has 24 times more in flight.

### Latency Budget

| Step | Time |
|---|---|
| Edge to exchange, parse, user lookup | 20 ms |
| Select bidders | 2 ms |
| Bidders, including both network directions | 120 ms |
| Auction, price macros, response | 5 ms |
| Back to the page | 20 ms |
| Reserve | 33 ms |

Inside the bidder, 120 ms becomes far less: 20 ms network, 5 ms profile and caps, 8 ms candidates, 15 ms scoring, 2 ms hold and response. The rest is margin for garbage collection and network variance.

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef exch    fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef bid     fill:#d19a66,stroke:#e67e22,color:#1a1a1a
    classDef store   fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef ext     fill:#c678dd,stroke:#9b59b6,color:#fff

    page(["Page or app"])
    subgraph X["Exchange"]
        ads("Ad server")
        sel("Bidder<br/>selection")
        auc("Auction")
        ntf("Notice<br/>sender")
    end
    subgraph B["Our bidder"]
        srv("Bid servers<br/>local leases")
        cap@{ icon: "logos:redis", form: "square", label: "Profiles and<br/>frequency caps", pos: "b", h: 44 }
        led@{ icon: "logos:postgresql", form: "square", label: "Budget ledger", pos: "b", h: 44 }
        pace("Pacing<br/>controller")
        settle("Billing<br/>consumer")
    end
    other("Other bidders")
    log@{ icon: "logos:kafka", form: "square", label: "Event log", pos: "b", h: 44 }
    agg("Click<br/>aggregation")

    page -->|"ad request"| ads
    ads --> sel
    sel -->|"bid request"| srv
    sel --> other
    srv -->|"bid"| auc
    other --> auc
    auc -->|"ad"| page
    page -->|"render, click"| ntf
    ntf -->|"billing notice"| log
    log --> settle
    log --> agg
    settle --> led
    led -->|"leases"| srv
    pace -->|"release curve,<br/>bid rate"| led
    srv <--> cap

    class page io
    class ads,sel,auc,ntf exch
    class srv,pace,settle bid
    class other,agg ext
```

### One Impression

```mermaid
sequenceDiagram
    participant P as Page
    participant X as Exchange
    participant B as Our bidder
    participant L as Ledger

    P->>X: ad request
    X->>B: bid request, tmax 120
    B->>B: select campaign, hold money and cap slot
    B-->>X: bid with nurl, burl, lurl
    X->>X: auction at the deadline
    X-->>P: winning ad
    X->>B: win notice (nurl)
    P->>X: ad rendered
    X->>B: billing notice (burl) with the price
    B->>L: book by hold id
    P->>X: click
    X->>B: click event, same hold id
```

### The Three Notices

| Field | Sent when | What our bidder does |
|---|---|---|
| `nurl` | The bid won the auction | Keep the hold until the bill arrives. Never count spend here |
| `burl` | The impression is billable under the exchange's policy | Book the price |
| `lurl` | The bid lost. Exchanges are not required to support it | Release the hold at once |

The specification says that a win notice does not imply delivery or billability. The implementation guide is stronger: win notices "should never be used to count impressions".

### Data Model

```sql
CREATE TABLE campaign_budget (
    campaign_id bigint, day date,
    budget      bigint NOT NULL,             -- nano-dollars
    covered     bigint NOT NULL DEFAULT 0,   -- billed inside a lease
    uncovered   bigint NOT NULL DEFAULT 0,   -- billed after the hold was released
    PRIMARY KEY (campaign_id, day)
);
CREATE TABLE lease (
    id bigint PRIMARY KEY, campaign_id bigint, day date, server text,
    left_nanos bigint NOT NULL, closes_at timestamptz NOT NULL
);
CREATE TABLE event (
    hold_id text, kind text, campaign_id bigint, day date, nanos bigint, at timestamptz,
    PRIMARY KEY (hold_id, kind)              -- the database refuses a second booking
);
```

**Units.** Bids are prices per thousand impressions (CPM). OpenRTB sends them as floats and recommends integer math. A CPM in micro-dollars has the same number as the price of *one* impression in nano-dollars, so one integer serves the auction and the ledger. A 64-bit integer holds 9.2 billion dollars in this unit.

---

## 4. Component Deep Dives

The Python blocks are one program. Run them in order with Python 3.10 or later. They need no packages.

### 4.1 Fan-Out Under a Hard Deadline (BROKEN to FIX)

```python
import asyncio
import random
import time

async def bidder(name: str, delay_ms: float, price: int | None):
    await asyncio.sleep(delay_ms / 1000)         # network and bidder time
    return name, price                           # price None is a no-bid (HTTP 204)

async def fan_out_broken(calls):
    return await asyncio.gather(*calls)          # BROKEN: as slow as the slowest bidder

async def fan_out(calls, budget_ms: float):
    """FIX: keep what arrived before the deadline and cancel the rest."""
    tasks = [asyncio.create_task(c) for c in calls]
    done, late = await asyncio.wait(tasks, timeout=budget_ms / 1000)
    for task in late:
        task.cancel()
    return [t.result() for t in done if not t.exception()], len(late)

def callouts():
    return [bidder("a", 10, 4_000_000), bidder("b", 20, None), bidder("c", 25, 5_200_000),
            bidder("d", 900, 9_000_000)]             # d is having a bad day

start = time.monotonic()
bids, late = asyncio.run(fan_out(callouts(), budget_ms=100))
assert time.monotonic() - start < 0.5
assert sorted(bids) == [("a", 4_000_000), ("b", None), ("c", 5_200_000)] and late == 1

start = time.monotonic()
asyncio.run(fan_out_broken(callouts()))
assert time.monotonic() - start >= 0.9           # the page waited for d
```

`tmax` is the time the exchange allows "including Internet latency". Send the bidder the time that *remains*, and keep a few milliseconds to run the auction. If the exchange spent 30 ms before the fan-out, `tmax` is smaller for this request.

Cancelling the wait protects this auction. Three more limits protect the next ones:

- **A limit on open requests per bidder.** At 200,000 requests per second, a bidder that is asked every time and hangs for 120 ms holds 24,000 open requests. When its limit is full, skip it at once. This is the bulkhead of [Resilience Patterns](../resilience_patterns/resilience_patterns.md).
- **Traffic by success rate.** Reduce the requests to a bidder whose answers arrive late, and raise them slowly when it recovers.
- **Warm connections.** The specification recommends persistent connections as a best practice. A new TLS connection inside a 120 ms budget is a lost bid.

There are no retries. A second attempt cannot finish in time, and it adds load to a bidder that is already slow.

A bidder that declines returns HTTP 204, which is the cheapest no-bid. A reason code (`nbr`) needs a body, so send it for a sample.

### 4.2 Choosing Whom to Ask

Sending 60 requests to get 3 bids is waste. The selector removes bidders in this order, cheapest check first:

1. **Not allowed**: blocked by the publisher, or missing consent for this user and region.
2. **Not interested**: the bidder registered filters for country, format, size, and device.
3. **Over quota**: the bidder agreed to a maximum request rate. Use a [token bucket](../rate_limiting/rate_limiting.md) per bidder and region.
4. **Unlikely to bid**: predicted from its recent bid rate for this publisher and size. Always send a small random share, or a bidder that was filtered once can never prove that it changed.

### 4.3 The Auction

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Bid:
    seat: str
    price: int                                   # micro-dollars per 1,000 impressions
    adomain: str = ""

def run_auction(bids: list[Bid], floor: int, first_price: bool, blocked=frozenset(),
                step: int = 10_000):
    """Returns (winner, clearing price, minimum price to win), or None if nothing qualifies."""
    valid = [b for b in bids if b.price >= floor and b.adomain not in blocked]
    if not valid:
        return None
    random.shuffle(valid)                        # equal prices: no seat has an advantage
    valid.sort(key=lambda b: b.price, reverse=True)
    win = valid[0]
    next_best = valid[1].price if len(valid) > 1 else floor
    clearing = win.price if first_price else min(win.price, next_best + step)
    return win, clearing, next_best

usd = 1_000_000
book = [Bid("x", 1_000_000), Bid("y", 900_000), Bid("z", 800_000)]
assert run_auction(book, int(0.85 * usd), first_price=True)[1:] == (1_000_000, 900_000)
assert run_auction(book, int(0.85 * usd), first_price=False)[1:] == (910_000, 900_000)
assert run_auction(book[2:], int(0.85 * usd), first_price=True) is None
```

The numbers in the first two assertions are the examples in section 4.4.1 of the specification, with its illustrative step of $0.01.

- `at` is 1 for first price and 2 for "Second Price Plus". The default is 2, so an exchange that runs first price must send the field.
- **`${AUCTION_MIN_TO_WIN}`** tells a bidder the lowest price that would have won. In a first-price auction the winner pays its own bid, so bidders use this value to learn how far they can lower the next bid. This is called bid shading.
- Bids below the floor and bids from blocked domains are removed *before* the second price is found. Otherwise an invalid bid sets a real price.
- Log the full input of each auction for a sample, and the winner and runner-up for all. Price disputes need it.

### 4.4 Overspend from a Late Spend Total (BROKEN)

The first version of most budget systems reads a spend counter and compares it with the budget.

```python
def stale_overspend(budget: int, price: int, wins_per_s: int, delay_s: int) -> int:
    """BROKEN: every server checks a spend total that is `delay_s` old."""
    spent, history = 0, [0]
    while history[max(0, len(history) - 1 - delay_s)] < budget:
        spent += wins_per_s * price
        history.append(spent)
    return spent - budget

dollar = 1_000_000_000                           # nano-dollars
assert stale_overspend(1_000 * dollar, price=5_000_000, wins_per_s=400, delay_s=60) == 120 * dollar
```

A campaign with $1,000 left wins 400 impressions per second at $5 CPM. Its spend total is 60 seconds old. It overspends by $120, which is 12%. The error is `spend rate x delay`, so it grows with the speed of the campaign. A faster pipeline makes the error smaller and never zero, because the render itself takes time.

An atomic counter does not help either. It makes the total correct when it is read, but the wins that are not billed yet are not in it.

<!-- clip hold-money-until-the-bill -->

### 4.5 Budget Leases and Holds (FIX)

Two levels keep the bid path local:

- A **lease** moves money from the campaign to one bid server. One ledger call covers seconds of bidding.
- A **hold** moves money from the lease to one bid. It is a subtraction in local memory.

```mermaid
stateDiagram-v2
    [*] --> Held: bid sent, full bid price reserved
    Held --> Released: loss notice, or no win notice after 2 s
    Held --> Booked: billing notice
    Held --> Closed: lease closes after the bill window
    Released --> Overspend: a bill arrives anyway
    Closed --> Overspend: a bill arrives anyway
    Booked --> [*]
```

```python
import itertools
import threading

@dataclass
class Lease:
    id: int
    left: int                                    # the ledger's view: free money and open holds
    closes: int                                  # the last second at which a bill is covered

@dataclass(frozen=True)
class Hold:                                      # travels in the signed billing URL
    id: str
    lease: int
    amount: int                                  # the bid, so the price can never be higher

class BudgetLedger:
    """One campaign. The lock stands in for one row lock in a database."""
    BID_WINDOW, BILL_WINDOW = 10, 600            # seconds

    def __init__(self, budget: int, released=None):
        self.released = released or (lambda now: budget)
        self.budget, self.now = budget, 0
        self.covered = self.uncovered = 0        # bills inside and outside a lease
        self.leases: dict[int, Lease] = {}
        self.billed: set[str] = set()
        self.ids, self.lock = itertools.count(1), threading.Lock()

    def _advance(self, now: int) -> None:
        self.now = max(self.now, now)
        for lease in [x for x in self.leases.values() if x.closes < self.now]:
            del self.leases[lease.id]            # unbilled money returns to the budget

    def lease(self, want: int, now: int) -> Lease | None:
        with self.lock:
            self._advance(now)
            promised = self.covered + sum(x.left for x in self.leases.values())
            amount = min(want, self.released(self.now) - promised)
            if amount <= 0:
                return None
            lease = Lease(next(self.ids), amount, self.now + self.BID_WINDOW + self.BILL_WINDOW)
            self.leases[lease.id] = lease
            return lease

    def give_back(self, lease_id: int, amount: int) -> None:
        with self.lock:
            if lease := self.leases.get(lease_id):
                lease.left -= min(amount, lease.left)

    def bill(self, hold: Hold, price: int, now: int) -> str:
        if not 0 <= price <= hold.amount:
            raise ValueError("price above the bid: dispute it, do not book it")
        with self.lock:
            self._advance(now)
            if hold.id in self.billed:
                return "duplicate"
            self.billed.add(hold.id)
            lease = self.leases.get(hold.lease)
            cover = min(hold.amount, lease.left) if lease else 0
            if lease:
                lease.left -= cover
            self.covered += min(price, cover)
            self.uncovered += price - min(price, cover)
            return "ok" if lease else "late"

    @property
    def spent(self) -> int:
        return self.covered + self.uncovered

class BidServer:
    """Bids from a local lease. No network call on the bid path unless the lease is empty."""
    def __init__(self, name: str, ledger: BudgetLedger, lease_size: int):
        self.name, self.ledger, self.size = name, ledger, lease_size
        self.lease_id, self.free, self.until, self.n = 0, 0, -1, 0

    def hold(self, amount: int, now: int) -> Hold | None:
        if now > self.until or self.free < amount:
            self.ledger.give_back(self.lease_id, self.free)
            self.free, lease = 0, self.ledger.lease(self.size, now)
            if lease is None:
                return None
            self.lease_id, self.free = lease.id, lease.left
            self.until = lease.closes - self.ledger.BILL_WINDOW
        if self.free < amount:
            return None
        self.free -= amount
        self.n += 1
        return Hold(f"{self.name}-{self.n}", self.lease_id, amount)

    def lost(self, hold: Hold) -> None:
        if hold.lease == self.lease_id:          # an older lease simply closes later
            self.free += hold.amount
```

**The bound.** Let *late* be the total price of impressions whose bill arrived after their hold was released, by a wrong loss or by a closed lease. Then:

```text
covered + open leases  <=  released(now)  <=  budget      at all times
uncovered              <=  late
spent                  <=  budget + late
```

The released amount must never fall during the day. The first line then holds because `lease` never promises more than the released amount, and a bill only moves money from a lease to `covered`. For the second line, a server never holds more than its lease unless it reuses released money. So a bill that finds no cover exists only because a released hold was billed.

The bound does not depend on the number of servers, on timing, or on a crash. If a server dies, its lease closes after 610 seconds and the unbilled part returns. The test runs eight threads against one ledger, first without faults and then with lost win notices and very late bills:

```python
class FastLedger(BudgetLedger):
    BID_WINDOW, BILL_WINDOW = 5, 60              # shorter, so that the test runs quickly

def storm(seed: int, faults: bool, servers: int = 8, seconds: int = 600):
    """Threads bid at the same time. Bills arrive late, twice, or after a wrong release."""
    budget = 1 * dollar
    curve = lambda now: min(budget, budget * now // 250)            # pacing: money per second
    ledger, tick = FastLedger(budget, curve), threading.Barrier(servers)
    paid, early, gaps = [], [], []

    def work(k: int) -> None:
        rng, server = random.Random(seed * 100 + k), BidServer(f"s{k}", ledger, 15_000_000)
        lost, due = [], []
        for now in range(1, seconds + 100):
            tick.wait()                          # all servers agree on the second, not on the order
            while lost and lost[0][0] <= now:
                server.lost(lost.pop(0)[1])
            for _ in range(3 if now <= seconds else 0):
                hold = server.hold(rng.randint(1_000_000, 5_000_000), now)
                if hold is None:
                    break
                roll = rng.random()
                wrong = faults and roll > 0.97   # the win notice is lost, so it looks like a loss
                if roll < 0.60 or wrong:
                    lost.append((now + 2, hold))
                if roll >= 0.60:
                    delay = rng.randint(3, 90 if faults else 59)
                    due.append((now + delay, hold, hold.amount, wrong))
            for bill in [b for b in due if b[0] <= now]:
                due.remove(bill)
                _, hold, price, wrong = bill
                answer = ledger.bill(hold, price, now)
                ledger.bill(hold, price, now)    # each notice is sent twice
                paid.append(price)
                if wrong or answer == "late":
                    early.append(price)
            if k == 0:
                with ledger.lock:
                    promised = ledger.covered + sum(x.left for x in ledger.leases.values())
                    gaps.append(promised - curve(ledger.now))

    threads = [threading.Thread(target=work, args=(k,)) for k in range(servers)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert ledger.spent == sum(paid)             # each impression booked once
    assert max(gaps) <= 0                        # promised money never passes the pacing curve
    return ledger, sum(early)

for seed in range(5):
    ledger, late = storm(seed, faults=False)
    assert late == 0 and ledger.spent <= ledger.budget
    ledger, late = storm(seed, faults=True)
    assert late > 0 and ledger.spent <= ledger.budget + late        # the bound
    assert ledger.uncovered <= late

ledger = BudgetLedger(budget=10)                 # a bill below the bid frees the rest at once
server = BidServer("s", ledger, lease_size=10)
assert ledger.bill(server.hold(10, now=1), price=4, now=2) == "ok"
assert ledger.lease(10, now=2).left == 6
```

Without faults, this test spends 97% to 99% of the budget and never passes it. With 7.5% of wins released by mistake and one third of the bills late, it spends 125% to 133%, and every dollar above the budget is in `late`. The fault rates are far above real ones. They show that the bound holds when the budget is broken.

**Choosing the bill window.** A longer window makes *late* smaller and locks more money. Measure the delay from auction to billing notice for each format, and take the 99.9th percentile. The implementation guide suggests 1 minute for web browsers, 5 minutes for cached app banners, and 30 minutes or more for interstitials. `imp.exp` and `bid.exp` carry these limits in the protocol, as guidance and not as a contract.

**Who pays for *late*.** The platform. The invoice is `min(spent, budget)`. Google Ads reports the same two numbers as "served cost" and "billed cost" (§6).

**The hot row.** A campaign with 5,000 bills per second cannot lock one row for each. The billing consumer reads the log in partitions by campaign, inserts events in batches, and updates the budget row once per batch in the same transaction.

### 4.6 Pacing

The ledger answers "how much may be promised by now?". The release curve gives the answer over the day. It follows the traffic forecast, because an equal amount per hour would buy too much of a small audience at night.

The release curve is a hard limit. If it were the only control, the bidder would take the first requests of each minute and skip the rest. A **bid rate** spreads the spend inside the limit: the probability that the campaign enters an auction.

```python
import math

def traffic(minute: int) -> float:
    """Matching requests in one minute: low in the morning, high in the evening."""
    return 6_000 * (1 + 0.8 * math.sin(2 * math.pi * (minute - 840) / 1440))

def run_day(budget: float, paced: bool, win_rate: float = 0.10, price: float = 0.005) -> list[float]:
    """Total spend after each minute, in dollars."""
    share = [traffic(m) / sum(map(traffic, range(1440))) for m in range(1440)] + [0.0]
    curve = spent = 0.0
    rate, history = (0.05 if paced else 1.0), []
    for minute in range(1440):
        curve += budget * share[minute]          # the release curve that the ledger enforces
        cost = traffic(minute) * rate * win_rate * price
        cost = min(cost, (curve if paced else budget) - spent)
        spent += cost
        history.append(spent)
        if paced:                                # aim at the curve one minute ahead
            wanted = curve + budget * share[minute + 1] - spent
            change = wanted / cost if cost > 0 else 2.0
            rate = min(1.0, max(0.001, rate * min(2.0, max(0.5, change))))
    return history

asap, even = run_day(1_000, paced=False), run_day(1_000, paced=True)
assert asap[9 * 60 - 1] > 999                    # the money is gone at 09:00
assert 230 < even[9 * 60 - 1] < 240 and even[-1] > 999.9
```

```mermaid
xychart-beta
    title "Spend of a $1,000 campaign by hour, unpaced (upper) and paced (lower)"
    x-axis "Hour of day" [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 24]
    y-axis "Dollars spent" 0 --> 1000
    line "unpaced" [235, 596, 814, 928, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000]
    line "paced" [54, 138, 188, 215, 232, 258, 309, 392, 508, 648, 798, 938, 1000]
```

*Without pacing, the campaign is off for 15 hours and misses the evening audience. With pacing, it follows the traffic.*

There are two ways to slow a campaign down:

| Method | How | Effect | Use when |
|---|---|---|---|
| Throttle | Enter fewer auctions at the same price | Simple, and a fair sample of the audience | Fixed bids |
| Lower the bid | Enter all auctions at `bid x multiplier` | Buys the cheaper impressions, so more per dollar | Automatic bidding, first-price auctions |

Many systems use both. The controller changes one number per campaign per minute, and the ledger is the safety limit when the controller or the forecast is wrong.

### 4.7 Frequency Caps (BROKEN to FIX)

A user opens five tabs. Each page starts an auction, and each auction reads the same count of zero.

```python
class FrequencyCap:
    """Per user and campaign: at most `cap` impressions in a window. Bids in flight count too."""
    def __init__(self, cap: int, window: int, hold_ttl: int, count_holds: bool = True):
        self.cap, self.window, self.ttl = cap, window, hold_ttl
        self.count_holds = count_holds
        self.seen: dict[tuple, dict[str, tuple[int, bool]]] = {}    # id -> (expires, shown)

    def try_hold(self, key: tuple, hold_id: str, now: int) -> bool:
        live = {i: v for i, v in self.seen.get(key, {}).items() if v[0] > now}
        self.seen[key] = live
        if sum(shown or self.count_holds for _, shown in live.values()) >= self.cap:
            return False
        live[hold_id] = (now + self.ttl, False)
        return True

    def lost(self, key: tuple, hold_id: str) -> None:
        self.seen.get(key, {}).pop(hold_id, None)

    def shown(self, key: tuple, hold_id: str, now: int) -> None:
        self.seen.setdefault(key, {})[hold_id] = (now + self.window, True)

def open_five_tabs(caps: FrequencyCap) -> int:
    key = ("user-1", "campaign-9")
    won = [f"h{n}" for n in range(5) if caps.try_hold(key, f"h{n}", now=n)]
    for hold_id in won:                          # the ads render a few seconds later
        caps.shown(key, hold_id, now=20)
    return len(won)

assert open_five_tabs(FrequencyCap(2, 86_400, hold_ttl=60, count_holds=False)) == 5    # BROKEN
assert open_five_tabs(FrequencyCap(2, 86_400, hold_ttl=60)) == 2                       # FIX

caps = FrequencyCap(1, 86_400, hold_ttl=60)
assert caps.try_hold(("u", "c"), "a", now=0) and not caps.try_hold(("u", "c"), "b", now=1)
caps.lost(("u", "c"), "a")                       # a lost bid frees its slot at once
assert caps.try_hold(("u", "c"), "b", now=2)
```

This is the budget problem again with a cap of 2 in place of a budget. A hold per bid solves it.

- **Storage.** One record per user with all of its campaign counts, on the shard that also holds the profile. The bidder reads the record once for all candidates. It writes one hold for the campaign that it chose. In Redis or Valkey, a server-side script does the check and the write in one step.
- **Bound.** Impressions are at most the cap plus those that render after their hold expired.
- **Two round trips.** The write adds about 1 ms. For a loose cap, such as 20 per week, skip the hold and count at render time. An extra impression does no harm there.
- **Identity.** The specification gives `user.id` and `user.buyeruid`, and it warns that ids can rotate. Without an id, a campaign with a strict cap must not bid.
- **If the store is down**, treat strict campaigns as capped and let the others bid.

### 4.8 From Notice to Bill

A billing notice is an HTTP request from another company over the public internet. It can be repeated, late, forged, or lost. The guide tells callers to retry when the answer is not 200 or 204, for example every 10 seconds for a minute, and tells receivers to be idempotent.

```python
import hashlib
import hmac
import sqlite3

SECRET = b"rotate me"

def sign(hold: Hold, campaign: str) -> str:
    body = f"{hold.id}.{hold.lease}.{hold.amount}.{campaign}"
    return body + "." + hmac.new(SECRET, body.encode(), hashlib.sha256).hexdigest()

def verify(token: str) -> tuple[Hold, str]:
    body, _, mac = token.rpartition(".")
    good = hmac.new(SECRET, body.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(mac, good):
        raise PermissionError("forged or damaged notice")
    hold_id, lease, amount, campaign = body.split(".")
    return Hold(hold_id, int(lease), int(amount)), campaign

class Books:
    """Append-only. The key of each row is the event, so a repeat cannot add a second row."""
    def __init__(self):
        self.db = sqlite3.connect(":memory:")
        self.db.executescript("""
            CREATE TABLE event (hold TEXT, kind TEXT, campaign TEXT, at INTEGER, nanos INTEGER,
                                PRIMARY KEY (hold, kind)) WITHOUT ROWID;
            CREATE VIEW billable_click AS          -- one click per shown ad, inside 30 days
                SELECT c.campaign, c.hold, c.nanos FROM event c
                JOIN event i ON i.hold = c.hold AND i.kind = 'impression'
                LEFT JOIN event x ON x.hold = c.hold AND x.kind = 'invalid_click'
                WHERE c.kind = 'click' AND c.at BETWEEN i.at AND i.at + 2592000
                  AND x.hold IS NULL;
        """)

    def record(self, token: str, kind: str, at: int, nanos: int = 0) -> bool:
        hold, campaign = verify(token)
        with self.db:
            return self.db.execute("INSERT OR IGNORE INTO event VALUES (?, ?, ?, ?, ?)",
                                   (hold.id, kind, campaign, at, nanos)).rowcount == 1

    def click_total(self, campaign: str) -> int:
        return self.db.execute("SELECT COALESCE(SUM(nanos), 0) FROM billable_click "
                               "WHERE campaign = ?", (campaign,)).fetchone()[0]

shown = sign(Hold("s1-1", 1, 5_000_000), "c9")
never = sign(Hold("s1-2", 1, 5_000_000), "c9")
events = [(shown, "impression", 100, 4_100_000), (shown, "click", 130, 500_000_000),
          (shown, "click", 131, 500_000_000), (never, "click", 140, 500_000_000)]
for order in itertools.permutations(events):     # any arrival order, every notice sent twice
    books = Books()
    for event in order + order:
        books.record(*event)
    assert books.click_total("c9") == 500_000_000

books.record(shown, "invalid_click", 9_000)      # fraud review, one day later
assert books.click_total("c9") == 0              # credited, and the click row is still there
try:
    books.record(shown.replace(".5000000.", ".9000000."), "click", 150)
    raise AssertionError("a changed token was accepted")
except PermissionError:
    pass
```

- **The hold id is the event id.** The bidder creates it before the bid, so each copy of the notice carries the same key. An id that the receiver creates would be different for each retry.
- **The token carries the hold.** The billing consumer needs no lookup of the bid. The signature stops an outsider from booking impressions, and the hold amount limits the price that an exchange can report. A production token also carries the day of the auction.
- **Clicks and impressions join by hold id, in any order.** A click can arrive before its impression. A query over both rows gives the same answer for each order, and a counter does not.
- **Fraud decisions are new rows.** An invalid click adds a row that removes it from the bill. The original stays for the audit.
- **Answer 200 only after the log has the event.** If the write fails, answer 500 and let the sender retry.

**Cost per click.** If the advertiser pays per click and we pay the exchange per impression, there are two budgets. Our cost follows the code above. The advertiser's money in flight is an expectation: `shown ads without a click yet x click probability x price`. A hold for the full click price on each impression would lock hundreds of times too much money. So a click budget has no hard bound, and the platform gives away clicks above it. Click probabilities come from [Ads Click Prediction](../../ml/case_studies/design_ads_click_prediction.md).

**Reconciliation.** Each day, compare our bookings with each exchange's report by campaign and hour. Below 1% difference, pay the exchange's number. Above it, compare hold ids to find the missing side. Dashboards and hourly totals are a different system, [Ad Click Event Aggregation](design_ad_click_aggregation.md), which reads the same log.

---

## 5. Design Decisions & Tradeoffs

### 5.1 How Strict the Budget Is

| Option | Overspend | Underspend | Cost on the bid path |
|---|---|---|---|
| Compare with a spend total | Rate x delay | None | None |
| Subtract an estimate of money in flight | Small, no bound | Small | None |
| **Lease and hold the full bid (chosen)** | Only late bills | Up to the money in flight, near the end | One subtraction |
| One central check per bid | Only late bills | Same | A network call and one hot row |

The estimate is the usual choice at very large scale and for cost per click. Leases cost little more for cost per impression, and they give a number that finance can check.

### 5.2 Lease Size

A small lease means many ledger calls. A large lease leaves money on servers that receive little traffic. Start with 10 seconds of the server's expected spend, and never lease more than a tenth of the money that remains. As the end comes near, leases become smaller by themselves.

### 5.3 First Price or Second Price

| Aspect | First price | Second price |
|---|---|---|
| Winner pays | Its bid | The next price plus a step |
| Bidder's work | Shade the bid | Bid the true value |
| Trust needed | Low, the price is known | High, the exchange could add a fake second bid |
| Hold compared with price | Equal | Hold is higher, the rest returns with the bill |

Google Ad Manager moved to first price in 2019 (§6).

### 5.4 Markup in the Bid or on the Win Notice

With markup in the bid (`adm`), the exchange can answer the page at once. With markup on the win notice, losing bids are smaller, and a failed call loses the impression. We use `adm`, because 0.6 GB/s inbound costs less than forfeited wins.

### 5.5 Client Pixel or Server Notice for Billing

A pixel in the markup is simple and disagrees with the exchange's count. The guide recommends `burl`, sent from the exchange's server after a client-side render event. For video, the VAST impression event is the official signal.

### 5.6 Consistency per Kind of Data

| Data | Consistency | When it is stale or missing |
|---|---|---|
| Budget ledger | Strong, one primary per campaign | Bid from existing leases, then stop |
| Strict frequency cap | Atomic per user | Do not bid |
| Campaign settings | Seconds old | A paused campaign spends for a few seconds more |
| Event log | Durable before the answer | The sender retries |
| Dashboards | A minute old | Show the time of the data |

---

## 6. Real-World Implementations

**Google Authorized Buyers.** Google's [latency guide](https://developers.google.com/authorized-buyers/rtb/peer-guide) gives a deadline in `BidRequest.tmax` that is typically between 80 and 1,000 ms. It includes the network time. Google requires that 85% of responses arrive in time and throttles bidders that cannot do this. Responses after the deadline are excluded from the auction.

**Google Ads budgets.** A campaign [can spend up to twice its average daily budget](https://support.google.com/google-ads/answer/1704443?hl=en) on one day and at most 30.4 times the budget in a month. If the served cost is above the limit, the advertiser pays only the limit. The product promise is a billing limit, and the serving system has room for error.

**Pinterest.** A [2017 post](https://www.confluent.io/blog/using-kafka-streams-api-predictive-budgeting/) describes free ads for advertisers whose budget was already spent. Pinterest added "inflight spend": the cost of inserted ads that are not charged yet, estimated as price x impression rate x action rate. Kafka Streams aggregates it in 10-second windows, and more than 1,000 ad servers read it. The end-to-end goal was under 10 seconds. This is the "estimate" row of §5.1.

**DoorDash.** A [2025 paper](https://arxiv.org/abs/2509.07929) reports overspend from clicks and orders that arrive after the budget is used. The older practice, which it attributes to LinkedIn, removes pacing in the last two hours of the day. DoorDash starts a fast finish at a time that depends on each campaign's history. In one experiment, average overdelivery fell from 7.0% to 4.7%.

**Google Photon.** The [SIGMOD 2013 paper](https://research.google/pubs/photon-fault-tolerant-and-scalable-joining-of-continuous-data-streams/) joins clicks with search queries for billing. A registry of event ids, replicated with Paxos across regions, makes sure that each click is joined at most once at any time and exactly once eventually. 90% of events were joined in under 7 seconds.

**Netflix.** Its ad server first wrote metadata for each impression to a replicated store before it answered. For the Jake Paul and Mike Tyson fight, that meant millions of required writes per second in the serving path. In [October 2026](https://netflixtechblog.com/behind-the-scenes-evolving-netflixs-ads-event-pipeline-for-live-part-ii-826ebf9ad9fb) Netflix described the replacement: responses go to Kafka, and a Flink job joins them with client events in a 60-minute window. About 99.999% of events arrive inside it, and an hourly batch job handles the rest. The event id stays on the record so that billing can remove duplicates.

**Uber.** Uber's [ad event pipeline](https://www.uber.com/us/en/blog/real-time-exactly-once-ad-event-processing/) uses Kafka transactions and Flink checkpoints every two minutes. It still gives each record a UUID, which the ad budget service uses as an idempotency key. Exactly-once inside the stream does not cover the service at its end.

**Auction type.** Google [announced the move of Ad Manager to a first-price auction](https://blog.google/products/admanager/simplifying-programmatic-first-price-auctions-google-ad-manager/) in March 2019. Its [August 2019 release notes](https://support.google.com/authorizedbuyers/answer/9483374) set the start of the rollout for September 10.

---

## 7. Technologies & Tools

| Technology | Role | Why, and what else would work |
|---|---|---|
| OpenRTB 2.6 | Exchange protocol | Common to both sides. JSON by default, Protobuf by agreement |
| Go, Rust, C++, or Java with a low-pause collector | Exchange and bid servers | Predictable tail latency matters more than average speed |
| Redis, Valkey, or Aerospike | Profiles and caps | One round trip per user, atomic script or operation |
| PostgreSQL | Budget ledger | Row lock and unique key in one transaction. One shard per range of campaigns is enough |
| Kafka | Event log | Durable before the answer. Partition by campaign for the budget, by hold id for joins |
| Flink | Joins and hourly totals | See [Stream Processing](../stream_processing/stream_processing.md) |
| CDN | Images and video | The auction returns markup. The media comes from the [CDN](../cdn/cdn.md) |

---

## 8. Operational Playbook

### Monitoring

| Metric | Alert |
|---|---|
| Bidder answers inside the deadline, per bidder and region | Below 90% |
| Auction duration p99 | Above 135 ms |
| `uncovered` per campaign and day | Above 0.5% of the budget |
| Age of the oldest unprocessed billing event | Above 60 s |
| Wins without a bill after the window, per exchange | 1.5 times its weekly baseline |
| Spend against the release curve | More than 5% behind for 30 minutes |
| Bills with a price above the hold | Any |
| Win rate per exchange | A change of one third in 10 minutes |

### Runbook: Overspend Above the Threshold

1. Split `uncovered` by exchange. One exchange is the usual cause.
2. If its bills are late, compare the delay with the bill window. Lengthen the window for that exchange.
3. If its win notices are missing, holds are released as losses. Release only on `lurl` or after the full window for that exchange.
4. If no exchange stands out, look for a bid server with a wrong clock. Servers compare times with the ledger, so allow no more than 1 second of difference.
5. Correct the invoices. `min(spent, budget)` already protects the advertiser.

### Runbook: Billing Consumer Behind

1. Nothing is overspent yet. Leases close while bills wait in the log, so covered money can return to the budget too early.
2. Extend `closes_at` of all open leases by the size of the delay. This is one statement.
3. Add consumers up to the number of partitions. Batches grow by themselves under load.
4. After recovery, compare `uncovered` before and after.

### Runbook: A Bidder Fails Slowly

1. The per-bidder limit fills and the selector skips it. Confirm that auction p99 did not change.
2. Check whether revenue moved. If the bidder was often the runner-up, second-price revenue falls also.
3. Let traffic return in steps of 10%.

### Release Rules

- Test a new bidder build on copied traffic with its bids discarded, then on 1% of requests.
- A change in the pricing code runs beside the old code on the same input for one day. The two must agree on every auction or have an explanation.
- `test: 1` in a request marks an auction that is not billable. Refuse to book bills for it.

---

## 9. Common Pitfalls & War Stories

The incidents are composites with illustrative numbers.

### War Story 1: Counting Wins as Spend

A bidder booked spend on the win notice. On one mobile exchange, only 62% of wins were rendered. Campaigns stopped at 62% of their budget, and the dashboard showed 100%. It took five weeks to find, because both internal systems used the same wrong event. The monthly delivery gap was $310,000. **Fix:** book on `burl`, and use `nurl` only to keep the hold.

### War Story 2: Daily Budget Reset at 00:00

Budgets reset at 00:00. Bills for ads that won at 23:58 were booked to the new day, so each day began with spend it did not cause. A second bug was worse: all campaigns had a full budget at 00:00 and no curve for the first minute. Prices rose by 40% for ten minutes every night. **Fix:** the hold carries the day of the auction, and the release curve starts at zero.

### War Story 3: tmax Sent Without the Elapsed Time

The exchange waited 120 ms for bidders and sent `tmax: 120` after it had used 45 ms on a slow user lookup. Pages stopped waiting at 200 ms. For 3% of requests, the auction finished, the winner was notified, and nobody showed the ad. **Fix:** calculate the remaining time once per request at the edge, and pass it to each step.

### War Story 4: Retry Without an Id

The billing endpoint did not have a unique key. During a deploy it answered 502 for 90 seconds *after* it wrote the events. The exchange retried six times. 2.1 million impressions became 9.4 million, and pacing stopped 800 campaigns. **Fix:** the primary key `(hold_id, kind)`. The correction took one query, because the raw log still had the ids.

### War Story 5: Selector Stops Asking an Unblocked Bidder

The selector learned that a bidder never bid on one publisher and stopped asking. The bidder had been blocked by a wrong setting for a day. After the repair, no requests came, so no bids came, so no requests came. It stayed that way for two months. **Fix:** send 1% of traffic without the prediction.

### Pitfall Summary

| Pitfall | Sign | Prevention |
|---|---|---|
| Spend total used as a limit | Overspend grows with campaign speed | Holds |
| Float prices | Invoices differ by cents | Integer nano-dollars |
| Hold released on silence too early | `uncovered` rises for one exchange | Window per exchange |
| Cap counted at render | Repeated ads in several tabs | Hold per bid |
| One region holds the ledger | Bids stop when the link fails | Leases per region |
| Prefetched creative counted as shown | More impressions than sessions allow | Bill on the render event |

---

## 10. Capacity Planning

### Exchange

- One server handles about 4,000 auctions per second. This is an assumption, so measure it. Each auction has 15 outbound calls, and the server therefore has 60,000 per second.
- 200,000 / 4,000 = 50 servers at peak. With three zones and the loss of one, run 75.
- Open requests: 3M per second x 60 ms average = 180,000 over the fleet, about 2,400 per server. HTTP/2 or HTTP/3 keeps the number of connections small.

### Bidder

- A bidder that is asked every time receives 200,000 requests per second. At 2,500 per server, that is 80 servers, or 120 with one zone lost.
- It reads one user record per request: 200,000 per second. At 500 million users x 1.5 KB, the store holds 750 GB, before replicas.
- It writes one hold per bid. At a 10% bid rate, that is 20,000 per second.

### Ledger

- 200,000 active campaigns. Most of them are small, and only a few servers bid for each at one time.
- Assume that each campaign is active on 5 servers and takes one lease per 10 seconds: 200,000 x 5 / 10 = 100,000 calls per second. That is too many for one database.
- Two changes fix it. Route each campaign to a small group of servers, and give small campaigns leases of 60 seconds. The result is about 17,000 per second over 8 shards, or 2,100 per shard.

### Event Log

- 160,000 win notices, 136,000 bills, and 408 clicks per second at peak, at 500 bytes: 148 MB/s before replication.
- One day at the average rate is 6.4 TB. Keep the raw log for 90 days in object storage, compressed to about a quarter: 144 TB.

### Regions

An auction must run near the user, because 120 ms has no room for an ocean. Budgets are global. Give each campaign a home region for its ledger, and lease money to the other regions in advance. If the link fails, a region bids until its lease is empty. The split by region follows the forecast. [Multi-Region and Data Residency](../multi_region_and_data_residency/multi_region_and_data_residency.md) covers the placement of user data.

### What Grows First

| Change | First limit | Action |
|---|---|---|
| Twice the bidders | Outbound bandwidth | Better selection before more servers |
| Longer bill window (video) | Locked budget | Larger budgets start earlier in the day |
| More campaigns per request | Scoring time | A cheap first ranking stage |
| Live sports event | All requests in the same second | Decide ads ahead of the break and spread the calls |

---

## 11. Interview Discussion Points

### How to Structure a 45-Minute Answer

1. **Scope (5 min).** Exchange or bidder, the billable event, first or second price.
2. **Numbers (4 min).** The fan-out multiplies everything. Calculate the money in flight.
3. **Request path (8 min).** Deadline, partial results, selection.
4. **Budget (12 min).** Show the overspend from a late total, then leases and holds, then the bound.
5. **Pacing and caps (6 min).** Release curve plus bid rate. The hold pattern again.
6. **Billing (7 min).** Idempotent booking, join by hold id, reconciliation.
7. **Failure cases (3 min).** Slow bidder, consumer lag, region loss.

**Q: How do you stop a campaign from overspending when 100 servers bid for it?**
**Short:** Give each server a lease from a central ledger, hold the full bid price for each open bid, and return the money only when the bid is lost or the lease closes.

A server can then spend only money that the ledger already promised. The ledger never promises more than the released budget. What remains is the bill that arrives after its hold was released. That amount is measured per campaign, and the platform pays for it.

**Q: Why is an atomic counter in Redis not enough?**
**Short:** The counter shows only spend that was already billed, and wins that wait for a render are missing from it.

The race between servers is the smaller problem. The larger one is time: a bill comes seconds or minutes after the bid. An atomic counter works if you subtract at bid time and add back on a loss. That is a hold, and it then needs an expiry for bids with no answer.

**Q: What is the exact overspend bound of your design?**
**Short:** Spend is at most the budget plus the price of impressions billed after their hold was released, and nothing else can pass the limit.

There are two causes: a win notice that was lost, so the win looked like a loss, and a bill that came after the lease closed. Both depend on the partner and not on our concurrency. Set the bill window from the 99.9th percentile of the measured delay, and alert when the uncovered amount passes 0.5%.

**Q: What does the exchange do when a bidder does not answer in time?**
**Short:** It runs the auction with the bids that it has, ignores the late one, and sends that bidder less traffic until its success rate recovers.

Waiting costs the publisher the impression. A retry cannot finish. The late bidder also uses open connections, so a limit per bidder is needed. Google applies this in public: 85% of responses must be in time.

**Q: Why not count impressions from win notices?**
**Short:** A win means only that the bid was highest, and many winning ads are never rendered because the user leaves or another auction follows.

OpenRTB separates the two events for this reason. The win notice informs the bidding logic, and the billing notice says that spend applies. If you book on wins, budgets stop early, and your numbers never match the exchange's invoice.

**Q: How do you make billing exactly once?**
**Short:** Accept notices at least once, use an id that was created before the bid, and let a unique key in the ledger refuse the second booking.

Delivery cannot be exactly once across two companies. The effect can. The id must exist before the first send, and the insert and the budget update must be in one transaction. Exactly-once settings in Kafka or Flink cover the middle of the pipeline and not its two ends.

**Q: What is the difference between pacing and a budget limit?**
**Short:** The limit protects money and must always hold; pacing chooses when to spend it and may be wrong for a while without damage.

Keep them in separate parts. The controller can use a forecast, a model, and tuning. The ledger uses integers and a lock. If the controller fails, the release curve still stops the campaign from spending the day's money in an hour.

**Q: Why pace along the traffic curve and not evenly over time?**
**Short:** Equal spend per hour buys a large share of the small night audience and a small share of the evening audience, often at worse prices.

The curve gives each request about the same chance to see the ad. An advertiser can ask for something else, such as business hours only. The curve is then zero outside those hours. The forecast error is corrected each minute by the bid rate.

**Q: How do frequency caps work without a stable user id?**
**Short:** They cannot be enforced per person, so strict campaigns do not bid and others use a weaker limit per session, page, or context.

Say this directly in the interview. Ids rotate, browsers block them, and users refuse consent. A cap per household or per device is a product decision with a privacy cost. Report the share of impressions served without an id, so that the advertiser knows what the cap covers.

**Q: A click arrives before its impression. What do you do?**
**Short:** Store both events by hold id and calculate billable clicks from the pair, so that arrival order has no effect on the result.

A stream join must wait for the other side for a limited time and then send leftovers to a batch job, as Netflix describes. The ledger view in §4.8 does the same with a query. A click without an impression after the window is not billable and is a useful fraud signal.

**Q: How would you handle a budget change during the day?**
**Short:** Raise the budget at once; for a cut, apply the new limit to new leases and accept that money already leased can still be spent.

If the new budget is below what is already promised, `lease` returns nothing and the campaign stops within one bid window, here 10 seconds. Open holds can still be billed. For an emergency stop, also send a pause to the bid servers. Tell the advertiser that ads already on a page cannot be recalled.

**Q: Which part would you build first?**
**Short:** Build the event log with stable ids first, because every correction to budgets, invoices, and disputes depends on complete and unique raw events.

A simple budget check with a safety margin is enough for the first customers. The hold id must be in the first version of the bid and the notice URL, since partners store those URLs. Add leases when the overspend report shows that they pay for themselves.

---

## Cross-References

- [Ad Click Event Aggregation](design_ad_click_aggregation.md): what happens to the same events on the analytics side.
- [Ads Click Prediction](../../ml/case_studies/design_ads_click_prediction.md): how the bidder estimates the value of an impression.
- [Coordination and Contention](../coordination_and_contention/coordination_and_contention.md): leases and hot rows in general.
- [Tail Latency and Fan-Out](../../backend/tail_latency_and_fan_out/tail_latency_and_fan_out.md): why the slowest of 15 answers decides the wait.
- [Fan-Out and Feeds](../fan_out_and_feeds/fan_out_and_feeds.md): fan-out with a store at the end in place of a deadline.
- [Distributed Transactions](../distributed_transactions/distributed_transactions.md): idempotency keys and the outbox.
- [Digital Wallet](design_digital_wallet.md): holds and balances where the money belongs to users.
- [Ad Click Event Aggregation, book chapter](../../book/system_design_interview_vol_2/06_ad_click_event_aggregation/06_ad_click_event_aggregation.md): the interview-book treatment of counting.
