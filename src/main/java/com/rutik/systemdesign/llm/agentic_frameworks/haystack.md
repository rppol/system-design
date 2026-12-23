# Haystack — Deep Dive

---

## 1. Concept Overview

Haystack is an open-source LLM framework from deepset (now Haystack.ai) built around the concept of pipelines — directed acyclic graphs of components that transform data. Where LangChain uses a Python pipe operator and LangGraph uses state machines, Haystack uses a declarative pipeline definition with typed inputs and outputs, making it particularly suited for production NLP and RAG deployments.

Haystack 2.0 (released early 2024) was a complete rewrite from Haystack 1.x, introducing: a cleaner component protocol, typed pipeline connections, native async support, and a more Pythonic API. Haystack 3.0 built on that foundation rather than rewriting it again: a leaner core (many optional-dependency components, including the Sentence Transformers embedders/rankers and Azure OCR, moved into separate `haystack-core-integrations` packages), an Agent that owns tool execution end-to-end (the standalone `ToolInvoker` was removed), and the retirement of the legacy text-completion Generators (`OpenAIGenerator`, `AzureOpenAIGenerator`) in favor of Chat Generators, which now also accept a plain string as input. It is the most production-grade pipeline framework for RAG, with strong support for document processing, hybrid retrieval, and custom component development.

**Current version**: haystack-ai 3.4.0 (released 2026-10-15)
**Production adoption signal**: Used by Airbus, Accenture, BMW, Deutsche Telekom for production NLP and RAG systems. deepset's commercial product (deepset Cloud) is built on Haystack.

---

## 2. Intuition

**One-line analogy**: Haystack is like Apache Airflow for LLM pipelines — you define a DAG of typed components, connect them, and execute the pipeline with type safety enforced at runtime.

**Mental model**: A Haystack pipeline is a DAG where each node is a `Component` (data transformer) and edges are typed connections between component outputs and inputs. A RAG pipeline: `[Embedder] → [Retriever] → [PromptBuilder] → [Generator] → output`. Each component has declared input types and output types; Haystack validates that connections are type-compatible at pipeline construction time.

**Why it matters**: Haystack's typed pipeline model prevents a class of bugs common in LangChain — connecting components with incompatible types (retriever output → prompt template that expects a different format). Type validation at construction time catches these errors before runtime.

**Key insight**: Haystack's pipeline model separates concerns cleanly: components are reusable, independently testable units. Swapping a retriever (BM25 → vector) or generator (OpenAI → HuggingFace) is a one-line change. This modularity is the framework's primary advantage for production systems.

---

## 3. Core Principles

**Component protocol**: Every `Component` implements `@component` decorator and declares `@component.output_types(key=type)`. The `run()` method takes typed keyword arguments and returns a dict matching declared output types. This protocol enables the pipeline to validate connections at build time.

**Pipeline as a DAG**: `Pipeline.add_component(name, component)` adds nodes; `Pipeline.connect("source.output_key", "target.input_key")` adds edges. Haystack validates: component exists, output key exists, input key exists, types are compatible.

**Document as the unit of data**: `Document` is the central data class — text content + metadata + embedding + score. Pipelines pass `List[Document]` between retrieval and processing components. This uniformity means all retrieval components produce the same type.

**Declarative + serializable**: Pipelines can be serialized to YAML and loaded from YAML. This enables: version control for pipeline configurations, A/B testing pipeline variants without code changes, and deployment via configuration files.

**Stateless components**: Components are stateless by default. If a component needs initialization (loading a model, connecting to a DB), it does so in `__init__`, not in `run()`. This makes component behavior predictable and enables safe parallelism.

---

## 4. Types / Architectures / Strategies

### Component Categories

| Category | Examples | Purpose |
|----------|---------|---------|
| Embedders | `OpenAITextEmbedder`, `SentenceTransformersTextEmbedder` (in the separate `sentence-transformers-haystack` package as of 3.0) | Generate embeddings |
| Retrievers | `InMemoryBM25Retriever`, `InMemoryEmbeddingRetriever`, `FilterRetriever` | Retrieve documents |
| Converters | `TextFileToDocument`, `PyPDFToDocument`, `HTMLToDocument` | Load + convert files |
| Splitters | `DocumentSplitter`, `RecursiveCharacterTextSplitter` | Chunk documents |
| Chat generators | `OpenAIChatGenerator`, `AnthropicChatGenerator` | LLM calls — the only Generator family since 3.0 removed the legacy text-completion Generators; all now also accept a plain `str` input |
| Prompt builders | `PromptBuilder`, `ChatPromptBuilder` | Format prompts from templates |
| Rankers | `SentenceTransformersSimilarityRanker` (separate package as of 3.0), `CohereRanker` | Rerank retrieved documents |
| Writers | `DocumentWriter` | Write documents to document store |
| Evaluators | `DeepEvalEvaluator`, `RAGASEvaluator` | Evaluate pipeline quality |

### Pipeline Architectures

