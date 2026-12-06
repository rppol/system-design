# Semantic Kernel — Deep Dive

---

## 1. Concept Overview

Semantic Kernel (SK) is Microsoft's enterprise-grade SDK for building AI applications. Unlike LangChain (Python-first, research-oriented) or LangGraph (graph-based agents), Semantic Kernel is designed for production enterprise integration: it supports C#, Python, and Java; uses dependency injection patterns familiar to enterprise developers; and emphasizes enterprise concerns — multi-tenancy, audit logging, plugin management, and OpenAPI integration.

Semantic Kernel is the foundation of Microsoft's Copilot Stack, powering GitHub Copilot, Microsoft 365 Copilot, and Bing Chat. This gives it production credibility at scale that few other frameworks match.

**Semantic Kernel's successor is Microsoft Agent Framework 1.0**, which reached general availability on 2026-04-03 as the single, direct successor to both Semantic Kernel and AutoGen (docs: https://learn.microsoft.com/en-us/agent-framework/overview/). Microsoft describes it as combining Semantic Kernel's enterprise-grade plumbing — session-based state management, type safety, filters, telemetry, and broad model/embedding support — with AutoGen's simple agent abstractions, plus new graph-based workflows for explicit multi-agent orchestration. Semantic Kernel continues to receive updates but is no longer where new Microsoft-stack capability lands; Microsoft publishes a Semantic Kernel -> Agent Framework migration guide. This file now documents Semantic Kernel as **lineage**: the DI/plugin/filter enterprise patterns that carried forward, and what breaks if you migrate an existing `semantic-kernel` 1.x codebase. For the sibling migration, see [AutoGen](autogen.md); for the underlying multi-agent orchestration ideas, see [Magentic-One and AutoGen v0.4](../multi_agent_systems/magentic_one_and_autogen_v04.md).

