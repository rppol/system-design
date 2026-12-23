# Function Calling & Tool Design
## 1. Concept Overview

Function calling (also called tool use) is the mechanism by which LLMs communicate their intent to invoke external code. The model outputs a structured call — a function name and arguments — rather than a prose answer. Your application code intercepts that call, executes the function, and injects the result back into the conversation. The model then produces a final response informed by the real-world result.

Every major provider implements this differently in detail, but the underlying protocol is the same: tool spec in, structured call out, result injection in, final answer out.

For versioning, releasing, and retiring tools and MCP servers after they are designed, see [Agent, Tool and MCP Server Lifecycle](../../mlops/agent_tool_and_mcp_server_lifecycle/agent_tool_and_mcp_server_lifecycle.md).

---

## 2. Intuition

> **One-line analogy**: Function calling is like a manager sending a work order — the LLM writes the order (function name + arguments), a worker executes it, and the result comes back to the manager who writes the final memo.

**Mental model**: Without tool calling, an LLM can only reason over its training data. With tool calling, it becomes the reasoning layer of a larger system — it decides what information to fetch or what action to take, delegates the execution to code, and synthesizes the result. The LLM never executes code; it only describes what should be executed.

**Why it matters**: Tool calling quality gates the entire agentic system. A poorly designed tool spec leads to wrong tool selection, malformed arguments, and hallucinated parameters. Good tool design is as important as good prompting.

**Key insight**: The model selects tools and fills arguments based solely on tool descriptions and parameter docstrings — it cannot read source code. Tool descriptions are a form of prompting that directly affects tool selection accuracy.

---

## 3. Core Principles

- **Description drives selection**: The model chooses which tool to call based on the tool's description field, not its name. Vague descriptions cause wrong selection or missed calls.
- **Schema drives argument accuracy**: Well-typed JSON Schema (enums, required fields, descriptions on each property) dramatically reduces argument hallucination.
- **Structured output > natural language results**: Tool results should be structured JSON, not prose, so the model can reliably parse fields.
- **Parallel where independent**: If two tool calls don't depend on each other's results, call them in parallel — reduces latency by N×.
- **Strict mode prevents hallucination**: OpenAI's `strict: true` mode constrains tool arguments to the declared schema using constrained decoding, eliminating argument hallucination.

---

## 4. Types / Architectures / Strategies

Four choices define any tool integration: what *kind* of tool it is, which *spec
shape* the provider expects, how the calls are *sequenced*, and how tightly the
arguments are *constrained*. They are independent — a provider-hosted tool can be
called in parallel, a custom function can be forced with strict decoding.

### Kinds of Tool

| Kind | Who executes it | Declared as | Best for |
|------|-----------------|-------------|----------|
| Custom function | Your application code | A name, description and JSON Schema you write | Anything specific to your system — internal APIs, database reads, writes to external systems |
| Provider-hosted | The provider, on their infrastructure | A `type` and its config; you never implement it | Sandboxed Python (`code_interpreter`), RAG over uploaded files (`file_search`), live web lookup (`web_search`), computer use |
| Extraction tool | Your code, but the result is the point | A strict schema for the object you want back, forced with `tool_choice` where the model allows it (Claude Opus 5.5, Sonnet 5.5, Fable 5.1, and Mythos 5.1 do not; use `auto` + `strict` or structured outputs there) | Turning the model into a structured extraction engine rather than a caller |

### Spec Shapes Across Providers

| Surface | Schema key | Strict flag | "Must call a tool" | Parallel control |
|---------|-----------|-------------|--------------------|------------------|
| OpenAI Chat Completions | `parameters`, nested under a `"function"` key | `strict` inside `function` | `tool_choice="required"` | `parallel_tool_calls=True` |
| OpenAI Responses | `parameters`, flat at the top level | `strict` at the top level | `tool_choice="required"` | `parallel_tool_calls=True` |
| Anthropic Messages | `input_schema` | `strict` top-level, beside `input_schema` | `tool_choice={"type": "any"}`; HTTP 400 on Opus 5.5, Sonnet 5.5, Fable 5.1, and Mythos 5.1 | Opt-*out*: `disable_parallel_tool_use` on `tool_choice` |

The shapes are close enough that ported code appears to work and then fails on
the spelling: `any` versus `required`, an object versus a string, a nested versus
a flat `strict`. Two Anthropic behaviours have no OpenAI equivalent at all —
schemas are compiled and cached separately from messages for up to 24 hours, and
forcing a tool call is incompatible with manual-budget extended thinking.

### Invocation Strategies

| Strategy | Shape | Latency | Use when |
|----------|-------|---------|----------|
| Sequential | Call 2 consumes call 1's result | `T1 + T2 + ... + TN` | The calls are genuinely dependent — no arrangement avoids the sum |
| Parallel | Several independent calls in one assistant response | `max(T1, ..., TN)` | Nothing in the batch reads another's output |
| Chained | One call fans out into several, which converge into a synthesis step | Depth of the chain, not its width | A search step yields items that are then fetched independently |
| No tool | Prose answer | One call | The model already knows the answer and a lookup would only add latency and cost |

The advertised `N×` parallel speedup is the equal-duration best case. Skewed
durations collapse it toward 1, because `max` is set entirely by the laggard.

### Argument-Constraint Modes

| Mode | Guarantee | Cost | Use when |
|------|-----------|------|----------|
| Description only | None; the model may invent enums, omit required fields, pass wrong types | Cheapest schema to write | Prototyping only |
| `strict: true` | Constrained decoding — arguments always satisfy the declared schema | Every property must appear in `required`; optionality is a `null` type union; `additionalProperties: false` everywhere | Production, always |
| Strict + forced `tool_choice` | The model must call this tool, and the arguments will validate | Removes the model's option to answer in prose; on Claude Haiku 5.5 a forced call also skips thinking | Structured extraction on OpenAI and on Claude models that accept forcing (Opus 5, Haiku 5.5); on Opus 5.5, Sonnet 5.5, and Fable 5.1 use `auto` + `strict` or structured outputs |

Independent of the mode, the *result* format is its own decision: structured JSON
with an explicit `status` field is what lets the model reason about recovery,
which raw JSON and prose both make harder.

---

## 5. Architecture Diagrams

### Function Calling Flow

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

    Q["User: 'What's the weather in Paris?'"]
    LLM1["LLM with tool specs\nreasoning: I have get_weather; location=Paris,FR"]
    CALL["Tool call output\n{name: get_weather, args: {location: Paris,FR}}"]
    APP["Application code\nparses args → calls weather API → gets result"]
    INJ["Tool result message\n{role: tool, content: {temp: 18, condition: cloudy}}"]
    LLM2["LLM second call\nsees messages + tool call + result"]
    RESP["'The current weather in Paris is 18°C and cloudy.'"]

    Q --> LLM1 --> CALL --> APP --> INJ --> LLM2 --> RESP

    class Q,RESP io
    class LLM1,LLM2 base
    class CALL,INJ req
    class APP frozen
