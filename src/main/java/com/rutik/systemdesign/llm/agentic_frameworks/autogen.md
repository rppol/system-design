# AutoGen — Deep Dive

---

## 1. Concept Overview

AutoGen (Microsoft Research) is a multi-agent framework where agents collaborate through conversational message passing. Unlike frameworks that define explicit workflows, AutoGen agents communicate by exchanging text messages — each agent processes incoming messages and generates responses. The key innovation: `UserProxyAgent` can automatically execute code written by `AssistantAgent`, creating a feedback loop where AI writes code, the agent runs it, and errors are automatically fed back for correction.

**AutoGen's successor is Microsoft Agent Framework 1.0**, which reached general availability on 2026-04-03 as the single, direct successor to both AutoGen and Semantic Kernel (docs: https://learn.microsoft.com/en-us/agent-framework/overview/). Microsoft describes it as combining AutoGen's simple agent/multi-agent abstractions with Semantic Kernel's enterprise-grade plumbing (session-based state, type safety, filters, telemetry), plus new graph-based workflows. AutoGen continues to receive bug fixes and security patches but is no longer where new capability lands; Microsoft publishes an AutoGen -> Agent Framework migration guide. This file now documents AutoGen as **lineage**: the conversational-agent and group-chat orchestration ideas that carried forward, and what breaks if you migrate an existing `autogen-agentchat` 0.7.x codebase. For the sibling migration, see [Semantic Kernel](semantic_kernel.md); for Magentic-One (Microsoft Research's orchestrator built on AutoGen v0.4), see [Magentic-One and AutoGen v0.4](../multi_agent_systems/magentic_one_and_autogen_v04.md).

AutoGen 0.2 established the conversation-based paradigm and shipped as the `pyautogen` package. AutoGen 0.4 previewed in fall 2024 and reached general availability on 2025-01-17, introducing a complete rewrite with an actor model (`AgentChat` and `Core` APIs), better async support, and cleaner multi-agent patterns — distributed as separate `autogen-agentchat` / `autogen-core` / `autogen-ext` packages, not as a new `pyautogen` version. (`pyautogen` itself still exists today, but only as a thin proxy package that installs `autogen-agentchat` under its own, unrelated version number — it was never versioned "0.4.x".)

**Current version**: `autogen-agentchat` 0.7.5 (2025-09-30) — the last widely-used release line before the framework moved into Agent Framework
**Production adoption signal**: Microsoft-backed, used in internal Microsoft products before the Agent Framework transition. Widely adopted historically for code generation automation, research assistants, and enterprise AI workflows; new work should target Microsoft Agent Framework instead.

---

## 2. Intuition

**One-line analogy**: AutoGen is like a group chat where AI agents message each other — one writes code, another runs it, a third reviews results — and the conversation continues until the task is complete.

**Mental model**: Imagine a developer (AssistantAgent) and a runtime environment (UserProxyAgent) collaborating. Developer says "here's the code to solve the problem." Runtime says "I ran it, here's the error." Developer says "I see, here's the fix." Runtime says "It worked, here's the output." This back-and-forth continues automatically until the code works or max_rounds is hit. The "conversation" is the protocol; code execution is the key capability.

**Why it matters**: Code generation and execution is the killer use case for AutoGen. Other frameworks require tool calls to run code. AutoGen's `UserProxyAgent` executes code inline in a subprocess, captures stdout/stderr, and feeds it back — creating a self-correcting loop that produces working code more reliably than single-shot generation.

**Key insight**: The conversation paradigm makes multi-agent coordination explicit and debuggable — you can read the conversation history and understand exactly what each agent decided and why. The trade-off: conversations are non-deterministic, agents may loop or disagree, and stopping conditions must be carefully designed.

---

## 3. Core Principles

**Conversable agents**: Every agent is a `ConversableAgent` — it can send and receive messages. The message is the universal interface: text, code, tool results, errors all flow as messages. This uniformity makes it easy to add new agent types without changing the framework.

**UserProxyAgent as executor**: `UserProxyAgent` represents the "human" in the loop. With `human_input_mode="NEVER"`, it automatically executes code blocks in the assistant's messages and returns results. With `human_input_mode="ALWAYS"`, it prompts a real human. With `human_input_mode="TERMINATE"`, it prompts humans only when the assistant says "TERMINATE."

**Termination conditions**: Without explicit termination, agents can loop forever. Termination mechanisms: (1) `max_consecutive_auto_reply` — stop after N auto-replies from UserProxyAgent; (2) `is_termination_msg` function — return True when a message matches a condition (e.g., contains "TASK_COMPLETE"); (3) `max_turns` — limit total conversation turns.

**Group chat with speaker selection**: `GroupChatManager` orchestrates multi-agent conversations. It maintains a message history and decides which agent speaks next — either round-robin, random, or via an LLM that reads the conversation and picks the most relevant speaker.

**Code safety**: Running LLM-generated code automatically is risky. AutoGen supports: Docker execution (isolate in container), virtual environment (limited permissions), or no execution (require human approval). Never run `human_input_mode="NEVER"` with `use_docker=False` in production without sandboxing.

---

## 4. Types / Architectures / Strategies