1. **Indexing pipeline**: converters → splitter → embedder → document_writer
2. **RAG pipeline**: embedder → retriever → (ranker) → prompt_builder → generator
3. **Hybrid retrieval**: [bm25_retriever, embedding_retriever] → document_joiner → ranker → generator
4. **Extractive QA**: retriever → reader (extractive model) → answer
5. **Conversational RAG**: chat_memory_retriever + embedding_retriever → prompt_builder → chat_generator

---

## 5. Architecture Diagrams

### RAG Pipeline DAG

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

    subgraph IDX["Indexing Pipeline (offline)"]
        direction LR
        CONV(["TextFileToDocument"])
        SPLIT(["DocumentSplitter<br/>chunk_size=512"])
        EMB(["OpenAIDocumentEmbedder"])
        WRITE(["DocumentWriter"])
        STORE[("InMemoryDocumentStore")]
        CONV -->|"List[Document]"| SPLIT -->|"List[Document]"| EMB -->|"docs + embeddings"| WRITE --> STORE
    end

    subgraph QRY["Query Pipeline (online)"]
        direction LR
        Q(["Query:<br/>What is Haystack?"])
        QEMB(["OpenAITextEmbedder"])
        RET(["InMemoryEmbeddingRetriever<br/>top_k=10"])
        RANK(["SentenceTransformersSimilarityRanker<br/>top_k=3"])
        PB(["PromptBuilder"])
        GEN(["OpenAIChatGenerator<br/>gpt-6.2-sol"])
        OUT(["Answer"])
        Q -->|"str"| QEMB -->|"embedding"| RET -->|"List[Document]"| RANK -->|"reranked docs"| PB -->|"prompt"| GEN -->|"replies"| OUT
    end

    class CONV,SPLIT,EMB,WRITE,STORE base
    class Q,QEMB,RET,RANK,PB,GEN,OUT req
```

### Hybrid Retrieval Pipeline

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

    Q["Query"]
    BM25["Keyword search\nBM25Retriever"]
    EMBD["Dense search\nEmbeddingRetriever"]
    JOIN["DocumentJoiner\nmerge, dedup"]
    RANK["Reranker\ncross-encoder\n→ top-3 docs"]
    PB["PromptBuilder"]
    GEN["Generator"]
    ANS["Answer"]

    Q --> BM25 & EMBD
    BM25 & EMBD --> JOIN --> RANK --> PB --> GEN --> ANS

    class Q,ANS io
    class BM25,EMBD,JOIN,RANK,PB train
    class GEN frozen
```

### Component Protocol

```python
@component
class DocumentRanker:
    @component.output_types(documents=List[Document])
    def run(self, documents: List[Document], query: str) -> dict:
        # Type system enforces:
        #   - input 'documents' must be List[Document]
        #   - input 'query' must be str
        #   - return must contain 'documents' key with List[Document]
        scored = [(score(doc, query), doc) for doc in documents]
        return {"documents": [doc for _, doc in sorted(scored)[:3]]}

# Pipeline validates at connection time:
pipeline.add_component("ranker", DocumentRanker())
pipeline.connect("retriever.documents", "ranker.documents")  # List[Document] → List[Document] ✓
pipeline.connect("query_input", "ranker.query")               # str → str ✓
# pipeline.connect("retriever.documents", "ranker.query")    # List[Document] → str ✗ TYPE ERROR at build
```

---

## 6. How It Works — Detailed Mechanics

### Basic RAG Pipeline

```python
from haystack import Pipeline, Document
from haystack.document_stores.in_memory import InMemoryDocumentStore
from haystack.components.retrievers.in_memory import InMemoryBM25Retriever
from haystack.components.generators.chat import OpenAIChatGenerator
from haystack.components.builders import PromptBuilder
from haystack.components.converters import TextFileToDocument
from haystack.components.preprocessors import DocumentSplitter

# --- Indexing pipeline ---
document_store = InMemoryDocumentStore()

indexing_pipeline = Pipeline()
indexing_pipeline.add_component("converter", TextFileToDocument())
indexing_pipeline.add_component("splitter", DocumentSplitter(split_by="word", split_length=128))
indexing_pipeline.add_component("writer", DocumentWriter(document_store=document_store))
indexing_pipeline.connect("converter.documents", "splitter.documents")
indexing_pipeline.connect("splitter.documents", "writer.documents")

indexing_pipeline.run({"converter": {"sources": ["data/docs/*.txt"]}})

# --- Query pipeline ---
prompt_template = """
Answer based on context:
{% for doc in documents %}
  {{ doc.content }}
{% endfor %}
Question: {{ query }}
Answer:
"""

rag_pipeline = Pipeline()
rag_pipeline.add_component("retriever", InMemoryBM25Retriever(document_store=document_store))
rag_pipeline.add_component("prompt_builder", PromptBuilder(template=prompt_template))
# OpenAIChatGenerator (the only Generator family since 3.0) accepts the
# PromptBuilder's plain-string "prompt" output directly via its "messages" input
rag_pipeline.add_component("llm", OpenAIChatGenerator(model="gpt-6.2-sol"))
rag_pipeline.connect("retriever.documents", "prompt_builder.documents")
rag_pipeline.connect("prompt_builder.prompt", "llm.messages")

result = rag_pipeline.run({
    "retriever": {"query": "What is Haystack?", "top_k": 3},
    "prompt_builder": {"query": "What is Haystack?"}
})
print(result["llm"]["replies"][0].text)  # replies are ChatMessage objects; .text extracts the string
```