```

### Parallel Tool Call Flow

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

    Q["User: 'Compare weather in Paris and Tokyo'"]
    LLM1["LLM → two tool calls in ONE response"]
    P1["call_001\nget_weather('Paris, FR')"]
    P2["call_002\nget_weather('Tokyo, JP')"]
    MERGE["Both results injected into messages"]
    LLM2["LLM second call"]
    RESP["'Paris 18°C cloudy. Tokyo 22°C sunny. Tokyo warmer by 4°C.'"]

    Q --> LLM1
    LLM1 --> P1 & P2
    P1 & P2 --> MERGE --> LLM2 --> RESP

    class Q,RESP io
    class LLM1,LLM2 base
    class P1,P2 req
    class MERGE mathOp
```

### Tool Chaining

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

    TASK(["Task: search LLM scaling laws,<br/>then summarize the top 3"])
    S1["Step 1: search('LLM scaling laws')<br/>returns 5 article URLs + snippets"]
    F1["fetch_article<br/>url_1"]
    F2["fetch_article<br/>url_2"]
    F3["fetch_article<br/>url_3"]
    S3(["Step 3: no tool call<br/>summarize from context"])

    TASK --> S1
    S1 --> F1 & F2 & F3
    F1 & F2 & F3 --> S3

    class TASK,S3 io
    class S1 base
    class F1,F2,F3 req
```

---

## 6. How It Works — Detailed Mechanics

### OpenAI Tool Spec Format

```json
{
  "type": "function",
  "function": {
    "name": "get_weather",
    "description": "Get the current weather and forecast for a specific location. Call this whenever the user asks about current conditions, temperature, or weather forecasts. Do NOT call this for historical weather data.",
    "strict": true,
    "parameters": {
      "type": "object",
      "properties": {
        "location": {
          "type": "string",
          "description": "City and country code, e.g. 'London, GB' or 'New York, US'"
        },
        "units": {
          "type": ["string", "null"],
          "enum": ["celsius", "fahrenheit", null],
          "description": "Temperature units. Pass null to default to celsius."
        },
        "days": {
          "type": ["integer", "null"],
          "description": "Number of forecast days (1-7). Pass null for current conditions only.",
          "minimum": 1,
          "maximum": 7
        }
      },
      "required": ["location", "units", "days"],
      "additionalProperties": false
    }
  }
}
```

Note the shape of `required`. Under `strict: true` **every** key in `properties`
must appear in `required` — there is no such thing as an omitted optional field.
"Optional" is expressed by adding `null` to the type union, as `units` and `days`
do above. Listing only `["location"]` while declaring three properties is the
single most common strict-mode schema rejection.

### Anthropic Tool Spec Format

```python
tools = [
    {
        "name": "search_documents",
        "description": "Search the internal knowledge base for relevant documents. "
                       "Use this when the user asks about company policies, procedures, "
                       "or any topic covered in company documentation.",
        "input_schema": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "The search query. Be specific and include key terms."
                },
                "max_results": {
                    "type": "integer",
                    "description": "Maximum number of results to return (1-10)",
                    "default": 5
                }
            },
            "required": ["query"]
        }
    }
]
```

### The Complete Message Exchange

```python
# Step 1: Initial request with tools
messages = [{"role": "user", "content": "What's the weather in Paris and Tokyo?"}]

response = client.chat.completions.create(
    model="gpt-5.6-terra",
    messages=messages,
    tools=tools,
    tool_choice="auto",          # or "required", "none", or specific tool
    parallel_tool_calls=True     # allow multiple tools in one response
)

# Step 2: Model returns tool calls (may be multiple when parallel=True)
# response.choices[0].message.tool_calls = [
#   ToolCall(id="call_abc", function=Function(name="get_weather",
#            arguments='{"location":"Paris, FR","units":"celsius"}')),
#   ToolCall(id="call_xyz", function=Function(name="get_weather",
#            arguments='{"location":"Tokyo, JP","units":"celsius"}'))
# ]

# Step 3: Execute tools (in parallel if calls are independent)
import asyncio

async def execute_tool(tool_call):
    args = json.loads(tool_call.function.arguments)
    result = await weather_api.get(args["location"], args.get("units", "celsius"))
    return {
        "role": "tool",
        "tool_call_id": tool_call.id,
        "content": json.dumps(result)
    }

tool_results = await asyncio.gather(*[
    execute_tool(tc) for tc in response.choices[0].message.tool_calls
])

# Step 4: Inject assistant message + tool results, call again
messages.append(response.choices[0].message)  # assistant's tool call message
messages.extend(tool_results)                  # one tool result per call

final_response = client.chat.completions.create(
    model="gpt-5.6-terra",
    messages=messages,
    tools=tools
)
# Now the model synthesizes: "Paris is 18°C and cloudy. Tokyo is 22°C and sunny."
```

### Sequential vs Parallel Tool Use

```
Sequential (dependent calls):
  Task: "Find the CEO of Apple, then look up their net worth"

  Call 1: search("Apple CEO") → "Tim Cook"
  ↓ must wait for result
  Call 2: search("Tim Cook net worth") → "$1.5B"
  Total latency: T1 + T2 = 3s + 3s = 6s

Parallel (independent calls):
  Task: "Get weather in Paris and Tokyo"

  Call 1: get_weather("Paris") ──┐
  Call 2: get_weather("Tokyo") ──┴→ Both resolve in ~1s
  Total latency: max(T1, T2) = 1s

  Speedup: N× for N independent calls
```

#### Decoding the sequential vs parallel latency

```
T_sequential = T1 + T2 + ... + TN
T_parallel   = max(T1, T2, ..., TN)
speedup      = T_sequential / T_parallel
```

**In plain terms.** "Waiting in a queue costs you the sum of everyone's time; waiting in parallel costs you only the slowest one."

The `N×` speedup claimed above is the best case — it holds exactly when every call takes the same time. Skewed durations drag the real speedup back towards 1, because `max` is set entirely by the single slowest tool.

| Symbol | What it is |
|--------|------------|
| `Ti` | Wall-clock duration of tool call `i` |
| `sum` | Sequential total. Every call waits for the one before it to finish |
| `max` | Parallel total. All calls start at once; you wait only for the laggard |
| `speedup` | How many times faster parallel is. Never above `N`, never below 1 |
| dependency | Whether call 2 needs call 1's output. If yes, `max` is unavailable at any price |

**Walk one example.** The two cases above, plus a realistically skewed third:

```
                        durations              sequential   parallel   speedup
  equal, 2 calls        1.0s, 1.0s                2.0s        1.0s      2.0x
  equal, 4 calls        1.0s x 4                  4.0s        1.0s      4.0x
  skewed, 4 calls       0.1, 0.1, 0.1, 3.0s       3.3s        3.0s      1.1x