### Agent Types

| Agent | Role | Key Configuration |
|-------|------|------------------|
| `AssistantAgent` | LLM-backed, generates code/answers | `llm_config`, `system_message` |
| `UserProxyAgent` | Executes code, represents human | `human_input_mode`, `code_execution_config` |
| `ConversableAgent` | Base class for custom agents | Subclass and override methods |
| `GroupChatManager` | Coordinates multi-agent group chat | `groupchat`, `llm_config` |

### Human Input Modes

| Mode | Behavior | Use Case |
|------|---------|---------|
| `NEVER` | Full automation, no human input | Batch processing |
| `ALWAYS` | Human approves every message | High-stakes decisions |
| `TERMINATE` | Human consulted only when agent says "TERMINATE" | Interactive with safety check |

### Code Execution Options

| Option | Safety | Use Case |
|--------|--------|---------|
| `use_docker=True` | High (isolated container) | Production |
| `use_docker=False` | Low (host process) | Development only |
| `work_dir="sandbox/"` | Medium (file isolation) | Controlled development |

### Multi-Agent Patterns

1. **Two-agent**: AssistantAgent + UserProxyAgent (most common)
2. **Group chat**: 3+ agents in round-robin or LLM-selected conversation
3. **Nested chat**: One agent initiates a sub-conversation with other agents
4. **Sequential**: Chain of two-agent pairs (A↔B, then B↔C, then C↔D)

Group-chat coordination generalizes to the debate/consensus and orchestrator-worker patterns in
[Multi-Agent Systems](../multi_agent_systems/multi_agent_systems.md).

---

## 5. Architecture Diagrams

### Two-Agent Code Generation Loop

```
User: "Write Python code to scrape product prices from a website"

UserProxyAgent.initiate_chat(assistant, message="Write code to...")
       |
       v
AssistantAgent (LLM):
  "Here's the scraper code:
   ```python
   import requests
   from bs4 import BeautifulSoup
   ...
   ```
   Please run this and check the output."
       |
       v
UserProxyAgent (code execution):
  Execute code in subprocess
  "ModuleNotFoundError: No module named 'beautifulsoup4'"
       |
       v
AssistantAgent (LLM):
  "The error is missing beautifulsoup4. Let me fix:
   ```python
   import subprocess
   subprocess.run(['pip', 'install', 'beautifulsoup4'], ...)
   import requests
   from bs4 import BeautifulSoup
   ...
   ```
   Please run this again."
       |
       v
UserProxyAgent:
  Execute fixed code
  "Output: [{product: 'Widget', price: '$9.99'}, ...]"
       |
       v
AssistantAgent:
  "The scraper works. Here are 10 products with prices.
   TERMINATE"
       |
       v
UserProxyAgent: sees "TERMINATE" → stops conversation
Result: working code + price data
```

### GroupChat Flow

```
GroupChat(agents=[researcher, coder, reviewer])
GroupChatManager (LLM selects who speaks)

User: "Build and test a caching module"

Round 1: Manager selects Researcher
  Researcher: "Here are the requirements: LRU cache, max_size, TTL..."

Round 2: Manager selects Coder
  Coder: "Here's the implementation + test code..."
  UserProxy executes tests → "2/5 tests passing"

Round 3: Manager selects Reviewer
  Reviewer: "I see the TTL logic is wrong. The cache eviction..."

Round 4: Manager selects Coder
  Coder: "Fixed the TTL logic:..."
  UserProxy executes tests → "5/5 tests passing"

Round 5: Manager selects Reviewer
  Reviewer: "All tests pass. APPROVE."

Termination: is_termination_msg returns True for "APPROVE"
```

---

## 6. How It Works — Detailed Mechanics

### Basic Two-Agent Code Generation

```python
import autogen

llm_config = {
    "model": "gpt-6.2-sol",
    "api_key": os.environ["OPENAI_API_KEY"],
    "temperature": 0,
}

# AssistantAgent: powered by LLM, generates solutions
assistant = autogen.AssistantAgent(
    name="assistant",
    llm_config=llm_config,
    system_message=(
        "You are a senior Python engineer. When writing code, ensure it is "
        "production-quality: error handling, type hints, and docstrings. "
        "Say TERMINATE when the task is complete."
    )
)

# UserProxyAgent: executes code, represents human
user_proxy = autogen.UserProxyAgent(
    name="user_proxy",
    human_input_mode="NEVER",   # fully automated
    max_consecutive_auto_reply=10,  # stop after 10 auto-replies
    code_execution_config={
        "work_dir": "coding",   # code is saved and executed here
        "use_docker": False,     # DEVELOPMENT ONLY; use True in production
        "timeout": 60,           # kill process after 60 seconds
    },
    is_termination_msg=lambda msg: "TERMINATE" in msg.get("content", "")
)

# Start the conversation
chat_result = user_proxy.initiate_chat(
    assistant,
    message=(
        "Write a Python function that takes a list of dicts and groups them by a key. "
        "Include unit tests."
    )
)

print(chat_result.summary)
print(f"Turns: {len(chat_result.chat_history)}")
```

### Custom Termination Logic