### Vector RAG with Persistent Store

```python
from haystack_integrations.document_stores.chroma import ChromaDocumentStore
from haystack_integrations.components.retrievers.chroma import ChromaEmbeddingRetriever
from haystack.components.embedders import OpenAIDocumentEmbedder, OpenAITextEmbedder

document_store = ChromaDocumentStore(persist_path="./chroma_storage")

# Indexing with embeddings
indexing = Pipeline()
indexing.add_component("converter", TextFileToDocument())
indexing.add_component(
    "splitter",
    DocumentSplitter(split_by="sentence", split_length=3, split_overlap=1)
)
indexing.add_component(
    "embedder",
    OpenAIDocumentEmbedder(model="text-embedding-3-small")
)
indexing.add_component("writer", DocumentWriter(document_store=document_store))
indexing.connect("converter.documents", "splitter.documents")
indexing.connect("splitter.documents", "embedder.documents")
indexing.connect("embedder.documents", "writer.documents")

indexing.run({"converter": {"sources": list(Path("data/").glob("*.pdf"))}})

# Query pipeline
rag = Pipeline()
rag.add_component("query_embedder", OpenAITextEmbedder(model="text-embedding-3-small"))
rag.add_component(
    "retriever",
    ChromaEmbeddingRetriever(document_store=document_store, top_k=10)
)
rag.add_component(
    "ranker",
    SentenceTransformersSimilarityRanker(model="cross-encoder/ms-marco-MiniLM-L-6-v2", top_k=3)
)
rag.add_component("prompt_builder", PromptBuilder(template=prompt_template))
rag.add_component("llm", OpenAIChatGenerator(model="gpt-6.2-sol"))

rag.connect("query_embedder.embedding", "retriever.query_embedding")
rag.connect("retriever.documents", "ranker.documents")
rag.connect("query_embedder.query", "ranker.query")
rag.connect("ranker.documents", "prompt_builder.documents")
rag.connect("prompt_builder.prompt", "llm.messages")

result = rag.run({
    "query_embedder": {"text": "How does Haystack handle document chunking?"},
    "ranker": {"query": "How does Haystack handle document chunking?"},
    "prompt_builder": {"query": "How does Haystack handle document chunking?"}
})
```

### Custom Component

```python
from haystack import component, Document
from typing import List, Optional
from haystack.core.component.types import Variadic

@component
class MetadataFilter:
    """Filter documents by metadata field value."""

    @component.output_types(
        documents=List[Document],
        filtered_count=int
    )
    def run(
        self,
        documents: List[Document],
        filter_key: str,
        filter_value: str
    ) -> dict:
        filtered = [
            doc for doc in documents
            if doc.meta.get(filter_key) == filter_value
        ]
        return {
            "documents": filtered,
            "filtered_count": len(documents) - len(filtered)
        }

# Use in pipeline
pipeline.add_component("filter", MetadataFilter())
pipeline.connect("retriever.documents", "filter.documents")
# Pass filter_key and filter_value at runtime
result = pipeline.run({
    "retriever": {"query": "..."},
    "filter": {"filter_key": "department", "filter_value": "legal", "documents": []}
})
```

### Pipeline Serialization

```python
import yaml

# Serialize pipeline to YAML
pipeline_dict = rag_pipeline.to_dict()
with open("rag_pipeline.yaml", "w") as f:
    yaml.dump(pipeline_dict, f)

# Load pipeline from YAML (no code required)
from haystack import Pipeline
loaded_pipeline = Pipeline.from_dict(yaml.safe_load(open("rag_pipeline.yaml")))
result = loaded_pipeline.run({"retriever": {"query": "..."}})
```

### Async Pipeline

```python
import asyncio

async def answer_questions_concurrently(queries: list[str]) -> list[str]:
    tasks = [
        rag_pipeline.run_async({
            "query_embedder": {"text": q},
            "prompt_builder": {"query": q},
            "ranker": {"query": q}
        })
        for q in queries
    ]
    results = await asyncio.gather(*tasks)
    return [r["llm"]["replies"][0] for r in results]

# Process 20 queries concurrently
answers = asyncio.run(answer_questions_concurrently(queries))
```

### Evaluation Pipeline