```

The skewed row is the production case: one slow database tool alongside three fast cache reads yields almost no parallel win at all. Measure per-tool latency before promising `N×` — the payoff lives entirely in how uniform your tools are, and optimising the slowest tool beats parallelising the rest.

### Async Tool Calls and Mid-Turn Steering

Parallel calls still block the turn on the slowest tool. Async tool calling removes the block: the model issues a call and keeps working, and the result joins the conversation later. OpenAI shipped it for GPT-6 Astra and later on 2026-09-03 in the Responses API.

```python
tools = [{"type": "function", "name": "run_backtest", "async": True,   # model does not wait
          "parameters": {...}}]
resp = client.responses.create(model=MODEL, tools=tools, input=task)   # MODEL: GPT-6 Astra or later
# Your app starts the job for each call item marked async, keyed by its call_id.
# Later, when the job finishes, send the result on the ORIGINAL call_id:
client.responses.create(
    model=MODEL, tools=tools, instructions=instr,
    previous_response_id=latest_response_id,          # newest response, not the one that made the call
    input=[{"type": "function_call_output", "call_id": original_call_id, "output": result}],
)
```

Rules from the OpenAI guide: your application still runs the job (async does not move execution to OpenAI); async applies only to function and custom tools, not hosted tools; do not combine async tools with parallel tool calls in multi-agent mode. If other turns happen while a job runs, update `previous_response_id` to the newest response and keep the original `call_id`. The guide does not define what happens to a result that never arrives, so the timeout and a "no answer" result are yours to build.

<!-- clip late-result-keeps-its-call-id -->

Two related controls let you change a turn that is already running:

| Control | OpenAI | Anthropic |
|---|---|---|
| Add instructions mid-turn | Steering (GPT-6 family): send `response.steer` over the Responses WebSocket; `response.steer.accepted` means queued, not acted on | No mid-response channel; append a mid-conversation `role: "system"` message before the next turn |
| Change reasoning effort mid-conversation | Supported on GPT-6 Astra, keeps the cached prefix | Per-message effort: a `role: "system"` message with `output_config.effort` (beta `mid-conversation-output-config-2026-07-01`, 2026-09-01) |
| Instruction for one turn only | Not offered | Turn-scoped system message: `clear_at: "next_user_message"` (beta `mid-conversation-system-clear-at-2026-08-21`); it stays in history at no token cost |

All of these preserve the prompt cache because they append to the conversation instead of editing the system prompt or the tool list.

### tool_choice Parameter

```python
# auto: model decides whether to call a tool (default)
tool_choice="auto"

# required: model MUST call at least one tool
tool_choice="required"

# none: model must not call tools (forces text response)
tool_choice="none"

# specific tool: force a particular tool (structured extraction)
tool_choice={"type": "function", "function": {"name": "extract_entities"}}
```

### Strict Mode (OpenAI)

```python
# strict: true uses constrained decoding to guarantee valid JSON
# arguments will always match the declared schema exactly
# requires: additionalProperties: false on every object, all nested objects
#           declare their properties, and EVERY property listed in `required`
#           (optional fields are expressed as a null type union)

{
    "name": "book_appointment",
    "strict": true,  # model CANNOT generate arguments not in schema
    "parameters": {
        "type": "object",
        "properties": {
            "date": {"type": "string", "format": "date"},
            "time": {"type": "string"},
            "duration_minutes": {"type": "integer", "enum": [30, 60, 90]}
        },
        "required": ["date", "time", "duration_minutes"],
        "additionalProperties": false
    }
}

# Without strict: model might generate {"date": "next Monday"} (unparseable)
# With strict: model generates {"date": "2025-05-20"} (valid ISO date)
```

### Strict Mode and Tool Choice on the Claude API

Both controls exist on Anthropic's side too, with different spellings — and the
spelling differences are where ported code breaks.

```python
# strict is a TOP-LEVEL key beside input_schema (OpenAI nests it under "function").
# Same mechanism: grammar-constrained sampling, so `input` always satisfies the schema.
tool = {
    "name": "search_flights",
    "description": "...",
    "strict": True,
    "input_schema": {
        "type": "object",
        "properties": {"destination": {"type": "string"},
                       "departure_date": {"type": "string", "format": "date"}},
        "required": ["destination", "departure_date"],
        "additionalProperties": False,
    },
}

# tool_choice is an OBJECT, not a string, and "must call something" is `any`,
# not `required`. Opus 5.5, Sonnet 5.5, Fable 5.1 and Mythos 5.1 reject any/tool.
{"type": "auto"}                     # model decides (default)
{"type": "any"}                      # must call some tool
{"type": "tool", "name": "extract"}  # must call this exact tool
{"type": "none"}                     # must not call tools

# Parallel calls are opt-OUT, via a flag on tool_choice rather than a
# top-level parallel_tool_calls boolean.
{"type": "auto", "disable_parallel_tool_use": True}
```

Two behaviours that do not port. **Schemas are compiled and cached separately from
messages** — strict mode turns `input_schema` into a grammar and retains the
compiled artifact for up to 24 hours, so regulated data must never appear in
property names, `enum` values, `const` values or `pattern` regexes; only message
content carries the message-content protections. And **forced tool use is not
available everywhere**: Claude Opus 5.5, Sonnet 5.5, Fable 5.1, and Mythos 5.1
return HTTP 400 for `{"type": "any"}` and `{"type": "tool"}` whatever the
thinking settings, and manual extended thinking (`thinking: {"type": "enabled"}`)
accepts only `auto` and `none` on older models. On those models, get the
extraction guarantee from `auto` plus `strict: true` with one tool and a prompt
that asks for it, or from structured outputs. On models that still accept forcing
(Opus 5, Haiku 5.5), check what forcing does to thinking: on Haiku 5.5 the response starts with the
`tool_use` block and has no `thinking` block.

### Tool Result Injection Format

```python
# Best practice: structured JSON with status field
{
    "role": "tool",
    "tool_call_id": "call_abc123",
    "content": json.dumps({
        "status": "success",
        "data": {
            "temperature": 18,
            "condition": "cloudy",
            "humidity": 72,
            "wind_kph": 15
        }
    })
}

# For errors: include error type so model can reason about recovery
{
    "role": "tool",
    "tool_call_id": "call_abc123",
    "content": json.dumps({
        "status": "error",
        "error_type": "location_not_found",
        "message": "Could not find weather data for 'Paris, XX'",
        "suggestion": "Try 'Paris, FR' for Paris, France"
    })
}
```

### Tool Versioning and Deprecation

```python
# Version tools by name when making breaking changes
tools_v1 = [{"name": "search", ...}]
tools_v2 = [
    {"name": "search_v2",
     "description": "Improved search with filters. Use this instead of 'search'. "
                    "The 'search' tool is deprecated.",
     ...}
]

