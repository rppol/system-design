# Agentic Workflow Patterns

## 1. Concept Overview

Agentic workflow patterns are reusable structural blueprints for orchestrating LLMs in multi-step pipelines. Anthropic's "Building Effective Agents" taxonomy draws a sharp line: **workflows** are systems where LLMs complete predefined steps with fixed control flow determined by the developer, while **agents** are systems where the LLM itself dynamically decides the control flow at runtime.

This module focuses on the five canonical workflow patterns: prompt chaining, routing, parallelization, orchestrator-workers, and evaluator-optimizer. Each solves a different failure mode in naive single-prompt LLM calls — hallucination, cost inefficiency, latency, task complexity, and output quality respectively.

The patterns compose. A real production pipeline may chain a router into a parallelized sectioning step, which feeds an orchestrator-workers decomposition, evaluated by an evaluator-optimizer loop. Understanding each pattern independently is the prerequisite for combining them correctly.

---

## 2. Intuition

> **One-line analogy**: Agentic workflow patterns are to LLM systems what design patterns are to object-oriented code — proven structural solutions to recurring orchestration problems.

**Mental model**: Think of a single LLM call as a single function. A workflow is a program made of those functions. Prompt chaining is function composition. Routing is a switch statement. Parallelization is goroutines. Orchestrator-workers is a manager delegating to a team. Evaluator-optimizer is a code review loop. The difference from true agents: in workflows, the developer writes the control flow; the LLM only fills in content at each step.

**Why it matters**: Single-prompt LLM calls fail in predictable ways — they lose context on long inputs, they do too many things at once, they can't verify their own output, they use a frontier model for tasks a cheap-tier model handles fine. Each workflow pattern addresses exactly one of these failure modes with measurable, reproducible improvement.

**Key insight**: The most reliable LLM systems use the simplest pattern that works. Anthropic's guidance is explicit: start with a single prompt, then promote to a workflow only when you can articulate which failure mode you are solving. Complexity has real costs — 200-500ms latency per hop, token doubling in evaluator loops, debugging difficulty that scales with pattern depth.

---

## 3. Core Principles

**Predefined control flow over dynamic control flow**: In a workflow, an if/else in Python code decides what happens next. In an agent, the LLM decides. Workflows are auditable, reproducible, and debuggable. Agents are flexible but unpredictable. Choose workflows by default.

**One concern per LLM call**: Each step should do exactly one thing. "Extract entities, summarize, and classify sentiment" is three steps wearing one prompt's clothing. Breaking it into three calls adds latency but cuts hallucination by reducing cognitive load per call.

**Gates between steps**: Prompt chaining is not useful without gates — programmatic or LLM-based checks that verify the output of step N before passing it to step N+1. A gate that catches a malformed extraction at step 2 prevents cascading errors through steps 3, 4, and 5.

**Cheap models for routing, expensive models for reasoning**: The cost saving in a routing pattern comes entirely from using a small classifier on a cheap-tier model to decide which tasks go to a frontier model. Every worked cost example in this module uses one illustrative price pair — **$0.15 per 1M input tokens** (cheap tier) and **$5 per 1M input tokens** (frontier tier; Claude Opus 5.5 lists $4/1M input as of 2026-10-19). Substitute your own providers' rates before quoting any of these figures. If everything routes to the expensive model, you have added a step and gained nothing.

**Parallelization is not free**: Sectioning cuts wall-clock latency by less than N× and adds the cost of a merge call. Voting multiplies token cost by N and cuts no latency; plain code can count the votes. The gain must be worth the cost and the added merge logic.

**Evaluator-optimizer loops need termination conditions**: A generator-critic loop without a hard iteration cap will either loop forever on a hard task or converge trivially fast on an easy one. Production systems must define "good enough" and enforce a maximum round count (typically 3-5).

---

## 4. Types / Architectures / Strategies

### Pattern 1: Prompt Chaining

Sequential LLM calls where the output of step N becomes input to step N+1. Gates between steps validate intermediate outputs.

**Use case**: Long document processing, multi-stage writing, structured data extraction pipelines where each stage refines or transforms the prior output.

**Performance**: Each hop adds 200-500ms network + inference latency. On a 5-step chain with a frontier model, expect 1-2.5 seconds of added wall-clock time versus a single call. Hallucination rate on complex long-document tasks falls relative to a single monolithic prompt, because each LLM call operates on a smaller, cleaner input — no vendor publishes a general reduction figure, so measure it on your own eval set rather than quoting a number.

**Reliability compounds multiplicatively — the single most important number in this module.** A chain succeeds only if *every* step succeeds, so per-step reliabilities multiply:

```
  P(chain succeeds)  =  p_1 x p_2 x ... x p_n  =  p^n     (when every step is equally reliable)
```

**The idea behind it.** "A chain is not as reliable as its steps — it is as reliable as all of its steps *at once*, which is a much smaller number than anyone's intuition suggests."

The reason this deserves top billing is that "95% reliable" sounds like a good step and reads like a good system, and it is not. Human intuition averages; chains multiply. Everything else in this module — gates, retries, routing away from long chains — exists to fight this one exponent.

| Symbol | What it is |
|--------|------------|
| `p` | Per-step success rate. The chance one LLM call in the chain does its job correctly |
| `n` | Chain length. How many sequential steps must all succeed |
| `p^n` | End-to-end success rate. Multiply `p` by itself once per step |
| `1 - p^n` | End-to-end failure rate. What your users actually experience |

**Walk one example.** Take a step that is 95% reliable — a perfectly respectable LLM call — and lengthen the chain:

```
    n        p^n                          end-to-end     failure rate     1 in every
    1     0.95                               95.0%           5.0%           20 runs
    3     0.95 x 0.95 x 0.95                 85.7%          14.3%            7 runs
    5     0.95^5                             77.4%          22.6%            4 runs
   10     0.95^10                            59.9%          40.1%          2.5 runs
```

**A "95% reliable" step becomes a 60% reliable 10-step chain.** Nothing degraded. No step got worse. The five percent that each step throws away is simply charged ten times, and by the tenth hop four runs in ten have failed somewhere. This is why "our components are all above 95%" is not a statement about the system, and why the module's core guidance is to use the *shortest* pattern that works.

**Run it backwards to size a chain.** If you need 95% end-to-end across 10 steps, solve `p^10 = 0.95`:

```
  p  =  0.95^(1/10)  =  0.9949        <- every step must hit 99.49%, not 95%

  compare: p = 0.99  ->  0.99^10  = 90.4%    still misses the target
           p = 0.999 ->  0.999^10 = 99.0%    comfortably clears it
```

The target reliability of a *step* is far higher than the target reliability of the *system*, and it climbs as the chain lengthens. A team that specs "99% per step" and ships ten steps has quietly specced a 90% product.

**Why gates exist — the failure mode if you remove them.** A gate converts a silent failure into a caught one that can be retried, which raises the effective per-step reliability that feeds the exponent. Suppose a gate catches 80% of the 5% failures and the retry itself succeeds 95% of the time:

```
  effective p  =  0.95  +  0.05 x 0.80 x 0.95
               =  0.95  +  0.038
               =  0.988

  ungated:  0.95^10  = 59.9%
  gated:    0.988^10 = 88.6%      <- +28.7 points, from one cheap JSON parse per hop
```

The gate never touched the model or the prompt; it only stopped bad output from entering the next step. Because the improvement enters an exponent, a small per-step gain becomes a large end-to-end one — the same leverage that made the ungated chain so bad now works in your favour. Remove the gates and a chain does not merely fail more often; it fails *silently*, with step 3's malformed output being confidently elaborated by steps 4 through 10 (see Pitfall 4, error amplification).

```python
import anthropic
from typing import Optional

client = anthropic.Anthropic()

# 5.5 models put a thinking block first and count it against max_tokens,
# so every call reads the last content block.
def extract_entities(text: str) -> str:
    response = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=1024,
        messages=[{
            "role": "user",
            "content": f"Extract all named entities (people, organizations, locations) from the following text. Return a JSON array.\n\n{text}"
        }]
    )
    return response.content[-1].text

def gate_json_array(raw: str) -> Optional[list]:
    """Programmatic gate: parse JSON, return None on failure."""
    import json
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return parsed
        return None
    except json.JSONDecodeError:
        return None

def summarize_entities(entities: list) -> str:
    response = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=512,
        messages=[{
            "role": "user",
            "content": f"Given these entities: {entities}, write a two-sentence summary of the key actors involved."
        }]
    )
    return response.content[-1].text

def prompt_chain_pipeline(document: str) -> str | None:
    raw_entities = extract_entities(document)
    entities = gate_json_array(raw_entities)
    if entities is None:
        return None  # Gate failed — do not proceed
    summary = summarize_entities(entities)
    return summary
```

---

### Pattern 2: Routing

A classifier (LLM or programmatic) inspects the input and dispatches it to a specialized downstream handler. Each handler is optimized for its task type — model choice, system prompt, temperature, and max_tokens differ per route.

**Use case**: Customer support (billing vs technical vs general), document processing (contracts vs invoices vs emails), query complexity routing (simple lookups vs multi-hop reasoning).

**Cost reduction**: Routing 60% of queries to a cheap-tier model ($0.15/1M input tokens) and 40% to a frontier model ($5/1M input tokens) gives a blended cost of $0.15×0.6 + $5×0.4 = $2.09/1M tokens, versus $5/1M for all-frontier. That is a 58% cost reduction.