```python
from haystack.components.evaluators import DocumentMRREvaluator, FaithfulnessEvaluator

eval_pipeline = Pipeline()
eval_pipeline.add_component(
    "faithfulness",
    FaithfulnessEvaluator(  # LLM-as-judge
        llm=OpenAIChatGenerator(model="gpt-6.2-sol")
    )
)
eval_pipeline.add_component(
    "mrr",
    DocumentMRREvaluator()  # Mean Reciprocal Rank for retrieval
)

eval_result = eval_pipeline.run({
    "faithfulness": {
        "questions": test_questions,
        "contexts": retrieved_contexts,
        "predicted_answers": model_answers
    },
    "mrr": {
        "ground_truth_documents": expected_docs,
        "retrieved_documents": actual_retrieved
    }
})

print(f"Faithfulness: {eval_result['faithfulness']['score']:.2%}")
print(f"MRR: {eval_result['mrr']['score']:.2%}")
```

---

## 7. Real-World Examples

**Airbus**: Production RAG over engineering documentation (manuals, specifications, maintenance records). Haystack's typed pipeline model ensures that PDF → chunk → embed → retrieve → generate is validated at deploy time. Custom components handle Airbus-specific document formats.

**BMW Group**: Internal knowledge base over 50,000+ technical documents. Hybrid BM25 + embedding retrieval with custom reranking tuned for automotive terminology. Pipeline serialization enables non-developer deployment of pipeline variants.

**Deutsche Telekom**: Customer support chatbot over product documentation. Haystack's document store abstraction allows switching backends (started with in-memory, moved to Elasticsearch) without changing pipeline code.

**deepset Cloud**: Commercial product built entirely on Haystack. Provides a managed pipeline deployment service. Customers upload YAML pipeline definitions; deepset Cloud executes them without code.

**Healthcare RAG**: Medical literature Q&A over PubMed abstracts. Custom metadata filters for paper date, citation count, and specialty. Haystack's filter component abstraction handles the domain-specific filtering logic.

---

## 8. Tradeoffs

| Dimension | Haystack | LangChain | LlamaIndex |
|-----------|---------|-----------|-----------|
| Type safety | High (validated at build) | None | Low |
| Pipeline serialization | Native (YAML) | Limited | Limited |
| Component reusability | Excellent | Medium | Medium |
| Production-oriented | Excellent | Good | Good |
| RAG sophistication | Good | Medium | Excellent |
| Agent patterns | Limited | Excellent | Good |
| Community size | Medium | Largest | Large |
| Enterprise features | Good | Limited | Limited |
| Debugging | Good (type errors caught early) | Medium | Medium |
| Streaming | Good | Excellent | Good |

**Haystack vs LangChain:**
Haystack is more opinionated (everything is a pipeline, everything is a component) but safer (type validation). LangChain is more flexible (mix and match anything) but easier to create type mismatches. For production NLP pipelines with clear data flow: Haystack. For general LLM applications with complex chains: LangChain. See [LangChain & LCEL](langchain_and_lcel.md) and [LlamaIndex](llamaindex.md) for the corresponding deep dives.

---

## 9. When to Use / When NOT to Use

**Use Haystack when:**
- Building production RAG pipelines with well-defined data flow
- Team values type safety and validated pipeline construction
- Need to serialize pipelines to YAML for config-driven deployment
- Document processing pipelines (PDF, HTML, DOCX) with multiple transformation steps
- Enterprise deployment where non-developers need to modify pipeline configuration
- NLP-heavy applications (document classification, extractive QA, information extraction)

**Do NOT use Haystack when:**
- Complex agentic workflows with loops and conditional branching — [LangGraph](langgraph.md) is more appropriate
- Rapid prototyping where flexibility matters more than safety
- Team is already invested in LangChain ecosystem
- Need maximum community integrations
- LLM application is primarily conversational (not document-processing)

---

## 10. Common Pitfalls

**Pitfall 1: Connecting incompatible component outputs/inputs**
Haystack catches type mismatches at `pipeline.connect()` time. But a common mistake: connecting a `str` output to an input expecting `List[str]`:
```python
# Haystack raises PipelineConnectError immediately:
# pipeline.connect("generator.replies", "writer.text")
# where writer expects str, but replies is List[str]
#
# Fix:
pipeline.connect("generator.replies[0]", "writer.text")  # index into list
```

**Pitfall 2: Using InMemoryDocumentStore in production**
`InMemoryDocumentStore` loses all data on restart. Teams test locally with it, deploy to production with the same code, and lose the indexed documents on every redeploy. Use `ChromaDocumentStore`, `OpenSearchDocumentStore`, or `PineconeDocumentStore` for production.

**Pitfall 3: Missing query in multiple pipeline inputs**
When the same query string is needed by multiple components (embedder AND ranker AND prompt_builder), teams must pass it to each separately:
```python
result = pipeline.run({
    "query_embedder": {"text": query},  # for embedding
    "ranker": {"query": query},          # for reranking
    "prompt_builder": {"query": query}   # for prompt formatting
})
# Missing any of these causes the component to receive None and fail silently
```
Mitigation: design a single-input wrapper component that fans out the query to all consumers.

**Pitfall 4: Haystack 1.x to 2.x migration**
Haystack 2.0 is a complete rewrite with breaking changes: component API changed, pipeline definition changed, `Finder` removed, retrieval API changed. Teams with Haystack 1.x code cannot upgrade without rewriting. Check if your team's code is pre-2.0; migration guides exist but the effort is significant.

