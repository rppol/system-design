# Agent Cost and Token Budget Management — Deep Dive
---

## 1. Concept Overview

Agentic LLM systems are expensive — typically 100-1000× the cost of single-shot LLM calls — because they accumulate context across many tool calls, re-send the growing conversation on every model call, and execute multiple LLM invocations per user task. A naive 20-step agent with a 50K-token context window in use can cost $0.30-$3.00 per task at Sonnet pricing, vs $0.005 for a single completion. At 10K daily tasks, that's $3K-$30K per day — quickly the dominant infrastructure cost.

This deep-dive covers six concrete cost-management strategies — per-task budgets, model cascading, context compaction, tool-call cost attribution, prompt caching, and the Batch API — combined into a token-aware agent wrapper pattern that production systems use to keep costs predictable.

---

## 2. Intuition

**One-line analogy**: An agent without a token budget is like a credit card with no limit handed to an enthusiastic intern — eventually they'll buy something useful, but they may bankrupt you first.

**Mental model**: Every API call sends the ENTIRE conversation as input. After 10 tool calls, you're paying input price on all 10 prior tool results, every single call. The cost of step N is proportional to the cumulative size at step N. This compounds quadratically — agent loops are O(N²) in token cost, not O(N).

**Why it matters**: Cost discipline is what makes agents production-viable. Engineering teams that ship agents without budget caps and caching typically face a "cost shock" event in week 2-4 — bills 5-20× higher than projected. The fix is mechanical: budgets, caches, model cascades.

**Key insight**: Reading a single 500KB file into context once costs you on EVERY subsequent LLM call for the remainder of that agent loop. The #1 cost sink in production agents is tool outputs that get appended verbatim and re-sent forever after. Targeted extraction (grep, head, summary) beats raw file dump.

### Decoding the O(N squared) claim

**What this actually says.** "Every step re-sends everything that came before, so the bill for an N-step agent is not N copies of one call — it is the sum `1 + 2 + 3 + ... + N`, and that sum grows with N *squared*."

This is the single most important arithmetic fact in agent engineering, and it is why every mitigation in this file (compaction, truncation, caching) attacks the *context size* term rather than the step count. Halving what each step appends saves you close to 2×; halving the number of steps saves you close to 4×, but you often cannot choose how many steps a task needs.

| Symbol | What it is |
|--------|------------|
| `N` | Number of LLM calls in the loop — one per tool round-trip |
| `c0` | Starting context: system prompt + tool schemas + the user request |
| `g` | Tokens each step appends — the tool result plus the assistant's own message |
| `ctx(k)` | Context billed at step `k`, which is `c0 + g x (k - 1)` |
| `p` | Input price per token. Sonnet 4.6 `$3.00 / 1M` = `3.0e-6` |
| `sum ctx(k)` | Total input tokens for the whole run: `N x c0 + g x N(N-1)/2` |

The `N(N-1)/2` piece is the quadratic term, and it carries `g` — the per-step growth — as its coefficient. That is the formal version of "tool outputs re-sent forever after."

**Walk one example.** A 10-step loop, 2K starting context, 6K appended per step, Sonnet 4.6 input pricing ($3/M):

```
  step   context (tok)    this call     running total
    1        2,000          $0.006         $0.006
    2        8,000          $0.024         $0.030
    3       14,000          $0.042         $0.072
    5       26,000          $0.078         $0.210
    8       44,000          $0.132         $0.552
   10       56,000          $0.168         $0.870

  billed input tokens = 10 x 2,000 + 6,000 x 10 x 9 / 2  =  290,000
  if context never grew = 10 x 2,000                     =   20,000
  ratio                                                  =     14.5x
```

Ten calls, but you paid for 14.5 calls' worth of a flat context. Step 10 alone costs 28× what step 1 did, and nothing about step 10's *work* is 28× bigger — you are paying rent on step 1 through step 9's leftovers.

<!-- clip every-step-pays-for-earlier-steps -->

---

## 3. Core Principles

- **Budget per task**: every agent task has a hard cost cap; exceed → terminate with partial result.
- **Cascade cheap to expensive**: start with Haiku/4o-mini; escalate to Opus/4o only when needed.
- **Compact aggressively**: when context > 70% of window, summarize old history.
- **Cache the prefix**: system prompt + tools + early conversation prefix should always be cached.
- **Attribute cost to tool calls**: log which tools consume the most tokens; optimize the top offenders.
- **Batch where possible**: async/offline tasks get 50% discount via Batch APIs.
- **Truncate tool outputs**: cap at 50KB; large outputs are the #1 token sink.

---

## 4. Types / Architectures / Strategies

### 4.1 Pricing Reference (2026-10-19)

| Model | Input $/M | Output $/M | Cache write $/M | Cache read $/M |
|---|---|---|---|---|
| Claude Haiku 5.5 (prompt ≤100K tokens) | $0.10 | $0.50 | $0.125 | $0.01 |
| Claude Haiku 5.5 (prompt >100K tokens) | $0.50 | $2.50 | $0.625 | $0.05 |
| Claude Sonnet 5.5 | $2.00 | $10.00 | $2.50 | $0.10 |
| Claude Opus 5.5 | $4.00 | $20.00 | $5.00 | $0.20 |
| Claude Fable 5.1 | $10.00 | $50.00 | $12.50 | $0.25 |
| Claude Sonnet 4.6 (legacy; the rate the worked examples below use) | $3.00 | $15.00 | $3.75 | $0.30 |
| gpt-6-luna | $0.10 | $0.50 | $0.125 | $0.01 |
| gpt-6.1-sol | $2.00 | $10.00 | $2.50 | $0.10 |
| gpt-6-astra | $10.00 | $50.00 | $12.50 | $1.00 |
| gemini-3.5-flash-lite | $0.30 | $2.50 | n/a | $0.03 |
| gemini-3.8-flash (to 2026-12-31; doubles on 2027-01-01) | $0.75 | $3.75 | n/a | $0.075 |