```python
import anthropic
from enum import Enum

client = anthropic.Anthropic()

class RouteType(Enum):
    SIMPLE = "simple"
    COMPLEX = "complex"
    CODE = "code"

def classify_query(query: str) -> RouteType:
    response = client.messages.create(
        model="claude-haiku-5-5",  # Cheap model for routing
        max_tokens=1024,
        output_config={"effort": "low"},
        messages=[{
            "role": "user",
            "content": (
                f"Classify this query into exactly one category: simple, complex, or code.\n"
                f"- simple: factual lookup, single-step answer\n"
                f"- complex: multi-step reasoning, synthesis across sources\n"
                f"- code: programming task, debugging, code generation\n\n"
                f"Query: {query}\n\nRespond with only one word."
            )
        }]
    )
    label = response.content[-1].text.strip().lower()
    try:
        return RouteType(label)
    except ValueError:
        return RouteType.COMPLEX  # Default to expensive model on ambiguity

def handle_simple(query: str) -> str:
    response = client.messages.create(
        model="claude-haiku-5-5",
        max_tokens=256,
        messages=[{"role": "user", "content": query}]
    )
    return response.content[-1].text

def handle_complex(query: str) -> str:
    response = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=2048,
        system="You are an expert analyst. Think step by step.",
        messages=[{"role": "user", "content": query}]
    )
    return response.content[-1].text

def handle_code(query: str) -> str:
    response = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=4096,
        system="You are an expert software engineer. Provide working, tested code.",
        messages=[{"role": "user", "content": query}]
    )
    return response.content[-1].text

def routing_pipeline(query: str) -> str:
    route = classify_query(query)
    handlers = {
        RouteType.SIMPLE: handle_simple,
        RouteType.COMPLEX: handle_complex,
        RouteType.CODE: handle_code,
    }
    return handlers[route](query)
```

---

### Pattern 3: Parallelization

Two sub-patterns:

**Sectioning**: Split a large input into N independent chunks, process all N in parallel, merge results. Latency drops from O(N) sequential to O(1) parallel (bounded by the slowest chunk). Cost stays the same.

**Voting**: Send the same prompt to the LLM N times (often with temperature > 0), collect N independent answers, pick the majority. Reduces variance on stochastic tasks; useful for classification, fact verification, and risk assessment. Cost multiplies by N.

**The speedup and cost arithmetic.** "Latency drops from O(N) to O(1)" is the headline; the real formula has two terms the headline hides:

```
  T_parallel  =  ceil(N / W) x T_chunk  +  T_merge       W = worker pool size
```

**Stated plainly.** "The chunks run in waves of W, each wave takes one chunk time, and then you pay the merge step in full, every time, no matter how many workers you own."

Both hidden terms bite in production. The `ceil(N/W)` says that a half-full last wave costs as much time as a full one, and that workers beyond N buy nothing. The `+ T_merge` says the merge is *serial*, so it sets a hard floor on latency that no amount of parallelism can go below.

| Symbol | What it is |
|--------|------------|
| `N` | Number of chunks the input was split into. 20 in the Big 4 contract example |
| `W` | Worker pool size. The `max_workers=8` in the thread-pool code in Section 6 |
| `T_chunk` | Wall-clock time to process one chunk. ~2 minutes for a 10-page contract section |
| `ceil(N/W)` | Number of *waves* the pool must run. 20 chunks, 8 workers = 3 waves |
| `T_merge` | The serial synthesis step. Cannot be parallelized — it needs all chunks |
| `speedup` | `T_sequential / T_parallel`. Always less than `N` |

**Walk one example.** The 200-page contract from Section 7: `N = 20` sections, `T_chunk = 2 min`, `T_merge = 1 min`, sequential baseline `20 x 2 = 40 min`:

```
    W      waves = ceil(N/W)    chunk time      + merge     total     speedup
    1            20             20 x 2 = 40 min     1        41 min     1.0x
    4             5              5 x 2 = 10 min     1        11 min     3.6x
    8             3              3 x 2 =  6 min     1         7 min     5.7x
   20             1              1 x 2 =  2 min     1         3 min    13.3x
  100             1              1 x 2 =  2 min     1         3 min    13.3x   <- no gain
```

**Two things to read off this table.** First, the `W = 20` row reproduces the "40 minutes to 3 minutes" claim in Section 7 — and it is a **13.3x speedup, not 20x**, because the 1-minute merge survives untouched. Second, the `W = 100` row is identical to `W = 20`: once `W >= N` every extra worker sits idle, and latency is pinned at `T_chunk + T_merge = 3 min` forever. That 3 minutes is the floor for this workload no matter what you spend.

**Why the merge term deserves its own name.** As `W` grows, the parallel term shrinks to one `T_chunk` and stops there, and `T_merge` does not shrink at all. So the maximum achievable speedup is `T_sequential / (T_chunk + T_merge)`, here `40 / 3 = 13.3x`, and it is decided entirely by the serial fraction. Doubling the merge to 2 minutes drops the ceiling to `40/4 = 10x` before you have written a line of concurrency code. Teams that model sectioning as a clean `N x` win consistently over-provision workers chasing a speedup the serial step has already made unreachable; the fix is always to shrink the merge (hierarchical merges, cheaper merge model), never to add workers.

**Cost is the mirror image.** Latency and cost move in opposite directions across the two sub-patterns, which is why they are separate patterns at all:

```
                    LLM calls made        token cost        wall-clock latency
  sequential          N  = 20                 1.00x            40 min
  sectioning          N + 1 = 21              1.05x             3 min    <- time win, cost flat
  voting (N=5)        N  =  5                 5.00x           ~1 call    <- cost hit, no time win
```

Sectioning splits *different* work across calls, so total tokens are unchanged and you pay only the merge — a 5% premium for a 13.3x latency win. Voting repeats the *same* work, so tokens multiply by `N` while latency stays flat at roughly one call (all `N` start together). Code counts the votes, so there is no sixth call. Sectioning buys latency with negligible cost; voting buys variance reduction with a 5x bill and buys no latency at all.

```python
import anthropic
import asyncio
from collections import Counter

client = anthropic.Anthropic()

# --- Sectioning ---

def summarize_chunk(chunk: str, chunk_index: int) -> str:
    response = client.messages.create(
        model="claude-haiku-5-5",
        max_tokens=512,
        messages=[{
            "role": "user",
            "content": f"Summarize this section concisely:\n\n{chunk}"
        }]
    )
    return response.content[-1].text

async def sectioning_pipeline(document: str, num_chunks: int = 4) -> str:
    chunk_size = -(-len(document) // num_chunks)  # round up, or the last characters are lost
    chunks = [document[i * chunk_size:(i + 1) * chunk_size] for i in range(num_chunks)]

    loop = asyncio.get_running_loop()
    tasks = [
        loop.run_in_executor(None, summarize_chunk, chunk, i)
        for i, chunk in enumerate(chunks)
    ]
    summaries = await asyncio.gather(*tasks)

    # Merge step
    merge_prompt = "\n\n".join(f"Section {i+1}: {s}" for i, s in enumerate(summaries))
    response = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=1024,
        messages=[{
            "role": "user",
            "content": f"Synthesize these section summaries into a single coherent summary:\n\n{merge_prompt}"
        }]
    )
    return response.content[-1].text

# --- Voting ---

def classify_once(text: str) -> str:
    response = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=1024,
        output_config={"effort": "low"},
        messages=[{
            "role": "user",
            "content": f"Is this text positive, negative, or neutral? Reply with one word.\n\n{text}"
        }]
    )
    return response.content[-1].text.strip().lower()

async def voting_pipeline(text: str, num_votes: int = 5) -> str:
    loop = asyncio.get_running_loop()
    tasks = [loop.run_in_executor(None, classify_once, text) for _ in range(num_votes)]
    votes: list[str] = await asyncio.gather(*tasks)
    majority, _ = Counter(votes).most_common(1)[0]
    return majority
```

---

### Pattern 4: Orchestrator-Workers

An orchestrator LLM receives the high-level task and dynamically decides how to decompose it — which subtasks to create, which workers to assign them to, and how to synthesize results. Workers are specialized LLM calls (or tool calls) that execute a single subtask and return structured output. The multi-agent generalization of this pattern — persistent worker agents, context isolation, delegation protocols — is covered in [Orchestrator-Worker Pattern](../multi_agent_systems/orchestrator_worker_pattern.md).

**Key distinction from prompt chaining**: In prompt chaining, the developer decides the decomposition statically. In orchestrator-workers, the LLM decides the decomposition dynamically at runtime. This is the first pattern where the LLM has real control flow authority.

**Use case**: Research synthesis, code generation across multiple files, complex analysis where the number and type of subtasks depends on input content.

```python
import anthropic
import json
from dataclasses import dataclass

client = anthropic.Anthropic()

@dataclass
class Subtask:
    task_id: str
    description: str
    worker_type: str  # "research" | "summarize" | "code"

@dataclass
class WorkerResult:
    task_id: str
    output: str

def orchestrate(objective: str) -> list[Subtask]:
    """Orchestrator: decompose objective into subtasks."""
    response = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=1024,
        messages=[{
            "role": "user",
            "content": (
                f"You are an orchestrator. Break this objective into 2-4 subtasks.\n"
                f"Return a JSON array of objects with fields: task_id (string), description (string), "
                f"worker_type (one of: research, summarize, code).\n\n"
                f"Objective: {objective}"
            )
        }]
    )
    raw = response.content[-1].text
    subtask_dicts = json.loads(raw)
    return [Subtask(**d) for d in subtask_dicts]

def execute_worker(subtask: Subtask) -> WorkerResult:
    """Worker: execute a single subtask."""
    system_prompts = {
        "research": "You are a research specialist. Provide factual, sourced analysis.",
        "summarize": "You are a summarization expert. Be concise and accurate.",
        "code": "You are a senior software engineer. Write production-quality Python.",
    }
    response = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=2048,
        system=system_prompts.get(subtask.worker_type, "You are a helpful assistant."),
        messages=[{"role": "user", "content": subtask.description}]
    )
    return WorkerResult(task_id=subtask.task_id, output=response.content[-1].text)

def synthesize(objective: str, results: list[WorkerResult]) -> str:
    """Orchestrator: synthesize worker outputs into final answer."""
    results_text = "\n\n".join(f"[{r.task_id}]: {r.output}" for r in results)
    response = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=2048,
        messages=[{
            "role": "user",
            "content": f"Synthesize these worker outputs into a final answer for: {objective}\n\n{results_text}"
        }]
    )
    return response.content[-1].text

def orchestrator_workers_pipeline(objective: str) -> str:
    subtasks = orchestrate(objective)
    results = [execute_worker(st) for st in subtasks]  # Can be parallelized
    return synthesize(objective, results)
```

---

### Pattern 5: Evaluator-Optimizer

A generator LLM produces an output. An evaluator LLM scores the output and provides structured feedback. The generator uses the feedback to produce an improved version. The loop continues until the evaluator approves or a maximum round count is reached.