**Current version**: `semantic-kernel` 1.45.0 (Python, 2026-10-06; C# tracks its own 1.x line) — the last widely-used release line before the framework moved into Agent Framework
**Production adoption signal**: Powered GitHub Copilot Enterprise, Microsoft 365 Copilot, and Bing Chat integration historically. Salesforce used SK for Einstein AI. Thousands of enterprise deployments; new Microsoft-stack work should target Agent Framework instead.

---

## 2. Intuition

**One-line analogy**: Semantic Kernel is like a Spring Boot application framework for AI — dependency injection, plugins (beans), automatic function calling (the orchestrator), and enterprise patterns baked in.

**Mental model**: In a Spring Boot app, you have beans (services), dependency injection, and configuration management. In Semantic Kernel: the `Kernel` is the DI container; plugins are the services (each with semantic functions and native functions); the Kernel invokes them via dependency injection. Enterprise developers adopt SK quickly because the patterns map directly to their existing knowledge.

**Why it matters**: Enterprise teams building production AI systems need: audit trails (who called what prompt, when), plugin management (enable/disable AI capabilities per tenant), multi-model support (switch LLMs per use case), and existing integration patterns (.NET ecosystem, Azure services). Semantic Kernel provides these out of the box; LangChain and LangGraph do not.

**Key insight**: Semantic Kernel's strength is the enterprise integration model — importing an OpenAPI spec as a plugin, using .NET dependency injection for AI services, and running within existing enterprise monitoring infrastructure. Its weakness is that the agent capabilities lag behind LangGraph.

---

## 3. Core Principles

**Kernel as the orchestration hub**: The `Kernel` is the central object. It manages: AI service registrations (multiple LLMs, embedding models), plugin registrations (semantic + native functions), and execution settings. All AI calls go through the Kernel, enabling centralized logging, rate limiting, and filtering.

**Plugins**: The primary unit of capability. A plugin is a class or directory containing: semantic functions (prompt templates with input/output variables) and native functions (regular C#/Python/Java methods). Example: a `MathPlugin` with `Add(a, b)` (native) and `ExplainCalculation` (semantic).

**Semantic functions vs native functions**: Semantic functions are prompt templates with variable substitution — `"Translate {{$text}} to {{$language}}"`. Native functions are regular programming language functions decorated to be SK-callable. Both types are exposed to the model as callable functions.

**Planning through function calling**: SK plans multi-step tasks by letting the model call plugin functions in a loop. Set `FunctionChoiceBehavior.Auto()` on the execution settings and the kernel runs call, result, next call until the model answers. Microsoft deprecated the prompt-based Stepwise and Handlebars planners and removed them from SK in Python, .NET, and Java, so code that imports them fails on current releases.

**Kernel filters**: Middleware that intercepts function invocations. Used for: logging every AI call, rate limiting, PII detection, cost tracking, and A/B testing prompt variants. This is the enterprise audit trail mechanism.

---

## 4. Types / Architectures / Strategies

### Plugin Types

| Type | Definition | Best For |
|------|-----------|---------|
| Semantic plugin | Prompt template file (`.skprompt.txt` + `config.json`) | LLM-based operations |
| Native plugin | C#/Python/Java class with `[KernelFunction]` decorators | Deterministic operations |
| OpenAPI plugin | Imported from OpenAPI spec | REST API integration |
| Copilot plugin | Compatible with Microsoft Copilot ecosystem | M365 integration |

### Function Choice Behaviors

| Behavior | Strategy | Use Case |
|---------|---------|---------|
| `FunctionChoiceBehavior.Auto()` | Model may call any advertised function; the kernel invokes it and loops | Multi-step tasks whose sequence is not known in advance |
| `FunctionChoiceBehavior.Required()` | Model must call at least one advertised function | Forcing a lookup or a structured extraction |
| `FunctionChoiceBehavior.NoneInvoke()` (C#: `None()`) | Functions are described to the model but never invoked | Asking the model what it would call, for review or tests |

### Memory and Context

| Type | Storage | Use Case |
|------|---------|---------|
| Semantic Memory | Vector store (Azure Cognitive Search, Chroma, etc.) | Knowledge base lookup |
| VolatileMemoryStore | In-memory | Development/testing |
| Chat History | `ChatHistory` object | Conversation context |

---

## 5. Architecture Diagrams

### Kernel Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    aiServices(["AI Services<br/>Chat OpenAI · Claude 3 · Gemini"])
    extFilters(["Kernel Filters<br/>logging, audit"])

    subgraph kernelBox["Kernel"]
        registry(["AI Services<br/>Registry"])
        intFilters(["Filters<br/>logging, rate limit"])
        plugins(["Plugins<br/>Math · Weather<br/>Database · Email"])
    end

    planner(["Auto function calling<br/>FunctionChoiceBehavior.Auto()"])
    goal(["Goal:<br/>Write and email a report"])
    plan(["Calls the model chose<br/>1. DraftReport - topic<br/>2. CalculateStats - data<br/>3. SendEmail - to, subject, body"])

    aiServices <--> kernelBox
    extFilters <--> kernelBox
    kernelBox --> planner
    planner --> goal
    goal --> plan

    class aiServices,extFilters,registry,intFilters,plugins,planner,goal,plan base
```

### Plugin Execution Flow

```
User Request: "Summarize this document in French"

kernel.invoke("SummaryPlugin", "Summarize", input_vars)
        |
        v
  Kernel Filters (pre-invocation):
    - Log: function=Summarize, user=alice, timestamp=...
    - Rate limit check: alice has 50/100 calls remaining
    - PII check: no sensitive data detected
        |
        v
  Retrieve AI Service (ChatOpenAI)
  Load semantic function template:
    "Summarize the following text in {{$language}}:\n{{$input}}"
  Substitute variables:
    "Summarize the following text in French:\n[document text]"
        |
        v
  Call OpenAI API
        |
        v
  Kernel Filters (post-invocation):
    - Log: tokens=523, cost=$0.003, latency=1.2s
    - Save to audit log
        |
        v
  Return: FunctionResult("Le document décrit...")
```

---

## 6. How It Works — Detailed Mechanics

### Kernel Setup (Python)

```python
import semantic_kernel as sk
from semantic_kernel.connectors.ai.open_ai import OpenAIChatCompletion, OpenAITextEmbedding
from semantic_kernel.contents import ChatHistory

# Create kernel
kernel = sk.Kernel()

# Register AI services (can register multiple)
kernel.add_service(
    OpenAIChatCompletion(
        service_id="gpt-6.2-sol",
        ai_model_id="gpt-6.2-sol",
        api_key=os.environ["OPENAI_API_KEY"]
    )
)

kernel.add_service(
    OpenAIChatCompletion(
        service_id="gpt-6-luna",  # cheaper model for simple tasks
        ai_model_id="gpt-6-luna",
        api_key=os.environ["OPENAI_API_KEY"]
    )
)

# Invoke a semantic function inline
result = await kernel.invoke_prompt(
    "Translate '{{$text}}' to {{$language}}",
    arguments=sk.KernelArguments(text="Hello world", language="Spanish")
)
print(str(result))  # "Hola mundo"
```

### Native Plugin

```python
from semantic_kernel.functions import kernel_function
from semantic_kernel.plugin_definition import kernel_plugin

@kernel_plugin(description="Math operations plugin")
class MathPlugin:
    @kernel_function(
        name="add",
        description="Add two numbers together"
    )
    def add(self, a: float, b: float) -> float:
        return a + b

    @kernel_function(
        name="calculate_percentage",
        description="Calculate what percentage value_a is of value_b"
    )
    def calculate_percentage(self, value_a: float, value_b: float) -> str:
        if value_b == 0:
            return "Error: cannot divide by zero"
        pct = (value_a / value_b) * 100
        return f"{pct:.1f}%"

# Register and use
kernel.add_plugin(MathPlugin(), plugin_name="Math")
result = await kernel.invoke("Math", "add", a=5.0, b=3.0)
print(float(str(result)))  # 8.0
```

### Semantic Plugin from Files

```python
# File structure:
# plugins/
#   SummaryPlugin/
#     Summarize/
#       skprompt.txt   ← prompt template
#       config.json    ← execution settings

# skprompt.txt:
# Summarize the following content in {{$style}} style.
# Keep it under {{$max_words}} words.
#
# CONTENT:
# {{$input}}

# config.json:
# {
#   "description": "Summarize content in specified style",
#   "input_variables": [
#     {"name": "input", "description": "Content to summarize"},
#     {"name": "style", "description": "Summary style: formal, casual, bullet-points"},
#     {"name": "max_words", "description": "Maximum word count", "default_value": "100"}
#   ],
#   "execution_settings": {
#     "default": {"temperature": 0.3, "max_tokens": 500}
#   }
# }

# Load the entire plugin directory
summary_plugin = kernel.add_plugin(
    plugin_name="Summary",
    parent_directory="./plugins"
)

# Invoke
result = await kernel.invoke(
    "Summary",
    "Summarize",
    sk.KernelArguments(
        input="[long article text]",
        style="bullet-points",
        max_words="150"
    )
)
```

### OpenAPI Plugin Import

```python
from semantic_kernel.plugins.open_api_plugin.open_api_manager import OpenApiKernelPluginFactory

# Import REST API from OpenAPI spec
weather_plugin = await OpenApiKernelPluginFactory.create_kernel_plugin_from_openapi(
    kernel=kernel,
    plugin_name="Weather",
    openapi_document_path="weather_api_openapi.yaml",
    execution_parameters={
        "server_url_override": "https://api.openweathermap.org",
        "auth_callback": lambda: {"Authorization": f"Bearer {os.environ['WEATHER_API_KEY']}"}
    }
)

kernel.add_plugin(weather_plugin)

# Now the entire REST API is callable as SK functions
result = await kernel.invoke(
    "Weather",
    "GetCurrentWeather",
    sk.KernelArguments(city="San Francisco", units="imperial")
)
```

### Kernel Filters (Audit + Cost Tracking)

```python
from semantic_kernel.filters import FunctionInvocationContext
from semantic_kernel.filters.functions.function_invocation_filter_base import FunctionInvocationFilterBase

class AuditFilter(FunctionInvocationFilterBase):
    def __init__(self, audit_logger):
        self.logger = audit_logger

    async def on_function_invocation(self, context: FunctionInvocationContext, next):
        # Pre-invocation
        start_time = time.time()
        self.logger.log_invocation(
            function=context.function.fully_qualified_name,
            user=context.kernel_arguments.get("user_id"),
            inputs=context.kernel_arguments
        )

        try:
            # Call the actual function
            await next(context)
        except Exception as e:
            self.logger.log_error(str(e))
            raise
        finally:
            # Post-invocation
            latency = (time.time() - start_time) * 1000
            self.logger.log_completion(
                function=context.function.fully_qualified_name,
                latency_ms=latency,
                result=str(context.result)
            )

# Register filter with kernel
kernel.add_filter("function_invocation", AuditFilter(audit_logger))
```

### Chat with History

```python
from semantic_kernel.contents import ChatHistory
from semantic_kernel.connectors.ai.open_ai import OpenAIChatPromptExecutionSettings

chat_history = ChatHistory()
chat_history.add_system_message(
    "You are a helpful enterprise assistant. Keep responses professional and concise."
)

async def chat(user_message: str) -> str:
    chat_history.add_user_message(user_message)

    settings = OpenAIChatPromptExecutionSettings(
        service_id="gpt-6.2-sol",
        temperature=0.2,
        max_tokens=1000
    )

    result = await kernel.get_service("gpt-6.2-sol").get_chat_message_content(
        chat_history=chat_history,
        settings=settings,
        kernel=kernel
    )

    chat_history.add_assistant_message(str(result))
    return str(result)

# Multi-turn conversation
response1 = await chat("What are the key features of Semantic Kernel?")
response2 = await chat("Which of those features are most relevant for enterprise use?")
```

### Multi-Step Planning with Automatic Function Calling

```python
from semantic_kernel.connectors.ai import FunctionChoiceBehavior
from semantic_kernel.connectors.ai.chat_completion_client_base import ChatCompletionClientBase
from semantic_kernel.connectors.ai.open_ai import AzureChatPromptExecutionSettings
from semantic_kernel.contents import ChatHistory

kernel.add_plugin(MathPlugin(), "Math")
kernel.add_plugin(WeatherPlugin(), "Weather")
kernel.add_plugin(EmailPlugin(), "Email")

settings = AzureChatPromptExecutionSettings()
settings.function_choice_behavior = FunctionChoiceBehavior.Auto()

history = ChatHistory()
history.add_user_message(
    "Get the weather in Seattle, calculate how many degrees that is above/below 70F, "
    "and email the result to weather@company.com"
)

chat = kernel.get_service(type=ChatCompletionClientBase)
result = await chat.get_chat_message_content(
    chat_history=history, settings=settings, kernel=kernel,
)

print(result)
print(history)  # every function call and result the loop added
```

### C# Example (Enterprise Pattern)

```csharp
using Microsoft.SemanticKernel;
using Microsoft.SemanticKernel.ChatCompletion;
using Microsoft.SemanticKernel.Connectors.OpenAI;

// Dependency injection setup (ASP.NET Core)
builder.Services.AddKernel()
    .AddOpenAIChatCompletion("gpt-6.2-sol", Environment.GetEnvironmentVariable("OPENAI_API_KEY"))
    .Plugins.AddFromType<DatabasePlugin>("Database")
    .Plugins.AddFromType<EmailPlugin>("Email");

// Register custom filter
builder.Services.AddSingleton<IFunctionInvocationFilter, AuditLoggingFilter>();

// In a controller
[ApiController]
public class AIController : ControllerBase
{
    private readonly Kernel _kernel;

    public AIController(Kernel kernel) => _kernel = kernel;

    [HttpPost("analyze")]
    public async Task<IActionResult> Analyze([FromBody] AnalyzeRequest req)
    {
        var result = await _kernel.InvokeAsync<string>(
            "Database",
            "QueryAndSummarize",
            new KernelArguments { ["query"] = req.Query }
        );
        return Ok(new { result });
    }
}
```

---

## 7. Real-World Examples

**Microsoft 365 Copilot**: SK is the foundation of M365 Copilot. Plugins represent Office365 services (Outlook, Teams, SharePoint). SK orchestrates: "draft an email summarizing the meeting transcript from Teams and send to the attendees" — involves Teams plugin (get transcript), summarize semantic function, Outlook plugin (send email).

**GitHub Copilot Enterprise**: SK powers code review, PR summaries, and repository-level Q&A. Custom plugins wrap GitHub API calls; semantic functions handle code explanation and review generation.

**Salesforce Einstein**: Microsoft partnership brought SK into Salesforce's AI platform. CRM data access via OpenAPI-imported Salesforce REST API; SK's multi-tenant model manages per-org API credentials.

**Healthcare enterprise**: Hospital system built patient intake automation using SK in C#: pull patient history (native plugin → EHR API), generate summary (semantic function), route to specialist (classification plugin). Full audit trail via Kernel filters for HIPAA compliance.

**Banking chatbot**: Large bank uses SK for internal employee assistant. Plugins: policy document search (semantic memory), HR systems (OpenAPI), IT helpdesk (native). The enterprise patterns (DI, audit filters, Azure AD integration) mapped directly to their existing Java/C# infrastructure.

---

## 8. Tradeoffs

| Dimension | Semantic Kernel | LangChain | LangGraph |
|-----------|----------------|-----------|-----------|
| Enterprise patterns | Excellent (DI, filters, audit) | Limited | Limited |
| Multi-language | C#, Python, Java | Python only | Python only |
| Agent sophistication | Medium | Good | Excellent |
| Learning curve | High (many abstractions) | Medium | High |
| Azure integration | Excellent (native) | Good | Good |
| OpenAPI plugin import | First-class | Manual | Manual |
| Community/OSS ecosystem | Medium | Largest | Large |
| Production examples | Microsoft scale | Many startups | Many startups |
| Multi-step planning | Auto function-calling loop | Agent loop (`create_agent`) | Explicit graph |

**When SK wins:**
- .NET/C# enterprise shops
- Azure-first deployments
- Needing audit trails and Kernel filters
- M365/Copilot integration
- Multi-language codebase (C# backend + Python ML)

---

## 9. When to Use / When NOT to Use

**Use Semantic Kernel when:**
- Enterprise .NET/C# shop — SK's C# SDK is best-in-class
- Building on Azure (native Azure OpenAI, Azure Cognitive Search, Azure AD integrations)
- Need enterprise audit trail (Kernel filters for every AI call)
- Integrating with existing REST APIs (OpenAPI plugin import)
- Building on Microsoft's Copilot Stack ecosystem
- Multi-language support required (frontend in Python, backend in C#)

**Do NOT use Semantic Kernel when:**
- Complex stateful agents with loops and checkpointing — [LangGraph](langgraph.md) is more capable
- Python-first team with no enterprise requirements — [LangChain](langchain_and_lcel.md)/LangGraph have better Python tooling
- Need maximum open-source community integrations — LangChain's ecosystem is larger
- Agentic patterns beyond simple planning — SK's agent capabilities are less mature

---

## 10. Common Pitfalls

**Pitfall 1: Confusing semantic functions with native functions**
Teams write everything as semantic functions (prompt templates) even for deterministic operations. Native functions are better for: math, date formatting, string manipulation, API calls. Semantic functions for everything inflates token usage and introduces non-determinism where determinism is needed.

**Pitfall 2: Wrong function calls from vague descriptions**
With automatic function calling the model picks functions from their descriptions alone. If descriptions are vague, it calls the wrong function or chains calls that make no sense. Example: `description="process data"` is too vague; the model may choose it for unrelated tasks. Requirement: every plugin function must have a specific, unique description: `"Calculate compound interest given principal, rate, and years"`.

**Pitfall 3: Not using Kernel filters for security**
Production SK deployments without filters have no audit trail. One enterprise customer deployed SK without filters, then had to reconstruct what happened in a compliance audit by querying LLM provider logs. Add `IFunctionInvocationFilter` on day 1 for logging; it takes 30 minutes and saves hours of post-incident forensics.

**Pitfall 4: Memory store misconfiguration**
Semantic Memory with `VolatileMemoryStore` is reset on every application restart. Production must use persistent stores (Azure Cognitive Search, Chroma, Pinecone). Teams prototype with volatile memory, deploy to production with the same config, and wonder why the chatbot forgets everything.

```python
# BROKEN: prototype config shipped to production — every deploy/restart wipes all memories
from semantic_kernel.memory import VolatileMemoryStore
memory_store = VolatileMemoryStore()  # in-process dict; gone on pod restart

# FIXED: persistent, service-backed store for production
from semantic_kernel.connectors.memory.azure_ai_search import AzureAISearchMemoryStore
memory_store = AzureAISearchMemoryStore(
    search_endpoint=os.environ["AZURE_SEARCH_ENDPOINT"],
    admin_key=os.environ["AZURE_SEARCH_KEY"],
)  # memories survive restarts, scale across replicas
```

**Pitfall 5: Over-decomposition under automatic function calling**
With `FunctionChoiceBehavior.Auto()` and many plugins advertised, the model can chain 10+ function calls for a simple task. Each call is a model round trip. A "summarize this document" task should be 1 step; the loop sometimes runs: translate → clean text → extract topics → format → summarize (5 steps × $0.005 = $0.025 per call). Use direct function invocation (`kernel.invoke(...)`) for known, simple tasks, and advertise only the functions a task needs; reserve the auto-calling loop for genuinely open multi-step coordination.

**Put simply.** "An auto-calling loop charges you one model call per step it invents, plus one to write the answer, so the cost of a task is decided by the model's choices rather than by the task."

| Symbol | What it is |
|--------|------------|
| `s` | Steps the model chained, model-chosen, not specified by you |
| `p` | Cost per step, $0.005 at this model and prompt size |
| `s x p` | Execution cost of the plan |
| `s_min` | Steps the task actually required, 1 for "summarize this document" |
| `kernel.invoke()` | Direct invocation, skips the auto-calling loop entirely, fixes `s` at 1 |

**Walk one example.** The over-generated plan against the direct call:

```
  auto-calling path
    translate + clean + extract + format + summarize   =  5 steps
    5 x $0.005                                         =  $0.025 per call
    (plus the final answer turn, typically ~$0.005)    =  $0.030

  direct kernel.invoke() path
    1 x $0.005                                         =  $0.005

  overspend   $0.025 / $0.005                          =  5x
  waste       (0.025 - 0.005) / 0.025                  =  80%

  at 10,000 calls/day
    auto loop  10,000 x $0.025                         =  $250 / day
    direct     10,000 x $0.005                         =  $ 50 / day
    annual difference  ($250 - $50) x 365              =  $73,000
```

Four of those five steps do nothing a summarizer would not do internally — translating text
that is already English, "cleaning" text that is already clean. The model is not
malfunctioning; it was handed five tools and a goal, and it used them. Decomposition applied
to a task that needs none is pure overhead, and at volume it is $73,000/year of it.

**Why latency compounds the problem worse than cost.** The five steps run sequentially, each
waiting on the last, so a 1.2s task becomes ~6s. Unlike the parallel tool case elsewhere in
this section, these steps are genuinely dependent — step 3 consumes step 2's output — so
there is no `max` to fall back to. You cannot parallelize your way out of an
over-decomposed plan; you have to not generate it.

---

## 11. Technologies & Tools

| Tool | Category | Notes |
|------|----------|-------|
| `semantic-kernel` (Python) | Framework | `pip install semantic-kernel>=1.0` (current: 1.45.0) |
| `Microsoft.SemanticKernel` (NuGet) | Framework | C# package |
| Microsoft Agent Framework (`agent-framework`, Python) | Successor | Microsoft Agent Framework 1.0 — where new Microsoft-stack agent work goes |
| `Microsoft.Agents.AI` (NuGet) | Successor | Microsoft Agent Framework 1.0, C# package |
| Azure OpenAI | LLM provider | Native SK integration |
| Azure Cognitive Search | Vector store | Semantic Memory backend |
| `semantic-kernel-azure-ai-inference` | Azure AI integration | Phi-3, Llama 3 via Azure |

**Version notes:**
- SK 0.x (2023): preview, frequent breaking changes
- SK 1.0.x (early 2024): stable API for C# and Python
- SK 1.x Python (current: 1.45.0): `semantic_kernel.functions` module structure, async-first; 1.38+ adds `KernelFunction.as_agent_framework_tool()` for incremental migration
- Planners: the Stepwise and Handlebars planners are deprecated and removed in Python, .NET, and Java; planning is automatic function calling (`FunctionChoiceBehavior.Auto()`)
- Microsoft Agent Framework 1.0 (2026-04-03): direct successor to both Semantic Kernel and AutoGen; no `Kernel` object, plain-function tools and graph-based Workflows

---

## 12. Interview Questions with Answers

**Q: What is Semantic Kernel and how does it differ from LangChain?**
**Short:** SK is Microsoft's enterprise SDK with first-class C# support and plugin/filter/audit infrastructure; LangChain leads on Python agent patterns.
Semantic Kernel is Microsoft's enterprise-grade AI SDK supporting C#, Python, and Java, designed around enterprise patterns: dependency injection, plugin management, audit filters, and Azure integrations. LangChain is Python-first with a larger open-source ecosystem but fewer enterprise-specific features. Key differences: SK has first-class C# support (critical for .NET enterprises), native OpenAPI plugin import, Kernel filters for audit trails, and tighter Azure integration. LangChain has more community integrations, better agent patterns (LCEL, LangGraph), and a larger Python community. Choose SK for enterprise .NET/Azure deployments; LangChain for Python-first or complex agent patterns.

**Q: What is a plugin in Semantic Kernel?**
**Short:** A collection of semantic (prompt-template) and native (code) functions representing one capability, analogous to LangChain tools.
A plugin is a collection of functions (semantic and native) that represent a capability. Semantic functions are prompt templates stored as text files with variable substitution. Native functions are C#/Python/Java methods decorated to be SK-callable. A `WeatherPlugin` might have a native function `GetTemperature(city)` (calls weather API) and a semantic function `DescribeWeather` (generates natural language description from temperature data). Plugins are the unit of capability in SK — analogous to tools in LangChain or skills in Copilot.

**Q: What is a Kernel filter and why is it important for enterprise deployments?**
**Short:** Middleware intercepting function calls before and after execution, used for audit logging, PII detection, rate limiting, and cost tracking.
Kernel filters are middleware that intercepts function invocations (pre and post). They receive the `FunctionInvocationContext` with: function name, input arguments, and (after execution) the result. Enterprise use cases: (1) Audit logging — log every AI call with user identity, inputs, outputs, latency, and cost; (2) PII detection — scan inputs for sensitive data before sending to LLM; (3) Rate limiting — enforce per-user or per-tenant usage limits; (4) Cost tracking — accumulate token usage per department or project; (5) A/B testing — route % of calls to different prompt variants. Filters are the enterprise audit trail mechanism that compliance teams require.

**Q: What happened to Semantic Kernel's SequentialPlanner and Stepwise planners?**
**Short:** Microsoft removed the prompt-based planners from SK in Python, .NET, and Java; code using them fails, and `FunctionChoiceBehavior.Auto()` replaces them.
The planners asked the model, through a prompt, to write a plan of plugin calls: `SequentialPlanner` wrote the whole sequence upfront and was prone to hallucinated steps, and `FunctionCallingStepwisePlanner` and the Handlebars planner came later. Once models gained native function calling, Microsoft deprecated the Stepwise and Handlebars planners and removed them from the Semantic Kernel package in Python, .NET, and Java (`SequentialPlanner` predates both and is gone too), so code that constructs `FunctionCallingStepwisePlanner` or `HandlebarsPlanner` no longer compiles or imports on current releases. The replacement is automatic function calling: set `FunctionChoiceBehavior.Auto()` on the execution settings and the kernel runs the call, result, next-call loop itself, adding every step to `ChatHistory`. Microsoft publishes a Stepwise Planner migration guide for existing code. The interview trap is describing planners as a live SK feature.

**Q: How do you import a REST API as a Semantic Kernel plugin?**
**Short:** `OpenApiKernelPluginFactory` turns an OpenAPI spec into one SK function per endpoint without any hand-written wrapper code.
Use `OpenApiKernelPluginFactory.create_kernel_plugin_from_openapi()` with the path to an OpenAPI YAML/JSON spec. SK parses the spec, creates one SK function per API endpoint (named by `operationId`), and registers the plugin with the Kernel. The functions accept the endpoint's parameters as SK arguments. Authentication is configured via `execution_parameters`. This pattern enables any REST API to become an AI-callable plugin without writing wrapper code — a significant productivity gain for enterprise integrations with existing APIs.

**Q: How does Semantic Kernel's memory system work?**
**Short:** It embeds and stores text for nearest-neighbor search across pluggable backends, simpler than LlamaIndex's advanced retrieval strategies.
Semantic Memory stores text and vector embeddings for semantic search. Add memories: `kernel.memory.save_information(collection="knowledge_base", id="doc1", text="...")` — this embeds the text and stores it. Query memories: `results = await kernel.memory.search("knowledge_base", "what is the return policy?", limit=3)` — embeds the query, retrieves nearest neighbors. Memory backends: `VolatileMemoryStore` (in-memory, dev only), `AzureAISearchMemoryStore` (production Azure), `ChromaMemoryStore`, `SqliteMemoryStore`. The memory system is simpler than LlamaIndex's advanced RAG — sufficient for most enterprise Q&A but lacks advanced retrieval strategies.

**Q: How does multi-model support work in Semantic Kernel?**
**Short:** Register several AI services under distinct service IDs, such as gpt-6-luna and gpt-6.2-sol, so each function or chat call routes to a cheap or strong model by task.
Register multiple AI services with different `service_id`s:
```python
kernel.add_service(OpenAIChatCompletion(service_id="gpt-6.2-sol", ...))
kernel.add_service(OpenAIChatCompletion(service_id="gpt-6-luna", ...))
```
Semantic functions specify which service to use in `config.json` or execution settings, and an auto function-calling loop runs on whichever service its execution settings name. Use cheap models for classification and routing; expensive models for complex reasoning. Multi-model support enables: cost optimization (gpt-6-luna for simple tasks), fallback (if primary fails, use secondary), and model routing by capability.

**Q: How do you build a multi-tenant AI application with Semantic Kernel?**
**Short:** Isolate tenants via per-tenant Kernel instances, tenant-tagged `KernelArguments`, or tenant-prefixed memory collections enforced by filters.
Multi-tenancy in SK: (1) Per-tenant Kernel instances — create a `Kernel` per tenant with tenant-specific plugins, API keys, and settings; this provides strong isolation but higher memory usage; (2) Shared Kernel with per-request context — use `KernelArguments` to pass tenant ID; Kernel filters route to tenant-specific configurations; (3) Per-tenant memory collections — prefix memory collection names with tenant ID; ensures data isolation. Kernel filters are critical for multi-tenancy: enforce that tenant A cannot access tenant B's data, log all cross-tenant operations, and implement tenant-level rate limits.

**Q: What is the Copilot Stack and where does Semantic Kernel fit?**
**Short:** Microsoft's layered AI application architecture, with Semantic Kernel in the orchestration layer between foundation models and Copilot extensions.
The Copilot Stack is Microsoft's architecture for building AI-powered applications within the Microsoft ecosystem. Layers: Foundation Models (Azure OpenAI models), AI Orchestration (Semantic Kernel), Copilot Extensions (plugins), and Copilot Experience (M365, GitHub, Bing). SK sits in the AI Orchestration layer — it connects foundation models to application logic through plugins and automatic function calling. Building on SK means your application can potentially integrate with M365 Copilot as a plugin, though this requires additional Copilot Studio configuration.

**Q: How do you test a Semantic Kernel application?**
**Short:** Unit test native functions as plain code, mock the chat completion service for semantic functions, and run integration tests on a cheap model with a token cap.
Testing approach: (1) Unit test native plugins as plain C#/Python functions — no SK dependency; (2) Unit test semantic functions by mocking the `IChatCompletionService` in C# or patching the OpenAI client in Python; (3) Integration test with a cheap model (gpt-6-luna) and `max_tokens=200` to keep tests fast and cheap; (4) Function-calling tests: provide a mock function catalog and assert, through a filter that records invocations, which functions the model calls and with what arguments. In C#: use `IKernelBuilder` with test doubles. Key: test the logic of what SK should do, not SK's internal behavior.

**Q: How does SK's C# SDK differ from the Python SDK?**
**Short:** The C# SDK is more mature with .NET DI and reflection-based plugin loading, while the Python SDK is newer but conceptually consistent.
C# SDK: mature (longer development), uses .NET DI for configuration, async/await first-class, strong typing throughout. Python SDK: more recent, fewer features, but growing. Key differences: C# has `IKernelBuilder` for DI setup; Python uses `sk.Kernel()` directly. C# has `[KernelFunction]` attribute for native functions; Python uses `@kernel_function` decorator. C# plugin loading uses reflection; Python uses direct class registration. For enterprise .NET shops: C# is recommended. For ML-heavy Python teams: Python SDK. The APIs are designed to be conceptually consistent across languages — knowledge transfers.

**Q: What are the main limitations of Semantic Kernel for building agents?**
**Short:** It lacks a built-in state machine, checkpointing, and reliable multi-step planning compared to LangGraph's agent orchestration.
SK's agent capabilities lag behind LangGraph: (1) No built-in state machine: the auto function-calling loop gives you no control over conditional branching or loops; (2) No checkpointing — long-running agent tasks cannot be paused and resumed; (3) Limited streaming of intermediate agent steps to UI; (4) Planning reliability: the model chooses every call, so long call chains drift and pick wrong functions; (5) No native multi-agent coordination beyond basic GroupChat patterns. For complex agentic tasks: combine SK's plugin/filter infrastructure with a custom state machine or use LangGraph. SK's strength is in the integration and enterprise patterns, not agent orchestration.

**Q: How do you handle multi-language support in SK responses?**
**Short:** A system-message instruction is simplest but least reliable; post-processing translation after an English response is most reliable but costlier.
Three approaches: (1) System message: "Always respond in {{$language}}" injected via `ChatHistory.AddSystemMessage()` — simplest, but model may ignore for complex technical content; (2) Semantic function with language variable: `"Respond in {{$language}}: {{$question}}"` — explicit, usually reliable with GPT-4; (3) Post-processing translation: generate response in English, then invoke a translation semantic function; most reliable for accuracy but doubles LLM calls. For enterprise multi-lingual deployments: approach 3 with caching (cache translations for repeated phrases) balances reliability and cost.

**Q: How does Semantic Kernel's plugin architecture differ from LangChain's tool abstraction?**
**Short:** SK plugins are strongly typed annotated classes with compile-time safety, while LangChain tools are more flexible decorated Python functions.
Semantic Kernel plugins are strongly typed classes with annotated methods (KernelFunction attribute), providing compile-time type safety and IDE support — particularly advantageous in C# and Java enterprise environments. LangChain tools are Python functions wrapped with decorators, offering more flexibility but less type safety. SK's approach enables automatic function signature extraction for the model's function calling schema. Choose SK for enterprise .NET/Java projects where type safety and existing SDK integration matter; choose LangChain for Python-first rapid prototyping.

**Q: How do you implement multi-step planning in Semantic Kernel?**
**Short:** Enable `FunctionChoiceBehavior.Auto()`, advertise only the functions the task needs, and guard each call with an auto-function-invocation filter.
Set `FunctionChoiceBehavior.Auto()` on the prompt execution settings and pass the kernel to the chat call; the model calls a function, SK invokes it, appends the result to `ChatHistory`, and asks the model again until it answers in text. Key configuration: limit the functions advertised per request (`FunctionChoiceBehavior.Auto(filters={"included_plugins": [...]})` in Python), because exposing 50+ functions degrades selection quality; register an auto-function-invocation filter to validate arguments, block destructive calls, or end the loop early; and keep tasks with a known sequence on direct `kernel.invoke()` calls. Selection works best with well-described function parameters and clear function names.

**Q: What replaces the Kernel, plugins, and Kernel filters in Microsoft Agent Framework?**
**Short:** Agent Framework drops the `Kernel` object entirely — agents wrap a chat client directly, plain functions are tools, and middleware replaces filters.
There is no `Kernel` to construct or pass around: an agent is built directly from a chat client, e.g. `agent = client.as_agent(instructions=..., tools=[...])`. Plugins disappear as a concept — a tool is just a plain Python function with type-hinted parameters and a docstring (no `@kernel_function` decorator or Plugin wrapper class required), passed straight to `tools=`. Kernel filters are replaced by Agent Framework's middleware, which intercepts agent actions the same way filters intercepted function invocations. Migration is not all-or-nothing: `KernelFunction.as_agent_framework_tool()` (semantic-kernel >= 1.38) converts an existing semantic or native `KernelFunction` — including a VectorStore's `create_search_function()` result — directly into an Agent Framework tool, so a codebase can adopt Agent Framework incrementally while still calling into SK plugins.

**Q: What breaks when you migrate an existing Semantic Kernel 1.x codebase to Agent Framework?**
**Short:** Multi-step orchestration moves to explicit graph-based Workflows, agent types consolidate into one class, and the invocation API is renamed.
Four concrete breaks: (1) Orchestration moves to Workflows: model-driven call chains under SK's auto function calling are replaced, for multi-step orchestration, by explicit, graph-based Workflows (the same shift AutoGen's `GroupChat` users hit — see [AutoGen](autogen.md)), so multi-step orchestration logic needs re-architecting, not renaming; (2) Agent-type consolidation — SK's per-provider classes (`ChatCompletionAgent`, `AzureAIAgent`, `OpenAIAssistantAgent` in C#) collapse into one client-agnostic `Agent`/`ChatClientAgent` built on any compatible chat client; (3) Invocation API rename — `agent.invoke()`/`invoke_stream()` become `agent.run()`/`agent.run(..., stream=True)`, returning `AgentResponse`/`AgentResponseUpdate` instead of an async iterator of `ChatMessageContent`; (4) Thread creation — SK requires picking a provider-specific thread type (`ChatHistoryAgentThread`, `AzureAIAgentThread`, ...) manually; Agent Framework's `agent.create_session()` creates the right session type for you. Options configuration also changes from `KernelArguments`/`PromptExecutionSettings` objects to a TypedDict-based `options=` parameter.

---

## 13. Best Practices

1. **Use C# for .NET enterprise deployments** — the C# SDK is more mature and better integrated with .NET DI.
2. **Register Kernel filters on day 1** — audit logging is a compliance requirement, not an afterthought.
3. **Write specific plugin descriptions** — vague descriptions cause wrong function calls; every function description must be unique and precise.
4. **Use native functions for deterministic operations** — reserve semantic functions for tasks requiring LLM reasoning.
5. **Use persistent memory stores in production** — `VolatileMemoryStore` is for testing only.
6. **Register multiple AI services** — use gpt-6-luna for simple tasks, gpt-6.2-sol for complex ones; configure per semantic function.
7. **Import OpenAPI specs instead of writing wrappers** — any REST API becomes a plugin in minutes.
8. **Use direct `kernel.invoke()` for known tasks** — only enable automatic function calling when task structure is genuinely unknown.
9. **Isolate plugin side effects** — plugins that write to databases or send emails must be clearly documented; filter-based confirmation for destructive operations.
10. **Version semantic functions** — treat prompt templates as code; use git versioning; have a rollback plan.

---

## 14. Case Study: Enterprise HR Copilot

**Scenario**: A 10,000-person enterprise wants an internal HR Copilot accessible to all employees. Questions cover: company policies, benefits, PTO calculations, org chart, and IT helpdesk. Must integrate with existing HR system (Workday), policy documents (SharePoint), and helpdesk (ServiceNow). Requires full audit trail for compliance. .NET shop, Azure infrastructure.

### Architecture

```
Employee: "How many PTO days do I have left and what's the procedure to request time off?"

ASP.NET Core API (SK Kernel per request)
  |
  v
AuditLoggingFilter (logs: user, query, timestamp)
PiiDetectionFilter (scans for SSN, salary data in query)
  |
  v
Auto function calling (FunctionChoiceBehavior.Auto)
  |
  v
Step 1: WorkdayPlugin.GetEmployeePTO(employee_id)
  → calls Workday REST API (OpenAPI-imported plugin)
  → returns: {"vacation_days_remaining": 8, "sick_days_remaining": 12}
  |
  v
Step 2: PolicyPlugin.SearchPolicies(query="PTO request procedure")
  → Azure AI Search (semantic memory)
  → returns: relevant policy document chunks
  |
  v
Step 3: SynthesisPlugin.GenerateResponse(pto_data, policy_text)
  → gpt-6.2-sol semantic function
  → returns: "You have 8 vacation days remaining. To request time off, log in to Workday..."
  |
  v
AuditLoggingFilter (logs: response, tokens=423, cost=$0.003, latency=2.1s)
  |
  v
Employee receives answer
```

### C# Implementation

```csharp
// Startup.cs
builder.Services.AddKernel()
    .AddAzureOpenAIChatCompletion("gpt-6.2-sol", azureEndpoint, apiKey)
    .Plugins.AddFromType<WorkdayPlugin>("Workday")
    .Plugins.AddFromType<PolicyPlugin>("Policy")
    .Plugins.AddFromType<ServiceNowPlugin>("HelpDesk");

builder.Services.AddSingleton<IFunctionInvocationFilter, ComplianceAuditFilter>();
builder.Services.AddSingleton<IFunctionInvocationFilter, PIIDetectionFilter>();

// HRController.cs
[HttpPost("ask")]
[Authorize]
public async Task<IActionResult> Ask([FromBody] HRQuery query)
{
    var employee = await _employeeService.GetCurrentEmployee(User);
    var settings = new AzureOpenAIPromptExecutionSettings
    {
        FunctionChoiceBehavior = FunctionChoiceBehavior.Auto()
    };
    var arguments = new KernelArguments(settings)
    {
        ["employee_id"] = employee.Id,
        ["department"] = employee.Department,
        ["user_id"] = employee.Id  // used by audit filter
    };

    var result = await _kernel.InvokePromptAsync(query.Question, arguments);
    return Ok(new { answer = result.ToString() });
}
```

### Results

| Metric | Before (HR help desk) | After (HR Copilot) |
|--------|----------------------|-------------------|
| PTO-related queries handled automatically | 0% | 91% |
| Average resolution time | 4 hours | 8 seconds |
| HR team capacity freed | 0 hours | 20 hours/week |
| Compliance audit trail | Manual logs | Automatic (Kernel filter) |
| PII incidents | N/A | 0 (PII filter blocks before LLM) |
| Employee satisfaction | 3.2/5 | 4.6/5 |