**Pitfall 5: Retrieval top_k too small**
Default `top_k=1` or `top_k=3` in retrievers is insufficient for diverse corpora. With a reranker: retrieve `top_k=20`, rerank to `top_n=3`. Without a reranker: use `top_k=5-10`. Teams use defaults, get poor answers, assume the LLM is the problem. Tune retrieval first.

---

## 11. Technologies & Tools

| Tool | Category | Notes |
|------|----------|-------|
| `haystack-ai` | Core framework | `pip install haystack-ai` |
| `haystack-experimental` | Experimental features | Agent components (in development) |
| `chroma-haystack` | Vector store | ChromaDB integration |
| `opensearch-haystack` | Document store | OpenSearch integration |
| `pinecone-haystack` | Vector store | Pinecone integration |
| `instructor-haystack` | Structured output | Instructor integration |
| `deepset Cloud` | Managed deployment | Hosted Haystack execution |

**Version notes:**
- Haystack 1.x: legacy, `Pipeline.add_node()`, `EmbeddingRetriever`, `Generator`
- Haystack 2.0 (Jan 2024): complete rewrite, `@component` protocol, `Pipeline.add_component()`, typed connections
- Haystack 3.0 (2026): leaner core — Sentence Transformers embedders/rankers and Azure OCR moved to separate `haystack-core-integrations` packages; legacy text-completion Generators removed in favor of Chat Generators (which now also accept a plain `str`); `ToolInvoker` folded into the Agent
- `haystack-ai` package (current: 3.4.0, 2026-10-15; the name has covered every 2.x/3.x release since the 1.x-era `farm-haystack` package)

---

## 12. Interview Questions with Answers

**Q: What is Haystack and how does its pipeline model work?**
**Short:** Haystack pipelines are typed Component DAGs whose connections are validated for type compatibility at build time, not at runtime.
Haystack is a Python LLM framework from deepset built around typed pipeline DAGs. A pipeline is a set of `Component` nodes connected by typed edges. Each component declares its output types with `@component.output_types` and implements `run()` with typed parameters. `Pipeline.connect("source.output_key", "target.input_key")` adds an edge; Haystack validates type compatibility at connection time. Pipelines are executed by calling `pipeline.run({"component_name": {"input_key": value}})`. This model catches integration bugs early (type mismatches at build, not runtime) and enables YAML serialization.

**Q: What is the @component protocol and how do you create a custom component?**
**Short:** Decorate a class, declare output types, implement a typed `run()`, and Haystack checks connected component types at construction.
The `@component` decorator marks a class as a Haystack component. The class must: (1) declare output types with `@component.output_types(key=type)` above the `run()` method; (2) implement `run()` with typed parameters; (3) return a dict matching the declared output types. Input types are inferred from `run()` parameter type annotations. Haystack validates that connected component output types match the receiving component's input types at pipeline construction time. Custom components enable: domain-specific processing, external API calls, custom reranking logic, and integration with non-standard data sources.

**Q: How does Haystack handle hybrid retrieval?**
**Short:** Run BM25 and embedding retrievers in parallel, merge their results with a `DocumentJoiner`, then rerank with a cross-encoder model.
Haystack implements hybrid retrieval by running BM25 and embedding retrievers in parallel, then merging and reranking results. In the pipeline: connect the query to both `InMemoryBM25Retriever` and `InMemoryEmbeddingRetriever`; both outputs connect to `DocumentJoiner`; the joiner deduplicates (by document ID) and merges the lists; the merged list goes to a `SentenceTransformersSimilarityRanker` which reranks using a cross-encoder model. The pipeline DAG supports fan-out (one input → multiple components) and fan-in (multiple inputs → one component) natively.

**Q: How does Haystack pipeline serialization work?**
**Short:** `to_dict()`/`from_dict()` round-trip a pipeline through YAML, enabling version control and config-driven, code-free deployment.
`pipeline.to_dict()` serializes the pipeline to a Python dict (convertible to YAML). The YAML contains: component definitions (class name, init parameters), component connections (source.key → target.key), and pipeline-level metadata. `Pipeline.from_dict(yaml_dict)` reconstructs the pipeline. This enables: (1) version control for pipeline configurations; (2) config-driven deployment (change the pipeline without code changes); (3) non-developer pipeline management (operations team can modify component parameters); (4) A/B testing pipeline variants by loading different YAML configs. Limitation: custom components must be importable in the environment where the pipeline is loaded.

