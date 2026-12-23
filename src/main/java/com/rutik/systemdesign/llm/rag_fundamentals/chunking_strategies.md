# Chunking Strategies
## 1. Concept Overview

Chunking is the process of splitting documents into smaller pieces before embedding and indexing for retrieval. The chunk is the atomic unit of retrieval: when a user query is issued, the system finds the most relevant chunks and injects them into the LLM's context. How you chunk determines what can be retrieved — a poorly chunked corpus means the right information is never retrievable, regardless of how good the embedding model is.

Chunking strategy selection involves three fundamental tradeoffs: precision (small chunks) vs. context completeness (large chunks), semantic coherence (content-aware boundaries) vs. simplicity (fixed-size splitting), and retrieval recall (what fraction of relevant information is findable) vs. embedding quality (how accurately the chunk's meaning is captured).

---

## 2. Intuition

> **One-line analogy**: Chunking is like cutting a book into pages before filing it — cut at chapter boundaries and each page is coherent; cut mid-sentence and the page is meaningless out of context.

**Mental model**: Imagine embedding a 10,000-word research paper as a single vector — the embedding averages across all the paper's topics and concepts, so it matches nothing precisely. Splitting it into sentence-level pieces produces embeddings so narrow they miss related ideas. The right chunk boundary captures a single coherent idea — complete enough to be understood in isolation, focused enough to embed with high semantic precision.

**Why it matters**: Every retrieval quality improvement in the entire RAG pipeline starts with chunking. A document chunked at mid-sentence boundaries will produce irrelevant retrieved context that even the best [reranker](reranking.md) cannot recover. Chunking quality is the ceiling of retrieval quality.

**Key insight**: There is no universally optimal chunk size — it depends on the query granularity, document type, and embedding model. The right answer is always empirical: measure retrieval recall@K at multiple chunk sizes on your actual document corpus and query distribution.

---

## 3. Core Principles

- **Semantic coherence**: A chunk should represent a single complete idea — a paragraph, a section, a topic — not an arbitrary text span.
- **Embedding precision vs. context completeness tradeoff**: Smaller chunks embed precise concepts but lack context; larger chunks have context but embed imprecisely.
- **Overlap prevents boundary information loss**: Key information straddling a chunk boundary is preserved by overlapping consecutive chunks.
- **Document structure should guide boundaries**: Natural boundaries (paragraphs, sections, headings) are almost always better than character-count boundaries.
- **Measure on your data**: Chunk size intuitions from the literature don't transfer reliably across domains; always evaluate recall@K at multiple sizes on your specific corpus.

---

## 4. Types / Architectures / Strategies

Chunking strategies differ in exactly one respect: **what decides the boundary**. Chunk size,
overlap, and metadata are knobs applied on top of whichever boundary rule you choose, so pick
the boundary rule first.

### Boundary strategies

| Strategy | Boundary decided by | Index-time cost | Input it requires | Best for |
|----------|--------------------|-----------------|-------------------|----------|
| Fixed-size | Raw character or token count | None | Nothing | Prototypes; uniform, unstructured text |
| Sentence / paragraph | Punctuation and blank lines, tried as an ordered separator list | None | Detectable sentence boundaries | General-purpose default |
| Semantic | Embedding distance between consecutive sentences crossing a percentile threshold | One embedding call per sentence | An embedding model | Long documents whose topic shifts mid-file |
| Hierarchical (parent-child) | Two boundary passes at two sizes; children are embedded, parents are returned | Moderate — children embedded, parents stored only | Documents long enough to have sections | Manuals, regulations, research papers |
| Header-aware | Markdown or HTML heading levels | Negligible — a parse, no model | Explicit heading markup | Docs sites, wikis, API references |
| AST-aware | Function and class nodes from a language parser | Low — a tree-sitter parse | Syntactically valid source | Code corpora |

The list is ordered by how much the strategy knows about the document. Fixed-size knows
nothing and therefore never fails to run; AST-aware knows the most and fails outright on a
file that does not parse. Every strategy below the first is a bet that the structure it
depends on is actually present and reliable in your corpus.

### The two orthogonal knobs

Boundary rule chosen, two parameters remain, and they trade against different things:

- **Chunk size** trades retrieval precision against context completeness. Small chunks embed a
  single idea precisely but arrive at the LLM stripped of context; large chunks carry context
  but average several topics into one vector. It is also a capacity-planning number — chunk
  count scales as `1/(size - overlap)`, so halving the stride nearly doubles vectors, embedding
  spend, and index bytes.
- **Overlap** buys back information lost at whichever boundary you drew, at the cost of
  duplicating that text across two vectors. It is insurance against the boundary rule being
  wrong, which is why the strategies that place boundaries badly need the most of it.

### Composition, not exclusivity

These are layers, not alternatives. Production pipelines stack them: header-aware splitting
establishes the section tree, hierarchical chunking splits each section into parent and child
levels, sentence boundaries keep the children from cutting mid-sentence, and overlap covers the
residual seams. The header path each chunk inherits then becomes metadata for filtering and an
embedding-time prefix that anchors an otherwise context-free paragraph to its topic.

### Choosing

- Structure is explicit and machine-readable (Markdown, HTML, code) — use the
  structure-aware strategy; it is cheaper than semantic chunking and more accurate.
- Structure is absent but topics shift — semantic chunking earns its embedding cost.
- Documents are long and queries are narrow — hierarchical, so retrieval stays precise while
  generation still sees the whole section.
- None of the above, or you are still prototyping — sentence/paragraph splitting, and treat
  fixed-size as the fallback for text too malformed for sentence detection.

Whatever you pick, the choice is empirical: measure recall@K at several sizes on your own
corpus and query distribution rather than importing a chunk size from a blog post.

---

## 5. Architecture Diagrams

### Chunking Strategy Selection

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

    DOC{"Document type?"}
    CODE["Code\nAST-aware chunking\n(function / class level)"]
    STRUCT["Structured (legal, API docs)\nSection / heading-based\n+ metadata for section title"]
    MIXED["Mixed content (research, reports)\nHierarchical chunking\nparent: 600 tokens · child: 150 tokens"]
    CONV["Conversational (chat logs)\nTurn-based chunking\n5–10 turns per chunk"]
    PROSE["General prose\nSentence-boundary chunking\n300–500 tokens + 50-token overlap"]

    DOC -->|"code"| CODE
    DOC -->|"structured"| STRUCT
    DOC -->|"mixed"| MIXED
    DOC -->|"conversational"| CONV
    DOC -->|"general prose"| PROSE

    class DOC mathOp
    class CODE,STRUCT,MIXED,CONV,PROSE train
```

### Hierarchical Chunk Architecture
```
Document: "Chapter 3: Neural Networks"
    |
    +-- Parent Chunk P1: Introduction paragraph (600 tokens)
    |       |
    |       +-- Child C1.1: "Neural networks are..." (150 tokens)
    |       +-- Child C1.2: "The key building block..." (150 tokens)
    |       +-- Child C1.3: "Training involves..." (150 tokens)
    |
    +-- Parent Chunk P2: Architecture section (600 tokens)
            |
            +-- Child C2.1: "Layers in a neural..." (150 tokens)
            +-- Child C2.2: "Activation functions..." (150 tokens)

Query: "What is backpropagation?"
  → ANN search finds Child C1.3 (most relevant sentence-level)
  → System returns Parent P1 (complete paragraph context)
  → LLM sees full introduction paragraph, not just the sentence
```

---

## 6. How It Works — Detailed Mechanics

### 6.1 Fixed-Size Chunking

Split text into chunks of exactly N characters or tokens:

```python
def fixed_size_chunk(text: str, chunk_size: int = 500,
                     overlap: int = 50) -> list[str]:
    """Token-aware fixed-size chunking with overlap."""
    tokens = tokenizer.encode(text)
    chunks = []
    start = 0
    while start < len(tokens):
        end = min(start + chunk_size, len(tokens))
        chunk_tokens = tokens[start:end]
        chunks.append(tokenizer.decode(chunk_tokens))
        start = end - overlap  # overlap for boundary preservation
    return chunks
```

Advantages: simple, deterministic, fast, works on any text.
Disadvantages: cuts mid-sentence frequently, destroys coherence.
When to use: baseline only; always superseded by sentence-boundary chunking.

**What this actually says.** The line `start = end - overlap` is a formula wearing a loop's clothing: "the window advances by `chunk_size - overlap`, not by `chunk_size`." So the number of chunks a document produces is `ceil((T - overlap) / (chunk_size - overlap))`, never the `T / chunk_size` people assume.

That framing matters because overlap is subtracted from *every* step. Its cost is not paid once at a boundary — it compounds across the whole corpus, inflating chunk count, index size, and embedding bill together.

| Symbol | What it is |
|--------|------------|
| `T` | Total tokens in the document being split |
| `chunk_size` | Window width — how many tokens each chunk carries |
| `overlap` | Tokens re-copied from the tail of chunk k into the head of chunk k+1 |
| `stride` | `chunk_size - overlap` — how far the window actually moves per step |
| `ceil(...)` | Round up; the trailing partial window is still a chunk |
| duplication factor | `chunks x chunk_size / T` — tokens stored divided by tokens of real text |

**Walk one example.** A 10,000-token document at the defaults in the code above:

```
  T = 10000    chunk_size = 500    overlap = 50

  stride  = 500 - 50               = 450
  chunks  = ceil((10000 - 50)/450) = ceil(22.11) = 23
  stored  = 23 x 500               = 11500 tokens
  dup     = 11500 / 10000          = 1.15x

  Reading: you index 15% more text than the document contains. That 15% is
  the premium you pay for never losing a fact at a boundary.
```

Now halve the chunk size but leave `overlap` at its absolute value of 50:

```
  chunk_size = 250    overlap = 50

  stride  = 250 - 50               = 200        <- fell 56%, not 50%
  chunks  = ceil((10000 - 50)/200) = ceil(49.75) = 50
  50 / 23 = 2.17x the chunks                    <- MORE than double
  stored  = 50 x 250 = 12500  ->  dup = 1.25x   (was 1.15x)
```

**Why halving more than doubles.** Overlap is an absolute token count, so it consumes a larger *fraction* of a smaller window: 50 tokens is 10% of a 500-token window but 20% of a 250-token one. The denominator (`stride`) shrinks faster than the numerator, so chunk count grows super-linearly. Scale the overlap proportionally instead (50 -> 25) and the effect vanishes: `stride = 225`, `ceil(9975/225) = 45` chunks = 1.96x, just under double. This is the whole argument for expressing overlap as a percentage rather than a constant.

At corpus scale the difference is a capacity-planning number, not a curiosity. The 200-million-token compliance corpus in Section 14 yields `ceil((200000000 - 50)/450) = 444,445` chunks at 500/50, but `ceil((200000000 - 60)/240) = 833,334` chunks at the 300/60 setting the case study uses for children — 1.88x the vectors, embeddings, and index bytes.

### 6.2 Sentence / Paragraph Chunking

Split at natural linguistic boundaries:

```python
from langchain_text_splitters import RecursiveCharacterTextSplitter

# Recursive splitting: tries paragraph → sentence → word boundaries
splitter = RecursiveCharacterTextSplitter(
    chunk_size=512,         # target size in characters
    chunk_overlap=64,       # overlap between consecutive chunks
    separators=["\n\n", "\n", ". ", " ", ""]  # try in order
)
chunks = splitter.split_text(document_text)
```

The RecursiveCharacterTextSplitter hierarchy:
```
1. Try to split on paragraph breaks (\n\n)   → preserves paragraphs
2. If chunk too large, split on line breaks (\n) → preserves sentences
3. If still too large, split on sentences (". ")  → preserves sentences
4. If still too large, split on spaces (" ")     → splits words (last resort)
```

Advantages: preserves sentence meaning, widely applicable.
Disadvantages: chunk sizes vary significantly; can still split mid-argument.
Sweet spot: 300-600 characters (approximately 75-150 tokens) with 50-100 character overlap.

### 6.3 Semantic Chunking

Detect topic shifts in the text and split at semantic boundaries:

```python
from sentence_transformers import SentenceTransformer
import numpy as np

model = SentenceTransformer("BAAI/bge-small-en-v1.5")

def semantic_chunk(text: str, threshold: float = 0.7) -> list[str]:
    """Split text where semantic similarity between adjacent sentences drops."""
    sentences = split_into_sentences(text)
    embeddings = model.encode(sentences)

    # Compute cosine similarity between adjacent sentence pairs
    similarities = []
    for i in range(len(embeddings) - 1):
        sim = cosine_similarity(embeddings[i], embeddings[i+1])
        similarities.append(sim)

    # Find split points where similarity drops (topic change)
    split_indices = [0]
    for i, sim in enumerate(similarities):
        if sim < threshold:  # topic shift detected
            split_indices.append(i + 1)
    split_indices.append(len(sentences))

    # Build chunks from split boundaries
    chunks = []
    for i in range(len(split_indices) - 1):
        start, end = split_indices[i], split_indices[i+1]
        chunks.append(" ".join(sentences[start:end]))
    return chunks
```

Advantages: chunks are semantically coherent (each covers one topic).
Disadvantages: requires embedding during indexing, computationally heavier.
Best for: long documents with diverse topics (research papers, technical manuals).
Tuning: threshold 0.6-0.8; lower threshold = more splits = smaller chunks.

### 6.4 Hierarchical (Parent-Child) Chunking

Create two levels: small child chunks for precise retrieval, larger parent chunks for complete context:

```python
# Index small child chunks (precise embedding)
child_chunks = sentence_chunk(document, chunk_size=150)
for chunk in child_chunks:
    parent_id = get_parent_id(chunk)  # which paragraph does this belong to?
    vector_db.upsert(
        id=chunk.id,
        embedding=embed(chunk.text),
        metadata={"parent_id": parent_id, "text": chunk.text}
    )

# Store parent chunks separately (used for context, not for retrieval)
parent_chunks = paragraph_chunk(document, chunk_size=600)
document_store.upsert(parent_chunks)

# At query time:
def retrieve_with_parent_context(query: str, k: int = 5):
    # Find most relevant child chunks (precise matching)
    child_results = vector_db.search(embed(query), k=k * 2)

    # Expand to parent context (complete coherent context)
    contexts = []
    seen_parents = set()
    for child in child_results:
        parent_id = child.metadata["parent_id"]
        if parent_id not in seen_parents:
            parent_text = document_store.get(parent_id)
            contexts.append(parent_text)
            seen_parents.add(parent_id)

    return contexts[:k]
```

Why it works: embedding small chunks captures precise semantics; returning the full parent provides the surrounding context the LLM needs.

### 6.5 Chunk Size Selection Guide

```
Task: Simple factual Q&A
  Chunk size: 100-300 tokens
  Reason: answer is typically one specific sentence or clause
  Example: "What is the melting point of iron?" → single-fact chunks

Task: Explanation / procedural
  Chunk size: 300-600 tokens
  Reason: answer requires a complete paragraph of reasoning
  Example: "How does X work?" → paragraph-level chunks

Task: Summarization / synthesis
  Chunk size: 600-1500 tokens
  Reason: need substantial context; LLM synthesizes across sections
  Example: "What are the key findings?" → section-level chunks

Document types:
  Code: 1 function/class per chunk (use AST-aware splitter)
  Legal: 1 clause per chunk (split on "Section X." markers)
  Medical: 1 paragraph per chunk (structured clinical notes)
  Chat logs: 5-10 conversation turns per chunk
```

### 6.6 Overlap Mechanics

```
Without overlap (strict boundaries):
  Chunk N:   "...the algorithm runs in O(n log n) time. [BOUNDARY]"
  Chunk N+1: "[BOUNDARY] This makes it efficient for large datasets..."

  Query: "Is the algorithm efficient for large datasets?"
  → Neither chunk alone answers this; key information split

With 100-token overlap:
  Chunk N:   "...the algorithm runs in O(n log n) time.
               This makes it efficient for large datasets..."
  Chunk N+1: "This makes it efficient for large datasets.
               In practice, however, memory usage may be..."

  Query: "Is the algorithm efficient for large datasets?"
  → Chunk N retrieves successfully; overlap preserved the full statement

Rule of thumb: overlap = 10-15% of chunk size
  500 token chunk → 50-75 token overlap
  300 token chunk → 30-45 token overlap
  1000 token chunk → 100-150 token overlap
```

**Read it like this.** "Overlap = 10-15% of chunk size" is not advice about text — it is a statement about the *stride*: "move the window 85-90% of its width each step." What you buy is boundary coverage; what you pay is a bigger index and a bigger prompt.

| Symbol | What it is |
|--------|------------|
| `overlap / chunk_size` | The rule's ratio — 0.10 to 0.15 in normal prose |
| `stride / chunk_size` | Its complement, 0.85 to 0.90 — the fraction of new text per chunk |
| `k` | How many chunks retrieval returns and injects into the prompt |
| `k x chunk_size` | Context tokens spent per query — the number your token budget cares about |
| duplication | `chunks x chunk_size / T` again — index bloat from the overlap |

**Walk one example.** The same 10,000-token document, k = 5, compared against the 50%-overlap sliding window from Section 12:

```
  standard: chunk 500, overlap 50 (10%)
    stride         = 450
    chunks         = 23
    stored         = 11500  -> dup 1.15x
    context per query = 5 x 500 = 2500 tokens

  sliding window: chunk 500, stride 250 (50% overlap)
    chunks         = ceil((10000 - 250)/250) = 39
    stored         = 39 x 500 = 19500  -> dup 1.95x
    index size     = 39 / 23 = 1.70x the standard setting
    context per query is UNCHANGED at 2500 tokens

  So the sliding window costs 70% more storage, embeddings, and ANN work,
  and buys zero extra prompt budget -- only better boundary coverage.
```

Halving the chunk instead changes the other side of the ledger: at chunk 250 with k = 5 the prompt carries `5 x 250 = 1250` tokens, half the context for the same number of retrieved units. Chunk size therefore sets two independent budgets at once — index size (through stride) and context spend (through `k x chunk_size`) — which is why the two are always tuned together.

### 6.7 Header-Aware Chunking for Markdown and HTML

Sections 3.1-3.4 split a flat string. Real corpora are rarely flat: Markdown docs, API references and scraped HTML carry an explicit heading hierarchy that already marks the boundaries the other strategies are trying to guess. `RecursiveCharacterTextSplitter` cannot see it — its separators are `["\n\n", "\n", " ", ""]`, so `##` is just two characters, and a pipe table is a run of newline-separated lines the splitter will happily cut between the header row and the data rows, leaving orphan rows whose columns no longer have names.

<!-- clip row-chunk-loses-its-column-header -->

Split on the structure first, then size the results:

```python
from langchain_text_splitters import (
    MarkdownHeaderTextSplitter,
    RecursiveCharacterTextSplitter,
)

# Pass 1 — structural split. Each tuple maps a heading marker to a metadata key.
header_splitter = MarkdownHeaderTextSplitter(
    headers_to_split_on=[("#", "h1"), ("##", "h2"), ("###", "h3")],
    strip_headers=False,        # default True drops the heading line from the text
)
sections = header_splitter.split_text(markdown_doc)
# sections[i].metadata == {"h1": "Billing API", "h2": "Refunds", "h3": "Partial refunds"}

# Pass 2 — size control INSIDE each section; the header metadata is carried through.
sizer = RecursiveCharacterTextSplitter(chunk_size=1600, chunk_overlap=200)
chunks = sizer.split_documents(sections)     # split_documents, not split_text
```

Two things make the extra pass worth it. First, every chunk inherits its heading path as metadata for free — that is exactly the `section_title` that Pitfall 4 and the case study's metadata enrichment both demand, obtained without a parser of your own. Second, the path is a cheap embedding-time prefix: prepending `"Billing API > Refunds > Partial refunds: "` to the chunk text anchors an otherwise context-free paragraph ("This is not permitted after 90 days") to its topic, the same trick as the regulation-ID injection in Section 14.

HTML has the matching pair. `HTMLHeaderTextSplitter(headers_to_split_on=[("h1", "Header 1"), ("h2", "Header 2")])` is the direct analogue and reflects the tag hierarchy into metadata. `HTMLSemanticPreservingSplitter` goes further: its `elements_to_preserve` list (typically `["table", "ul", "ol"]`) keeps those elements whole and falls back to `RecursiveCharacterTextSplitter` only for oversized prose, so a chunk containing a large table may exceed the configured maximum on purpose — half a table, stripped of its header row, is worth less to a retriever than none.

---

## 7. Real-World Examples

### LlamaIndex Hierarchical Chunking
- `HierarchicalNodeParser`: creates document → sections → paragraphs → sentences hierarchy
- `AutoMergingRetriever`: retrieves small chunks, merges back to parent for context
- Used in production enterprise document Q&A with mixed-length documents

### LangChain RecursiveCharacterTextSplitter
- The de facto default chunker in LangChain-based RAG systems
- Handles most document types reasonably well as a starting point
- Widely used in hackathons and initial productions before customization

### Semantic Chunker (LlamaIndex)
- `SemanticSplitterNodeParser`: uses embedding similarity between adjacent sentences
- Configured with `breakpoint_percentile_threshold` (e.g., 95th percentile)
- Best results on long documents with clearly distinct topic sections

---

## 8. Tradeoffs

| Strategy | Semantic Coherence | Precision | Complexity | Compute |
|----------|-------------------|-----------|------------|---------|
| Fixed-size | Low | Moderate | Very Low | None |
| Sentence/paragraph | Good | Good | Low | None |
| Semantic | Best | Best | Medium | Moderate (embed sentences) |
| Hierarchical | Good | Best (child) | High | Moderate |
| AST-aware (code) | Best (for code) | Best (for code) | High | Low |

| Chunk Size | Retrieval Precision | Context Completeness | Use Case |
|------------|--------------------|--------------------|----------|
| 50-100 tokens | Very high | Very low | Keyword-level QA |
| 100-300 tokens | High | Moderate | Factual QA |
| 300-600 tokens | Moderate | Good | Explanation QA |
| 600-1500 tokens | Lower | High | Summarization |

---

## 9. When to Use / When NOT to Use

### Use Semantic Chunking When:
- Documents have distinct topic sections that shift throughout
- High retrieval precision is critical
- Compute budget for indexing-time embedding is available
- Documents are long with diverse content

### Use Hierarchical Chunking When:
- Documents are long and structured (books, manuals, research papers)
- Need precise child-level retrieval but complete parent-level context
- Simple sentence chunking produces truncated, context-poor results

### Use Fixed-Size Only When:
- Quick prototype; will replace with better strategy before production
- Documents are uniformly structured with consistent information density
- Sentence boundary detection is unreliable (e.g., poorly formatted text)

---

## 10. Common Pitfalls

**1. Ignoring document structure**
Applying generic character-count chunking to structured documents (legal contracts, technical specifications) destroys the semantic boundaries that give each section its meaning.
Fix: Use document-structure-aware splitting: parse section headers, identify clause markers, use section boundaries as primary split points.

**2. Chunk size too large for the embedding model's token limit**
Most embedding models have a context limit (512 tokens for many BERT-based models; 8192 for text-embedding-3-large). Chunks exceeding the limit are truncated silently.
Fix: Check embedding model's token limit; ensure chunk_size (in tokens) is below that limit with margin (e.g., max 400 tokens for a 512-token model).

```python
# BROKEN: ~800-token chunks fed to a 512-token embedding model
splitter = RecursiveCharacterTextSplitter(chunk_size=3200)   # ~800 tokens
model = SentenceTransformer("BAAI/bge-small-en-v1.5")        # max_seq_length = 512
vectors = model.encode(chunks)   # tokens 513+ silently dropped — the embedding
                                 # represents only the FIRST HALF of each chunk

# FIXED: cap chunk size below the model limit with headroom
model = SentenceTransformer("BAAI/bge-small-en-v1.5")
print(model.max_seq_length)                                  # 512 — verify, don't assume
splitter = RecursiveCharacterTextSplitter(chunk_size=1600)   # ~400 tokens < 512 limit
```

**Put simply.** Truncation is a silent ratio: the fraction of each chunk that actually reaches the embedding is `min(chunk_tokens, max_seq_length) / chunk_tokens`, and everything above that fraction is discarded without an error.

| Symbol | What it is |
|--------|------------|
| `chunk_tokens` | Tokens the chunk actually contains (roughly characters / 4 for English) |
| `max_seq_length` | The encoder's hard ceiling — 512 for `bge-small-en-v1.5` |
| kept fraction | `min(chunk_tokens, max_seq_length) / chunk_tokens` |
| headroom | `max_seq_length - chunk_tokens`; must stay positive to cover special tokens |

**Walk one example.** The broken configuration above:

```
  chunk_size     = 3200 characters
  chunk_tokens   ~ 3200 / 4      = 800 tokens
  max_seq_length                 = 512 tokens

  kept    = 512 / 800 = 0.64     -> 64% of every chunk is embedded
  dropped = 1 - 0.64  = 0.36     -> 36% is silently thrown away

  The vector therefore represents the first 512 tokens only. A query whose
  answer lives in the last 288 tokens can never match, and no error is raised.

  fixed: 1600 chars ~ 400 tokens; headroom = 512 - 400 = 112 tokens
         kept = 400 / 400 = 1.00 -> nothing dropped
```

**3. No overlap, information lost at boundaries**
Two consecutive chunks each contain half of a key piece of information. Neither retrieves it.
Fix: Use at minimum 10-15% overlap between consecutive chunks.

**4. Not including metadata in chunks**
A retrieved chunk saying "As mentioned in Section 2..." is useless without knowing which document, section, and page it came from.
Fix: Attach metadata to every chunk: document_id, section_title, page_number, document_date. This metadata serves both for source attribution and for metadata filtering.

**5. Same chunking strategy for all document types**
Code should chunk at function boundaries; legal documents at clause boundaries; chat logs at conversation turns. A single generic strategy applied uniformly degrades quality across all document types.
Fix: Route document types to appropriate chunkers. Build a document type classifier and maintain per-type chunking pipelines.

**6. Never measuring chunking quality**
Most teams choose a chunk size based on intuition and never validate it against retrieval recall metrics.
Fix: For each candidate chunk size, compute recall@10 on 100 labeled (query, expected_chunk) pairs. The chunk size with highest recall wins.

---

## 11. Technologies & Tools

| Tool | Chunking Type | Notes |
|------|--------------|-------|
| **LangChain RecursiveCharacterTextSplitter** | Sentence/paragraph | Best general-purpose; recursively tries boundaries |
| **LlamaIndex SentenceSplitter** | Sentence | Respects sentence boundaries; configurable chunk size |
| **LlamaIndex SemanticSplitterNodeParser** | Semantic | Embedding-based boundary detection; best quality |
| **LlamaIndex HierarchicalNodeParser** | Hierarchical | Creates parent-child chunk hierarchy |
| **Unstructured.io** | Structure-aware | Extracts document structure before chunking |
| **spaCy** | Sentence detection | Best sentence boundary detection for English |
| **NLTK sent_tokenize** | Sentence detection | Simpler alternative to spaCy; good for most cases |
| **tree-sitter** | Code AST chunking | Language-aware code chunking at function/class level |

---

## 12. Interview Questions with Answers

**Q: How would you choose the right chunk size for a RAG system?**
**Short:** Start at 300-500 tokens, then measure recall@10 on a labeled (query, expected_chunk) eval set at several sizes (100, 300, 500, 1000) and pick whichever wins on your corpus.
A: Chunk size depends on three factors: query granularity, document structure, and embedding model capacity. For precise factual queries ("What is X's phone number?"), 100-300 tokens captures the specific fact without diluting the embedding. For explanation queries ("How does X work?"), 300-600 tokens preserves a complete paragraph of reasoning. For synthesis queries ("What are the key themes?"), 600-1500 tokens provides enough context. Practically: start with 300-500 tokens as a baseline, create a labeled eval set of 100 (query, expected_chunk) pairs, and measure recall@10 at chunk sizes of 100, 300, 500, 1000 tokens. The size with highest recall wins. Document type also matters: code chunks at function level, legal at clause level, regardless of token count.

**Q: Why does semantic chunking outperform fixed-size chunking?**
**Short:** Splitting at drops in adjacent-sentence embedding similarity produces topic-coherent chunks whose embeddings match queries more precisely than arbitrary character-count cuts.
A: Fixed-size chunking cuts text at arbitrary character/token positions, frequently splitting mid-sentence or mid-argument. The resulting chunk's embedding represents a partial idea, which matches queries for that idea poorly. Semantic chunking detects topic shifts by measuring embedding similarity between adjacent sentences — when similarity drops below a threshold (topic changes), a chunk boundary is inserted. The resulting chunks each represent a coherent topic, producing embeddings that precisely capture that topic's meaning. Size the expected win carefully: Chroma's 2024 chunking evaluation found the whole spread between the best and worst chunking strategy was about 9 points of recall, and its semantic chunkers were only marginally ahead of well-configured recursive splitting. The cost is the need to embed sentences during indexing.

**Q: What is hierarchical chunking and what problem does it solve?**
**Short:** It embeds small child chunks for precise retrieval while storing larger parent sections that are returned as LLM context, resolving the precision-vs-completeness tradeoff.
A: Hierarchical chunking creates two levels: small child chunks (100-200 tokens, sentence-level) for retrieval, and larger parent chunks (500-1000 tokens, paragraph-level) for context. It solves the precision-context tradeoff: small chunks have high embedding precision (each focuses on one specific fact or idea), enabling precise retrieval. But presenting small chunks to the LLM truncates the surrounding context needed to understand and cite the fact. Hierarchical retrieval finds the precise child chunk, then returns the full parent for LLM context. This gives the best of both: precision of sentence-level retrieval and context of paragraph-level chunks.

**Q: How does chunk overlap work and why is it important?**
**Short:** Repeating the last N tokens of one chunk at the start of the next keeps boundary-straddling facts retrievable in at least one chunk, at the cost of 10-15% more index size.
A: Chunk overlap repeats the last N tokens of chunk k at the start of chunk k+1. Without overlap, information straddling a chunk boundary is split: neither chunk contains the complete thought, and a query about that thought retrieves neither. With overlap, the boundary region appears in both chunks, ensuring retrieval finds it. The tradeoff: overlap increases index size (more chunks) and retrieval noise (near-duplicate chunks may both be retrieved). Standard practice: overlap = 10-15% of chunk size. For 512-token chunks, 50-75 token overlap. For sentence-boundary chunking, overlap should be 1-2 full sentences rather than a raw token count.

**Q: How should you chunk code differently from prose?**
**Short:** Code chunks at function or class boundaries via an AST parser like tree-sitter, since sentence or paragraph splitting cuts mid-function and corrupts the resulting embedding.
A: Code has semantic units defined by syntax, not natural language: functions, methods, classes, and modules. These are the correct chunk boundaries. Prose chunking methods (sentence boundaries, paragraph breaks) applied to code produce chunks that cut mid-function — a chunk containing half a function definition has a completely different embedding than the complete function. Use AST-aware chunking: parse the code with tree-sitter or language-specific parsers (javalang for Java, ast module for Python) and extract each function/method as a complete chunk with its docstring, signature, and body. Classes should be split at method granularity with the class signature repeated in each method chunk for context.

**Q: What metadata should be attached to each chunk?**
**Short:** At minimum document_id, chunk_id, source_path, section_title, page_number, and document_date, since metadata filtering often beats embedding quality for precision-critical queries.
A: Minimum required metadata: document_id, chunk_id, source_path (URL or file path), section_title (for structured documents), page_number (for PDFs), and document_date. Useful additions: author, document_type, language, semantic_tags (for routing), chunk_index (position in document). Metadata serves three purposes: (1) source attribution in responses; (2) metadata filtering to scope retrieval ("only search Q4 2024 documents"); (3) parent chunk lookup for hierarchical retrieval. Metadata filtering is often more impactful than embedding quality for precision-critical applications — a filter for `document_date >= 2024-01-01` eliminates stale documents more reliably than embedding similarity.

**Q: How does chunk size affect embedding quality?**
**Short:** Chunks under 50 tokens are dominated by function words while chunks over 1000 tokens average multiple ideas into one vector, leaving 100-500 tokens as the precise range.
A: Embedding models compute a single fixed-dimension vector representing the "average meaning" of the input text. Very short chunks (under 50 tokens): the embedding captures too little meaning; a single sentence's embedding may be dominated by function words, missing the key concept. Very long chunks (over 1000 tokens): the embedding averages across too many ideas; it represents the chunk's overall topic loosely, not any specific concept precisely. The optimal range for most embedding models is 100-500 tokens: enough content for the embedding to capture a coherent concept, focused enough that the embedding is specific. This is why the 200-500 token sweet spot appears consistently across benchmarks.

**Q: What is the `breakpoint_percentile_threshold` in LlamaIndex's SemanticSplitterNodeParser?**
**Short:** It sets which adjacent-sentence similarity drops count as boundaries, so the default of 95 turns only the least-similar 5% of sentence transitions into chunk splits.
A: SemanticSplitterNodeParser embeds each sentence, computes cosine similarity between adjacent sentence pairs, and inserts chunk boundaries at the most semantically dissimilar transitions. The `breakpoint_percentile_threshold` (default 95) determines which transitions count as boundaries: only the top 5% of least-similar adjacent-sentence pairs become chunk boundaries. Setting this to 95 means approximately 5% of sentence transitions produce a chunk boundary — suitable for long documents with many distinct topics. Lower values (80-90) produce more, smaller chunks (more topic-sensitive splitting). Higher values (97-99) produce fewer, larger chunks. Tune based on your document length and desired average chunk size.

**Q: How do you validate that your chunking strategy is working well?**
**Short:** Build 100-200 labeled (query, expected_chunk) pairs, measure recall@10 per candidate chunking strategy, and inspect 20 retrieved chunks for mid-sentence truncation.
A: Build a labeled retrieval eval set: 100-200 (query, expected_source_document, expected_chunk_text) triples created by a domain expert. For each (query, expected_chunk) pair, check whether the expected chunk appears in the top-10 retrieved results — this is recall@10. Measure this for each candidate chunking strategy (fixed 300, fixed 500, semantic, hierarchical) and choose the one with highest recall. Also inspect qualitatively: retrieve the top-5 chunks for 20 representative queries and verify they contain the expected information and are coherent (not truncated mid-sentence). Poor qualitative inspection often reveals problems that aggregate metrics miss.

**Q: How should chunk size be adjusted for different embedding models?**
**Short:** A 512-token model like bge-small needs chunks under 400-450 tokens with headroom, while an 8192-token model like text-embedding-3-large can take 1000-2000-token chunks.
A: Embedding models have different context windows: BAAI/bge-small-en has a 512-token limit; text-embedding-3-large supports 8192 tokens; nomic-embed-text supports 8192 (model selection criteria: [Embedding Models](embedding_models.md)). For 512-token models: chunk size must not exceed 400-450 tokens (leave headroom for special tokens); 200-350 tokens is the practical sweet spot. For 8192-token models: you can index larger chunks (1000-2000 tokens), but larger chunks still produce less precise embeddings — the model can process them, but the embedding quality for retrieval is better at 500-800 tokens. The model's architecture (BERT-based vs. LLM-based embeddings like nomic) also affects optimal chunk size; LLM-based embeddings are better at long chunks.

**Q: What is a sliding window approach to chunking and when does it help?**
**Short:** Advancing a fixed window by less than its full width, such as stride 250 on a 500-token window, gives 50% overlap and roughly doubles chunk count for dense narrow-fact text.
A: A sliding window creates overlapping chunks by advancing a fixed-size window by less than its full size: window size 500 tokens, stride 250 tokens → 50% overlap. Every token appears in approximately 2 chunks. This is more aggressive than the standard 10-15% overlap approach. When it helps: highly dense documents where key information is concentrated in narrow segments (dense financial disclosures, legal definitions, technical specifications). When it hurts: documents with longer prose passages (creates too many near-duplicate chunks; retrieval returns redundant results; reranker sees same content multiple times). The tradeoff is 2-3× more chunks in the index (higher storage and retrieval cost) for better boundary coverage.

**Q: How do you handle nested document structures (sections within sections) when chunking?**
**Short:** Split at the highest-level headers first, then subdivide, storing parent_section_id and depth_level as metadata so a retrieved child chunk can expand to its parent section.
A: Use recursive or hierarchical chunking that respects document structure — split at the highest-level headers first (H1 → H2 → H3), then subdivide large sections at lower-level boundaries. Store parent-child relationships in metadata for every chunk: `parent_section_id`, `section_title`, and `depth_level`. At retrieval time, use these relationships for context expansion — when a child chunk is retrieved, return its parent section as the context block sent to the LLM. This approach preserves semantic meaning at every level of nesting, prevents a subsection from being embedded in isolation with no surrounding document context, and enables precise child-level retrieval combined with complete parent-level context delivery.

**Q: What is the empirical recall impact of semantic vs fixed-size chunking?**
**Short:** Chroma's 2024 evaluation measured only about 9 points of recall separating the best and worst chunker, with the gain largest on heterogeneous corpora and smallest on uniform ones.
A: Smaller than most people assume — Chroma's 2024 chunking evaluation found the spread between the best and worst chunking strategy was about 9 points of recall, with semantic chunkers only marginally ahead. In that study the LLM-driven and cluster-based semantic chunkers reached roughly 0.91-0.92 recall, close enough to a well-configured recursive splitter that the ranking is corpus-dependent rather than a law. The direction of the effect is real — chunks aligned to topic boundaries produce sharper, more distinctive embeddings — and it is largest on heterogeneous collections where sections shift meaning frequently, smallest on homogeneous ones (all structured data sheets, all consistent news articles) where fixed-size boundaries accidentally coincide with semantic ones. The cost is materially longer indexing time because each sentence must be embedded to detect topic shifts. Practical guidance: measure the gap on a sample of your specific corpus before committing to the higher indexing compute; there is no transferable percentage.

**Q: How does late chunking work and when should you use it?**
**Short:** Embedding the whole document first with a long-context encoder, then splitting the resulting token embeddings into windows, lets every chunk retain full-document context.
A: Late chunking embeds the entire document first using a long-context encoder, producing token-level embeddings for the full document, then splits the resulting embedding sequence into chunk-sized windows — each chunk embedding retains global document context because the attention mechanism saw the full document before the split. This differs from standard chunking where each chunk is embedded in isolation without awareness of the surrounding document. Use late chunking when: document coherence is critical (each chunk must be understood in the context of the whole document), your embedding model supports long sequences (jina-embeddings-v2 supports 8192 tokens), and chunks from isolated embedding produce coherence artifacts. The gain is real but highly dataset-dependent: Günther et al. (2024, arXiv 2409.04701) report late chunking never losing to naive chunking on BEIR with jina-embeddings-v2-small at 256-token chunks, but the size of the win ranges from nothing (Quora, 87.19 nDCG@10 either way) to +6.5 points (NFCorpus, 23.46 to 29.98).

**Q: What overlap strategy works best for legal and regulatory documents?**
**Short:** Legal and regulatory chunks need 15-25% overlap versus the standard 10%, plus the governing definition block attached as structured metadata since terms are cited paragraphs away.
A: Legal and regulatory documents need 15-25% overlap (vs. 10% standard) because key terms, definitions, and cross-references frequently span paragraph boundaries. A definition in paragraph 3 governs the meaning of a term used in paragraph 7 — without overlap, the chunk containing paragraph 7 has no access to that definition. Additionally, include the section header and the governing definition block as metadata attached to every chunk within that section — not just in the overlap text, but as structured metadata fields. This metadata-enrichment approach means that a retrieved chunk about a specific obligation also carries the formal definition of the regulated entity, enabling the LLM to give a complete and accurate answer. For cross-referenced sections (e.g., "as defined in Section 2.1"), store the cross-reference target's text as a metadata field on the referencing chunk.

**Q: How do you evaluate chunking strategy quality independently from the rest of the RAG pipeline?**
**Short:** Hold the embedding model and retriever fixed, vary only the chunking strategy, and measure recall@5/@10 against a labeled (question, gold_passage) set of 100-200 pairs.
A: Measure chunk-level retrieval recall in isolation by holding the embedding model and retriever constant while varying only the chunking strategy. Build a labeled eval set of (question, gold_passage_text) pairs created by domain experts — 100-200 pairs is sufficient for statistical significance. For each chunking strategy, index the corpus with that strategy, then for each question check whether the gold passage text (or a chunk substantially overlapping it) appears in the top-K retrieved results. Compute recall@5 and recall@10 per strategy. Additionally, measure chunk self-containment qualitatively: for 20 representative retrieved chunks, answer the question "can a human answer the query from this chunk alone without additional context?" Poor self-containment (the chunk references information clearly present in an adjacent chunk) indicates that chunk size is too small or overlap is insufficient.

**Q: Why does a plain recursive splitter mangle Markdown and HTML documents?**
**Short:** Its separator list treats `##` headings and pipe tables as ordinary text, so it can split a table's header row away from its data rows or ignore heading hierarchy entirely.
A: It cannot see structure: RecursiveCharacterTextSplitter treats Markdown headings and HTML tags as ordinary text and splits on blank lines and newlines. Its separator list is `["\n\n", "\n", " ", ""]`, so a `##` heading carries no more weight than a comma, and a pipe table — a block of newline-separated rows — is a prime split candidate, producing chunks of data rows detached from the header row that names their columns. The fix is a two-pass split: `MarkdownHeaderTextSplitter(headers_to_split_on=[("#", "h1"), ("##", "h2")])` (or `HTMLHeaderTextSplitter` for HTML) cuts on the heading hierarchy and writes each heading into the chunk's metadata, then `RecursiveCharacterTextSplitter.split_documents()` enforces the size limit within each section while carrying that metadata through. Two bonuses fall out: the heading path becomes the `section_title` metadata you need for filtering and citation anyway, and prepending it to the chunk text before embedding anchors context-free paragraphs to their topic. For HTML with structured elements, `HTMLSemanticPreservingSplitter` with `elements_to_preserve=["table", "ul", "ol"]` keeps tables and lists intact even when that pushes a chunk past the size limit.

---

## 13. Best Practices

1. **Always test empirically** — measure recall@10 at multiple chunk sizes on 100+ labeled (query, expected_chunk) pairs on your specific corpus; don't trust general guidelines.
2. **Use sentence-boundary chunking as the baseline** — RecursiveCharacterTextSplitter is the right starting point for most document types; never use pure character-count chunking in production.
3. **Add metadata to every chunk** — document_id, page, section, date; metadata filtering is often more impactful than embedding quality for precision-critical queries.
4. **Apply 10-15% overlap** — protects against information loss at boundaries without excessive index bloat.
5. **Route document types** — code to AST-aware, legal to clause-based, research to semantic; a single generic strategy underperforms across diverse document types.
6. **Validate chunk coherence qualitatively** — inspect 20-30 retrieved chunks; truncated, mid-sentence chunks signal incorrect splitting.
7. **Keep chunk size below the embedding model's token limit** — with margin; silently truncated chunks produce misleading embeddings.

---

## 14. Case Study

### Design a Chunking Pipeline for a Legal Compliance Knowledge Base

**Problem Statement**

A global financial institution has 50,000 regulatory documents — Basel III accords, MiFID II directives, GDPR guidance, and national banking regulations — totaling approximately 200 million tokens. Documents range from 2-page guidance notes to 400-page regulatory frameworks. Users submit compliance questions like "What are the reporting obligations for intraday liquidity under Basel III LCR?" A generic sentence-boundary chunker with 500-token chunks produced recall@5 of 54% — unacceptable for a compliance system where missing a relevant obligation is a legal risk.

**Architecture Overview**

```
Ingestion Pipeline:
  Document                        Chunking
  Classification                  Strategy
      |                               |
      +-- Regulation (>50 pages) --> Hierarchical chunking
      |                               Parent: full section (800-1200 tokens)
      |                               Child: paragraph (200-350 tokens)
      |                               Overlap: 20% (legal cross-refs)
      |
      +-- Guidance note (<10 pg) --> Sentence-boundary chunking
      |                               Size: 350-500 tokens, 15% overlap
      |
      +-- Amended appendix --------> Section-header-anchored chunking
                                      Split on "Section X.", "Annex Y."
                                      Include regulation ID in every chunk

Metadata Enrichment (per chunk):
  regulation_id:    "BASEL-III-LCR-2019"
  effective_date:   "2019-01-01"
  superseded_by:    null | "BASEL-III-LCR-2023"
  section_title:    "Intraday Liquidity Monitoring"
  jurisdiction:     ["EU", "UK", "US"]
  definition_block: (for chunks under a defined term)
  parent_chunk_id:  (for hierarchical retrieval)
```

**Key Design Decisions**

1. Hierarchical chunking for long regulations: child chunks (200-350 tokens) are embedded for precise retrieval; parent sections (800-1200 tokens) are stored in a document store and returned as context to the LLM. This captures "What does subsection 3.4.2 require?" precisely while delivering the full section context for LLM generation.

2. Definition-aware overlap: every chunk includes the governing definition block of any regulated term it references as a structured metadata field, not just in the overlap text. When a chunk references "High-Quality Liquid Assets (HQLA)," the HQLA definition from Section 2 is stored as `definition_context` metadata. The LLM prompt template injects these definitions automatically.

3. Effective-date metadata filtering: each chunk carries `effective_date` and `superseded_by` fields. At query time, a pre-filter restricts retrieval to documents effective as of the query date, eliminating superseded regulations without embedding similarity computation.

4. Regulation ID injection: the regulation identifier (e.g., "Basel III Article 412") is prepended to the text of every child chunk before embedding: "Basel III Article 412 LCR: Banks must maintain..." This anchors the chunk's embedding to the regulation namespace, improving retrieval precision for queries that mention specific article numbers.

**Implementation**

```python
from dataclasses import dataclass
from enum import Enum
from langchain_text_splitters import RecursiveCharacterTextSplitter
import re

class DocumentType(Enum):
    LONG_REGULATION = "long_regulation"     # >50 pages
    SHORT_GUIDANCE = "short_guidance"       # <10 pages
    AMENDED_APPENDIX = "amended_appendix"

@dataclass
class LegalChunk:
    text: str
    regulation_id: str
    effective_date: str
    superseded_by: str | None
    section_title: str
    jurisdiction: list[str]
    definition_context: dict[str, str]     # term → definition text
    parent_chunk_id: str | None
    chunk_id: str

def classify_document(doc_metadata: dict) -> DocumentType:
    if doc_metadata["page_count"] > 50:
        return DocumentType.LONG_REGULATION
    elif doc_metadata["page_count"] < 10:
        return DocumentType.SHORT_GUIDANCE
    else:
        return DocumentType.AMENDED_APPENDIX

def extract_section_definitions(section_text: str) -> dict[str, str]:
    """Extract 'Term means ...' or 'X is defined as ...' patterns."""
    definitions = {}
    pattern = r'"([A-Z][^"]+)"\s+means\s+([^.]+\.)'
    for match in re.finditer(pattern, section_text):
        term, definition = match.group(1), match.group(2)
        definitions[term] = definition
    return definitions

def chunk_long_regulation(doc_text: str, metadata: dict) -> list[LegalChunk]:
    # Split into sections on "Article X", "Section X.", "Part Y"
    section_pattern = r'(?=(?:Article|Section|Part)\s+\d+[\.\:])'
    sections = re.split(section_pattern, doc_text)

    chunks = []
    global_definitions = extract_section_definitions(doc_text[:5000])  # preamble

    for section_idx, section_text in enumerate(sections):
        section_title = extract_section_title(section_text)
        section_definitions = {**global_definitions,
                                **extract_section_definitions(section_text)}

        # Parent chunk: full section
        parent_id = f"{metadata['regulation_id']}_section_{section_idx}"

        # Child chunks: paragraphs within section, 200-350 tokens, 20% overlap
        child_splitter = RecursiveCharacterTextSplitter(
            chunk_size=300, chunk_overlap=60,
            separators=["\n\n", "\n", ". ", " "]
        )
        child_texts = child_splitter.split_text(section_text)

        for child_idx, child_text in enumerate(child_texts):
            # Inject regulation ID into text before embedding
            enriched_text = (
                f"{metadata['regulation_id']} {section_title}: {child_text}"
            )
            chunks.append(LegalChunk(
                text=enriched_text,
                regulation_id=metadata["regulation_id"],
                effective_date=metadata["effective_date"],
                superseded_by=metadata.get("superseded_by"),
                section_title=section_title,
                jurisdiction=metadata["jurisdiction"],
                definition_context=section_definitions,
                parent_chunk_id=parent_id,
                chunk_id=f"{parent_id}_child_{child_idx}"
            ))
    return chunks
```

**Results**

| Metric | Before (generic 500-token chunks) | After (hierarchical + metadata) |
|--------|----------------------------------|--------------------------------|
| Recall@5 | 54% | 81% |
| Recall@10 | 67% | 91% |
| Chunk self-containment (human eval) | 43% | 78% |
| Stale regulation retrievals | 18% of queries | 0% (date filter) |
| Average indexing time | 2.1 hours | 4.8 hours |

The 4.8-hour indexing time is acceptable for a corpus updated weekly. The 81% recall@5 (up from 54%) translated directly to a 23% reduction in LLM hallucination rate on compliance questions in A/B testing.

**Tradeoffs and Alternatives**

- Hierarchical chunking adds complexity: two storage layers (vector DB for children, document store for parents), parent-lookup logic at query time, and parent ID consistency management during document updates.
- Alternative for simpler deployments: sentence-boundary chunking with 400 tokens + 25% overlap and regulation ID metadata injection achieves recall@5 of ~71% — a reasonable intermediate if the hierarchical infrastructure cost is prohibitive.
- The definition-context metadata adds ~300 bytes per chunk to the metadata payload; this increases vector DB storage costs by ~8% but the retrieval quality improvement justifies it for compliance use cases.

**Interview Discussion Points**

- Why not just use 1000-token fixed chunks? Large fixed chunks would embed multiple regulatory obligations together, diluting the embedding and reducing retrieval precision for specific obligation queries.
- How do you handle document updates (new regulation version)? Set `superseded_by` on old chunks and create a new regulation version in the index with a new `regulation_id`. The date pre-filter handles version routing automatically — old chunks become invisible to current-date queries without deletion.
- How do you scale this to 500,000 documents? The chunking pipeline runs in parallel workers (one per document type); a Kafka queue feeds documents to chunkers; each chunker worker outputs to a shared embedding queue. Indexing throughput scales horizontally with worker count.