**Convergence**: On well-defined tasks (code correctness, factual accuracy, style adherence), evaluator-optimizer loops converge in 2-4 rounds. On subjective tasks (creative writing quality), convergence is slower and the stopping criterion harder to define.

**Cost**: Each round doubles the token cost versus a single call (one generation + one evaluation). Three rounds = 6× the cost of a single call. Use this pattern only when quality improvement justifies the cost.

**The iteration-count arithmetic.** Cost and quality grow on different curves, which is the whole reason a cap exists:

```
  cost(r)     =  2r  x  cost(single call)          linear in rounds
  quality(r)  =  q_max - (q_max - q_0) x d^(r-1)   geometric approach to a ceiling
```

**What the formula is telling you.** "Each round costs the same as the one before it, but each round fixes a *fraction* of what is left wrong — so you pay in a straight line while you improve on a curve that flattens."

Two straight lines would justify looping forever; a line against a flattening curve guarantees a crossover point where the next round costs more than it is worth. That crossover is what "cap at 3-5 rounds" is a hard-coded approximation of.

| Symbol | What it is |
|--------|------------|
| `r` | Round number. One generation plus one evaluation per round. Round 1 makes the first draft |
| `2r` | Cost multiplier. Each round is 2 calls, so 3 rounds = 6x a single call |
| `q_0` | Quality of the first draft, before any feedback. Score out of 10 |
| `q_max` | The ceiling. The best the generator-evaluator pair can reach, ever |
| `d` | Fraction of the remaining gap that *survives* a round. `d = 0.5` means each round halves the gap |
| `1 - d` | Fraction of the remaining gap each round actually closes |

**Walk one example.** First draft scores 6.0, the pair tops out at 9.5, each round closes half the remaining gap (`d = 0.5`), approval threshold is 8:

```
   r    gap before    closed this round    score after    cost      gain/round
   1        -                -                6.00        2x           -
   2       3.50            1.750              7.75        4x         +1.75
   3       1.750           0.875              8.63        6x         +0.88   <- crosses 8
   4       0.875           0.438              9.06        8x         +0.44
   5       0.438           0.219              9.28       10x         +0.22
   6       0.219           0.109              9.39       12x         +0.11

   rounds 2-3:  +2.63 points for 4x extra cost   =  0.66 points per unit cost
   rounds 4-6:  +0.77 points for 6x extra cost   =  0.13 points per unit cost
```

**Round 4 onward is a 5x worse deal than rounds 2-3.** Each round's gain is exactly half the previous round's, so the marginal return halves every iteration while the marginal cost stays flat at 2x. That is the arithmetic behind "converges in 2-4 rounds" — not that the loop stops improving at round 4, but that it stops improving *enough*. Note also that the threshold of 8 is cleared at round 3 and every later round is spent buying quality nobody asked for.

**Why the cap must be hard, not adaptive.** The model above is the well-behaved case, where `d < 1` and the loop converges. Two real failure modes break it, and both are unbounded:

```
  d = 1.0   evaluator's criteria shift each round; gap never closes
            r = 1..inf, score oscillates 7.4 / 7.6 / 7.4 ...   -> infinite cost, no gain

  d < 1 but q_max < threshold   pair simply cannot reach 8
            r = 10:  9.5-point ceiling never applies; score creeps to 7.9 and stalls
            -> loop runs to timeout on every hard input
```

A cap on *rounds* is the only termination condition that holds in both cases, because it does not depend on the evaluator being right. Remove it — the classic version of this bug is `while not approved:` — and a single hard or ambiguous input consumes cost without bound (see Pitfall 1). The companion rule is to keep the best-scoring output seen so far and return it on timeout, since without that the loop can terminate on a round that scored *worse* than an earlier one.

```python
import anthropic
from dataclasses import dataclass

client = anthropic.Anthropic()

@dataclass
class EvaluationResult:
    approved: bool
    score: int  # 1-10
    feedback: str

def generate(task: str, previous_feedback: str = "") -> str:
    feedback_section = f"\n\nPrevious feedback to address:\n{previous_feedback}" if previous_feedback else ""
    response = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=2048,
        messages=[{
            "role": "user",
            "content": f"Complete this task:{feedback_section}\n\nTask: {task}"
        }]
    )
    return response.content[-1].text

def evaluate(task: str, candidate_output: str) -> EvaluationResult:
    response = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=512,
        messages=[{
            "role": "user",
            "content": (
                f"Evaluate this output for the given task.\n"
                f"Task: {task}\n"
                f"Output: {candidate_output}\n\n"
                f"Return JSON with fields: approved (bool), score (int 1-10), feedback (string).\n"
                f"Set approved=true only if score >= 8."
            )
        }]
    )
    import json
    data = json.loads(response.content[-1].text)
    return EvaluationResult(**data)

def evaluator_optimizer_pipeline(
    task: str,
    max_rounds: int = 4,
) -> tuple[str, int]:
    """Returns (final_output, rounds_taken)."""
    current_output = generate(task)
    for round_num in range(1, max_rounds + 1):
        evaluation = evaluate(task, current_output)
        if evaluation.approved or round_num == max_rounds:
            return current_output, round_num  # Approved, or the best effort at the cap
        current_output = generate(task, previous_feedback=evaluation.feedback)
```

---

## 5. Architecture Diagrams

### Prompt Chaining

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}, 'theme': 'dark'}}%%
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    IN["Input"]
    S1["Step 1\nLLM"]
    G1{"Gate\ncheck"}
    S2["Step 2\nLLM"]
    G2{"Gate\ncheck"}
    S3["Step 3\nLLM"]
    OUT["Output"]
    ERR["Error / retry / fallback"]

    IN --> S1 --> G1
    G1 -->|"pass"| S2 --> G2
    G2 -->|"pass"| S3 --> OUT
    G1 -->|"fail"| ERR
    G2 -->|"fail"| ERR

    class IN,OUT io
    class S1,S2,S3 frozen
    class G1,G2 mathOp
    class ERR lossN
```

---

### Routing

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}, 'theme': 'dark'}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    IN["Input"]
    CLS["Classifier\n(claude-haiku-5-5 / gpt-6-luna)"]
    RA["Route A\ncheap model"]
    RB["Route B\nmid model"]
    RC["Route C\nexpensive model"]
    OUT["Output"]

    IN --> CLS
    CLS -->|"simple"| RA
    CLS -->|"moderate"| RB
    CLS -->|"complex"| RC
    RA & RB & RC --> OUT

    class IN,OUT io
    class CLS mathOp
    class RA,RB,RC frozen
```

---

### Parallelization — Sectioning

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}, 'theme': 'dark'}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    DOC["Document"]
    C1["Chunk 1"] & C2["Chunk 2"] & C3["Chunk 3"] & C4["Chunk 4"]
    L1["LLM"] & L2["LLM"] & L3["LLM"] & L4["LLM"]
    MERGE["Merge LLM"]
    OUT["Output"]

    DOC --> C1 & C2 & C3 & C4
    C1 --> L1
    C2 --> L2
    C3 --> L3
    C4 --> L4
    L1 & L2 & L3 & L4 --> MERGE --> OUT

    class DOC,OUT io
    class C1,C2,C3,C4 mathOp
    class L1,L2,L3,L4,MERGE frozen
```

Chunks run in parallel with the same wall-clock time; chunk count is a parameter, not a fixed 4.

---

### Parallelization — Voting

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}, 'theme': 'dark'}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    IN["Input"]
    L1["LLM (temp > 0)"] & L2["LLM (temp > 0)"] & L3["LLM (temp > 0)"] & L4["LLM (temp > 0)"] & L5["LLM (temp > 0)"]
    VOTE["Majority vote"]
    OUT["Output: A (3/5)"]

    IN --> L1 & L2 & L3 & L4 & L5
    L1 & L2 & L3 & L4 & L5 --> VOTE --> OUT

    class IN,OUT io
    class L1,L2,L3,L4,L5 frozen
    class VOTE mathOp
```

Self-consistency (Wang et al., ICLR 2023) reports absolute gains of +3.9% to +17.9% across reasoning benchmarks — +17.9% GSM8K, +12.2% AQuA, +11.0% SVAMP, +6.4% StrategyQA, +3.9% ARC-challenge; cost = N × tokens per call.

---

### Orchestrator-Workers

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}, 'theme': 'dark'}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    OBJ["Objective"]
    ORCH["Orchestrator LLM\n(decomposes dynamically)"]
    W1["Worker LLM\n(specialised)"] & W2["Worker LLM\n(specialised)"] & W3["Worker LLM\n(specialised)"]
    SYNTH["Synthesizer LLM\n(reassembles)"]
    FINAL["Final output"]

    OBJ --> ORCH
    ORCH --> W1 & W2 & W3
    W1 & W2 & W3 --> SYNTH --> FINAL

    class OBJ,FINAL io
    class ORCH,SYNTH base
    class W1,W2,W3 frozen
```

---

### Evaluator-Optimizer

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}, 'theme': 'dark'}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    TASK["Task"]
    GEN["Generator LLM"]
    CAND["Candidate output"]
    EVAL["Evaluator LLM"]
    DONE{"Pass?"}
    FINAL["Final output"]

    TASK --> GEN --> CAND --> EVAL --> DONE
    DONE -->|"PASS"| FINAL
    DONE -->|"FAIL\n(+ feedback)"| GEN

    class TASK,FINAL,CAND io
    class GEN,EVAL frozen
    class DONE mathOp
```

---

## 6. How It Works — Detailed Mechanics

### Prompt Chaining — Latency Budget

Each LLM hop adds:
- Network round-trip: ~20-50ms (same region)
- Time-to-first-token: ~100-300ms for claude-haiku-5-5 at `effort: low`; claude-opus-5-5 always runs adaptive thinking (default effort `medium`), so its first text token waits for the thinking pass, on top of ~300-600ms of base TTFT
- Generation time: ~10-30ms per output token at claude-haiku-5-5 speeds, and thinking tokens count as output tokens for both time and `max_tokens`

A 5-step chain with claude-opus-5-5 at each step: 5 × (TTFT + thinking + generation) = 2-4 seconds of pure inference latency at `effort: low`, and more at the default `medium`, before any application logic. Set effort per step: chain steps that only reformat or extract rarely need more than `low`.

Gate implementation — the two patterns:

```python
import json
from typing import Any

# Pattern A: Programmatic gate (fast, zero cost)
def parse_json_gate(raw: str, expected_keys: list[str]) -> dict[str, Any] | None:
    try:
        data = json.loads(raw)
        if all(k in data for k in expected_keys):
            return data
        return None
    except (json.JSONDecodeError, TypeError):
        return None

# Pattern B: LLM gate (flexible; ~$0.0001 per check with claude-haiku-5-5:
# ~500 input tokens at $0.10 per 1M plus ~100 thinking and output tokens at $0.50 per 1M)
def llm_gate(output: str, criteria: str) -> bool:
    client = anthropic.Anthropic()
    response = client.messages.create(
        model="claude-haiku-5-5",
        max_tokens=1024,
        output_config={"effort": "low"},
        messages=[{
            "role": "user",
            "content": f"Does this output satisfy: {criteria}\nOutput: {output}\nAnswer yes or no."
        }]
    )
    return response.content[-1].text.strip().lower().startswith("yes")
```

### Routing — Classifier Accuracy Impact on Cost

If the classifier has 90% accuracy and misroutes 10% of simple queries to the expensive model:
- 60% simple queries: 10% misrouted → 6% sent to expensive model unintentionally
- Effective distribution: 54% cheap + 46% expensive
- Blended cost: $0.15×0.54 + $5×0.46 = $2.38/1M vs $2.09/1M at 100% accuracy

Classifier accuracy matters. A 5% improvement in routing accuracy can save 10-15% of inference cost in high-volume systems.

**What this actually says.** "Your bill is not set by what your queries *are* — it is set by what your classifier *thinks* they are, and every misread simple query gets billed at the expensive model's rate."

The framing that matters is that the classifier sits upstream of the pricing. A router with 90% accuracy is not 10% wrong about cost; it is wrong in a direction that is 33x more expensive per unit, so a small accuracy error produces a disproportionate cost error.

| Symbol | What it is |
|--------|------------|
| `f_simple` | Share of traffic that genuinely needs only the cheap model. 60% above |
| `a` | Classifier accuracy. 0.90 in the worked figures above |
| `1 - a` | Misroute rate. The 10% that lands on the wrong model |
| `c_cheap` | Cheap model price. $0.15 per 1M tokens |
| `c_exp` | Expensive model price. $5 per 1M tokens — a **33x** ratio |
| `blended` | `c_cheap x share_cheap + c_exp x share_exp`. What you are actually billed |

**Walk one example.** Reproducing the numbers above step by step:

```
  traffic mix                     60% simple            40% complex
  classifier at a = 0.90

  simple routed correctly    0.60 x 0.90 = 0.54  -> cheap
  simple MISrouted           0.60 x 0.10 = 0.06  -> expensive     <- the leak
  complex (assumed correct)              = 0.40  -> expensive

  share_cheap = 0.54          share_expensive = 0.06 + 0.40 = 0.46

  blended  = $0.15 x 0.54  +  $5 x 0.46
           = $0.081        +  $2.300
           = $2.381 per 1M

  perfect router (a = 1.00):
           = $0.15 x 0.60  +  $5 x 0.40  =  $0.09 + $2.00  =  $2.090 per 1M

  overpayment from 10% misrouting = $0.291 per 1M = 13.9% above the floor
```

Six percent of all traffic moved to a model costing 33x more, and that alone is a 13.9% surcharge on the entire bill.

**When the "5% accuracy = 10-15% savings" rule holds.** Push accuracy from 90% to 95% and rerun the same arithmetic, at two traffic mixes:

```
  mix 60/40 (the example above)       a = 0.90     a = 0.95     saving
    share_cheap / share_expensive     0.54/0.46    0.57/0.43
    blended per 1M                      $2.381       $2.236      6.1%

  mix 80/20 (high-volume assistant)   a = 0.90     a = 0.95     saving
    share_cheap / share_expensive     0.72/0.28    0.76/0.24
    blended per 1M                      $1.508       $1.314     12.9%
```

The rule of thumb is a statement about *traffic shape*, not about classifiers. The savings scale with how much simple traffic there is to misroute — at a 60/40 mix the same 5-point accuracy gain returns 6.1%, while the 80/20 mix typical of high-volume assistants returns 12.9%, landing squarely in the quoted 10-15%. Before funding classifier work, check your mix: on complex-heavy traffic there is very little to win, because most queries belong on the expensive model anyway.

**Why the other error direction is missing from this arithmetic — and why that is the dangerous one.** The calculation above only counts simple-to-expensive misroutes. The reverse error, a complex query routed to the cheap model, makes the bill go *down*:

```
  two-sided errors, 60/40 mix, a = 0.90
    simple  -> cheap      0.60 x 0.90 = 0.54
    simple  -> expensive  0.60 x 0.10 = 0.06
    complex -> expensive  0.40 x 0.90 = 0.36
    complex -> cheap      0.40 x 0.10 = 0.04        <- cheaper, and WRONG

    blended = $0.15 x 0.58 + $5 x 0.42 = $0.087 + $2.100 = $2.187 per 1M

  $2.187 < $2.381    the "better" bill contains 4% of queries answered badly
```

Cost went down and quality went down together. This is the single most treacherous property of routing: the two error directions have opposite signs on the metric most teams watch. A router that has silently drifted toward under-routing looks like a cost win on the dashboard and shows up only as degraded answers, with no error, no exception, and no retry — the silent-misclassification failure documented in Pitfall 2. Never tune a router on blended cost alone; hold accuracy on a labelled set and read cost as a secondary metric.

### Parallelization — Thread Pool Sizing

Python's `concurrent.futures.ThreadPoolExecutor` for I/O-bound LLM calls:

```python
import anthropic
from concurrent.futures import ThreadPoolExecutor, as_completed

client = anthropic.Anthropic()

def parallel_section_summarize(chunks: list[str], max_workers: int = 8) -> list[str]:
    """
    max_workers=8 is safe for most Anthropic tier limits.
    Anthropic RPM for claude-haiku-5-5 (2026-10-19): 1,000 on Start, 5,000 on Build,
    10,000 on Scale.
    At 8 parallel workers with ~500ms per call: 8/0.5s = 16 RPS = 960 RPM — right at
    the Start-tier ceiling, comfortable on Build or Scale. Size max_workers against
    your own tier, not this default.
    """
    def summarize(args: tuple[int, str]) -> tuple[int, str]:
        idx, chunk = args
        response = client.messages.create(
            model="claude-haiku-5-5",
            max_tokens=512,
            messages=[{"role": "user", "content": f"Summarize:\n{chunk}"}]
        )
        return idx, response.content[-1].text

    results: dict[int, str] = {}
    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        futures = {executor.submit(summarize, (i, c)): i for i, c in enumerate(chunks)}
        for future in as_completed(futures):
            idx, summary = future.result()
            results[idx] = summary

    return [results[i] for i in range(len(chunks))]
```

### Evaluator-Optimizer — Structured Feedback Protocol

The evaluator must return machine-parseable feedback for the generator to act on:

```python
import anthropic
import json
from dataclasses import dataclass

client = anthropic.Anthropic()

@dataclass
class StructuredFeedback:
    score: int          # 1-10
    approved: bool      # True if score >= threshold
    issues: list[str]   # Specific problems to fix
    suggestions: list[str]  # Concrete improvement actions

def evaluate_structured(task: str, output: str, threshold: int = 8) -> StructuredFeedback:
    response = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=1024,
        messages=[{
            "role": "user",
            "content": (
                f"Evaluate this output against the task. Return JSON only.\n"
                f"Schema: {{score: int, issues: [str], suggestions: [str]}}\n"
                f"Task: {task}\nOutput: {output}"
            )
        }]
    )
    data = json.loads(response.content[-1].text)
    return StructuredFeedback(
        score=data["score"],
        approved=data["score"] >= threshold,
        issues=data.get("issues", []),
        suggestions=data.get("suggestions", []),
    )
```

### Prompt Caching — the Discount Every Pattern Is Eligible For

Section 3 states that parallelization "multiplies token cost by N." That is the *uncached* bill. Every pattern in this module re-sends a large, byte-identical prefix: the same system prompt down each routed branch, the same source document across every section of a fan-out, the entire prior draft on every evaluator round. Cached, those tokens are billed at a fraction of the input rate.

The rates are the whole calculation. Anthropic: cache **reads cost 0.1x** the base input rate on most models (0.05x on Opus 5.5 and Sonnet 5.5, 0.025x on Fable 5.1; the worked numbers below use 0.1x), a cache **write costs 1.25x** at the default 5-minute TTL (2x for the 1-hour TTL), with up to 4 explicit `cache_control` breakpoints per request. OpenAI: automatic, no code change, on prompts of **1,024 tokens or more**, and only on an **exact prefix match**.

```
  Voting, N branches over a shared 20,000-token document, $5 per 1M input

  uncached  :  N x 20,000 tokens                        N =  5 -> $0.500
  cached    :  1 write (x1.25) + (N-1) reads (x0.1)     N =  5 -> $0.165  (3.0x)
                                                        N = 10 -> $0.215  (4.7x)

  effective multiplier :  1.25 + 0.1(N - 1)   instead of   N

  the marginal branch costs 0.1x, so the ratio IMPROVES with N -- the
  opposite of the linear intuition the pattern is usually costed with
```

The same rewrite applies to the evaluator-optimizer loop, where every round re-sends everything before it: caching bills the re-sent part of that quadratic growth at the read rate, and it is what makes a 5-round loop affordable at all.

<!-- clip cold-fan-out-writes-five-times -->

Three traps, in the order teams hit them:

- **A concurrent fan-out races its own cache write.** Fire all `N` branches at once on a cold prefix and every one of them is a *write* at 1.25x — `1.25N` against an uncached `N`, a 25% loss for enabling caching. Warm the prefix first with one cheap call (Anthropic supports `max_tokens: 0` pre-warming), or let the router's own call establish it, then fan out. A cache entry is ready only after the first response starts, so wait for that.
- **Anything volatile at the top of the prompt destroys every hit.** A timestamp, a request ID or a reshuffled few-shot block invalidates the prefix for all branches. Anthropic invalidates hierarchically — `tools` -> `system` -> `messages` — so editing one tool description drops the entire cache. Put stable content first, volatile content last.
- **Router branches only share a cache if they share a prefix.** Shared instructions must come *before* the branch-specific ones, or each route pays its own write.