```python
def is_done(message):
    """Stop when assistant says DONE or provides a final answer."""
    content = message.get("content", "").lower()
    return (
        "terminate" in content or
        "task complete" in content or
        content.strip().endswith("done.")
    )

user_proxy = autogen.UserProxyAgent(
    name="user_proxy",
    human_input_mode="TERMINATE",  # ask human only when agent says TERMINATE
    is_termination_msg=is_done,
    max_consecutive_auto_reply=15,
    code_execution_config={"work_dir": "output", "use_docker": True}
)
```

### Group Chat with Multiple Agents

```python
import autogen

llm_config = {"model": "gpt-6.2-sol", "api_key": os.environ["OPENAI_API_KEY"]}

# Specialist agents
planner = autogen.AssistantAgent(
    name="Planner",
    system_message=(
        "You are a project planner. Break down the task into subtasks. "
        "Do not write code yourself."
    ),
    llm_config=llm_config
)

engineer = autogen.AssistantAgent(
    name="Engineer",
    system_message=(
        "You are a Python engineer. Write clean, tested code for the assigned tasks."
    ),
    llm_config=llm_config
)

critic = autogen.AssistantAgent(
    name="Critic",
    system_message=(
        "You are a code reviewer. Review code for correctness, security, and efficiency. "
        "Say APPROVE when satisfied."
    ),
    llm_config=llm_config
)

user_proxy = autogen.UserProxyAgent(
    name="executor",
    human_input_mode="NEVER",
    code_execution_config={"work_dir": "coding", "use_docker": True},
    is_termination_msg=lambda msg: "APPROVE" in msg.get("content", "")
)

# Group chat orchestration
group_chat = autogen.GroupChat(
    agents=[user_proxy, planner, engineer, critic],
    messages=[],
    max_round=20,
    speaker_selection_method="auto"  # LLM selects next speaker
)

manager = autogen.GroupChatManager(
    groupchat=group_chat,
    llm_config=llm_config
)

user_proxy.initiate_chat(
    manager,
    message="Build a REST API client for the GitHub API that lists repositories for a user"
)
```

### Nested Chats (AutoGen 0.2 Pattern)

```python
# Outer agent orchestrates; inner conversation is a sub-task
outer_assistant = autogen.AssistantAgent(
    name="outer",
    llm_config=llm_config,
    system_message="You orchestrate complex tasks by breaking them into sub-problems."
)

# Register a nested chat for sub-tasks
nested_code_chat = {"recipient": inner_engineer, "message": "{task}", "max_turns": 5}
outer_assistant.register_nested_chats(
    [nested_code_chat],
    trigger=lambda msg: "CODE_TASK:" in msg
)
```

### AutoGen 0.4 AgentChat API

```python
# AutoGen 0.4 introduces cleaner async API
from autogen_agentchat.agents import AssistantAgent, UserProxyAgent
from autogen_agentchat.teams import RoundRobinGroupChat
from autogen_ext.models import OpenAIChatCompletionClient

model_client = OpenAIChatCompletionClient(model="gpt-6.2-sol")

assistant = AssistantAgent(
    name="assistant",
    model_client=model_client,
    system_message="You are a helpful coding assistant.",
)

user_proxy = UserProxyAgent(
    name="user",
    description="Human user who reviews and approves code."
)

team = RoundRobinGroupChat([assistant, user_proxy], max_turns=10)

# Async execution
import asyncio
async def main():
    result = await team.run(task="Write a merge sort algorithm")
    print(result.messages[-1].content)

asyncio.run(main())
```

### Budget Control

```python
# Track token usage across conversation
from autogen.token_count_utils import count_token

class BudgetTracker:
    def __init__(self, max_tokens: int = 50000):
        self.total_tokens = 0
        self.max_tokens = max_tokens

    def update(self, messages: list) -> bool:
        """Returns False if budget exceeded."""
        for msg in messages:
            self.total_tokens += count_token(msg.get("content", ""), "gpt-4o")
        return self.total_tokens < self.max_tokens

tracker = BudgetTracker(max_tokens=50000)

# Check budget in termination function
def is_termination(msg):
    if not tracker.update([msg]):
        print(f"Budget exceeded: {tracker.total_tokens} tokens used")
        return True
    return "TERMINATE" in msg.get("content", "")
```

---

## 7. Real-World Examples

**Microsoft GitHub Copilot Workspace**: AutoGen-inspired multi-agent architecture (planner + coder + executor) for generating entire repository implementations from natural language descriptions.

**Microsoft Power Automate AI Builder**: AutoGen used internally for code generation workflows that create Power Apps components from business requirements.

**Data analysis automation**: Analyst teams use AutoGen to build ad-hoc data analysis pipelines: user describes analysis in natural language → assistant writes pandas code → executor runs it → assistant interprets results → generates report.

**ML experiment automation**: Research teams: assistant designs experiment → coder implements training script → executor runs on GPU cluster → assistant analyzes results → proposes next experiment. Accelerates ML research iteration.

**Internal enterprise chatbots**: Companies use AutoGen's conversation model for internal tools where the "tool" is another LLM specialist (legal assistant ↔ compliance reviewer ↔ approval agent).

---

## 8. Tradeoffs