Anthropic cache writes cost `1.25×` the model's input price at the 5-minute TTL. Cache reads cost `0.1×` on most models, `0.05×` on Opus 5.5 and Sonnet 5.5, and `0.025×` on Fable 5.1. Haiku 5.5 bills the whole request at the higher row once its prompt, cache reads and writes included, passes 100K tokens. OpenAI applies its cached-input rate automatically to repeated prefixes (90-95% off on the rows above) and bills cache writes at 1.25× input on short-context prompts; Google's context-caching price is a per-token read rate plus an hourly storage charge ($1.00/M-tokens/hour for gemini-3.5-flash-lite, $0.50 for gemini-3.8-flash).

Batch API discount (Anthropic, OpenAI, Google): 50% off input + output. 24h SLA. Full per-token pricing mechanics and self-hosting break-even analysis: [Token Economics & Cost Optimization](../token_economics_and_cost_optimization/token_economics_and_cost_optimization.md).

### 4.2 Per-Task Token Budget

Pre-allocate a budget; track usage after every call; terminate with partial result on exceedance.

### 4.3 Model Cascade

Start cheap, escalate on confidence threshold or explicit hard-step detection. Typical savings: 60-80%. Routing architectures and confidence-threshold tuning are covered in [LLM Routing & Model Selection](../llm_routing_and_model_selection/llm_routing_and_model_selection.md).

### 4.4 Context Compaction

When input_tokens approaches 70% of the agent's working token budget, summarize all-but-last-N tool results. Compaction itself is one extra LLM call but pays back across remaining iterations.

### 4.5 Targeted Tool Output Extraction

Don't `read_file(big_file)` — instead `read_file(big_file, grep="pattern")` or `read_file(big_file, lines="100-200")`. Cuts a 200K-token file to 2K.

### 4.6 Prompt Caching

Mark system prompt + tools + conversation prefix as cacheable. Anthropic: 5-min ephemeral cache; write 1.25×, read 0.1× (0.05× on Opus 5.5 and Sonnet 5.5). The first read pays back the write. Semantic caching, exact-match caching, and vLLM prefix caching are covered in [LLM Caching](../llm_caching/llm_caching.md).

---

## 5. Architecture Diagrams

### Cost Accumulation Without Compaction

```mermaid
xychart-beta
    title "Per-call cost by agent step (Sonnet 4.6, no cache)"
    x-axis "agent step" ["1", "2", "3", "4", "5", "6", "7", "8 (compact)", "9", "10"]
    y-axis "cost per call (USD)" 0 --> 0.35
    line [0.006, 0.012, 0.024, 0.048, 0.096, 0.150, 0.210, 0.300, 0.090, 0.105]
```

Context grows 2K → 100K tokens by step 8 — the compaction trigger for an agent whose self-imposed working budget is ~143K tokens (100K is 70% of it) — driving per-call cost to $0.300; compacting back to 30K makes step 9 cost $0.090. The plotted series sums to $1.04 for the whole 10-step run. Had steps 9 and 10 kept growing at the same ~30K/step instead (130K → $0.39, 160K → $0.48), the run would have cost $1.72 — so compacting once at step 8 saved $0.68, or 39%.

### Cost Accumulation With Caching

```
Step  Total context  Cached prefix  Cost (Sonnet 4.6 w/ cache)
1     5K            3K (write)     $0.006+$0.011 = $0.017
2     6K            3K (read)      $0.009+$0.0009 = $0.010
3     7K            3K (read)      $0.012+$0.0009 = $0.013
4     8K            3K (read)      $0.015+$0.0009 = $0.016
...
Total caches save ~70% on prefix portion
```

**Read it like this.** "Pay 1.25× once to park the static prefix in cache, then pay 0.1× every time you reuse it — you are ahead from the second call onward."

| Symbol | What it is |
|--------|------------|
| `1.25x` | Cache-write multiplier. Sonnet 4.6's `$3.00/M` input becomes `$3.75/M` on the write call |
| `0.1x` | Cache-read multiplier. That same prefix costs `$0.30/M` on every later call (Opus 5.5 and Sonnet 5.5 use `0.05x`) |
| `3K (write)` | The static prefix — system prompt plus tool schemas — paid for once |
| `3K (read)` | The same prefix on a later call, billed at the read rate |
| `Total context` | Everything sent; only the non-prefix remainder is billed at full input price |
| 5-min TTL | Anthropic's ephemeral cache lifetime. Each read refreshes the clock |

The dollar figures in the table above come straight out of those two rates: the write is `3,000 x $3.75/M = $0.01125` (shown as `$0.011`), and every subsequent read is `3,000 x $0.30/M = $0.0009`.

**Walk one example.** Track the same prefix over five calls, in units of "one uncached send":