# Gradual migration: include both during transition period
# Monitor which version the model selects via logging
# Remove v1 after 30+ days of zero selection
```

---

## 7. Real-World Examples

### OpenAI Responses API — Built-in Tools

Alongside your own functions, the Responses API exposes provider-hosted tools that run
on OpenAI's side: you declare them and read the results, but never implement or execute
them. Conversation state lives in the companion Conversations API.

```python
response = client.responses.create(
    model="gpt-5.6-terra",
    input="Chart the revenue trend in the attached filings.",
    tools=[
        {"type": "code_interpreter",              # Python sandbox
         "container": {"type": "auto"}},
        {"type": "file_search",                   # RAG over uploaded files
         "vector_store_ids": ["vs_abc123"]},
        {"type": "web_search"},                   # live web lookup
        {"type": "function",                      # your own tool — flat shape
         "name": "get_weather",
         "description": "...",
         "parameters": {...},
         "strict": True},
    ],
)
# code_interpreter: executes Python; generates charts; solves math
# file_search: vector search over the named vector stores
# web_search / mcp / computer_use_preview: further hosted tools
# function: any custom API call, which you execute yourself
```

Note the shape difference for your own tools: Responses declares a function tool **flat**
(`type`/`name`/`description`/`parameters`/`strict` at the top level), while Chat Completions
nests the same fields under a `"function"` key.

### Structured Data Extraction

```python
# Force the model to always call extract_person — tool_choice="required"
# This converts the LLM into a structured extraction engine

extract_tool = {
    "name": "extract_person",
    "strict": True,
    "parameters": {
        "type": "object",
        "properties": {
            "name": {"type": "string"},
            "age": {"type": ["integer", "null"]},
            "role": {"type": "string", "enum": ["engineer", "manager", "executive"]}
        },
        "required": ["name", "age", "role"],
        "additionalProperties": False
    }
}

# Input: "Sarah Chen, 34, leads engineering at Anthropic"
# Output: {"name": "Sarah Chen", "age": 34, "role": "engineer"}
# Guaranteed valid JSON matching schema (with strict=true)
```

---

## 8. Tradeoffs

| Approach | Latency | Reliability | Flexibility | Best For |
|----------|---------|-------------|-------------|---------|
| Sequential tool calls | O(N) | High | High | Dependent calls |
| Parallel tool calls | O(max) | High | High | Independent calls |
| strict: true | ~same | Highest (no hallucination) | Lower (schema-constrained) | Structured extraction |
| tool_choice="required" (OpenAI) / `any` (Claude, where accepted) | ~same | High | Lower | Forcing output format |
| No tools (prose) | Fastest | Low (hallucination risk) | Highest | Conversational responses |

### Decoding the O(N) / O(max) latency column

```
O(N)   = cost grows once more for every additional call
O(max) = cost is set by the single largest term; extra calls are free
```

**What this actually says.** "`O(N)` means the tenth tool call costs you as much as the first; `O(max)` means it costs you nothing unless it happens to be the slowest."

| Symbol | What it is |
|--------|------------|
| `O(...)` | Big-O: how a quantity grows as `N` grows, ignoring constant factors |
| `N` | Number of tool calls issued in one turn |
| `O(N)` | Linear. Doubling the calls doubles the latency |
| `O(max)` | Constant in `N`. Adding one more fast call changes the total by nothing |
| "~same" | The other rows change decoding behaviour, not the number of calls |

**Walk one example.** The same tool at 800ms, called `N` times, priced both ways:

```
   N calls        O(N) latency          O(max) latency
     1              800 ms                 800 ms
     2            1,600 ms                 800 ms
     4            3,200 ms                 800 ms
     8            6,400 ms                 800 ms

   at N = 8 the gap is 6,400 - 800 = 5,600 ms of pure waiting
```

This is why "parallelize independent calls" is named the primary latency optimisation in Best Practices below: of everything in this table, it is the only change that alters the growth *class* rather than shaving the constant.

| Tool Output Format | Parseability | Token Efficiency | Model Comprehension |
|--------------------|-------------|-----------------|---------------------|
| Raw JSON | High | Low (verbose) | Medium |
| Structured JSON + status | High | Low | High |
| Compact JSON (no labels) | High | High | Medium |
| Natural language | Low | Medium | Highest |

---

## 9. When to Use / When NOT to Use

### Use Function Calling When:
- Need real-time data (weather, prices, news)
- Need to write to external systems (create calendar event, send email)
- Need deterministic computation (code execution, calculator)
- Building structured extraction pipelines (tool_choice="required")
- Agent needs multiple steps with different tools

### Avoid / Simplify When:
- Model already knows the answer (don't call search for historical facts)
- Task needs a single LLM call (no tool needed)
- Tool latency would be unacceptable (embedded in a <100ms SLA system)
- Tool outputs are too large (truncate aggressively — >4K token results bloat context)

---

## 10. Common Pitfalls

1. **Vague tool descriptions**: "Tool to get data" — model doesn't know when to call it. Always specify: what the tool does, when to call it (trigger conditions), when NOT to call it.

2. **Argument hallucination without strict mode**: Without `strict: true`, models invent enum values, ignore required fields, and pass wrong types. Always use strict mode for production.

3. **Tool result too large**: Returning a 10KB JSON response bloats context, degrades model reasoning, and increases cost. Truncate at ~500 words; summarize where possible. A model that ingested 10KB tool results over 10 steps uses 100KB of context — $0.50+ per run at $5/1M input-token pricing (e.g. GPT-5.6 Sol).

4. **Not handling tool errors**: Assuming tool calls always succeed. The model receives errors as observations and can recover — but only if you inject them as tool result messages with `status: "error"` rather than raising an exception.

5. **Forgetting to append the assistant message**: Before injecting tool results, you MUST append `response.choices[0].message` (the assistant's tool call) to messages. Skipping this breaks the conversation structure and causes API errors.

```python
# BROKEN: tool result appended without the assistant's tool_call message
messages.append({"role": "tool", "tool_call_id": tc.id, "content": result})
# API error: "'tool' message must follow an 'assistant' message with tool_calls"

# FIXED: assistant message first, then one tool message per call id
messages.append(response.choices[0].message)   # contains the tool_calls field
messages.append({"role": "tool", "tool_call_id": tc.id, "content": result})
```

6. **Overlapping tool responsibilities**: Two tools that do similar things confuse the model on which to pick. Ensure each tool has a unique, non-overlapping responsibility described explicitly in its description.

### Decoding the context-bloat number in Pitfall 3

```
tokens_per_result = bytes / 4                    ~4 bytes per token for English JSON
total_input       = sum over steps i of (i x tokens_per_result)
                  = tokens_per_result x N x (N + 1) / 2