Verify rather than assume: check `cache_creation_input_tokens` and `cache_read_input_tokens` on the response. Both zero means caching silently did not apply — usually a prompt under the model's minimum cacheable length.

---

## 7. Real-World Examples

The first five entries below are **illustrative deployment shapes**, not published case studies — the pattern and the architecture are what generalize; treat every number as a worked example to be re-measured on your own workload, not as a vendor-reported result. Only the orchestrator-workers entry names a real, publicly documented product.

**Prompt chaining**: invoice-processing pipelines at payment platforms. Step 1 extracts raw fields from PDF text. Step 2 normalizes currencies and dates. Step 3 validates totals (programmatic gate — no LLM needed). Step 4 maps to internal account codes. Each step's LLM operates on clean, structured input from the prior step rather than raw PDF text, which is where the reduction in numeric-field hallucination comes from.

**Routing**: customer-support ticket triage. A claude-haiku-5-5 classifier routes incoming tickets: billing questions go to a RAG system over billing docs without touching an LLM for generation; technical issues go to claude-opus-5-5 with a technical system prompt; general questions go to claude-haiku-5-5. Because roughly two thirds of tickets never touch the expensive model, and Haiku 5.5 input costs 1/40 of Opus 5.5 on short prompts, blended inference cost falls by roughly two thirds with no drop in CSAT.

**Parallelization — sectioning**: legal document review at a large professional-services firm. A 200-page contract is split into 20 sections of ~10 pages each. All 20 sections are reviewed in parallel by claude-opus-5-5. Wall-clock time drops from ~40 minutes sequential to ~3 minutes parallel — the 13.3x speedup derived in Section 4, not 20x, because the merge step is serial. The merge step synthesizes risk flags across sections.

**Parallelization — voting**: medical coding at a health insurer. The same clinical note is sent to claude-opus-5-5 five times at default sampling (5.5 models reject `temperature`, so vote diversity comes from default sampling and adaptive thinking). The majority ICD-10 code across five votes is accepted. Majority voting reduces sampling variance on borderline codes; the published self-consistency result it rests on is Wang et al. (ICLR 2023), which reports +3.9% to +17.9% absolute across reasoning benchmarks. Cost: 5× per coding decision, justified by audit cost avoidance.

**Orchestrator-workers**: GitHub's Copilot coding agent (GA since September 2025; it succeeded the Copilot Workspace technical preview, which GitHub sunset on 30 May 2025). A user describes a feature or assigns an issue. The agent plans which files to edit, what each edit should accomplish, and what tests to write, executes the edits in a cloud environment, and opens a pull request for review.

**Evaluator-optimizer**: long-form marketing-copy generation. A generator produces a 2,000-word post. An evaluator scores it on keyword density, readability (Flesch Reading Ease target 60-70 — the 0-100 "plain English" scale, not the Flesch-Kincaid grade-level score), and brand tone adherence. Well-tuned loops of this shape approve in 2-3 rounds; posts that skip the loop are rejected by human editors noticeably more often.

---

## 8. Tradeoffs

| Pattern | Reliability | Cost | Latency | Complexity | Best for |
|---|---|---|---|---|---|
| Single prompt | Low (baseline) | Low (1x) | Low (~400ms) | Minimal | Simple tasks |
| Prompt chaining | High (gates catch errors) | Medium (Nx model calls) | Medium (+200-500ms/hop) | Low-Medium | Sequential refinement, long docs |
| Routing | Medium (classifier errors propagate) | Low-Medium (60-70% cost reduction possible) | Low (+1 cheap call) | Low | Mixed-complexity workloads |
| Parallelization (sectioning) | Medium (merge can fail) | Slightly above sequential (+1 merge call) | Low (speedup always < N — see Section 4) | Medium | Large input processing |
| Parallelization (voting) | High (variance reduction) | High (Nx cost) | Low (same as single) | Medium | High-stakes classification |
| Orchestrator-workers | High (dynamic decomposition) | High (orchestrator + workers) | Medium-High (coordination overhead) | High | Complex, variable-structure tasks |
| Evaluator-optimizer | Very High (iterative correction) | Very High (2-6x per loop) | High (+1-3 extra rounds) | Medium | Quality-critical generation |

**Reliability vs cost frontier**: Routing is the best efficiency play. Evaluator-optimizer is the best quality play. Prompt chaining is the best reliability play for tasks with natural sequential structure. Voting is best when cost is secondary and variance reduction is the goal.

**Latency characteristics**:
- Routing adds exactly 1 cheap LLM call (~100-200ms with claude-haiku-5-5 at `effort: low`)
- Sectioning parallelization: latency = max(chunk latencies) + merge, not sum
- Evaluator-optimizer: each additional round adds 1 generation + 1 evaluation = ~800ms-2s per round with claude-opus-5-5 at `effort: low`, longer at the default `medium`

---

## 9. When to Use / When NOT to Use

### Prompt Chaining

Use when:
- The task has a natural sequential structure where each stage's output is the next stage's input
- A single prompt would require the LLM to do too many things simultaneously
- Long documents cause context confusion in single-call approaches
- You need programmatic validation of intermediate outputs (e.g., JSON parsing, numeric sanity checks)

Do NOT use when:
- The task is simple enough for a single well-engineered prompt
- Steps have strong inter-dependencies (output of step 3 depends on output of step 1 AND step 2)
- Latency budget does not allow N sequential hops

### Routing

Use when:
- Input distribution has clearly distinct categories with different cost/quality requirements
- At least 30% of traffic can be handled by a cheaper model
- Categories are crisp enough for a classifier to distinguish with >85% accuracy

Do NOT use when:
- All queries are uniformly complex (routing overhead without savings)
- Categories are fuzzy or heavily overlapping
- Misrouting consequences are severe (critical queries downgraded to cheap model)

### Parallelization — Sectioning

Use when:
- Input is large enough to benefit from chunking (>10K tokens)
- Chunks are genuinely independent (no cross-reference needed mid-processing)
- Latency reduction is more important than cost

Do NOT use when:
- Chunks have strong inter-dependencies (narrative continuity, cross-references)
- System is already at API rate limit
- Input is small enough for a single context window

### Parallelization — Voting

Use when:
- Task is stochastic and high-stakes (medical coding, legal classification, financial risk)
- Single-call variance is the primary problem (not bias)
- Cost increase is justified by downstream error cost

Do NOT use when:
- Task has one correct output and a deterministic checker (a test, schema or exact-match rule): run one call and verify it, rather than voting. Do not count on temperature=0 to make N calls agree — greedy decoding is not reproducible across batches and hardware, and current Claude models (Opus 5.5, Sonnet 5.5, Haiku 5.5) reject a temperature setting altogether
- N votes agree with each other but are all wrong (systematic bias — voting does not fix this)
- Budget is constrained

### Orchestrator-Workers

Use when:
- Task complexity and structure vary significantly across inputs (not predictable in advance)
- Multiple specialized capabilities are needed
- The decomposition itself requires intelligence

Do NOT use when:
- Task structure is fixed and known in advance (use prompt chaining instead — it is simpler and cheaper)
- Orchestrator LLM consistently decomposes tasks the same way (sign that the structure should be hardcoded)

### Evaluator-Optimizer

Use when:
- Output quality is measurable and the evaluation criteria can be articulated precisely
- The improvement from iteration is worth 2-6× the cost increase
- Tasks have a clear "good enough" threshold

Do NOT use when:
- Evaluation criteria are subjective and inconsistent (the evaluator will give conflicting feedback across rounds)
- The task is simple (evaluator will approve round 1 anyway — wasted cost)
- Latency budget cannot accommodate extra rounds

---

## 10. Common Pitfalls

### Pitfall 1: Missing termination condition in evaluator-optimizer

**Broken code** — infinite loop risk:

```python
# BROKEN
def broken_evaluator_optimizer(task: str) -> str:
    output = generate(task)
    while True:  # No termination condition
        evaluation = evaluate(task, output)
        if evaluation.approved:
            return output
        output = generate(task, previous_feedback=evaluation.feedback)
    # If evaluator never approves (e.g., contradictory criteria), this runs forever
```

**Fixed code** — hard cap on rounds:

```python
# FIX
def fixed_evaluator_optimizer(task: str, max_rounds: int = 4) -> str:
    output = generate(task)
    for round_num in range(1, max_rounds + 1):
        evaluation = evaluate(task, output)
        if evaluation.approved or round_num == max_rounds:
            return output  # Approved, or the best effort at the cap: never hang
        output = generate(task, previous_feedback=evaluation.feedback)
```

Incident pattern (illustrative composite, not a published incident): a content moderation pipeline ran an evaluator-optimizer loop without a cap. An adversarial input caused the evaluator to produce contradictory feedback on alternating rounds. The loop ran for dozens of rounds until the request timed out at the API gateway, triggering a cascade of retries.

---

### Pitfall 2: Routing classifier failure mode — silent misclassification

**Broken code** — misclassification raises an exception instead of degrading gracefully:

```python
# BROKEN
def broken_router(query: str) -> str:
    label = classify_text(query)  # Your own LLM call. It returns the raw label, such as "UNKNOWN"
    handlers = {
        "simple": handle_simple,
        "complex": handle_complex,
    }
    return handlers[label](query)  # KeyError on "UNKNOWN" — crashes the pipeline
```

**Fixed code** — safe default route:

```python
# FIX
def fixed_router(query: str) -> str:
    label = classify_text(query)
    handlers = {
        "simple": handle_simple,
        "complex": handle_complex,
    }
    handler = handlers.get(label, handle_complex)  # Default to expensive model on unknown
    return handler(query)
```

Incident pattern (illustrative composite, not a published incident): a classifier fine-tuned on English inputs was deployed to a multilingual support pipeline. Non-English inputs returned label "other" — not in the handlers dict — causing a KeyError on a large share of queries until the bug was caught.

---

### Pitfall 3: Parallelization with shared mutable state

**Broken code** — results collected in completion order, not input order. Note the failure mode precisely: `list.append` *is* atomic in CPython (it compiles to a single bytecode executed under the GIL, and remains thread-safe in the free-threaded builds), so the list itself is never corrupted. What breaks is the mapping from chunk index to result, which silently scrambles any downstream merge that assumes positional order:

```python
# BROKEN
results = []  # Shared mutable list

def broken_parallel(chunks: list[str]) -> list[str]:
    import threading

    def process(chunk: str) -> None:
        result = call_llm(chunk)
        results.append(result)  # list.append IS atomic in CPython (single bytecode under
                                # the GIL; still safe in free-threaded builds) — nothing
                                # is corrupted. The bug is ORDER: appends land in
                                # completion order, so results no longer line up with chunks.

    threads = [threading.Thread(target=process, args=(c,)) for c in chunks]
    for t in threads: t.start()
    for t in threads: t.join()
    return results  # Order is non-deterministic
```

<!-- clip fast-chunks-land-in-the-wrong-slots -->

**Fixed code** — index-keyed results dict or ThreadPoolExecutor with futures:

```python
# FIX
from concurrent.futures import ThreadPoolExecutor

def fixed_parallel(chunks: list[str]) -> list[str]:
    def process(args: tuple[int, str]) -> tuple[int, str]:
        idx, chunk = args
        return idx, call_llm(chunk)

    with ThreadPoolExecutor(max_workers=8) as executor:
        futures = list(executor.map(process, enumerate(chunks)))

    return [result for _, result in sorted(futures, key=lambda x: x[0])]
```

---

### Pitfall 4: Prompt chaining without gates — error amplification

**Broken code** — malformed step-1 output silently corrupts step 2:

```python
# BROKEN
def broken_chain(document: str) -> str:
    entities_json = extract_entities(document)  # May return malformed JSON
    summary = summarize_entities(entities_json)  # Receives "{error: ...}" as input
    return summary  # Summary is about an error message, not the document
```

**Fixed code** — gate between every step:

```python
# FIX
def fixed_chain(document: str) -> str | None:
    entities_json = extract_entities(document)
    entities = gate_json_array(entities_json)
    if entities is None:
        return None  # Fail fast rather than propagate garbage
    summary = summarize_entities(entities)
    return summary
```

---

### Pitfall 5: Orchestrator producing non-parseable decompositions

The orchestrator LLM will sometimes return decompositions in prose instead of JSON, especially on novel inputs or when context length is high.

**Fix**: Explicitly validate the JSON schema of the orchestrator's output before dispatching to workers. Use a Pydantic model or manual key validation. On parse failure, retry the orchestration step once with an explicit reminder:

```python
import anthropic
import json

client = anthropic.Anthropic()

def safe_orchestrate(objective: str, retry: bool = True) -> list[dict] | None:
    response = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=1024,
        messages=[{
            "role": "user",
            "content": (
                f"Break this into subtasks. Return ONLY a JSON array, no prose.\n"
                f"Each object must have: task_id (str), description (str), worker_type (str).\n"
                f"Objective: {objective}"
            )
        }]
    )
    try:
        return json.loads(response.content[-1].text)
    except json.JSONDecodeError:
        if retry:
            return safe_orchestrate(objective + " (respond with JSON only)", retry=False)
        return None
```

---

## 11. Technologies & Tools

**Anthropic SDK (Python)**
- `anthropic.Anthropic()` — synchronous client; `anthropic.AsyncAnthropic()` — async client
- `client.messages.create()` — standard call; use `stream=True` for streaming in long chains
- Models: `claude-haiku-5-5` for routing/classification ($0.10/1M input, $0.50/1M output on prompts up to 100K tokens; $0.50/$2.50 above), `claude-opus-5-5` for orchestration/evaluation ($4/1M input, $20/1M output), 2026-10-19 list prices
- Request shape on 5.5 models: no `temperature`, `top_p`, `top_k`, or assistant prefill (each returns HTTP 400); responses start with a thinking block, so read the text from the last content block; steer depth with `output_config={"effort": ...}`
- Rate limits (2026-10-19, Claude API usage tiers are Start / Build / Scale / Custom): 1,000 RPM on Start, 5,000 on Build, 10,000 on Scale, the same RPM for claude-haiku-5-5 and claude-opus-5-5. Opus 5.5 and Opus 5 each have their own bucket; the combined Opus bucket covers Opus 4.8/4.7/4.6/4.5. Plan parallelization against your own tier, and remember cache reads do not count toward the input-token-per-minute limit

**Concurrency in Python**
- `concurrent.futures.ThreadPoolExecutor` — best for I/O-bound LLM calls; GIL is not a bottleneck for network I/O
- `asyncio` + `anthropic.AsyncAnthropic` — preferred for high-concurrency async pipelines
- `asyncio.gather()` — run N coroutines concurrently; returns results in input order
- Do not use `multiprocessing` for LLM API calls — process overhead is wasted for I/O-bound work

**Workflow Orchestration Frameworks**
- **[LangGraph](../agentic_frameworks/langgraph.md)** — Graph-based workflow engine; nodes are LLM calls or tools; edges define control flow; native support for cycles (evaluator-optimizer loops), conditional routing, and parallel branches. State is persisted between nodes via a typed `State` dict.
- **Prefect / Airflow** — Suitable when LLM calls are one step in a broader data pipeline that includes SQL queries, file I/O, and API calls. Adds scheduling, retry policies, and observability.
- **Temporal** — Durable workflow execution; survives process restarts mid-chain; useful for long-running orchestrator-worker pipelines where workers may take minutes.
- **AWS Step Functions** — Managed state machines; native parallel execution (Map state); integrates with Bedrock for LLM calls.

**Observability**
- **Langfuse** — Open-source LLM observability; traces each step in a chain as a span; captures input, output, latency, and token counts per step
- **Arize Phoenix** — Session-level tracing for multi-step pipelines; supports evaluator scoring as a first-class concept
- **OpenTelemetry** — Standard tracing SDK; instrument each workflow step with a span; export to Datadog, Honeycomb, or Jaeger

**Prompt Management**
- **LangSmith Prompt Hub** — version and A/B test prompts used in each workflow step
- **Anthropic Console** — Prompt playground for iterating on system prompts for individual workflow nodes

---

## 12. Interview Questions with Answers

**Q: What is the core difference between a workflow and an agent in Anthropic's taxonomy?**
**Short:** In a workflow the developer fixes the control flow in code; in an agent the LLM decides the control flow itself at runtime.
In a workflow, the developer defines the control flow in code — which LLM calls happen, in what order, based on what conditions. In an agent, the LLM itself decides the control flow at runtime — it determines what to do next based on observations. Workflows are predictable and debuggable; agents are flexible but harder to constrain. Choose workflows by default and promote to agents only when the task structure cannot be known in advance.

**Q: Why does prompt chaining reduce hallucination rates?**
**Short:** Each call handles one focused, cognitively simple sub-task instead of one prompt juggling several distinct tasks at once.
Each LLM call in a chain operates on a smaller, more focused input. A single monolithic prompt asking an LLM to extract entities, normalize them, and classify their relationships is asking three cognitively distinct tasks simultaneously. Breaking this into three sequential calls means each LLM receives a clean, well-defined input and produces a focused output. No vendor publishes a general hallucination-reduction figure for chaining — Anthropic's "Building Effective Agents" makes no quantitative claim at all — so measure the reduction on your own long-document eval set rather than quoting a number.

**Q: What is a gate in a prompt chain and why is it necessary?**
**Short:** A programmatic or LLM-based check between steps that fails fast before an error at one step corrupts every step after it.
A gate is a validation check between steps in a prompt chain. It can be programmatic (parse JSON, check numeric range, run a regex) or LLM-based (ask a cheap model "does this output satisfy criterion X?"). Gates are necessary because errors in step N amplify through subsequent steps. A malformed JSON extraction at step 1 that passes unchecked will corrupt every downstream step. Gates fail fast and prevent cascading garbage.

**Q: How does routing reduce cost and what is the key risk?**
**Short:** Routing sends simple queries to a cheap model and complex ones to an expensive one, but misclassified queries get silently degraded quality.
Routing reduces cost by directing low-complexity queries to cheaper models and reserving expensive models for complex queries. On 2026-10-19 list prices, claude-haiku-5-5 is $0.10/1M input tokens on prompts up to 100K tokens and claude-opus-5-5 is $4/1M, a 40x ratio, so routing 60% of traffic to Haiku gives a blended $0.10×0.6 + $4×0.4 = $1.66/1M versus $4/1M all-Opus, a 58% saving. Almost all of the remaining bill is the Opus share, so the routing split matters more than the cheap model's price. Haiku 5.5 bills $0.50/1M once a prompt passes 100K tokens, which cuts the ratio to 8x for long-context routes. The key risk is classifier error: if 10% of complex queries are misclassified as simple and sent to the cheap model, those 10% get degraded quality. The classifier must be validated on a representative sample with precision and recall measured per route.

**Q: What is the difference between sectioning and voting in parallelization?**
**Short:** Sectioning splits one input into parallel chunks merged afterward, capping speedup below N; voting reruns the same prompt N times to cut variance.
Sectioning splits a single large input into N independent chunks, processes each in parallel, and merges results. Speedup is always less than N, because the serial merge step sets a latency floor — with 20 chunks, 2 minutes each and a 1-minute merge, the win is 13.3x, not 20x — and total cost rises only by that one extra merge call. Voting sends the same prompt to the LLM N times with non-zero temperature and picks the majority result. It does not reduce latency (all calls start at the same time and finish at similar times) but reduces variance — it is useful when a single call might produce different correct-looking but wrong answers due to sampling randomness.

**Q: When does voting fail to improve accuracy?**
**Short:** Voting only cancels random sampling errors, so a systematic model bias makes all N votes confidently agree on the same wrong answer.
Voting reduces variance but does not fix bias. If the model systematically makes the same type of error on a particular input (e.g., consistently misidentifying a rare ICD-10 code), all N votes will agree on the same wrong answer. Majority vote in this case confidently returns the wrong answer. Voting is only effective when errors are random (stochastic) rather than systematic.

**Q: What is the orchestrator-workers pattern and how does it differ from prompt chaining?**
**Short:** Chaining hardcodes a fixed step sequence in code; an orchestrator LLM decides the decomposition and worker assignment dynamically at runtime.
In prompt chaining, the decomposition is static and defined by the developer in code — step 1 always does X, step 2 always does Y. In orchestrator-workers, the orchestrator LLM dynamically decides the decomposition at runtime — it reads the task and decides which subtasks to create, how many workers to spawn, and how to assign responsibilities. Orchestrator-workers is more flexible but more expensive and harder to debug because the control flow is not fixed.