| Dimension | AutoGen | LangGraph | CrewAI |
|-----------|---------|-----------|--------|
| Code execution | First-class | Tool call | External tool |
| Workflow explicitness | Implicit (conversation) | Explicit (graph) | Medium (tasks) |
| Debugging | Medium (read conversation) | Good (inspect state) | Medium |
| State management | Conversation history | Explicit TypedDict | Implicit |
| Human-in-loop | First-class (human_input_mode) | First-class | Limited |
| Non-code tasks | Good | Excellent | Excellent |
| Production safety | Requires Docker | No code execution issue | No code execution issue |
| Learning curve | Low-Medium | High | Low |
| Non-determinism | High (conversation-driven) | Low (explicit graph) | Medium |

---

## 9. When to Use / When NOT to Use

**Use AutoGen when:**
- Primary task involves code generation and execution in a feedback loop
- Human-in-the-loop with configurable automation level is important
- Conversational multi-agent coordination is natural for the task
- Building research assistants that write and run analysis code
- Team wants to configure agents by describing them in natural language

**Do NOT use AutoGen when:**
- Workflow is deterministic and well-defined — [LangGraph](langgraph.md)'s explicit graph is more predictable
- Code execution is not part of the task — AutoGen's main value-add is the execute-and-feedback loop
- Production deployment with tight cost/latency constraints — conversation loops are expensive and variable-length
- Strict state management required — conversation history is hard to query programmatically
- Task requires complex conditional routing — LangGraph's conditional edges are more appropriate

---

## 10. Common Pitfalls

**Pitfall 1: Running code without Docker in production**
Production incident: AutoGen agent with `use_docker=False` and `human_input_mode="NEVER"` executed `os.system("rm -rf /")` from an LLM-generated script (adversarial input via a research task). The entire production server was destroyed. Rule: never use `use_docker=False` in production with automated code execution.

**Pitfall 2: Infinite loops without termination conditions**
Without `max_consecutive_auto_reply` and `is_termination_msg`, agents can loop until API limits or context window is hit. Set both: `max_consecutive_auto_reply=10` as a hard cap, `is_termination_msg` for graceful termination. Default max_consecutive_auto_reply in AutoGen is also 10 but confirm this for your version.

**Pitfall 3: Context window exhaustion in long conversations**
Each message is appended to history. After 20 rounds of 500-token messages: 10K tokens of history in every LLM call. After 50 rounds: 25K tokens. With a 1M-token context window (gpt-6.2-sol: 1.05M): effectively unlimited, but costs grow linearly. Set `max_turns` or `max_consecutive_auto_reply` to cap this. For long-running automation: summarize conversation history at checkpoints.

**What this actually says.** "History size grows linearly with rounds, but the money you spend on it grows quadratically, because every round re-sends every earlier round."

That distinction is the one the sentence above glosses. "Costs grow linearly" is true of the cost *of round `r`*; it is not true of the conversation total, which is a sum of a growing series.

| Symbol | What it is |
|--------|------------|
| `r` | Rounds completed so far |
| `t` | Tokens per message, 500 here |
| `r x t` | History resent as input on the next call — linear in `r` |
| `sum r x t` | Tokens paid across the whole conversation, roughly `t x r^2 / 2` |
| `max_consecutive_auto_reply` | The cap that bounds `r`, and therefore bounds the square |

**Walk one example.** Per-call history against cumulative spend, at gpt-6.2-sol's $2/M input:

```
  rounds r    history r x 500    cost of that call    cumulative history cost
     10           5,000 tok         $0.010                 $0.055
     20          10,000 tok         $0.020                 $0.21
     50          25,000 tok         $0.050                 $1.28

  ratio 50 rounds vs 20 rounds
    per-call    0.050 / 0.020   =  2.5x     (linear, as the text says)
    cumulative  1.28  / 0.21    =  6.1x     (quadratic, what you are billed)
```

Going from 20 rounds to 50 is 2.5× the messages but 6× the money. This is why
`max_consecutive_auto_reply=10` is a cost control and not merely a safety rail: halving the
cap cuts total spend roughly fourfold, not twofold.

**Why a 1M-token context window is a trap here.** A large window removes the *error* that
would otherwise stop a runaway conversation, so nothing fails — the loop just keeps going
and the invoice keeps squaring. Before long context windows, context exhaustion was a crude
but effective circuit breaker. Now the only circuit breaker is the one you configure.

**Pitfall 4: Trusting LLM-generated TERMINATE signals**
If the LLM is instructed to say "TERMINATE when done" but hallucinations trigger the word early, the conversation stops prematurely with an incomplete solution. Make termination signals unique and unambiguous: `"TASK_SUCCESSFULLY_COMPLETED"` is harder to accidentally trigger than `"TERMINATE"`.

```python
# BROKEN: substring match fires on "Do NOT say TERMINATE yet" or quoted instructions
is_termination_msg=lambda msg: "TERMINATE" in msg.get("content", "")

# FIX: unique sentinel, matched only at the end of the message
SENTINEL = "TASK_SUCCESSFULLY_COMPLETED"
is_termination_msg=lambda msg: msg.get("content", "").rstrip().endswith(SENTINEL)
```