**Q: What document stores does Haystack support and how do you choose?**
**Short:** Use `InMemoryDocumentStore` for dev, Chroma under a million docs, and OpenSearch or Pinecone at enterprise scale or existing ES infra.
Haystack supports: `InMemoryDocumentStore` (development only, no persistence), `ChromaDocumentStore` (open-source, easy setup, moderate scale), `OpenSearchDocumentStore` (full-text + vector, enterprise-scale, Azure/AWS hosted), `PineconeDocumentStore` (managed vector, serverless option), `WeaviateDocumentStore` (multimodal, cloud/self-hosted), `ElasticsearchDocumentStore` (existing ES infrastructure). Selection criteria: (1) Scale — InMemory for dev; Chroma for <1M docs; OpenSearch/Pinecone for >1M docs; (2) Existing infrastructure — OpenSearch if you already run ES; (3) Hybrid retrieval — OpenSearch supports BM25 + vector natively.

**Q: How do you evaluate a Haystack RAG pipeline?**
**Short:** Chain `FaithfulnessEvaluator`, `ContextRelevanceEvaluator`, and recall/MRR evaluators over a ground-truth question and document set.
Haystack provides evaluation components: `FaithfulnessEvaluator` (LLM-as-judge: is answer grounded in context?), `ContextRelevanceEvaluator` (are retrieved docs relevant to the question?), `DocumentMRREvaluator` (mean reciprocal rank of retrieved docs), `DocumentRecallEvaluator` (did we retrieve the ground truth doc?). Build an evaluation pipeline: indexing → retrieval → generation → evaluation. Create ground truth datasets (questions + expected answers + relevant doc IDs). Run evaluation on 100-500 examples; track metrics over time. Integrate with experiment tracking (MLflow, W&B) for comparing pipeline variants.

**Q: How do you implement metadata filtering in a Haystack retrieval pipeline?**
**Short:** Pass a `filters` dict of comparison operators to the retriever; the document store applies it before computing vector similarity.
Set `meta` on `Document` objects during indexing. At query time, pass `filters` to the retriever:
```python
result = rag_pipeline.run({
    "retriever": {
        "query": "What is the refund policy?",
        "top_k": 5,
        "filters": {"field": "meta.department", "operator": "==", "value": "legal"}
    }
})
```
Supported operators: `==`, `!=`, `>`, `>=`, `<`, `<=`, `in`, `not in`. Combine with `AND`/`OR` operators. The filter is applied by the document store before returning results. Performance: metadata filters are efficient in most backends (Chroma, OpenSearch, Pinecone); they reduce the candidate set before vector similarity computation.

**Q: How does Haystack 2.0 differ from Haystack 1.x?**
**Short:** Haystack 2.0 is a full rewrite replacing node-based pipelines with the typed `@component`/`connect()` model, renamed to `haystack-ai`.
Haystack 2.0 is a complete rewrite with breaking changes: (1) Component protocol — `@component` decorator and `run()` method replace `@pipeline.node()` and various base classes; (2) Pipeline construction — `add_component()` + `connect()` replace `add_node()` with node names; (3) Type validation — added at connection time in 2.0; absent in 1.x; (4) Removed `Finder` class — replaced by Pipeline; (5) Package rename — `farm-haystack` (1.x) → `haystack-ai` (2.x); (6) Better async support; (7) Simplified document model. 1.x code requires significant rewriting to migrate to 2.x.

**Q: How do you build a conversational RAG pipeline in Haystack?**
**Short:** Swap in `ChatPromptBuilder` in place of `PromptBuilder`, and pass externally maintained chat history into the pipeline on every turn.
Add `ChatPromptBuilder` instead of `PromptBuilder`, so the chat history template variable renders alongside retrieved context (the Generator side needs no change — `OpenAIChatGenerator` is already the only Generator family since 3.0). Maintain `ChatHistory` externally and pass it to the pipeline on each turn:
```python
from haystack.components.builders import ChatPromptBuilder
from haystack.components.generators.chat import OpenAIChatGenerator
from haystack.dataclasses import ChatMessage

chat_template = """
Previous conversation:
{% for message in chat_history %}
  {{message.role}}: {{message.content}}
{% endfor %}

Context: {% for doc in documents %}{{doc.content}}{% endfor %}

User: {{query}}
Assistant:
"""

# Each turn: retrieve + generate, append result to history
chat_history = []
for user_input in user_inputs:
    result = pipeline.run({
        "query_embedder": {"text": user_input},
        "prompt_builder": {"query": user_input, "chat_history": chat_history}
    })
    answer = result["llm"]["replies"][0].content
    chat_history.append(ChatMessage.from_user(user_input))
    chat_history.append(ChatMessage.from_assistant(answer))
```

**Q: How do you handle PDF documents with tables in Haystack?**
**Short:** Standard pypdf-based converters lose table structure, so use `PDFMinerToDocument`, Azure OCR, or Unstructured.io for table-heavy PDFs.
Standard converters (`PyPDFToDocument`, using `pypdf`) lose table structure. Better options: (1) `PDFMinerToDocument` (better table extraction than pypdf); (2) `AzureOCRDocumentConverter` (Azure Cognitive Services, handles scanned PDFs; moved into the separate `azure-form-recognizer-haystack` package as of Haystack 3.0); (3) Unstructured.io integration (`UnstructuredFileConverter`) — commercial API that handles tables, headers, and complex layouts. For critical table data (financial documents, regulatory filings): use Unstructured or Azure OCR. After conversion, customize the `DocumentSplitter` to respect table boundaries — don't split in the middle of a table row.