**Q: How many rounds does an evaluator-optimizer loop typically take to converge?**
**Short:** Well-defined tasks with crisp criteria typically converge in 2-4 rounds; subjective tasks converge slower and less reliably.
On well-defined tasks with crisp evaluation criteria — code correctness, factual accuracy against a reference, adherence to a style guide — evaluator-optimizer loops typically converge in 2-4 rounds. On subjective tasks — creative quality, tone, elegance — convergence is slower and less reliable because the evaluator's criteria are inconsistent across rounds. Production systems should set a hard cap of 4-5 rounds and return the best available output on timeout.

**Q: What is the cost multiplier for an evaluator-optimizer loop with 3 rounds?**
**Short:** Three rounds cost roughly 4-6x a single-prompt call, since each round pairs one generation call with one shorter evaluation call.
Each round costs 1 generation call + 1 evaluation call = 2 calls. Three rounds = 6 calls total versus 1 call for a naive single-prompt approach. If generation and evaluation use similar models, the cost is approximately 6×. In practice, evaluation calls use shorter prompts (the output being evaluated plus criteria) and shorter responses (JSON with score and feedback), so the actual token cost is roughly 4-5× for a 3-round loop.

**Q: Does parallelization really multiply token cost by N?**
**Short:** No, if prompt caching is warmed first -- a shared prefix costs a fraction of a fresh call for each additional parallel branch.
Only if you leave prompt caching off, which is the default assumption behind the "N× cost" rule and is usually wrong. Sectioning, voting, routing and evaluator-optimizer loops all re-send a large, byte-identical prefix — the same document, the same system prompt, the same prior draft. With Anthropic's standard rates, a cache read costs 0.1× the base input rate (0.05× on Opus 5.5 and Sonnet 5.5) and a cache write 1.25× (2× on the 1-hour TTL), so N branches over a shared 20,000-token document cost `1.25 + 0.1(N-1)` prefix-units instead of `N`: at N=5 that is $0.165 versus $0.500 on a $5/1M tier, and at N=10 it is $0.215 versus $1.00. The ratio improves as N grows, because each marginal branch costs a tenth of a fresh one. Three caveats decide whether you actually get it. A cold concurrent fan-out races its own cache write — every branch becomes a 1.25× write, which is 25% *worse* than not caching — so warm the prefix with one call first. Any volatile content at the top of the prompt (timestamp, request ID, reshuffled few-shots) invalidates the prefix for all branches, and Anthropic invalidates hierarchically from `tools` to `system` to `messages`, so one edited tool description drops everything. And routed branches only share a cache if the shared instructions precede the branch-specific ones. Confirm with `cache_read_input_tokens` on the response rather than assuming.

**Q: How do you handle orchestrator output that is not valid JSON?**
**Short:** Retry once with an explicit JSON-only instruction, log the raw failure, and fall back to a hardcoded decomposition rather than proceeding.
Parse the orchestrator output with a try/except around json.loads(). On ParseError, retry the orchestration call once with an explicit instruction appended to the prompt ("respond with JSON only, no prose"). Log the raw string that failed to parse for debugging. If the retry also fails, either raise to the caller or fall back to a hardcoded default decomposition. Never pass invalid JSON downstream — it will silently corrupt every worker.

**Q: What concurrency primitive should you use for parallel LLM calls in Python?**
**Short:** Use `ThreadPoolExecutor` for sync calls or `asyncio.gather` with an async client, sized to stay under your API's rate-limit tier.
Use `concurrent.futures.ThreadPoolExecutor` for synchronous calls or `asyncio.gather()` with `AsyncAnthropic` for async calls. The two get concurrency by different mechanisms: threads release the GIL while blocked on a socket, so other threads run; asyncio is single-threaded and never blocks, suspending each coroutine at its `await` so the event loop can start the next request. Do not use `multiprocessing` — the overhead of spawning processes and serializing LLM client state is not justified for I/O-bound network calls. Set max_workers to a value that respects your API rate limit: against a 5,000 RPM Build-tier limit, 8 workers each taking 400ms averages 8/0.4 = 20 RPS = 1,200 RPM — safely under it, but over the 1,000 RPM Start-tier limit, so the same worker count is not portable across tiers.

**Q: How do you decide which pattern to use for a new task?**
**Short:** Start with a single prompt and add chaining, routing, sectioning, voting, or orchestrator-workers only to fix the specific failure you observe.
Start with a single prompt. If it fails due to context confusion on long inputs, use prompt chaining. If the task population has distinct complexity tiers, add routing. If the bottleneck is latency and the input is large, use sectioning parallelization. If the task is high-stakes and variance is the problem, use voting. If the decomposition varies per input and cannot be hardcoded, use orchestrator-workers. If quality is the bottleneck and cost budget allows iteration, use evaluator-optimizer. Apply the simplest pattern that solves the observed failure mode.

**Q: What are the signs that an orchestrator-workers pattern is overengineered for a task?**
**Short:** The orchestrator produces the same fixed decomposition every time, meaning it's a wasted-cost prompt chain wearing a disguise.
If the orchestrator consistently produces the same decomposition across diverse inputs, the decomposition should be hardcoded in a prompt chain — the orchestrator LLM call is wasted cost. If workers are always the same three types in the same order, it is a prompt chain with extra steps. The orchestrator-workers pattern adds value only when the structure of the task itself varies significantly across inputs.

**Q: How do you instrument a multi-step workflow for observability?**
**Short:** Tag the pipeline with a trace ID and each step with a span ID, logging tokens, latency, and gate outcomes to an observability tool.
Assign a trace ID to the entire pipeline at entry. Assign a span ID to each step. Log: step name, trace ID, span ID, model, input token count, output token count, latency, gate outcome (pass/fail), and any retry count. Emit spans to an LLM observability tool (Langfuse, Arize Phoenix) so you can filter by trace and see the full chain for any given request. Alert on gate failure rate > 5% and on evaluator-optimizer round count > 3.

**Q: What is the risk of using the same model for both generation and evaluation in evaluator-optimizer?**
**Short:** The evaluator tends to approve outputs matching its own generation style even when they violate the actual intended criteria.
When the generator and evaluator are the same model, the evaluator tends to approve outputs that match its own generation style — even if those outputs violate the intended criteria. It is a form of self-affirmation. The evaluator should ideally use a different model or a different temperature/system-prompt configuration. At minimum, the evaluator prompt should include specific, objective criteria (a rubric with numeric thresholds) rather than asking for general quality assessment.

**Q: How does the evaluator-optimizer pattern relate to RLHF?**
**Short:** Evaluator-optimizer steers the generator in-context each call with no weight updates; RLHF's reward model permanently updates the weights.
The evaluator-optimizer inference loop is a lightweight, inference-time analog of [RLHF](../alignment_and_rlhf/alignment_and_rlhf.md)'s training-time reward model loop. In RLHF, a reward model scores candidate outputs and a PPO step updates the generator's weights to maximize the reward. In evaluator-optimizer, a critic LLM scores the output and the generator is called again with the feedback in context — no weight updates, just in-context steering. Evaluator-optimizer is cheaper and faster to deploy but relies on the generator's instruction-following ability; RLHF produces a model that internalizes the reward signal and generalizes beyond in-context feedback.

---

## 13. Best Practices

**Match pattern complexity to task complexity**: A single well-engineered prompt beats a poorly designed pipeline every time. Before adding any pattern, document the specific failure mode you observed and confirm the pattern fixes it.

**Use cheap models for control, expensive models for content**: Route classification, gate checks, and orchestration decomposition are control-plane operations. Use claude-haiku-5-5 or similar cheap models for these. Reserve claude-opus-5-5 for content generation, reasoning, and evaluation where quality matters.

**Define gates as code, not LLM calls, when possible**: A JSON schema validator, a regex, or a numeric range check is deterministic, free, and instant. An LLM gate adds ~100-200ms and roughly $0.0001 per check on claude-haiku-5-5 (~500 input tokens at $0.10 per 1M plus ~100 thinking and output tokens at $0.50 per 1M). Use programmatic gates whenever the validation criterion can be expressed as code.

**Set explicit max_tokens per step**: Never rely on the model's default stopping. Each step in a chain should have a max_tokens budget matched to its expected output size. Overshooting wastes cost and may push the next step over context limits.

**Test the gate failure path**: The most common production bug in chained pipelines is that the gate failure path was never tested. The happy path works; the gate raises None and the caller's None-handling was never implemented. Write an explicit test case where step 1 returns malformed output and verify the pipeline fails gracefully.

**Cap evaluator-optimizer loops with a hard integer constant**: Never use a variable or config-file value for the max_rounds cap without also having a circuit breaker. Hard-code a conservative default (4 rounds) and require explicit override. Alert on any pipeline instance that reaches the cap — it is a signal that the evaluator criteria or the generator prompt needs tuning.

**Version prompts at each workflow node independently**: Different steps can evolve at different rates. A prompt versioning system (e.g., LangSmith Hub, your own database with a version column) lets you A/B test the extraction prompt independently of the summarization prompt without redeploying the full pipeline.

**Log intermediate outputs for debugging**: The hardest part of debugging a 5-step chain is knowing which step introduced an error. Log the raw input and raw output of every LLM call, keyed by trace ID and step name. Store logs for at least 7 days. This allows you to replay any step in isolation.

**Monitor gate failure rate as a leading indicator**: A rising gate failure rate (e.g., step 1 JSON parse failures increasing from 1% to 5%) usually precedes a quality degradation before it is visible in end-to-end metrics. Set an alert at gate failure rate > 3% sustained for 5 minutes.

**Validate orchestrator decompositions before dispatching workers**: The orchestrator may return 0, 1, or 10 subtasks. Validate: minimum 1 subtask, maximum N subtasks, all required fields present, worker_type in allowed set. Reject and retry the orchestration on validation failure rather than dispatching malformed work to workers.

---

## 14. Case Study

### Enterprise Document Processing Pipeline