**Pitfall 5: Non-deterministic speaker selection**
`speaker_selection_method="auto"` uses an LLM to decide who speaks next. This can produce unexpected routing: the manager picks the wrong specialist, causing repeated back-and-forth. For predictable workflows: use `speaker_selection_method="round_robin"` or `"random"`.

**Pitfall 6: Missing error handling in code execution**
Code that raises uncaught exceptions returns a stack trace to the LLM. Most models handle this well and retry. But if the error is in a dependency (network timeout, file not found), the agent may retry the wrong part. Add explicit error handling in tool implementations and test code execution independently.

---

## 11. Technologies & Tools

| Tool | Category | Notes |
|------|----------|-------|
| `autogen-agentchat` | Framework (current line) | `pip install autogen-agentchat`; the canonical 0.4+ package name — `pyautogen` was never versioned "0.4.x" |
| `autogen-core` | Actor runtime | Low-level message-passing runtime `AgentChat` is built on |
| `autogen-ext` | Extensions | Model clients, tools, executors |
| Microsoft Agent Framework | Successor | Microsoft Agent Framework 1.0 — where new Microsoft-stack agent work goes |
| Docker | Code execution sandbox | Required for production code execution |
| OpenTelemetry | Observability | `autogen-core` emits OTel spans natively; no LangChain dependency required |

**Version notes:**
- AutoGen 0.2.x: original, widely documented; `ConversableAgent`, `GroupChat`; distributed as `pyautogen`
- AutoGen 0.4.x (previewed fall 2024, GA 2025-01-17): complete rewrite; `AgentChat` API, `Core` API, better async; breaking changes from 0.2; distributed as `autogen-agentchat`/`autogen-core`/`autogen-ext`, not a new `pyautogen` version
- `autogen-agentchat` 0.7.x (current: 0.7.5, 2025-09-30): last widely-used release line
- Microsoft Agent Framework 1.0 (2026-04-03): direct successor to both AutoGen and Semantic Kernel
- Install: `pip install "autogen-agentchat>=0.4"` for the current API; the `pyautogen` name still works as a proxy but installs the same `autogen-agentchat` code under its own version numbering

---

## 12. Interview Questions with Answers

**Q: What is AutoGen and what is its key differentiator?**
**Short:** The `UserProxyAgent` auto-executes an `AssistantAgent`'s code and feeds errors back, forming a self-correcting code loop.
AutoGen is a multi-agent framework from Microsoft Research where agents coordinate through conversational message passing. Its key differentiator is the `UserProxyAgent` with code execution: it runs Python code blocks from `AssistantAgent` messages automatically in a subprocess, captures output or errors, and feeds them back. This creates a self-correcting code generation loop that is more reliable than single-shot code generation. The conversation model makes the coordination transparent — you can read the chat history to understand every decision.

**Q: What is a ConversableAgent and how do AssistantAgent and UserProxyAgent differ?**
**Short:** `ConversableAgent` is the base class; `AssistantAgent` adds an LLM backend and `UserProxyAgent` represents a human or code executor.
`ConversableAgent` is the base class — any agent that can send and receive messages. `AssistantAgent` is a `ConversableAgent` with an LLM backend; it generates responses using an LLM. `UserProxyAgent` is a `ConversableAgent` that represents a human or automated executor — it can execute code, prompt real humans, or auto-reply based on configuration. The two-agent pattern (AssistantAgent + UserProxyAgent) is AutoGen's fundamental building block: assistant generates code, user_proxy executes it and returns results.

**Q: What are the human_input_mode options and when do you use each?**
**Short:** `NEVER` fully automates, `ALWAYS` requires approval on every message, and `TERMINATE` asks a human only after the assistant signals done.
Three modes: `NEVER` — fully automated, user_proxy never prompts a human; suitable for batch processing or fully trusted tasks; `ALWAYS` — requires human approval for every message; suitable for high-stakes decisions (deploying code, sending emails); `TERMINATE` — automated until the assistant says a termination phrase (e.g., "TERMINATE"), then prompts a human to review the result; suitable for interactive tasks where you want human sign-off on the final output. For production automation: `NEVER` with Docker code execution and a well-defined termination condition.

**Q: How do you implement a GroupChat and what is the speaker_selection_method?**
**Short:** `GroupChatManager` picks the next speaker via `round_robin`, `random`, or an LLM-driven `auto` selection.
`GroupChat` holds a list of agents and a message history. `GroupChatManager` controls who speaks next. `speaker_selection_method` options: `"round_robin"` — agents speak in order (predictable, simple); `"random"` — random selection (adds variety, less predictable); `"auto"` — a manager LLM reads the conversation and selects the most appropriate speaker (most flexible, adds LLM call overhead). For structured workflows: `round_robin` or explicit custom selection. For research or exploration tasks: `"auto"` lets the manager route to the right specialist organically.