```

**Read it like this.** "Tool results do not cost you once — every later step re-sends every earlier result, so the bill grows with the square of the step count, not linearly."

Nothing is removed from the message list between steps. Step 1 sends one result, step 2 re-sends result 1 plus result 2, step 3 re-sends all three. That is the triangular number `N(N+1)/2`, not `N`.

| Symbol | What it is |
|--------|------------|
| `N` | Number of agent steps. 10 in the pitfall above |
| `tokens_per_result` | One tool result converted to tokens. 10KB / 4 = 2,560 |
| `N x (N+1) / 2` | Triangular number: total result payloads billed across all N calls |
| `price_per_token` | $0.000005, i.e. $5 per 1M input tokens (GPT-5.6 Sol list price) |

**Walk one example.** Ten agent steps, 10KB of JSON per tool result:

```
  tokens_per_result = 10 x 1024 / 4 = 2,560 tokens

  naive reading ("100KB of context"):   10 x 2,560 =  25,600 tokens -> $0.128
  what you are actually billed:       2,560 x 10 x 11 / 2
                                    = 2,560 x 55    = 140,800 tokens -> $0.704

  ratio = 0.704 / 0.128 = 5.5x more than the context figure alone suggests
```

The "$0.50+ per run" quoted in the pitfall only makes sense on the accumulating total — the end-state context size understates the cost by 5.5x. This is also why the fix is truncation rather than a bigger context window: cutting each result to a 500-word equivalent (~670 tokens) brings the same ten-step run to `670 x 55 = 36,850` tokens, or $0.184.

---

## 11. Technologies & Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| **OpenAI function calling** | Tool use with GPT | `strict: true` for guaranteed JSON |
| **Anthropic tool use** | Tool use with Claude | Best instruction following |
| **[Instructor](../agentic_frameworks/structured_outputs_and_instructor.md)** | Pydantic + LLM tools | Validates and retries on failure |
| **LangChain tools** | Tool abstraction layer | 100+ pre-built tools |
| **[LangGraph tool node](../agentic_frameworks/langgraph.md)** | Tool execution in graphs | Built-in error handling |
| **Marvin** | Type-safe extraction | Maps LLM output to Python types |
| **OpenAI Responses API** | Managed tool execution | Hosted `code_interpreter`, `file_search`, `web_search`, MCP, computer use |
| **E2B** | Code execution tool | Secure sandbox; fast spin-up |

---

## 12. Interview Questions with Answers

**Q: What is function calling and how does it differ from a prompt that asks the model to output JSON?**
**Short:** Function calling emits structured tool_calls in a dedicated field; prompted JSON risks unparseable free text.
A: Function calling is a native model capability where the model is trained to recognize tool invocation opportunities and output structured call specifications in a dedicated message field separate from the text response. A prompt-to-JSON approach puts the JSON output in the text field and requires your code to parse it, leading to frequent format violations. With function calling: the model outputs `tool_calls` in a structured field, the protocol guarantees parseable JSON, `strict: true` mode uses constrained decoding to eliminate malformed arguments entirely, and the tool result injection has a defined message format. The fundamental difference is reliability — function calling is designed for machine consumption; prompted JSON is designed for a model that was asked nicely.

**Q: How does the parallel_tool_calls flag work and when should you use it?**
**Short:** parallel_tool_calls lets the model emit multiple independent tool requests in a single response.
A: When `parallel_tool_calls=True` (the default in OpenAI), the model can emit multiple tool calls in a single response, each with a unique `id`. You execute all of them (in parallel if independent), then inject one `role: "tool"` message per call, keyed by `tool_call_id`. When `parallel_tool_calls=False`, the model emits only one tool call per response, forcing sequential execution. Use parallel calls whenever the tools are logically independent — comparing two weather forecasts, searching multiple topics, or extracting entities from multiple documents. Use sequential when each call's result informs the next call's arguments.

**Q: What is strict mode in OpenAI's function calling and when is it essential?**
**Short:** Strict mode constrains decoding so tool arguments always exactly match the declared JSON schema.
A: Strict mode (`"strict": true` in the tool spec) uses constrained decoding — the model generates tokens only from the set allowed by the JSON schema. This guarantees the arguments always match the declared schema exactly: no extra keys, no wrong types, no missing required fields. Requirements: `additionalProperties: false` on all objects, all nested objects must declare their properties, and every key in `properties` must be listed in `required` — an "optional" argument is declared by adding `null` to its type union, never by leaving it out of `required`. Strict mode is essential for: production systems where argument parsing failures cause hard errors, structured extraction pipelines, and anywhere tool call reliability matters more than slight latency overhead. The trade-off: strict mode disallows dynamic or creative argument structures the model might otherwise produce.

**Q: How do you write a tool description to maximize correct selection accuracy?**
**Short:** State the tool's mechanism, trigger condition, exclusions, and a worked example in its description.
A: Include four elements: (1) what the tool does (mechanism); (2) when to call it (trigger condition — "call this when the user asks about X"); (3) when NOT to call it (disambiguation — "do not use for Y, use Z instead"); (4) examples of good call scenarios. Bad description: "Gets data." Good description: "Retrieves real-time stock prices for publicly traded companies. Call this when the user asks about current stock price, market cap, or recent price change. Do NOT use for historical prices — use get_historical_prices instead. Example: 'What is AAPL trading at?' → call with symbol='AAPL'." Description quality directly correlates with tool selection accuracy.

**Q: What is the complete message sequence for a single tool call?**
**Short:** Append the assistant's tool_calls message before the tool result message, or the API rejects the context.
A: (1) `user` message with the request; (2) LLM call with tools → response includes `assistant` message with `tool_calls` field; (3) Append the `assistant` message to conversation; (4) Execute the tool; (5) Append `tool` message with `tool_call_id` matching the call id and `content` containing the result; (6) Call the LLM again with the full updated messages; (7) LLM produces final `assistant` text response. The critical step developers miss: you must append the assistant's tool_call message (step 3) before appending tool results (step 5) — omitting step 3 causes an API error or incoherent context.

**Q: How do you handle a tool that intermittently returns errors or malformed results?**
**Short:** Inject a structured error result and retry only transient failures with exponential backoff before giving up.
A: Inject the error as a structured tool result message with `status: "error"`, the error type, and a suggestion. The model will read the error as an observation and can recover: try alternative arguments, use a different tool, or acknowledge the limitation. Add retry logic at the application layer: for transient errors (network timeout, rate limit), retry up to 3 times with exponential backoff before injecting the error. For malformed results, validate the tool output before injecting — if the API returned malformed JSON, inject an error message rather than the raw malformed string, which would confuse the model.

**Q: How should tool results be formatted for optimal model reasoning?**
**Short:** Return flat structured JSON with a status field and a summary, not deeply nested or multi-thousand-token prose.
A: Use structured JSON with a `status` field, relevant data fields, and sensible field names. Avoid: raw prose responses (hard to parse key facts), deeply nested objects (model loses track of structure), results over 2000 tokens (context bloat). Best practice: return exactly the fields the model needs; add a `summary` field for long results; truncate arrays to top-N results with a `total_results` count. For errors, always include `error_type` and `suggestion` so the model can reason about recovery. Test your tool result format by checking whether the model correctly references specific fields in its final response.

**Q: What is tool chaining and how does it differ from parallel tool use?**
**Short:** Tool chaining feeds one call's output into the next call's input; parallel tools run independently at once.
A: Tool chaining is sequential execution where the output of one tool becomes the input to the next. Example: `search("Apple stock price")` → gets URL → `fetch_page(url)` → gets full article → LLM summarizes. Parallel tool use is simultaneous execution of independent tools. Tool chaining is necessary when: there is a data dependency between calls (you need result A to form the arguments for B). The challenge with long chains is context growth — each tool result adds tokens. Implement context compression for chains exceeding 5 steps: summarize early tool results to save tokens while preserving key facts.

**Q: How do you version and deprecate tools in a live production agent?**
**Short:** Ship the new tool version alongside the old one, add a deprecation notice, and remove the old tool once selection logs show zero use.
A: Version by name: `search_v2` replaces `search`. During migration: include both tools in the spec, add deprecation notice to the old tool's description ("DEPRECATED: use search_v2 instead — it has better filtering"). Monitor which version the model selects via logging — model selection follows descriptions. After 30+ days of zero selection of the old tool, remove it. Breaking changes (parameter renames, schema changes) always warrant a new version. Non-breaking additions (new optional parameters) can be added to the existing tool. Never rename required parameters without a versioned migration.

**Q: What is the tool_choice parameter and when would you set it to "required"?**
**Short:** tool_choice="required" forces at least one tool call, useful for guaranteeing structured extraction output.
A: `tool_choice` controls whether the model must call a tool. `"auto"` (default): model decides freely. `"required"`: model must call at least one tool — use for structured extraction workflows where you always want a tool call, never a prose response. `"none"`: prohibit tool calls — use for final synthesis steps where you want prose. Specific tool: `{"type": "function", "function": {"name": "extract_entities"}}` — forces that exact tool, effectively turning the LLM into a structured extraction engine with `strict: true`. The most powerful combination: `tool_choice="required"` + `strict: true` + single tool = guaranteed structured output matching a schema on every call, with no parsing failures. Anthropic's equivalent, `{"type": "any"}`, returns HTTP 400 on Claude Opus 5.5, Sonnet 5.5, Fable 5.1, and Mythos 5.1, so on those models the guarantee comes from structured outputs or from `strict: true` under `auto`.

**Q: How do you design tools for a code generation agent vs. a research agent?**
**Short:** Code-agent tools return execution feedback like stdout and exit codes; research tools return ranked snippets.
A: Code agent tools prioritize execution feedback: `run_code(code, language)` returning structured output with `stdout`, `stderr`, `exit_code`, `execution_time_ms`; `read_file(path)` and `write_file(path, content)` returning success/error with file metadata; `run_tests()` returning `pass_count`, `fail_count`, `failures` list. Research agent tools prioritize information retrieval: `web_search(query)` returning structured snippets with `url`, `title`, `snippet`; `fetch_page(url)` returning cleaned text; `search_documents(query)` returning ranked results. The key design principle for both: return structured data with explicit status fields, and include enough metadata for the model to decide its next action without needing to call another tool just to clarify what happened.

**Q: How do you write tool descriptions that maximize correct tool selection across a large tool suite?**
**Short:** Add disambiguation and trigger phrases per tool, and route through a candidate-selection layer past 20 tools.
A: When a suite has 10+ tools, selection accuracy degrades because descriptions become harder for the model to distinguish. Four techniques counteract this: (1) disambiguation lines — "Use this tool for X. Do NOT use this for Y; use `tool_z` instead" directly in the description; (2) trigger phrases — "Call this whenever the user says phrases like 'current price', 'right now', 'as of today'"; (3) anti-trigger phrases — "Do not call this for historical data or future projections"; (4) example argument values embedded in parameter descriptions — "e.g., 'AAPL', 'MSFT', 'GOOGL'". For suites over 20 tools, add a router layer: a preliminary LLM call that receives only tool names and one-line summaries and selects 3-5 candidate tools, then passes only those full specs to the main call. This dramatically reduces the noise seen by the main model.

**Q: How do you handle tool call failures gracefully without breaking the agent loop?**
**Short:** Catch every tool exception and convert it to a structured error message instead of aborting the agent loop.
A: Never raise an exception from a tool failure — exceptions surface to the orchestrator and abort the agent loop. Instead, catch all exceptions in the tool executor and convert them to structured error result messages: `{"status": "error", "error_type": "timeout", "message": "API did not respond within 10s", "suggestion": "Try with a smaller query or retry in 30 seconds"}`. The model reads this error as an observation and can recover: retry with different arguments, try an alternative tool, or acknowledge the limitation to the user. Implement a per-tool retry policy at the executor level: transient errors (network timeout, rate limit 429) retry up to 3 times with exponential backoff (1s, 2s, 4s) before injecting the error message. Permanent errors (invalid argument, resource not found) fail immediately and inject the error without retrying.

**Q: When should tool calls be parallelized vs. kept sequential?**
**Short:** Parallelize calls with no data dependency; keep calls sequential when one call's result feeds the next.
A: Parallelize when: the tool calls have no data dependency (neither call's arguments depend on the other call's result), both calls are safe to execute concurrently (no shared mutable state), and the latency savings justify the implementation complexity. Sequential when: call B requires call A's result to form its arguments ("find the CEO of Apple, then look up their net worth"), or when one call is a gate on whether the next call is needed at all ("check if file exists before reading it"). Detection heuristic: scan the model's tool call batch — if all calls use only information already in the original user message or prior observations (not results from the same batch), they are independent and safe to parallelize. The speedup is max(T_1, T_2, ..., T_N) instead of T_1 + T_2 + ... + T_N — significant for N >= 3 slow calls.

**Q: With async tool calls, how do you match late results to calls and keep ordering correct?**
**Short:** Key every job by the original call_id, return results on that call_id against the newest response, and keep a timeout that returns an explicit no-answer result.
A: In OpenAI's async tool calling (GPT-6 Astra, 2026-09-03), the model keeps working after it issues a call marked `async: true`, so results can arrive several turns later and in any order. The `call_id` is the only correlation key: store `call_id -> job` when the call item arrives (you can start the job as soon as the complete call item streams in), and send the result as a `function_call_output` on that original `call_id`. Set `previous_response_id` to the newest response, not the one that issued the call, because other turns may have happened in between. If you expose a wait tool, return each finished result on its own `call_id` before the wait call's status, so the model sees the results when it resumes; keep task handles unique across the whole conversation. The guide does not cover a result that never arrives, so add a deadline that sends an explicit failure or no-answer result, or the model may wait on or assume an outcome it never received. Make the job idempotent too: a retried call must not run the side effect twice.

**Q: How do you prevent infinite tool call loops in a production agent?**
**Short:** Combine a hard step limit, exact-duplicate call detection, and periodic LLM progress scoring.
A: Three layers of defense: (1) hard step limit — hard-code a maximum number of tool call rounds (typically 20-50 depending on task complexity); inject "You have N steps remaining — prioritize completing the task" at each step to give the model self-awareness; (2) repetition detection — after each tool call, compare the (tool_name, arguments) pair to all previous calls; if an exact duplicate appears, inject "You have already called this tool with these arguments and received the following result: [result]. Do not repeat this call. Try a different approach or conclude the task." (3) progress scoring — every 5 steps, ask a lightweight LLM call: "Based on the trajectory so far, is the agent making meaningful progress? YES or NO." If NO, inject a refocus message or abort. The repetition detection is the most important layer — infinite loops almost always manifest as repeated identical tool calls.

**Q: How do strict mode and tool_choice differ between the OpenAI and Anthropic APIs?**
**Short:** OpenAI nests strict mode under function with string tool_choice; Anthropic nests it top-level with object tool_choice.
A: Both providers offer grammar-constrained tool arguments and forced tool calls, but the field shapes differ enough that a naive port fails at request-validation time. Strict mode: OpenAI puts `strict: true` inside the nested `"function"` object and requires every property to appear in `required` (optionality is a `null` type union); Anthropic puts `strict: true` at the top level of the tool beside `input_schema` and lets `required` list only the genuinely required keys. Tool choice: OpenAI's `tool_choice` is a string (`"auto"`, `"required"`, `"none"`) or a function object; Anthropic's is always an object, and the "call something" value is `{"type": "any"}` — there is no `"required"`. Parallel calls: OpenAI has a top-level `parallel_tool_calls` boolean that defaults to true; Anthropic makes it opt-out via `{"type": "auto", "disable_parallel_tool_use": true}` on `tool_choice`. Two Anthropic-specific gotchas are worth naming: compiled strict-mode grammars are cached separately from message content for up to 24 hours, so regulated data must stay out of property names, enums and regex patterns; and a forced `tool_choice` (`any` or `tool`) returns HTTP 400 on Opus 5.5, Sonnet 5.5, Fable 5.1, and Mythos 5.1 and alongside manual extended thinking, while on Haiku 5.5, which still accepts it, a forced call skips thinking.

**Q: How do you version tools and maintain backward compatibility in a live production system?**
**Short:** Version only breaking changes with a suffixed name; non-breaking optional additions extend the existing tool in place.
A: Version by appending `_v2`, `_v3` to the tool name when making breaking changes (parameter renames, removed required parameters, changed return schema). Non-breaking additions (new optional parameters with defaults, new optional return fields) do not require versioning — add them to the existing tool. Migration protocol: (1) add the new versioned tool to the spec alongside the old one; (2) add a deprecation notice to the old tool's description: "DEPRECATED: use `search_v2` which supports filtering. This tool will be removed 2026-09-01."; (3) monitor tool selection logs — the model will switch to the new tool if its description signals it is preferred; (4) after 30+ consecutive days of zero selection of the old tool, safely remove it. Never silently remove a tool the model might still select — the API will return an error for unrecognized tool call names.

---

## 13. Best Practices

1. **Write tool descriptions as triggers**: "Call this when X" and "Do NOT call this when Y" — disambiguate between similar tools explicitly.
2. **Use strict mode in production**: It eliminates argument hallucination at zero reliability cost; the constraints are `additionalProperties: false` on every object and every property listed in `required` (optional = null union).
3. **Always structured tool results**: Return JSON with a `status` field; never raw prose; truncate to 500-word equivalent maximum.
4. **Parallelize independent calls**: Identify tool calls with no data dependency and execute them concurrently; this is the primary latency optimization for agents.
5. **Log every tool call**: name, arguments, result, latency — essential for debugging which tool selection decision caused an incorrect final answer.
6. **Validate tool results before injecting**: Malformed API responses injected as tool results corrupt the model's context; validate schema or inject an error message.
7. **Handle tool errors as observations**: Inject failures as structured tool result messages, not exceptions — the model can recover from errors it can read.

---

## 14. Case Study: AI Travel Assistant Tool Suite

**Problem Statement**: Build a tool suite for an AI travel assistant serving 50,000 daily users. The assistant must handle flight search, hotel booking, weather lookup, and itinerary generation. Booking actions are irreversible and involve real money, so reliability and safety are paramount. Average session involves 8-12 tool calls across 3-4 tool types.

**Architecture Overview**:

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    USER(["User Request"])
    LLM["Travel Assistant LLM (strict mode)\ntool selection based on descriptions + context"]
    SF["search_flights\n(read-only)"]
    SH["search_hotels\n(read-only)"]
    GW["get_weather\n(read-only)"]
    GI["get_itinerary\n(read-only)"]
    CF["confirm_flight\n(write — HITL)"]
    CH["confirm_hotel\n(write — HITL)"]
    GATE["User approval gate\n(required before execution)"]
    API[["booking_api"]]
    RCPT(["Confirmation number + receipt"])

    USER --> LLM
    LLM -->|"tool calls (parallel where safe)"| SF
    LLM --> SH
    LLM --> GW
    LLM --> GI
    SF --> CF
    SH --> CH
    CF --> GATE
    CH --> GATE
    GATE --> API --> RCPT

    class USER,RCPT io
    class LLM base
    class SF,SH,GW,GI req
    class CF,CH req
    class GATE mathOp
    class API frozen
```