```
  call   uncached      cached                     cumulative saving
    1      1.00        1.25   (write, 1.25x)           -25%
    2      2.00        1.35   (+0.10 read)            +32.5%
    3      3.00        1.45                           +51.7%
    5      5.00        1.65                           +67.0%

  breakeven:  1.25 + 0.1 x (N - 1)  =  N
              1.15                  =  0.9 x N
              N                     =  1.28
```

Call 1 is 25% *worse* than not caching — that is the write premium, and it is the whole risk. Breakeven lands at `N = 1.28`, so the second call has already paid it back. By call 5 you are keeping 67%, converging toward the 90% ceiling that `1 - 0.1x` implies. This is also why Pitfall 3 below is so expensive: a prefix that changes every call pays the 1.25× write *forever* and never reaches a single read — a permanent 25% surcharge for a feature meant to save 70%.

### Model Cascade

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    request(["User request"]) --> router(["Router: Haiku 5.5<br/>Classify hard?<br/>$0.00005"])
    router -->|Easy| easy(["Easy step"])
    router -->|Hard| hard(["Hard step"])
    easy --> haiku(["Haiku 5.5<br/>$0.0005"])
    hard --> opus(["Opus 5.5<br/>$0.04"])

    class request req
    class router mathOp
    class easy,hard base
    class haiku,opus train
```

Without cascade (all Opus 5.5): $0.04/step. With cascade (80% easy, 20% hard): 0.8×$0.0005 + 0.2×$0.04 = $0.0084. Savings: 79%.

**Put simply.** "Your real per-step price is not the expensive model's price — it is the two prices averaged together, weighted by how often the router actually picks each one."

| Symbol | What it is |
|--------|------------|
| `f_easy` | Fraction of steps routed to the cheap model. Here `0.8` |
| `f_hard` | The remainder, `1 - f_easy = 0.2` — steps escalated to Opus |
| `c_easy` | Haiku 5.5 cost per step, `$0.0005` |
| `c_hard` | Opus 5.5 cost per step, `$0.04`, 80× the cheap one. Opus 5.5 list price is 40× Haiku 5.5's per token on prompts up to 100K tokens (§4.1); the other 2× comes from hard steps generating roughly twice the output |
| `c_router` | Classification overhead paid on *every* step, `$0.00005` |
| blended | `f_easy x c_easy + f_hard x c_hard + c_router` |

**Walk one example.** Sweep the escalation rate `f_hard` and watch the savings collapse:

```
  f_hard   blended cost/step   savings vs all-Opus
   0.00        $0.00050            98.8%
   0.10        $0.00445            88.9%
   0.20        $0.00840            79.0%    <- the case shown above
   0.35        $0.01433            64.2%
   0.50        $0.02025            49.4%
   1.00        $0.04000               0%

  with the router's own $0.00005 folded in, at f_hard = 0.20:
     0.8 x 0.0005 + 0.2 x 0.04 + 0.00005 = $0.00845   ->  78.9% (not 79.0%)
```

**Why the 80× cost gap makes `f_hard` the only knob that matters.** Because `c_hard` is 80× `c_easy`, the hard branch dominates the average the moment `f_hard` clears about 1%: at `f_hard = 0.2` the 20% of hard steps contribute `$0.008` of the `$0.0084` total, 95% of the bill from a fifth of the traffic. So cascade savings are a bet on router *precision*, not on the cheap model being cheap. A router that over-escalates from 20% to 50% keeps under two thirds of the promised win (49% instead of 79%), and the router's own `$0.00005` per step is noise by comparison: it costs 0.1 percentage point of savings.

### Cost Attribution Per Tool Call

```mermaid
xychart-beta
    title "Token cost per tool call (USD)"
    x-axis ["1 search 2KB", "2 search 1KB", "3 read_file 50KB", "4 grep 0.5KB", "5 read_file 80KB"]
    y-axis "token cost (USD)" 0 --> 0.28
    bar [0.006, 0.003, 0.150, 0.002, 0.240]
```

The two raw `read_file` calls (steps 3 and 5) dominate — $0.39 of the $0.40 total (97%). Replacing raw file reads with grep-based extraction cuts roughly 80% of the cost.

**What the formula is telling you.** "Two of five tool calls carry 97% of the bill, so the only optimization worth writing is the one that shrinks those two — everything else is rounding error."

| Symbol | What it is |
|--------|------------|
| bar height | Dollar cost of the tokens that one tool call injected into context |
| `read_file 50KB` / `80KB` | Raw file dumps — cost scales linearly with bytes returned |
| `grep 0.5KB` | Targeted extraction — same question answered, ~100× fewer tokens |
| total | `$0.401` across all five calls |
| `r` | Extraction ratio: how many times smaller the targeted read is than the raw one |

**Walk one example.** Hold the three cheap calls fixed and shrink only the two file reads by a factor `r`:

```
                                total     saving vs $0.401
  r =  1   (no change)          $0.401           0%
  r =  2                        $0.206        48.6%
  r =  4                        $0.109        72.9%
  r =  5                        $0.089        77.8%
  r = 10                        $0.050        87.5%
  r = 25                        $0.027        93.4%

  hard floor (file reads free)  $0.011        97.3%
```

The "roughly 80%" claim above corresponds to about `r = 5` — a 50KB dump becoming a 10KB extract, which is a modest ask for grep. Note the floor: even a *perfect* extractor only reaches 97.3%, because the other three calls cost `$0.011` no matter what. That is the shape of every Pareto cost problem — chase the top two line items, then stop, because the remaining 2.7% is not recoverable at any engineering price.

---

## 6. How It Works — Detailed Mechanics

### Token-Aware Agent Wrapper

```python
import asyncio
import json
from dataclasses import dataclass, field
from typing import Any
import anthropic