**Q: What is the DocumentJoiner component and when do you use it?**
**Short:** `DocumentJoiner` merges and deduplicates document lists from multiple retrievers; reciprocal rank fusion beats plain concatenation.
`DocumentJoiner` merges document lists from multiple retrievers into a single list, with optional deduplication (by document ID). Use it in hybrid retrieval: BM25 retriever produces keyword-matched docs; embedding retriever produces semantically similar docs; joiner merges them, removes duplicates, and passes to a reranker. Configuration: `join_mode="concatenate"` (append all lists) or `join_mode="reciprocal_rank_fusion"` (RRF score combination for better quality hybrid ranking). RRF is generally better than simple concatenation for hybrid retrieval.

**Q: How do you scale Haystack for high-throughput production?**
**Short:** Run pipelines async and stateless behind a load balancer, use managed vector stores, cache query embeddings, and rerank on GPU.
Scaling approaches: (1) Async pipeline — use `pipeline.run_async()` and `asyncio.gather()` to process multiple requests concurrently; (2) Horizontally scale the API layer — Haystack pipelines are stateless (no internal state between calls); deploy behind a load balancer; (3) Use managed vector stores — Pinecone Serverless or OpenSearch Service scale independently; don't run your own vector DB under high load; (4) Embedding caching — cache query embeddings for repeated questions; reduces OpenAI API calls and latency; (5) Reranker on GPU — if using `SentenceTransformersSimilarityRanker`, run on GPU; CPU reranking adds 500ms+ at 100+ documents. Benchmark: Haystack pipeline overhead (excluding LLM calls) is typically <50ms.

**Q: How does Haystack's Pipeline abstraction handle branching and conditional logic?**
**Short:** Router components inspect intermediate results and direct the pipeline's fan-out to different downstream components conditionally.
Haystack 2.x pipelines are directed graphs where components connect through typed input/output sockets. Conditional branching uses Router components that examine intermediate results and route to different downstream components. For example, a ClassifierRouter can route queries to different retrievers based on query type. Unlike linear pipelines, this enables fan-out (one component feeding multiple downstream components) and fan-in (multiple components feeding one). The pipeline validates graph connectivity at construction time, catching mismatched types before runtime.

**Q: How does Haystack compare to LlamaIndex for document-heavy RAG applications?**
**Short:** Haystack's explicit typed pipelines suit complex custom processing; LlamaIndex's built-in query engines prototype simple RAG faster.
Both excel at document processing, but Haystack provides more flexibility in pipeline composition (custom components, branching, loops) while LlamaIndex offers more built-in index types and query engines out of the box. Haystack's component protocol (run method with typed I/O) is more explicit than LlamaIndex's implicit query-response pattern. For simple RAG: LlamaIndex is faster to prototype. For complex pipelines with custom processing steps, multiple retrievers, or production deployment requirements: Haystack's explicit pipeline architecture is more maintainable.

**Q: How do you deploy a Haystack pipeline as a production REST API?**
**Short:** Serialize the pipeline to YAML and serve it with Hayhooks, which auto-generates OpenAPI endpoints from the pipeline's I/O types.
Haystack pipelines serialize to YAML and can be deployed using Hayhooks, the official deployment server that exposes pipelines as REST endpoints. Steps: (1) define pipeline in Python or YAML; (2) deploy with Hayhooks (docker run deepset/hayhooks); (3) Hayhooks auto-generates OpenAPI endpoints from pipeline I/O types. For custom deployment: wrap the pipeline in FastAPI, add authentication, rate limiting, and monitoring. Production considerations: warm up the pipeline on startup (load models into memory), implement health checks, and use connection pooling for document stores.

---

## 13. Best Practices

1. **Use type annotations in custom components** — Haystack infers input types from `run()` signatures; missing annotations cause runtime failures.
2. **Start with `InMemoryDocumentStore` for development** — switch to persistent store before QA testing.
3. **Always rerank retrieved documents** — raw vector search accuracy is often insufficient; `SentenceTransformersSimilarityRanker` or `CohereRanker` significantly improves precision (cross-encoder mechanics: [Reranking](../rag_fundamentals/reranking.md)).
4. **Retrieve more than needed, then rerank** — `top_k=20` + rerank to `top_n=3` beats `top_k=3` directly.
5. **Add document metadata during indexing** — source file, date, section, department; enables filtering at query time.
6. **Test pipeline construction before deployment** — `pipeline.run({"component": {"input": dummy_value}})` validates all connections.
7. **Serialize pipelines to YAML** — enables config-driven changes without code deployments.
8. **Use `DocumentSplitter` split_by="sentence"** for conversational content; split_by="word" for technical documentation.
9. **Evaluate retrieval separately from generation** — MRR/Recall metrics tell you if the retrieval component is the bottleneck.
10. **Pin haystack-ai version** — Haystack 3.x is actively developed; breaking changes in minor versions can occur.