The read-only search tools run in parallel (cutting response latency from ~6 s sequential to ~3 s) while the irreversible write tools are structurally gated behind explicit user approval — the partitioning that keeps the booking error rate at 0.02%.

**Key Design Decisions**:

1. Read vs write tool separation: all search tools are read-only and can run in parallel; all confirmation tools are write-only and require explicit human approval before execution. This partitioning makes it structurally impossible to accidentally book without confirmation.

2. Description-level disambiguation: `search_flights` description includes "Use for availability and pricing only. Do NOT use to book — use `confirm_flight` after user approves." The model never conflates search and booking.

3. Strict mode on confirmation tools: `confirm_flight` and `confirm_hotel` use `"strict": true` with an enum for `payment_method` and ISO date strings for dates — eliminates hallucinated booking parameters.

4. Parallel search execution: when the user asks "find me flights and hotels in Paris for next weekend", both `search_flights` and `search_hotels` execute in parallel (they share no data dependency), reducing response latency from ~6s sequential to ~3s parallel.

5. Structured error propagation: if `search_flights` returns `{"status": "error", "error_type": "no_routes_found", "suggestion": "Try nearby airports: CDG or ORY"}`, the model reads the suggestion and retries with the alternative airport, without the user seeing the failure.

**Implementation**:

```python
# Responses API tool shape: type/name/description/parameters at the top level.
# (Chat Completions nests the same fields under a "function" key.)
tools = [
    {
        "type": "function",
        "name": "search_flights",
        "description": (
            "Search for available flights between two cities. "
            "Call when the user asks about flight options, prices, or schedules. "
            "Returns a list of flight options — does NOT book. "
            "To book after user selects, use confirm_flight."
        ),
        "strict": True,
        "parameters": {
            "type": "object",
            "properties": {
                "origin": {"type": "string", "description": "IATA code, e.g. 'JFK'"},
                "destination": {"type": "string", "description": "IATA code, e.g. 'CDG'"},
                "departure_date": {"type": "string", "description": "ISO date, e.g. '2026-06-15'"},
                "cabin": {
                    # strict mode requires every property in `required`;
                    # optionality is expressed with a null union, not omission
                    "type": ["string", "null"],
                    "enum": ["economy", "business", "first", None],
                    "description": "Pass null to default to economy."
                },
                "passengers": {"type": ["integer", "null"],
                               "description": "Number of passengers (1-9); null means 1"}
            },
            "required": ["origin", "destination", "departure_date", "cabin", "passengers"],
            "additionalProperties": False
        }
    },
    {
        "type": "function",
        "name": "confirm_flight",
        "description": (
            "Book a specific flight that the user has explicitly chosen and approved. "
            "ONLY call after the user has selected a flight from search results "
            "and confirmed they want to proceed. Never call speculatively."
        ),
        "strict": True,
        "parameters": {
            "type": "object",
            "properties": {
                "flight_id": {"type": "string", "description": "ID from search_flights result"},
                "passenger_name": {"type": "string"},
                "payment_method": {
                    "type": "string",
                    "enum": ["card_on_file", "new_card", "travel_credits"]
                }
            },
            "required": ["flight_id", "passenger_name", "payment_method"],
            "additionalProperties": False
        }
    }
    # ... search_hotels, confirm_hotel, get_weather, get_itinerary
]

async def execute_tools(tool_calls: list) -> list:
    """Execute read-only tools in parallel; gate write tools on user approval."""
    read_tools = {"search_flights", "search_hotels", "get_weather", "get_itinerary"}
    write_tools = {"confirm_flight", "confirm_hotel"}

    read_calls = [tc for tc in tool_calls if tc.name in read_tools]
    write_calls = [tc for tc in tool_calls if tc.name in write_tools]

    # Parallel execution for all read calls
    results = await asyncio.gather(*[execute_single(tc) for tc in read_calls])

    # Human approval gate for each write call
    for tc in write_calls:
        approved = await request_user_approval(tc)
        if approved:
            result = await execute_single(tc)
        else:
            result = {"status": "cancelled", "message": "User did not approve."}
        results.append(result)

    return results
```