**Scenario** (a worked example, not a published deployment — the architecture is the transferable part; every figure below is derived from the 2026-10-19 list prices and the model in Section 4, and should be re-measured on your own corpus): A large financial services firm processes 50,000 contract documents per month. Each contract is 20-80 pages. The firm needs to: (1) extract key terms (parties, dates, payment amounts, governing law), (2) classify contracts by risk tier (low/medium/high), (3) flag non-standard clauses for legal review, and (4) generate a structured summary for the deal team. Contracts vary enormously in structure — NDAs, MSAs, SOWs, loan agreements, derivatives contracts.

**Problem with single-prompt approach**: A single frontier-model prompt on an 80-page contract (approximately 60K tokens) costs ~$0.24 per document at $4/1M input tokens (Claude Opus 5.5), and produces extraction errors on numeric fields (amounts, dates) at roughly a 12% error rate. Note that 60K tokens fits comfortably inside a modern 200K-or-larger context window — the problem is accuracy and cost under a single monolithic prompt, not a hard context-limit failure.

---

**Architecture — combined workflow patterns**:

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 45, 'rankSpacing': 55}}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    PDF(["PDF Text (80 pages)"]) --> SPLIT["Sectioning Parallelization\nSplit into 8 chunks × 10 pages\nParallel extraction on each chunk"]
    SPLIT --> X1["Chunk 1\nExtract"]
    SPLIT --> X2["Chunk 2\nExtract"]
    SPLIT --> XD["… chunks 3-7 …"]
    SPLIT --> X8["Chunk 8\nExtract"]
    X1 --> MRG["Merge — deduplicate entities,\nresolve conflicts"]
    X2 --> MRG
    XD --> MRG
    X8 --> MRG
    MRG --> RISK{"Routing — Risk Classification\nClassifier (claude-haiku)\nlow / medium / high"}
    RISK -->|"low: 60%"| LOW["claude-haiku\nSummary only"]
    RISK -->|"medium/high: 40%"| HIGH["claude-opus-5-5\nFull clause analysis"]
    LOW --> EO["Evaluator-Optimizer — Non-Standard Clause Flags\nGenerator: flag unusual clauses\nEvaluator: verify flags against standard clause library\nMax rounds: 3"]
    HIGH --> EO
    EO --> OUTJ(["Structured JSON Output\n(parties, dates, amounts, risk_tier, clause_flags, summary)"])

    class PDF,OUTJ io
    class SPLIT,MRG,RISK mathOp
    class X1,X2,XD,X8,LOW,HIGH,EO frozen
```

Three patterns composed in one pipeline: 8-way sectioning parallelization for extraction,
a 60/40 risk-routing split that reserves claude-opus-5-5 for medium/high-risk contracts, and
a 3-round-capped evaluator-optimizer for clause flags — together cutting cost per document
from $0.24 to about $0.045 and latency from 38s to 6s.

---

**Implementation — key modules**:

```python
import anthropic
import json
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

client = anthropic.Anthropic()

@dataclass
class ContractExtraction:
    parties: list[str]
    effective_date: str
    payment_amounts: list[str]
    governing_law: str
    chunk_index: int

def extract_chunk(chunk_text: str, chunk_index: int) -> ContractExtraction:
    response = client.messages.create(
        model="claude-haiku-5-5",
        max_tokens=512,
        messages=[{
            "role": "user",
            "content": (
                "Extract from this contract section:\n"
                "- parties (list of names)\n"
                "- effective_date (ISO 8601 or empty string)\n"
                "- payment_amounts (list of strings like '$1,000,000')\n"
                "- governing_law (state/country or empty string)\n\n"
                f"Return JSON only.\n\nSection:\n{chunk_text}"
            )
        }]
    )
    data = json.loads(response.content[-1].text)
    return ContractExtraction(**data, chunk_index=chunk_index)

OVERLAP_CHARS = 800  # about 200 tokens

def parallel_extract(full_text: str, num_chunks: int = 8) -> list[ContractExtraction]:
    size = -(-len(full_text) // num_chunks)  # round up, or the last characters are lost
    chunks = [(full_text[max(0, i*size - OVERLAP_CHARS):(i+1)*size], i) for i in range(num_chunks)]
    with ThreadPoolExecutor(max_workers=8) as ex:
        results = list(ex.map(lambda c: extract_chunk(c[0], c[1]), chunks))
    return results

def merge_extractions(extractions: list[ContractExtraction]) -> dict:
    all_parties: set[str] = set()
    all_amounts: list[str] = []
    dates = []
    laws = []
    for e in extractions:
        all_parties.update(e.parties)
        all_amounts.extend(e.payment_amounts)
        if e.effective_date:
            dates.append(e.effective_date)
        if e.governing_law:
            laws.append(e.governing_law)
    return {
        "parties": sorted(all_parties),
        "effective_date": dates[0] if dates else "",
        "payment_amounts": list(set(all_amounts)),
        "governing_law": max(set(laws), key=laws.count) if laws else "",
    }

def classify_risk(merged: dict, full_text: str) -> str:
    response = client.messages.create(
        model="claude-haiku-5-5",
        max_tokens=1024,
        output_config={"effort": "low"},
        messages=[{
            "role": "user",
            "content": (
                f"Classify this contract's risk as low, medium, or high.\n"
                f"Extracted terms: {merged}\n"
                f"Contract excerpt (first 2000 chars): {full_text[:2000]}\n"
                f"Reply with one word only."
            )
        }]
    )
    label = response.content[-1].text.strip().lower()
    return label if label in {"low", "medium", "high"} else "high"  # Default to high on error

def flag_clauses(full_text: str, max_rounds: int = 3) -> list[str]:
    def generate_flags(feedback: str = "") -> str:
        fb_section = f"\nAddress this feedback:\n{feedback}" if feedback else ""
        r = client.messages.create(
            model="claude-opus-5-5",
            max_tokens=1024,
            messages=[{"role": "user", "content": (
                f"Identify non-standard clauses in this contract. "
                f"Return a JSON array of strings.{fb_section}\n\n{full_text[:8000]}"
            )}]
        )
        return r.content[-1].text

    def evaluate_flags(flags_json: str) -> tuple[bool, str]:
        r = client.messages.create(
            model="claude-opus-5-5",
            max_tokens=512,
            messages=[{"role": "user", "content": (
                f"Evaluate these clause flags for a contract review.\n"
                f"Return JSON: {{approved: bool, feedback: str}}\n"
                f"Flags: {flags_json}"
            )}]
        )
        data = json.loads(r.content[-1].text)
        return data["approved"], data.get("feedback", "")

    current = generate_flags()
    for round_num in range(1, max_rounds + 1):
        approved, feedback = evaluate_flags(current)
        if approved or round_num == max_rounds:
            break
        current = generate_flags(feedback)

    try:
        return json.loads(current)
    except json.JSONDecodeError:
        return []

def process_contract(pdf_text: str) -> dict:
    # Step 1: Parallel extraction
    extractions = parallel_extract(pdf_text)
    merged = merge_extractions(extractions)
    if not merged["parties"] or not merged["effective_date"]:
        return {**merged, "status": "manual_review"}

    # Step 2: Route by risk
    risk_tier = classify_risk(merged, pdf_text)

    # Step 3: Clause flagging (evaluator-optimizer)
    clause_flags = flag_clauses(pdf_text) if risk_tier in {"medium", "high"} else []

    return {
        **merged,
        "status": "done",
        "risk_tier": risk_tier,
        "clause_flags": clause_flags,
    }
```

---

**Modeled outcomes** for the combined pipeline versus the prior single-prompt approach. The quality rows are illustrative targets for this workload shape; the cost row is computed below from 2026-10-19 list prices:

| Metric | Single Prompt | Workflow Pipeline | Improvement |
|---|---|---|---|
| Extraction error rate (numeric fields) | 12% | 2.1% | 83% reduction |
| Cost per document | $0.24 | ~$0.045 | ~81% reduction |
| Wall-clock latency (80-page doc) | 38s | 6s | 84% reduction |
| Clause flag false positive rate | 34% | 11% | 68% reduction |
| Legal review escalation accuracy | 71% | 94% | 32% improvement |

Cost derivation, at claude-haiku-5-5 $0.10/$0.50 per 1M input/output (every call stays under the 100K-token prompt threshold) and claude-opus-5-5 $4/$20:

```
  extraction (haiku)     60K in x $0.10/1M       = $0.0060
                         ~4K out x $0.50/1M      = $0.0020   -> $0.0080 every document
  risk classify (haiku)                                      -> $0.0001
  low-risk summary (haiku, 60% of docs)                      -> $0.0004
  clause flags (opus, 40% of docs, avg 1.8 rounds x 2 calls) -> $0.0920

  low-risk doc    = 0.0080 + 0.0001 + 0.0004                 = $0.0085
  med/high doc    = 0.0085 + 0.0920                          = $0.1005
  blended         = 0.6 x 0.0085 + 0.4 x 0.1005              = $0.0453
```

**Key architectural decisions**:

1. Sectioning parallelization on chunks of 10 pages keeps each chunk (~7.5K tokens) far below claude-haiku-5-5's 100K-token price threshold, past which input cost rises 5x, while enabling 8× parallel speedup.

2. Routing on risk tier concentrates claude-opus-5-5 spend on medium and high risk contracts (40% of volume) — low risk contracts get a haiku-generated summary only, holding cost per low-risk doc to ~$0.0085 (the haiku extraction pass dominates; see the derivation above).

3. Evaluator-optimizer on clause flagging limited to 3 rounds with a hard cap. Modeled average rounds to approval: 1.8, because many drafts start nearer to the threshold than the 6.0 in the Section 4 example. A well-tuned loop should rarely hit the cap — but the cap must stay in place regardless, because its purpose is to bound the pathological inputs, not the typical ones.

4. Programmatic gate after parallel extraction: if the merged JSON is missing parties or effective_date, the document is flagged for manual review rather than continuing through the pipeline.

**Failure modes encountered in production**:

- Chunk boundary splitting a clause mid-sentence: fixed by overlapping chunks by 200 tokens and deduplicating at merge.
- Orchestrator (risk classifier) returning "moderate" instead of "medium": fixed by enumerating the exact set of allowed labels and defaulting to "high" on non-match.
- Evaluator-optimizer producing contradictory feedback on boilerplate indemnification clauses: fixed by adding a standard clause library as context in the evaluator prompt, reducing flag false positives from 34% to 11%.