client = anthropic.AsyncAnthropic()


@dataclass
class AgentBudget:
    max_input_tokens: int = 200_000
    max_output_tokens: int = 50_000
    max_total_cost_usd: float = 0.50
    compaction_trigger: float = 0.70  # % of context window
    
    input_tokens: int = 0
    output_tokens: int = 0
    cache_write_tokens: int = 0
    cache_read_tokens: int = 0
    cost_usd: float = 0.0


PRICING = {
    "claude-sonnet-5-5": {
        "input": 2.00e-6, "output": 10.00e-6,
        "cache_write": 2.50e-6, "cache_read": 0.10e-6,
    },
    "claude-haiku-5-5": {
        "input": 0.10e-6, "output": 0.50e-6,
        "cache_write": 0.125e-6, "cache_read": 0.01e-6,
    },
    "claude-opus-5-5": {
        "input": 4.00e-6, "output": 20.00e-6,
        "cache_write": 5.00e-6, "cache_read": 0.20e-6,
    },
}


def update_budget(budget: AgentBudget, usage: Any, model: str) -> None:
    p = PRICING[model]
    in_toks = usage.input_tokens
    out_toks = usage.output_tokens
    cw = getattr(usage, "cache_creation_input_tokens", 0) or 0
    cr = getattr(usage, "cache_read_input_tokens", 0) or 0
    # Haiku 5.5 bills every meter at 5x once the whole prompt passes 100K tokens.
    if model == "claude-haiku-5-5" and in_toks + cw + cr > 100_000:
        p = {k: v * 5 for k, v in p.items()}
    
    budget.input_tokens += in_toks
    budget.output_tokens += out_toks
    budget.cache_write_tokens += cw
    budget.cache_read_tokens += cr
    budget.cost_usd += (
        in_toks * p["input"]
        + out_toks * p["output"]
        + cw * p["cache_write"]
        + cr * p["cache_read"]
    )


async def compact_history(messages: list[dict]) -> list[dict]:
    """Summarize all but the last 4 tool result pairs using a cheap model."""
    if len(messages) < 8:
        return messages
    
    early = messages[:-4]
    recent = messages[-4:]
    
    summary_resp = await client.messages.create(
        model="claude-haiku-5-5",  # Cheap model for summarization
        max_tokens=2048,
        messages=[{
            "role": "user",
            "content": (
                "Summarize this agent conversation history into 5-10 bullet "
                "points of key facts and decisions:\n\n"
                + json.dumps(early[:20], default=str)[:80_000]
            ),
        }],
    )
    summary = summary_resp.content[-1].text  # thinking block comes first
    
    return [
        {"role": "user", "content": f"[COMPACTED CONTEXT]\n{summary}"},
        {"role": "assistant", "content": "Acknowledged."},
        *recent,
    ]


async def cost_aware_agent(user_request: str, budget: AgentBudget) -> str:
    """Agent loop with budget enforcement, caching, and compaction."""
    
    system = [{
        "type": "text",
        "text": "You are a research assistant. Use tools efficiently.",
        "cache_control": {"type": "ephemeral"},
    }]
    
    messages = [{"role": "user", "content": user_request}]
    
    for iteration in range(20):
        # Hard cost cap check
        if budget.cost_usd >= budget.max_total_cost_usd:
            return f"[BUDGET EXCEEDED at ${budget.cost_usd:.4f}]"
        
        # Compaction check
        if budget.input_tokens > budget.max_input_tokens * budget.compaction_trigger:
            messages = await compact_history(messages)
        
        # Model cascade: try Haiku first, escalate on low confidence
        model = "claude-haiku-5-5" if iteration < 2 else "claude-sonnet-5-5"
        
        resp = await client.messages.create(
            model=model,
            max_tokens=2048,
            system=system,
            tools=...,  # Your tools
            messages=messages,
        )
        update_budget(budget, resp.usage, model)
        
        messages.append({"role": "assistant", "content": resp.content})
        
        if resp.stop_reason == "end_turn":
            return "".join(b.text for b in resp.content if b.type == "text")
        
        # Execute tools and TRUNCATE outputs
        tool_uses = [b for b in resp.content if b.type == "tool_use"]
        results = await asyncio.gather(
            *[execute_tool(tu.name, tu.input) for tu in tool_uses]
        )
        messages.append({
            "role": "user",
            "content": [
                {
                    "type": "tool_result",
                    "tool_use_id": tu.id,
                    "content": str(r)[:50_000],  # Hard 50KB cap
                }
                for tu, r in zip(tool_uses, results)
            ],
        })
    
    return "Max iterations"