**Q: What is the code execution security model in AutoGen?**
**Short:** Docker isolates code execution from the host; running without Docker or an equivalent sandboxed executor is unsafe in production.
AutoGen supports three execution contexts: (1) `use_docker=True` — code runs in an isolated Docker container; the container has no access to the host filesystem beyond the configured work_dir volume; recommended for production; (2) `use_docker=False` — code runs in the host process; dangerous in production (generated code has full host access); (3) Custom executor via `code_execution_config["executor"]` — implement a `CodeExecutor` interface for custom sandboxing (e.g., AWS Lambda, Kubernetes job). Security rule: any AutoGen deployment with automated code execution (`human_input_mode="NEVER"`) requires Docker or equivalent sandboxing.

**Q: How does AutoGen handle conversations that produce errors?**
**Short:** `UserProxyAgent` forwards captured stderr back to the assistant, which diagnoses and retries until the code works or the reply cap is hit.
When `UserProxyAgent` executes code that raises an exception, it captures the full stderr output and sends it back to `AssistantAgent` as a message: "Error: ModuleNotFoundError: No module named 'pandas'". The assistant sees this and typically: (1) diagnoses the error, (2) proposes a fix (install the dependency, fix the logic error), (3) writes corrected code. This feedback loop runs until the code works or `max_consecutive_auto_reply` is reached. For non-code errors (LLM generates a nonsensical response): the user_proxy receives the message and forwards it to the assistant, which typically self-corrects.

**Q: How do you control conversation costs in AutoGen?**
**Short:** Cap `max_consecutive_auto_reply` and `GroupChat` turns, add a custom termination check, and stop the run when tracked token spend hits a dollar budget.
Four levers: (1) `max_consecutive_auto_reply` — hard cap on auto-replies; set to 10-15 for most tasks; (2) `max_turns` in GroupChat — total turns across all agents; (3) Custom `is_termination_msg` — stop immediately when task is complete; (4) Token counting: track `llm_output["usage"]` from each LLM call; terminate when budget exceeded. Concrete: at gpt-6.2-sol's $2/1M input and $10/1M output, a 20-turn code generation conversation with 1K tokens/turn costs about $0.60 — $0.20 of output plus about $0.42 for the ~210K tokens of history re-sent as input. Set a $1 per run hard limit via budget tracking.

**Q: What are nested chats and when do you use them?**
**Short:** A nested chat lets one agent spawn an encapsulated sub-conversation between another agent pair to handle a complex sub-task.
Nested chats allow one agent to initiate a sub-conversation with another pair of agents as part of handling a message. Example: `outer_assistant` receives a task, detects it requires specialized code generation, triggers a nested conversation between `code_writer` and `code_executor`, and uses the result in the outer conversation. Use nested chats when: a sub-task is complex enough to require its own feedback loop but should be encapsulated from the main conversation; a specialist agent pair is reused across multiple outer conversations. AutoGen 0.4 has a cleaner API for this via registered sub-tasks.

**Q: How does AutoGen 0.4 differ from 0.2?**
**Short:** AutoGen 0.4 is a full rewrite: separate `AgentChat`/`Core` APIs, fully async operation, and a model client replacing `llm_config`.
AutoGen 0.4 is a complete architectural rewrite: (1) Two APIs: `AgentChat` (high-level, similar to 0.2) and `Core` (low-level, actor model for building custom agents); (2) First-class async: all operations are async; (3) Package reorganization: `autogen-agentchat`, `autogen-core`, `autogen-ext` as separate packages; (4) Breaking changes: `ConversableAgent` classes changed significantly; 0.2 code requires migration; (5) Better model abstraction: `OpenAIChatCompletionClient` replaces the `llm_config` dict; (6) Improved streaming support. For new projects: use 0.4. For existing 0.2 code: pin `pyautogen<0.3` until migrated.

**Q: How do you add custom tools to AutoGen agents?**
**Short:** AutoGen 0.2 passes Python functions via `function_map`; 0.4 wraps them in a `FunctionTool` attached to the agent's `tools` list.
In AutoGen 0.2: define Python functions and pass them to `AssistantAgent` via `function_map`. The assistant generates function call syntax; `UserProxyAgent` executes the functions. In AutoGen 0.4: use the `FunctionTool` wrapper:
```python
from autogen_ext.tools import FunctionTool

def search_web(query: str) -> str:
    """Search the web for current information."""
    return search_api(query)

tool = FunctionTool(search_web, description="Search the web")
assistant = AssistantAgent(name="assistant", tools=[tool], ...)
```
Tools differentiate agents in a GroupChat — a `Researcher` agent with `search_web` and a `Coder` agent with `code_executor` serve different roles.

**Q: How would you use AutoGen for a data analysis pipeline?**
**Short:** A `UserProxyAgent` executor and `AssistantAgent` analyst loop through writing, running, and interpreting pandas code until done.
Pattern: UserProxyAgent (executor) ↔ AssistantAgent (analyst). User provides data description and analysis goal. Assistant writes pandas code for data loading, cleaning, and analysis. Executor runs each code block and returns output (dataframes, statistics, matplotlib output). Assistant interprets results and proposes next analysis step. Continues until final report is generated. Key config: `code_execution_config={"work_dir": "analysis", "use_docker": True}`. The Docker container has access to the data directory via volume mount. Stop condition: assistant says "ANALYSIS_COMPLETE" and prints summary.