---

## 14. Case Study: Enterprise Document Search and Q&A

**Scenario**: A global consulting firm with 200,000 employees needs internal Q&A over 2 million documents: project proposals, engagement letters, methodology guides, and training materials. Requirements: semantic search, access control (users see only their practice area's documents), citation of sources, and <2 second response time.

### Architecture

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

    subgraph IDX["Indexing Pipeline (nightly batch)"]
        direction LR
        SP(["SharePointConnector +<br/>TextFileToDocument"])
        SPLIT(["DocumentSplitter<br/>sentence, len=5,<br/>overlap=1"])
        EMB(["OpenAIDocumentEmbedder<br/>text-embedding-3-large"])
        WRITE(["DocumentWriter"])
        STORE[("Document store<br/>OpenSearch<br/>2M documents")]
        SP --> SPLIT --> EMB --> WRITE --> STORE
    end

    subgraph QRY["Query Pipeline (per request)"]
        direction LR
        UQ(["user_query +<br/>practice_areas"])
        QEMB(["Text embedder<br/>OpenAI"])
        MF(["MetadataFilter<br/>practice_area IN<br/>user.practice_areas"])
        RET(["Retriever<br/>OpenSearchEmbeddingRetriever<br/>top_k=20"])
        RANK(["Reranker<br/>SentenceTransformersSimilarityRanker<br/>top_k=5"])
        PB(["PromptBuilder +<br/>citation template"])
        GEN(["Chat generator<br/>gpt-6.2-sol"])
        OUT(["Response +<br/>5 source citations"])
        UQ --> QEMB --> RET
        UQ --> MF --> RET
        RET --> RANK --> PB --> GEN --> OUT
    end

    class SP,SPLIT,EMB,WRITE,STORE base
    class UQ,QEMB,MF,RET,RANK,PB,GEN,OUT req
```

### Custom Access Control Component

```python
from haystack import component, Document
from haystack.core.component.types import List

@component
class PracticeAreaFilter:
    """Filter documents to user's allowed practice areas."""

    @component.output_types(
        filters=dict
    )
    def run(self, user_practice_areas: list[str]) -> dict:
        """Generate Haystack metadata filters for user's practice areas."""
        return {
            "filters": {
                "operator": "OR",
                "conditions": [
                    {"field": "meta.practice_area", "operator": "==", "value": area}
                    for area in user_practice_areas
                ]
            }
        }

pipeline.add_component("access_control", PracticeAreaFilter())
pipeline.connect("access_control.filters", "retriever.filters")
```

### Results

| Metric | Before (SharePoint search) | After (Haystack RAG) |
|--------|---------------------------|---------------------|
| Search precision | 51% relevant in top 5 | 84% relevant in top 5 |
| Answer quality | N/A (no Q&A) | 4.2/5 (user rating) |
| Response latency P50 | 0.3s (keyword search) | 1.4s (embedding + rerank + generate) |
| Response latency P99 | 0.8s | 3.1s |
| Access control violations | N/A | 0 (filter at retrieval time) |
| Citations provided | N/A | 100% (5 source docs per answer) |
| Monthly AI cost | $0 | $2,800 (250K queries × avg $0.011) |

**What it means.** "Every row in this table is a price paid for the row above it — precision tripled, and the invoice for that is 1.1 cents and one extra second per query."

| Symbol | What it is |
|--------|------------|
| `Q` | Monthly query volume, 250,000 |
| `c` | Average cost per query, $0.011 — embedding + rerank + generation |
| `Q x c` | Monthly AI spend |
| `P50` / `P99` | Median and tail latency, before and after the RAG pipeline |
| `P99 / P50` | Tail spread — how much worse a slow request is than a typical one |

**Walk one example.** Cost first, then what happened to the latency distribution:

```
  spend
    Q x c  =  250,000 x $0.011                =  $2,750 / month  -> "$2,800"
    per 1,000 queries                         =  $11.00

  latency
                        P50      P99     spread
    keyword search      0.3s     0.8s     2.7x
    Haystack RAG        1.4s     3.1s     2.2x

    P50 increase   1.4 / 0.3                  =  4.7x slower
    P99 increase   3.1 / 0.8                  =  3.9x slower
```

Note the spread got *narrower* (2.7× down to 2.2×) even as both percentiles rose. That is
the signature of a pipeline dominated by fixed work — embed, rerank, generate happen on
every query regardless of the corpus — rather than by a variable search over documents. It
means the RAG pipeline is more predictable than the keyword search it replaced, which is
often worth more operationally than raw speed.

**Where the 1.1 cents actually goes.** Three components run per query: an embedding call
(cheap, fractions of a cent), a cross-encoder rerank over `top_k=20` (local model, no API
cost but real latency), and one generation call over 3 retrieved documents (nearly all of
the $0.011). This is why the Section 13 advice to retrieve 20 and rerank to 3 is
cost-neutral and quality-positive: the expensive term is the generator's input, and the
reranker is what keeps that input at three documents instead of twenty.