```

**Stated plainly.** The four-term sum inside `update_budget` says: "a response's price is four separate meters read at four different rates — fresh input, generated output, tokens you paid to *store*, and tokens you paid to *reuse* — and you must add all four or your budget cap is a lie."

| Symbol | What it is |
|--------|------------|
| `in_toks` | `usage.input_tokens` — tokens sent that were NOT served from cache |
| `out_toks` | `usage.output_tokens`: what the model generated, thinking included. Priced 5× input on every current Claude model |
| `cw` | `cache_creation_input_tokens` — prefix written to cache at 1.25× input |
| `cr` | `cache_read_input_tokens`: prefix served from cache at 0.05× input on Sonnet 5.5 and Opus 5.5, 0.1× on Haiku 5.5 |
| `p["input"]` | `2.00e-6` on Sonnet 5.5, i.e. `$2.00` per million |
| `or 0` | Guard: these fields are absent on non-caching models, and `None + int` raises |

The `getattr(..., 0) or 0` on `cw` and `cr` is the term most often dropped. Omit it and cache traffic silently costs `$0`, so `budget.cost_usd` under-reports and the `>= max_total_cost_usd` check never trips — the cap looks enforced while spend runs free.

**Walk one example.** Two Sonnet 4.6 calls, the first writing a 3,000-token prefix to cache and the second reading it back:

```
  call 1 (cache write)
    input        5,000 x $3.00/M   =  $0.01500
    output         800 x $15.00/M  =  $0.01200
    cache_write  3,000 x $3.75/M   =  $0.01125
    cache_read       0             =  $0.00000
                                      ---------
                                      $0.03825

  call 2 (cache read)
    input        2,000 x $3.00/M   =  $0.00600
    output         500 x $15.00/M  =  $0.00750
    cache_read   3,000 x $0.30/M   =  $0.00090
                                      ---------
                                      $0.01440

  budget.cost_usd after 2 calls     =  $0.05265   ->  10.5% of the $0.50 cap
```

Call 2 without caching would have re-sent all 5,000 input tokens: `$0.01500 + $0.00750 = $0.02250`, so the cache saved `$0.0081` on a single call — 36%. Two things fall out of the arithmetic. First, output tokens are the quiet expense: 800 output tokens cost more than 3,000 cached-write tokens, which is why `max_tokens=2048` is itself a cost control, not just a truncation guard. Second, `$0.50 - $0.05265 = $0.44735` remains, which at call 2's steady-state `$0.01440` buys 31 more calls — except that context keeps growing, so the real number is far lower. That gap between "31 if flat" and reality is exactly the quadratic term from Section 2, and it is why the cap must be checked every iteration rather than estimated once up front.

### Targeted File Reading

```python
def read_file_targeted(path: str, grep: str | None = None, lines: str | None = None) -> str:
    """Read file with targeted extraction to avoid token explosion."""
    if grep:
        # Use grep to extract matching lines + context — typically 1-5KB vs 500KB
        import subprocess
        result = subprocess.run(
            ["grep", "-n", "-C", "3", grep, path],
            capture_output=True, text=True, timeout=10,
        )
        return result.stdout[:50_000]
    
    if lines:
        # Extract specific line range
        start, end = map(int, lines.split("-"))
        with open(path) as f:
            return "".join(line for i, line in enumerate(f, 1) if start <= i <= end)[:50_000]
    
    # Default: read full file but cap at 50KB
    with open(path) as f:
        content = f.read()
    return content[:50_000] + ("\n[Truncated]" if len(content) > 50_000 else "")
```

### Server-Side Context Editing (the alternative to 4.4)

Compaction as written above costs you an extra LLM call and destroys the cached prefix
below the summarization point. Anthropic's **context editing** does the same job
server-side, with no summarization call at all: you keep sending the full untouched
conversation, and the API strips old tool results out of the prompt before the model sees
it. Pass `context_management` alongside `tools`, with the
`anthropic-beta: context-management-2025-06-27` header:

```python
resp = client.beta.messages.create(
    model="claude-sonnet-5-5",
    max_tokens=4096,
    betas=["context-management-2025-06-27"],
    tools=TOOLS,
    messages=messages,                 # your client keeps the FULL history
    context_management={"edits": [
        {"type": "clear_tool_uses_20250919",
         "trigger":       {"type": "input_tokens", "value": 100_000},  # when to fire
         "keep":          {"type": "tool_uses",    "value": 3},        # recent pairs kept
         "clear_at_least": {"type": "input_tokens", "value": 5_000},   # floor, see below
         "exclude_tools": ["web_search"],     # never clear these results
         "clear_tool_inputs": False},         # True also drops the tool ARGUMENTS
    ]},
)
# resp.context_management["applied_edits"][0] -> cleared_tool_uses, cleared_input_tokens
```

Cleared results are replaced with a placeholder so the model knows content was removed
rather than silently hallucinating over a gap. A second strategy,
`clear_thinking_20251015`, drops old extended-thinking blocks and must be listed *first*
in `edits` when you use both.

`clear_at_least` is the field that earns its place in a cost file, and it exists because
of the interaction the §4.6 caching arithmetic implies: **clearing tool results
invalidates the cached prefix from the edit point onward.** Fire an edit that reclaims
2K tokens and you have just thrown away a 100K-token cache read to save 2K of input — a
net loss of roughly `100K x (1.0 - 0.1) x $3/M = $0.27` against a $0.006 saving. Setting
`clear_at_least` to a value large enough to pay for the re-write is the whole trick, and
it is the same reasoning as never putting a timestamp above your cached system prompt
(Pitfall 3 below). Client-side compaction pays the same cache penalty *plus* the
summarization call; context editing at least removes the second cost.

---

## 7. Real-World Examples

**Cursor Composer** uses prompt caching extensively — file contents are cached so iterative edits don't re-pay for file context on every turn. Cursor has not published a per-user cost-reduction figure; treat any specific percentage you see quoted as unverified.

**Claude Code** maintains `CLAUDE.md` as a long-lived cached prefix. Project-level conventions injected at the start of every conversation; cached so subsequent calls in a session bill that prefix at the `0.1×` cache-read rate instead of full input price.

**OpenAI ChatGPT memory feature** uses retrieval-augmented prompting (only relevant memories injected) vs prompt-concatenating all memories — keeps cost flat as memory grows.

**Illustrative composite — production support agent at a fintech**: started uncapped at $4,200/month; added budgets + caching + targeted file extraction → $980/month for the same traffic (77% reduction). Anonymized and reconstructed from the mechanics above, not a published case.

---

## 8. Tradeoffs

| Strategy | Cost Savings | Quality Impact | Latency Impact | Complexity |
|---|---|---|---|---|
| Per-task budget | Caps worst case | Truncated tasks | None | Low |
| Model cascade | 60-80% | Slight (with routing) | Faster (cheaper models faster) | Medium |
| Context compaction | 40-60% on long agents | Slight info loss | +500ms compaction call | Medium |
| Tool output truncation | 50-90% on file-heavy tasks | Slight context loss | None | Low |
| Prompt caching | 60-80% on prefix | None | -50% input processing | Low |
| Batch API | 50% off | None | 24h SLA | Low for async |

---

## 9. When to Use / When NOT to Use

**Use cost management aggressively when:**
- Production agent serving >100 tasks/day
- Average task uses >10K tokens (any agent loop)
- Long-running agents (>5 iterations typical)
- Multi-tenant — one bad user can drain shared budget

**Skip elaborate cost management when:**
- Internal prototype, <10 invocations/day
- Single-shot LLM calls (caching doesn't apply)
- Cost is genuinely irrelevant (rare in production)

---

## 10. Common Pitfalls

### Pitfall 1: Reading a large file verbatim

```python
# BROKEN: 500KB file → 400K tokens → $1.20/call after iteration 5
content = open("/data/sales.csv").read()
result = await client.messages.create(messages=[
    {"role": "user", "content": f"Analyze this CSV:\n{content}"}
])
```

```python
# FIXED: targeted extraction
result = await client.messages.create(messages=[
    {"role": "user", "content": (
        "I have sales.csv. First use grep to find the regions, then "
        "read only the relevant rows."
    )},
])
# Agent uses grep tool: reads 2KB instead of 500KB
```

### Pitfall 2: No cost cap on user-facing agent

```python
# BROKEN: user prompt injection causes 100-iteration loop, $50 cost
async def agent(user_input: str) -> str:
    for i in range(100):  # No cost check
        resp = await client.messages.create(...)
        ...