**Q: How do you test AutoGen conversations?**
**Short:** Mock the LLM for deterministic flow tests, use a cheap model with a short reply cap for integration tests, and save real runs for end-to-end checks.
Testing approach: (1) Deterministic testing with mock LLM: replace `ChatOpenAI` with a mock that returns pre-defined sequences of messages; test that the conversation flows correctly and code is executed; (2) Integration testing: use a real LLM on simple tasks (sort a list, write a hello world) with a short `max_consecutive_auto_reply=3` limit; verify the result is correct; (3) End-to-end testing: run the full conversation with your LLM on representative tasks; evaluate outputs against expected results. Avoid testing with expensive models on complex tasks in CI — use GPT-4o-mini for CI tests.

**Q: What are the failure modes of AutoGen multi-agent conversations?**
**Short:** Common failures are early termination, infinite retry loops, wrong-specialist picks in `auto` mode, repeated mistakes, and context exhaustion.
Common failures: (1) Early termination — agent says "TERMINATE" before task is complete; often caused by ambiguous termination phrases in the system message; (2) Infinite loop — agents cycle between approaches without making progress; `max_consecutive_auto_reply` prevents indefinite loops but the conversation may terminate without a result; (3) Agent confusion in GroupChat — with `speaker_selection_method="auto"`, the manager LLM may pick the wrong specialist repeatedly; (4) Code that never works — for hard coding tasks, the agent may make the same mistake repeatedly across retries; (5) Context window exhaustion — long conversations accumulate too many tokens; the LLM's performance degrades with very long context.

**Q: How do you handle conversation divergence in multi-agent AutoGen systems?**
**Short:** Bound rounds with termination callbacks and `max_consecutive_auto_reply`, then inject a summarize-and-conclude message at token thresholds.
Set explicit termination conditions using is_termination_msg callbacks, maximum round limits (max_consecutive_auto_reply), and conversation summarization at checkpoints. Without these, agents can loop indefinitely in polite disagreements or tangential discussions. Monitor token consumption per round and inject a "summarize and conclude" message when budget thresholds are hit.

**Q: How does AutoGen's code execution sandbox work and what are its security implications?**
**Short:** Docker isolates execution by default; harden it with read-only mounts, resource limits, and no network, and never use the local executor in production.
AutoGen executes generated code in a Docker container by default (DockerCommandLineCodeExecutor), providing process isolation. Security considerations: (1) mount only necessary directories read-only; (2) set resource limits (CPU, memory, network); (3) disable network access unless explicitly needed; (4) never run with host filesystem access in production. The local executor (LocalCommandLineCodeExecutor) is faster but runs code directly on the host — use only in development.

**Q: What replaces AutoGen's core abstractions in Microsoft Agent Framework?**
**Short:** `Agent` (with a chat client like `OpenAIChatClient`) replaces `AssistantAgent`, and graph-based Workflows replace `GroupChat`.
`AssistantAgent` maps to `agent_framework.Agent`, constructed with a `client` (e.g. `OpenAIChatClient`) instead of a `model_client`/`llm_config` dict. `UserProxyAgent`'s code-execution role is now a tool the agent calls rather than a distinct conversational participant. The bigger shift is multi-agent: `GroupChat`/`RoundRobinGroupChat`/`SelectorGroupChat` orchestrate through an event-driven actor runtime (`autogen-core`'s message bus), while Agent Framework orchestrates through explicit, graph-based Workflows — a data-flow model closer to LangGraph than to AutoGen's conversation loop. Teams already familiar with AutoGen's `GraphFlow` extension find this transition easier since it is the same mental model formalized.