**Results**:

- Tool selection accuracy: 97.3% (measured by logging tool calls vs. user intent)
- Booking error rate: 0.02% (eliminated wrong-tool booking via description disambiguation)
- Average session latency: 3.1s per round (parallel search saves ~3s vs sequential)
- User approval rate for booking: 84% (16% cancel after seeing confirmation details)

### Decoding the 97.3% tool selection accuracy

```
P(session correct) = p ^ C            p = per-call accuracy, C = calls per session
expected_bad       = sessions x (1 - p ^ C)
```

**Put simply.** "A per-call accuracy is not a per-session accuracy. Raise it to the power of the number of calls and the number gets a lot worse."

| Symbol | What it is |
|--------|------------|
| `p` | Per-call tool selection accuracy, 0.973 here |
| `C` | Tool calls in one session. 8–12 per the problem statement |
| `p ^ C` | Probability every single call in the session was right |
| `1 - p ^ C` | Probability at least one call in the session was wrong |

**Walk one example.** The stated 8–12 calls per session, at p = 0.973:

```
   C =  8     0.973^8  = 0.8033   ->  19.7% of sessions contain a wrong call
   C = 10     0.973^10 = 0.7606   ->  23.9%
   C = 12     0.973^12 = 0.7200   ->  28.0%

   at 50,000 daily sessions and C = 10:
   50,000 x (1 - 0.7606) = 11,970 sessions/day touched by a selection error
```

A headline 97.3% quietly becomes "roughly one session in four goes wrong somewhere." That is precisely why the design separates read tools from write tools: almost all of those errors land on a harmless read-only search and self-correct on the next turn, and the approval gate catches the rare one that lands on `confirm_flight`.

### Decoding the 0.02% booking error rate

```
bad_bookings = booking_attempts x error_rate
executed     = booking_attempts x approval_rate
```

**Stated plainly.** "A rate this small only means something once you multiply it by daily volume — and for an irreversible action, that product is the only number that matters."

| Symbol | What it is |
|--------|------------|
| `error_rate` | 0.02% = 0.0002. Wrong-tool bookings per booking attempt |
| `approval_rate` | 84%. Share of proposed bookings the user actually confirms |
| `1 - approval_rate` | 16% cancel after reading the confirmation. The gate doing its job |
| `booking_attempts` | Not every session books, so scale total sessions by the booking share |

**Walk one example.** Assume one session in ten of the 50,000 daily sessions reaches a booking step:

```
  booking attempts   = 50,000 x 0.10    = 5,000 per day
  executed           =  5,000 x 0.84    = 4,200 bookings
  cancelled at gate  =  5,000 x 0.16    =   800 stopped by the user
  wrong bookings     =  5,000 x 0.0002  =     1 per day
```

The gate's real value is not the 1 model error it blocks but the 800 human changes of mind it catches — ordinary cancellations outnumber model mistakes by 800 to 1 here. That asymmetry is what justifies the 200ms HITL overhead discussed next.

**Tradeoffs and Alternatives**:

- Single monolithic `travel_action` tool with an `action_type` parameter was considered — rejected because description quality degrades with many action types in one tool; separate tools give the model cleaner signals.
- Removing the approval gate for trusted users was considered — rejected because booking irreversibility makes the 200ms HITL overhead worthwhile at any trust level.
- Using `tool_choice="required"` for all calls was rejected — it forces a tool call even for pure conversational turns; `"auto"` is correct here.