```

```python
# FIXED: hard cost cap
budget = AgentBudget(max_total_cost_usd=0.50)
result = await cost_aware_agent(user_input, budget)
# Returns "[BUDGET EXCEEDED]" before runaway
```

### Pitfall 3: Cached prefix that changes every call

```python
# BROKEN: dynamic timestamp breaks cache
system = [{"type": "text", "text": f"Today is {datetime.now()}", "cache_control": {"type": "ephemeral"}}]
# Every call has different system → no cache hits ever
```

```python
# FIXED: static prefix; dynamic content in user message
system = [{"type": "text", "text": "You are a research assistant.", "cache_control": {"type": "ephemeral"}}]
messages = [{"role": "user", "content": f"Today is {datetime.now()}\n\nQuery: {q}"}]
# System cached; user content dynamic
```

**War story (illustrative composite, not a published incident)**: A SaaS team's agent feature went viral; bills jumped 18× in one week. Root cause: a single power user's automated workflow triggered 20K agent runs/day, each agent hitting an infinite loop reading the same 200KB file. Three fixes: (1) per-user daily cost cap ($5), (2) per-task budget ($0.20), (3) tool output cap (50KB). Bill dropped 85% with no perceptible quality loss.

---

## 11. Technologies & Tools

| Tool | Purpose |
|---|---|
| Anthropic prompt caching | Native cache_control |
| OpenAI Prompt Caching (90% off cached input) | Auto for repeated prefixes |
| OpenAI Batch API (50% off, 24h SLA) | Async workloads |
| Anthropic Message Batches API | Batch processing |
| LangSmith / Langfuse | Cost tracking dashboards |
| OpenTelemetry | Token usage metrics |
| `tiktoken` / `anthropic.tokenizer` | Local token counting |
| LiteLLM proxy | Per-team budget caps |

---

## 12. Interview Questions with Answers

**Q: Why are agentic LLM systems so much more expensive than single-shot calls?**
**Short:** Agent loops resend the entire growing history on every call, so cost scales roughly quadratically with conversation length.
Agent loops send the ENTIRE conversation history on every API call. After N tool calls, the input context contains all N prior tool results, plus reasoning, plus the new user message. Cost is O(N²) in conversation length, not O(N). A 20-step agent with average 3K-token tool outputs costs ~30× a single completion at the same output budget.

**Q: What does Anthropic's prompt caching cost and when does it pay back?**
**Short:** Cache writes cost 1.25x base input and reads 0.1x (0.05x on Opus 5.5 and Sonnet 5.5), so a five-minute cache prefix pays back on its first reuse.
Cache writes cost 1.25× base input price. Cache reads cost 0.1× base input price on most models, 0.05× on Opus 5.5 and Sonnet 5.5, and 0.025× on Fable 5.1. The cache TTL is 5 minutes (ephemeral) or 1 hour (with `cache_control: {"type": "ephemeral", "ttl": "1h"}`). With the 5-minute TTL, the first read already pays the write back (1.25 + 0.1 = 1.35 vs 2.0 uncached), so any prefix used twice in the cache window is a net win; the 1-hour TTL costs 2× to write and needs three uses (2.0 + 0.2 = 2.2 vs 3.0).

**Q: How do you implement a hard cost cap on an agent?**
**Short:** Sum usage-reported token costs after every call and abort with a partial result once cumulative spend crosses the budget.
Track cumulative input_tokens, output_tokens, cache_read_tokens, cache_write_tokens after every API call (from `response.usage`). Multiply by the model's pricing. Before every iteration, check if cumulative cost exceeds the budget; if so, return a partial result with a "budget exceeded" marker. Always set max_iterations as a backup cap.

**Q: When should you use the Batch API vs the synchronous API?**
**Short:** Use the Batch API for offline tasks tolerant of a 24-hour SLA at half price, and synchronous for anything user-facing.
Use Batch API when: (a) task is async/offline (overnight processing, daily reports), (b) latency tolerance is >1 hour, (c) cost matters and you can wait. Batch is 50% cheaper but has 24h SLA. Use synchronous for: any user-facing latency, real-time agents, interactive applications.

**Q: What is the right context compaction trigger and strategy?**
**Short:** Trigger compaction at 70 percent of a self-imposed token ceiling and summarize all but the last few tool results with Haiku.
Trigger at 70% of your working token budget, not of the model's raw context window. Every current Claude model, Haiku 5.5 included, exposes a 1M-token window, but agents rarely want to pay for a full million, so set a self-imposed ceiling (say 200K) and compact at 70% of that, 140K. Strategy: summarize all-but-the-last-4 tool result pairs into 5-10 bullet points using a cheaper model (Haiku). Replace the early conversation with the summary. Keep the most recent results verbatim since they're usually the most relevant for the next decision.

**Q: How do you decide which model to use in a cascade?**
**Short:** Route routine steps to a cheap model and reserve the most capable model for complex multi-step reasoning steps.
Static heuristic: routing/classification → Haiku (cheap, fast). Standard tool use → Sonnet (good balance). Complex multi-step reasoning and code generation → Opus, or a raised `effort` level on the same model. Dynamic: use a router LLM call (Haiku) to classify task difficulty, route to model. Most production systems use static heuristics for predictability.

**Q: What is the typical cost reduction from model cascading?**
**Short:** Model cascading typically cuts cost 60-80 percent when most tasks are easy enough for the cheapest tier.
60-80% if your task mix is 70-80% "easy" (handled by Haiku) and 20-30% "hard" (needs Sonnet/Opus). Compute the per-task cost across the mix vs all-Opus baseline. The savings come not just from cheaper model price but also from cheaper models being faster (lower latency, less wall-clock spent).

**Q: How do you attribute token cost to specific tool calls?**
**Short:** Log each tool's input and output size and correlate it against the usage delta on the following API call.
Wrap your tool execution layer with logging: tool_name, input_size, output_size, timestamp. After each agent run, correlate the tool calls with the request's usage.input_tokens delta. Tools whose outputs went into the conversation history are responsible for the additional tokens. Plot cost per tool type — typically file/document tools dominate.

**Q: Why is truncating tool outputs the most cost-effective optimization?**
**Short:** An untruncated tool output re-bills its full size on every remaining step, so truncating it saves cost multiplied by steps left.
Because tool outputs become permanent context for the rest of the agent loop. A 200KB file dump means EVERY subsequent LLM call pays input cost on those 200KB. Truncating to 50KB saves 150KB × N remaining iterations × input price. On a 10-step agent, a single 500KB read can cost $1.50+ if not truncated.

**Q: What's the cost difference between Anthropic ephemeral cache and 1-hour cache?**
**Short:** The one-hour cache costs twice as much to write but lasts twelve times longer than the five-minute ephemeral cache.
Ephemeral (5-min TTL) costs the standard 1.25× write / 0.1× read. 1-hour cache costs 2× write / 0.1× read — more expensive write but lasts 12× longer. Use 1-hour for system prompts that are stable across sessions; use ephemeral for conversation-specific prefixes.

**Q: How do you prevent prompt injection from causing cost explosions?**
**Short:** Combine a per-task cost cap, an iteration cap, a per-user daily cap, and output truncation as layered cost defenses.
(1) Hard cost cap per task. (2) Hard iteration cap (max_iterations=20). (3) Per-user daily cost cap (e.g., $5/day, configurable per tier). (4) Tool output truncation (50KB max). (5) Reject inputs >5K tokens from untrusted users. (6) Alert on per-user cost spikes (>3σ from rolling baseline). Defense in depth.

**Q: Does prompt caching work for the conversation history or only the system prompt?**
**Short:** Caching applies to any content block, so you can cache the system prompt, tools, and a stable conversation prefix together.
Both. You can add `cache_control: {"type": "ephemeral"}` to any content block. For agents: cache the system prompt always (most stable), cache the tools definition (also stable), and optionally cache the conversation history up through the last "checkpoint" (a stable point you don't expect to change). Up to 4 cache breakpoints per request on Anthropic.

**Q: What is the LiteLLM router and how does it help with cost?**
**Short:** LiteLLM is a proxy that enforces per-team budget caps, tracks spend, and fails over between LLM providers automatically.
LiteLLM is a proxy that sits in front of LLM APIs. It provides: (a) per-team and per-key budget caps (block requests when exceeded), (b) per-model spend tracking and reporting, (c) automatic failover between providers (e.g., Claude → an OpenAI GPT-5.4-tier model if Anthropic is rate-limited), (d) semantic caching (return cached response for similar prompts). Critical for multi-team enterprise deployments.

**Q: How do you forecast cost for a new agent feature?**
**Short:** Measure token usage across representative prototype tasks, then set the per-task budget at p95 plus a safety margin.
(1) Run 20-50 representative tasks through a prototype, capture actual token usage. (2) Compute mean/p50/p95/p99 cost per task. (3) Multiply by expected traffic. (4) Add 30% safety margin for prompt injections and edge cases. (5) Set per-task budget at p95 + 50%. Always re-measure after first week of production — real traffic differs from prototyping.

**Q: What's the production cost difference between caching enabled vs disabled?**
**Short:** Caching saves 60-75 percent on input cost for active sessions but gives little benefit when calls are sparse and TTL expires.
For typical agents with 2-3K-token system prompts and tools, caching saves 60-75% on input cost in active sessions. For agents called sparsely (one call per 30+ minutes), caching gives near-zero benefit because the 5-min TTL expires between calls. Use 1-hour cache TTL for sparse agents.

**Q: Server-side context editing or client-side compaction — which do you reach for first?**
**Short:** Reach for server-side context editing first since it drops old tool results without an extra summarization call.
Context editing, because it drops old tool results inside the API without the extra summarization call that compaction requires, and your client keeps the untouched history either way. Configure it with `context_management={"edits": [{"type": "clear_tool_uses_20250919", ...}]}` under the `context-management-2025-06-27` beta header: `trigger` sets the input-token or tool-use threshold that fires it, `keep` preserves the most recent N tool-use/result pairs, `exclude_tools` protects results you can never lose, and `clear_tool_inputs` decides whether the tool arguments go too. Cleared results are replaced by a placeholder so the model knows something was removed. The catch that decides the tradeoff is prompt caching: clearing invalidates the cached prefix from the edit point on, so an edit that reclaims 2K tokens while dumping a 100K-token cached prefix costs about $0.27 in re-billed input to save $0.006 at Sonnet rates — set `clear_at_least` high enough that each edit pays for its own cache re-write. Reach for compaction instead when you need the *content* of the old steps carried forward as a summary rather than deleted, which is the case for long research agents whose early findings still matter at the end.

---

## 13. Best Practices

1. Always set per-task cost cap and per-user daily cost cap; the second prevents one user from draining shared budget.
2. Always cache system prompt + tool definitions with `cache_control: {"type": "ephemeral"}` — single highest-ROI change.
3. Always truncate tool outputs at 50KB before adding to context; large outputs are the #1 cost sink.
4. Track usage fields on every API call: input_tokens, output_tokens, cache_creation_input_tokens, cache_read_input_tokens.
5. Use Haiku for routing/classification; Sonnet for tool use; Opus only for the hardest reasoning steps.
6. Trigger context compaction at 70% of window; summarize with a cheaper model.
7. For non-real-time workloads, use Batch APIs for 50% cost reduction.
8. Add observability: cost per task dashboards, alerts on cost spikes >3σ.
9. Run cost forecasting before launching: 20-50 representative tasks, p95 + 50% margin.
10. Replace `read_file(big_file)` with `read_file(big_file, grep=pattern)` — biggest practical optimization for code/data agents.

---

## 14. Case Study

**Customer Support Agent Cost Optimization (B2B SaaS)**

**Initial state (month 1)**: Sonnet 4.6-only agent, no caching, no compaction. Average task: 12 iterations, 80K cumulative input tokens, 6K output tokens. Cost per conversation: $0.33. Daily volume: 8K conversations. **Daily cost: $2,640. Monthly: $79,200.**

**Optimizations applied (month 2)**:

Savings below are *marginal* — each is measured against the state after the previous optimization was already in place, so they sum exactly to the total reduction rather than double-counting the same tokens.

1. **Prompt caching**: cached 3500-token system prompt + 1200-token tool definitions. Cache hit rate after 1 week: 92%. **Saved: $0.148/conversation.**

2. **Model cascade**: routing/classification on Haiku, tool use on Sonnet, only "complex resolution" on Opus. 78% of tasks resolved without Opus. **Saved: $0.060/conversation.**

3. **Tool output truncation**: capped CRM lookups at 30KB (was returning 100-300KB customer history). **Saved: $0.040/conversation.**

4. **Context compaction at 70%**: triggered on long debugging conversations. **Saved: $0.020/conversation.**

5. **Per-user daily cap**: $3/day per support session. Prevented one prompt-injection attack that would have cost $400 in one user-session.

**Final state (month 3)**:
- Cost per conversation: $0.33 → **$0.062 (81% reduction)**
- Daily cost: $2,640 → $496
- Monthly cost: $79,200 → **$14,880**
- Annual savings: ~$770,000

**Quality impact**: Customer satisfaction stayed within 1 point of baseline (CSAT 4.6 → 4.5). Resolution rate stayed flat at 73%. Latency improved slightly due to faster Haiku routing.

**Lessons**:
1. Prompt caching alone was 55% of total savings — single biggest lever.
2. Tool output truncation revealed that 70% of CRM context the agent was loading was never used.
3. Per-user cost cap caught a prompt injection within hours (vs would have been days of bill review).
4. Forecasting before optimization would have predicted ~$15K/month — within 1% of actual.