**Q: What breaks when you migrate an existing `autogen-agentchat` 0.7.x codebase to Agent Framework?**
**Short:** Single-agent code ports almost directly, but multi-agent code needs a rewrite from event-driven message passing to data-flow workflows.
Microsoft's own migration guide frames it in two tiers: single-agent migration is straightforward — similar APIs, so `AssistantAgent` -> `Agent` and `model_client` -> `client` swaps are close to mechanical. Multi-agent migration is not a rename — it requires rethinking the architecture from AutoGen's event-driven actor model (agents as mailboxes exchanging typed messages via `autogen-core`'s runtime) to Agent Framework's data-flow Workflows (explicit graph edges, executor-local vs. shared state, and built-in checkpointing at superstep boundaries with no manual state management). Observability setup also changes: AutoGen wires OpenTelemetry manually per-runtime, while Agent Framework offers zero-code instrumentation via environment variables alongside the same manual path. Budget migration time proportional to how much multi-agent coordination logic the codebase has, not to its total line count.

---

## 13. Best Practices

1. **Always use Docker for code execution in production** — `use_docker=False` is for local development only.
2. **Set both `max_consecutive_auto_reply` and `is_termination_msg`** — belt and suspenders for conversation control.
3. **Make termination signals unique** — `"TASK_SUCCESSFULLY_COMPLETED"` not `"DONE"` or `"TERMINATE"`.
4. **Use specific system messages** — "You are a Python security engineer specializing in input validation" outperforms "You are helpful."
5. **Test with `human_input_mode="ALWAYS"` first** — watch the conversation before automating.
6. **Log conversation history** — store `chat_result.chat_history` to a database for debugging and cost tracking.
7. **Use `max_turns` in GroupChat** — prevents runaway conversations.
8. **Separate code generation from code validation** — a Coder agent writes, a QA agent tests; specialization improves quality.
9. **Mount data as read-only volumes** — Docker containers should have read-only access to input data.
10. **Track cost per conversation** — sum token counts from `chat_result.cost` or implement custom tracking.

---

## 14. Case Study: Automated Data Analysis Assistant

**Scenario**: A business analyst team receives ad-hoc data questions that require SQL queries, Python analysis, and visualization. Each analysis currently takes 2-4 hours. Build an AutoGen agent that handles these automatically.

### Architecture

```python
import autogen
import os

llm_config = {
    "model": "gpt-6.2-sol",
    "api_key": os.environ["OPENAI_API_KEY"],
    "temperature": 0,
    "seed": 42,  # for reproducibility in testing
}

system_message = """
You are a Senior Data Analyst with expertise in Python, SQL, and statistical analysis.

When analyzing data:
1. First understand the question and identify what data is needed
2. Write SQL to fetch relevant data from the company database
3. Use Python (pandas, matplotlib) to analyze and visualize
4. Interpret results in plain English for business stakeholders
5. Identify any data quality issues that affect interpretation

Available database: PostgreSQL at $DB_HOST. Tables: sales, customers, products, orders.

When you have a complete analysis with interpretation, say:
ANALYSIS_COMPLETE
"""

analyst = autogen.AssistantAgent(
    name="DataAnalyst",
    llm_config=llm_config,
    system_message=system_message
)

executor = autogen.UserProxyAgent(
    name="Executor",
    human_input_mode="NEVER",
    max_consecutive_auto_reply=15,
    code_execution_config={
        "work_dir": "/tmp/analysis",
        "use_docker": True,   # isolated container
        "timeout": 120,       # complex queries may take up to 2 minutes
        "last_n_messages": 3  # only look at last 3 messages for code blocks
    },
    is_termination_msg=lambda msg: "ANALYSIS_COMPLETE" in msg.get("content", "")
)

def run_analysis(question: str) -> str:
    """Run a data analysis and return the result."""
    chat_result = executor.initiate_chat(
        analyst,
        message=question,
        clear_history=True  # each analysis is independent
    )

    # Extract the final analysis from conversation
    for msg in reversed(chat_result.chat_history):
        if "ANALYSIS_COMPLETE" in msg.get("content", ""):
            # Get the message before ANALYSIS_COMPLETE
            return msg["content"].replace("ANALYSIS_COMPLETE", "").strip()

    return "Analysis incomplete - maximum iterations reached"

# Usage
result = run_analysis(
    "Compare monthly revenue for Q3 vs Q4 2024 by product category. "
    "Which categories had the highest growth? Include a chart."
)
print(result)
```

### Results

| Metric | Before (manual) | After (AutoGen) |
|--------|----------------|-----------------|
| Analysis time | 2-4 hours | 3-8 minutes |
| Analyst capacity | 3-4 analyses/day | 40+ analyses/day |
| Code errors (first run) | N/A | 73% have at least 1 error |
| Code errors (self-corrected) | N/A | 94% complete successfully |
| Human review required | Full | 30 min spot-check |
| Cost per analysis | ~$80 (labor) | $0.45 (GPT-4o API) |

Key finding: 73% of code generations have at least one error (import errors, SQL syntax, pandas version issues), but AutoGen's execute-and-feedback loop self-corrects 87% of these automatically within 3 turns.

**The idea behind it.** "First-attempt accuracy is nearly irrelevant when the agent can run its own code — what matters is the product of the failure rate and the share of failures the loop cannot repair."

| Symbol | What it is |
|--------|------------|
| `f` | Fraction of generations with at least one error on the first run, 0.73 |
| `c` | Fraction of those errors the execute-and-feedback loop repairs, 0.87 |
| `f x (1 - c)` | Residual failure rate — errors that survive the loop and reach a human |
| `1 - f x (1 - c)` | Effective success rate the analyst experiences |

**Walk one example.** Follow 100 generated scripts through the loop:

```
  100 scripts generated
    clean on first run      100 x (1 - 0.73)          =  27
    errored on first run    100 x 0.73                =  73

  of the 73 that errored
    self-corrected within 3 turns   73 x 0.87         =  63.5
    still broken after the loop     73 x 0.13         =   9.5

  effective success   27 + 63.5                       =  90.5 per 100
  residual failure    f x (1 - c) = 0.73 x 0.13       =   9.5%
```

The table's 94% completion sits a little above this 90.5%, because some of the remaining
9.5 recover on turns beyond the third rather than stopping dead. Either way the headline
holds: a 73% first-run error rate — which sounds like an unusable system — becomes a ~90%
success rate purely because the agent can execute and read its own traceback.

**Why `1 - c` is the term to attack.** Improving the model so `f` drops from 0.73 to 0.60
moves residual failure from 9.5% to 7.8%. Improving the feedback loop so `c` rises from 0.87
to 0.95 moves it to 3.7% — better than twice the gain, from tooling rather than a model
upgrade. Whenever a loop can retry, invest in the quality of the error signal it retries on
before you invest in the generator.
