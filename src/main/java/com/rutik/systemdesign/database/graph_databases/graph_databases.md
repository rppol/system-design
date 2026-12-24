# Graph Databases

> **Version anchor (December 2026).** Neo4j **2026.10** (20 October 2026, patch 2026.10.2 on
> 6 November 2026; calendar versioning since 2025.01; 5.26 is the last of the old LTS line, a
> new LTS lands every 18–24 months with a three-year support window, and Neo4j's notices call
> the coming one "2026.LTS"). Neo4j's default query language is **Cypher 25** —
> `db.query.default_language=CYPHER_25` is set in the shipped `neo4j.conf` from 2026.02
> onward, so a new database gets it unless you say otherwise. The query language *standard*
> is **GQL (ISO/IEC 39075:2024)**, published April 2024. **SQL/PGQ** (ISO SQL:2023 Part 16),
> property-graph pattern matching over ordinary relational tables, ships in Oracle AI
> Database 26ai. PostgreSQL committed it for 19 and reverted it from both `REL_19_STABLE`
> (commit `2b9e1af`) and master (commit `b1f106c`) on 7 September 2026, so no PostgreSQL
> release carries it and 20 is the earliest that could. Behaviour that depends on a version is
> tagged inline like `[Cypher 25]`.

## 1. Concept Overview

Graph databases model data as nodes (entities), relationships (connections), and properties (key-value pairs on nodes and relationships). They excel at traversing highly connected data where relationships are first-class citizens rather than foreign-key JOIN operations. Neo4j is the dominant native graph database; Amazon Neptune, TigerGraph, and JanusGraph are notable alternatives.

---

## 2. Intuition

Relational databases store relationships as foreign keys — finding connected data requires JOIN operations that scan index trees. Graph databases use index-free adjacency: each node stores a pointer to its first relationship, and each relationship stores a pointer to the next one of that node. Traversing from node to node follows these pointers at O(1) per hop, so a multi-hop traversal needs none of the index searches of a recursive JOIN.

- **Key insight**: Graph databases win when the query is relationship-traversal-heavy (fraud ring detection, recommendation paths, access control graphs). They lose for high write throughput, simple queries, and OLAP aggregations.

---

## 3. Core Principles

### Property Graph Model

Nodes carry labels (type tags) and properties; relationships are directed, typed, and can carry their own properties. RDF triple stores instead reduce everything to bare subject-predicate-object atoms, so properties have to be reified as extra triples.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph LPG["Property Graph (LPG)"]
        A1("Alice<br/>age: 30") -->|"FOLLOWS<br/>since: 2023-01-15"| B1("Bob<br/>age: 25")
        B1 -->|"WORKS_AT<br/>role: Engineer"| C1("Acme Corp")
    end

    subgraph RDF["RDF Triple Store"]
        A2("alice") -->|follows| B2("bob")
        B2 -->|works_at| C2("acme")
    end

    class A1,B1,A2,B2 io
    class C1,C2 base
```

Both models describe the same Alice-Bob-Acme chain; the property graph attaches `since` and `role` directly to typed edges, while RDF triples stay bare atoms — properties require additional reified triples, and RDF is the model of choice for semantic web, knowledge graphs, and linked data.

### Index-Free Adjacency

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph SQL["Relational: finding friends of friends"]
        S1("users<br/>id = 1") -->|"JOIN<br/>O(log n)"| S2("friendships f1")
        S2 -->|"JOIN<br/>O(log n)"| S3("friendships f2")
        S3 -->|"JOIN<br/>O(log n)"| S4("users<br/>fof")
    end

    subgraph CYPHER["Neo4j: index-free adjacency"]
        N1("alice node") -->|"pointer<br/>O(1)"| N2("FRIENDS rel")
        N2 -->|"pointer<br/>O(1)"| N3("friend node")
        N3 -->|"pointer<br/>O(1)"| N4("FRIENDS rel")
        N4 -->|"pointer<br/>O(1)"| N5("fof node")
    end

    class S1,S4 io
    class S2,S3 base
    class N1,N5 io
    class N2,N3,N4 train
```

**Concrete numbers**: Neo4j relationship traversal is ~O(1) per hop (following a stored pointer); a PostgreSQL recursive CTE pays an O(log n) index search for each node that it opens. Both engines walk the same paths. The number of paths grows with the degree and the depth, not with the size of the table.

**In plain terms.** The contrast is between two different variables. A join costs `O(log n)` where
`n` is **how big the table is**; a pointer hop costs `O(1)` and the traversal costs
`O(d1 x d2 x ... x dk)` where each `d` is **how many neighbours that node actually has**. Graph
traversal is priced by the neighbourhood; joins are priced by the whole dataset. That is the entire
argument for index-free adjacency, and the reason a graph DB's advantage grows with depth.

| Symbol | What it is |
|--------|------------|
| `n` | Total rows/nodes in the store. Drives B+tree height, so it drives join cost |
| `d` | Degree — the number of relationships attached to one node |
| `k` | Hop count (traversal depth) |
| `log2(n)` | Comparisons in one B+tree descent — the per-hop cost of the relational plan |
| `b` | Average branching factor. Frontier size at depth `k` is roughly `b^k` |

**Walk one example.** Friends-of-friends-of-friends (3 hops) on a 10M-node social graph, average
degree 50:

```
  relational (index on the user column of the friendships table)
    one index descent    log2(500,000,000 rows) = 28.90 comparisons  (10M users x 50)
    opened nodes         1 + 50 + 2,500 = 2,551, one descent for each
    search work          2,551 x 28.90 = 73,724 comparisons
    then it reads        50 + 2,500 + 125,000 = 127,550 index entries, neighbours in order
    with the user row of each friend fetched by its own search in the index of the
    10M users, log2(10,000,000) = 23.25:
                         127,550 x 23.25 = 2,965,538 comparisons more

  Neo4j (pointer dereference per hop)
    per hop              O(1) -- read the next relationship record, no search
    total work           50 + 2,500 + 125,000 = 127,550 pointer hops, no comparisons

  now grow the graph 100x, to 1,000,000,000 nodes, same degree 50:
    relational           log2(5e10) = 35.54 -> 2,551 x 35.54 = 90,663 comparisons
                         (127,550 x 29.90 = 3,813,745 more with the user rows)
    Neo4j                127,550 hops -- UNCHANGED
```

That last pair is the point. Multiply the graph by 100 and the traversal cost does not move at all,
because no step of it ever consulted the graph's size. The searches of the relational plan get 23% more
expensive just from the taller B+tree.

**But notice what did not shrink.** `b^k` is the same 125,000 in both engines. Index-free adjacency
removes the searches, the `log n` part; it does **not** remove the exponential frontier growth. That is why
Section 10's supernode problem and the `[:KNOWS*1..6]` depth caps in Best Practices exist — an
unbounded traversal on a well-connected graph is expensive in *any* engine.

### Neo4j Record Files (aligned format)

Neo4j ships two live store formats. **Block** is the default for new Enterprise databases
since 5.22; **aligned** is the Community Edition default and the Enterprise default before
5.22. The fixed-width record layout below is the aligned format, and it is the clearest way
to see why adjacency is `O(1)` per hop.

```
Neo4j aligned format (physical layout):
  neostore.nodestore.db:    Fixed 15-byte records per node
  neostore.relationshipstore.db:  Fixed 34-byte records per relationship
  neostore.propertystore.db:  Fixed 41-byte records, long strings and arrays in extra stores

Node record (15 bytes):
  1 byte: in-use flag
  4 bytes: first relationship ID (a dense node, by default 50 or more
           relationships, points to its first relationship group instead)
  4 bytes: first property ID
  5 bytes: labels
  1 byte: extra (dense flag)

Relationship record (34 bytes):
  1 byte: in-use flag
  4 bytes: first node ID (source)
  4 bytes: second node ID (target)
  4 bytes: relationship type ID (plus the high bits of other IDs)
  4 bytes: previous relationship of first node (doubly-linked list)
  4 bytes: next relationship of first node
  4 bytes: previous relationship of second node
  4 bytes: next relationship of second node
  4 bytes: next property ID
  1 byte: flags (first in chain)

Why fixed-size records matter:
  Random access by record ID: record offset = ID × record_size
  Aligned: a record never crosses an 8,192-byte page, so 240 relationship records
  or 546 node records fit in one page:
    page = ID / 240, place in the page = (ID mod 240) × 34   (nodes: 546 and 15)
  Traversal: follow relationship → compute the place of the node from its ID
  This is the "index-free adjacency" — no B+tree lookup needed
```

**What this actually says.** `record offset = ID x record_size` says: "the record ID *is* the
address." Because every record is the same width, the store never needs a lookup table mapping ID to
file position — it multiplies. This is the mechanical reason index-free adjacency is `O(1)` rather
than merely "fast": there is no data structure to search, just arithmetic and a page read.

<!-- clip record-number-is-the-address -->

| Symbol | What it is |
|--------|------------|
| `ID` | The node or relationship ID — an ordinal, not an opaque key |
| `record_size` | Fixed width: 15 bytes per node record, 34 bytes per relationship record |
| offset | Position of that record in its page of the store file. Computed, never searched |
| Chain pointers | The 4 relationship-ID fields that make a node's edges a doubly-linked list |

**Walk one example.** Verify both record widths, then locate one by ID:

```
  node record        1 + 4 + 4 + 5 + 1                       = 15 bytes   (checks out)
                     flag, first-rel, first-prop, labels, extra

  relationship rec   1 + 4 + 4 + 4 + 4 + 4 + 4 + 4 + 4 + 1   = 34 bytes   (checks out)
                     flag, src, tgt, type, 4 chain pointers, next-prop, flags

  find node 1,000,000
    place            page 1,000,000 / 546 = 1,831, record 274 in it, byte 274 x 15 = 4,110
    cost             some arithmetic + one page read.  No B+tree, no index, no scan.

  find relationship 1,000,000
    place            page 1,000,000 / 240 = 4,166, record 160 in it, byte 160 x 34 = 5,440

  storing 1,000,000,000 relationships
    file size        1e9 / 240 pages x 8,192 bytes  =  about 34.1 GB, predictable
```

**What the fixed width costs you.** Properties cannot live in these records — a 15-byte node has no
room for a name or an age, which is why they are pushed into the separate
`propertystore.db` behind a pointer, and long values from there into the string and array stores. So a traversal that only follows structure is pure pointer
arithmetic, but a traversal that *filters on properties* pays an extra random read per node touched.
This is precisely why Section 10's advice is to pre-filter before hitting a high-degree node, and why
the `WHERE` clause placement in a Cypher query changes its cost so dramatically.

**Block format removes that extra read.** Each node gets a fixed 128-byte block in
`block.x1.db`: one 64-byte record for the node's labels and properties, one 64-byte record for
its relationships. That typically holds about 10 labels, 6-7 properties or 5 relationships, so
a property filter on a small node reads the same page the traversal already loaded. Larger
nodes spill into overflow stores (`block.node.xd.db`, `block.relationship.xd.db`), values over
about 31 bytes go to `block.big_values.db`, and high-degree nodes keep their relationships in
`block.relationship.dense.db`, a tree sorted by type and direction. Block also lifts the
aligned limits: 2^48 nodes against 2^35, and no cap on relationships or properties. The
standard and `high_limit` formats are deprecated since 5.23; the next LTS ("2026.LTS" in Neo4j's
notices, not yet released as of 2026.10) is the last release that includes them, and a
`high_limit` database fails to start on any later release, so migrate those stores with
`neo4j-admin database migrate --to-format=block`.

---

## 4. Types / Architectures / Strategies

### Cypher Query Language

```cypher
// Create nodes and relationships:
CREATE (alice:User {name: "Alice", age: 30})
CREATE (bob:User {name: "Bob", age: 25})
CREATE (alice)-[:FOLLOWS {since: date("2024-01-15")}]->(bob)

// Find: users Alice follows who work at tech companies:
MATCH (alice:User {name: "Alice"})-[:FOLLOWS]->(u:User)-[:WORKS_AT]->(c:Company)
WHERE c.industry = "Technology"
RETURN u.name, c.name

// Shortest path (BFS):
MATCH path = shortestPath((alice:User {name: "Alice"})-[:KNOWS*]-(target:User {name: "Charlie"}))
RETURN path, length(path) AS degrees

// Variable-length traversal (1 to 5 hops):
MATCH (alice:User {name: "Alice"})-[:FOLLOWS*1..5]->(u:User)
RETURN u.name, count(*) AS reach

// Pattern for fraud detection (ring transaction):
MATCH (a:Account)-[:SENT_TO]->(b:Account)-[:SENT_TO]->(c:Account)-[:SENT_TO]->(a)
WHERE a <> c
RETURN a.id, b.id, c.id

// MERGE (upsert — create if not exists, match if exists):
MERGE (u:User {email: "alice@example.com"})
ON CREATE SET u.created_at = datetime(), u.name = "Alice"
ON MATCH SET u.last_seen = datetime()
```

### GQL — the ISO standard (ISO/IEC 39075:2024)

Cypher was a vendor language for a decade. **GQL is now the ISO standard graph query
language** — published as **ISO/IEC 39075:2024** in April 2024, and the first entirely new
ISO database query language since SQL in 1987. That single fact reframes the whole
"which query language" question: the answer is no longer "Cypher, Gremlin, or SPARQL and
hope", it is "how close is this engine to GQL".

Where each engine stands:

| Engine | Language surface | GQL position |
|---|---|---|
| Neo4j | Cypher 25 (default from 2026.02) | Supports the majority of mandatory GQL features and a substantial share of the optional ones; Neo4j documents the remaining gaps as a conformance appendix and is closing them |
| openCypher | Cypher dialect, multi-vendor | Its stated mission is now to help implementors converge on GQL rather than to be a rival standard |
| Amazon Neptune, TigerGraph, Oracle | openCypher / GSQL / PGQL | Conformance work under way; treat GQL support as directional, not guaranteed |
| Oracle AI Database 26ai | **SQL/PGQ**, a *different* standard (ISO SQL:2023 Part 16) | Not GQL. Property graphs are declared as views over existing tables and matched read-only with `GRAPH_TABLE`. PostgreSQL committed SQL/PGQ for 19 and reverted it before release (commit `2b9e1af`, 7 September 2026) |

The two standards are complementary, not competing, and the distinction is the one that
gets asked in interviews. **GQL is a standalone language for a native graph database.**
**SQL/PGQ is a clause inside SQL** that lets a relational database answer graph-shaped
questions over tables it already stores — no new engine, no ETL, no second copy of the data:

```sql
-- SQL/PGQ (Oracle AI Database 26ai): declare a property graph over ordinary tables
CREATE PROPERTY GRAPH social_graph
  VERTEX TABLES (
    users        KEY (id) LABEL person PROPERTIES (id, name),
    companies    KEY (id) LABEL company PROPERTIES (id, name, industry)
  )
  EDGE TABLES (
    follows  SOURCE KEY (follower_id) REFERENCES users (id)
             DESTINATION KEY (followee_id) REFERENCES users (id)
             LABEL follows,
    employment SOURCE KEY (user_id)    REFERENCES users (id)
             DESTINATION KEY (company_id) REFERENCES companies (id)
             LABEL works_at
  );

-- Then match graph patterns from ordinary SQL
SELECT * FROM GRAPH_TABLE (social_graph
  MATCH (a IS person WHERE a.name = 'Alice')
        -[IS follows]-> (u IS person) -[IS works_at]-> (c IS company)
  WHERE c.industry = 'Technology'
  COLUMNS (u.name AS follower, c.name AS company)
);
```

**The practical rule.** If the graph is a *view* onto data that already lives in your
relational database and the traversals are shallow and fixed-depth, SQL/PGQ removes the
entire argument for a second database. If you need variable-length traversal, shortest
path, or the graph-algorithm library, you still need a native graph engine — and there you
should be writing GQL-conformant Cypher, because that is the dialect the standard is
pulling every vendor toward.

### Graph Algorithms (GDS — Graph Data Science Library)

```cypher
// PageRank (node importance/centrality):
CALL gds.pageRank.stream('social-graph', {
  maxIterations: 20,
  dampingFactor: 0.85
}) YIELD nodeId, score
RETURN gds.util.asNode(nodeId).name, score
ORDER BY score DESC LIMIT 10

// Community detection (Louvain):
CALL gds.louvain.stream('social-graph') YIELD nodeId, communityId
RETURN communityId, count(*) AS members ORDER BY members DESC

// Shortest path (Dijkstra weighted):
CALL gds.shortestPath.dijkstra.stream('road-network', {
  sourceNode: sourceId,
  targetNode: targetId,
  relationshipWeightProperty: 'distance'
}) YIELD totalCost, nodeIds
```

---

## 5. Architecture Diagrams

**Fraud detection schema and ring pattern** — an `Account` links to other accounts via `SENT_TO`, and to its owning `Person`, whose `Address` and `Device` round out the identity graph. A ring of three `SENT_TO` edges closing back on the origin account is the classic fraud signature.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph SCHEMA["Fraud Detection Schema"]
        ACC1("Account") -->|SENT_TO| ACC2("Account")
        ACC1 -->|OWNED_BY| PER("Person")
        PER -->|LIVES_AT| ADDR("Address")
        PER -->|USES_DEVICE| DEV("Device")
    end

    subgraph RING["Ring Fraud Pattern (3-hop cycle)"]
        RA("Account A") -->|SENT_TO| RB("Account B")
        RB -->|SENT_TO| RC("Account C")
        RC -.->|SENT_TO| RA
    end

    class ACC1,ACC2 base
    class PER io
    class ADDR,DEV frozen
    class RA,RB,RC lossN
```

```cypher
MATCH (a:Account)-[:SENT_TO]->(b:Account)-[:SENT_TO]->(c:Account)-[:SENT_TO]->(a)
WHERE a.id <> c.id AND a.id <> b.id
RETURN a.id, b.id, c.id, "ring_fraud" AS pattern
```

**Social recommendation graph** — movies a friend watched that "me" has not yet watched are surfaced by traversing `FRIENDS_WITH` then `WATCHED`, filtering out any movie already reachable directly from `me`.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    ME("User: me") -->|FRIENDS_WITH| FRIEND("User: friend")
    FRIEND -->|WATCHED| MOVIE("Movie")
    ME -.->|"not yet<br/>WATCHED"| MOVIE

    class ME,FRIEND io
    class MOVIE base
```

```cypher
MATCH (me:User {id: 42})-[:FRIENDS_WITH]-(friend:User)-[:WATCHED]->(movie:Movie)
WHERE NOT (me)-[:WATCHED]->(movie)
RETURN movie.title, count(friend) AS friends_who_watched, avg(friend.rating) AS avg_rating
ORDER BY friends_who_watched DESC
LIMIT 10
```

---

## 6. How It Works — Detailed Mechanics

### TinkerPop / Gremlin (Vendor-Neutral Traversal)

```groovy
// Gremlin traversal (JanusGraph, Amazon Neptune, any TinkerPop-enabled graph):
// Find products purchased by customers who also bought product 42:
g.V().has('Product', 'id', 42).as('p')  // Start at product 42, label it
  .in('PURCHASED')                      // Traverse to customers who bought it
  .out('PURCHASED')                     // Traverse to what they also bought
  .where(neq('p'))                      // Exclude product 42 itself
  .groupCount()                         // Count by product
  .order(local).by(values, desc)        // Sort by frequency
  .limit(local, 10)                     // Top 10
```

### Full-Text Search in Cypher: the SEARCH Clause `[2026.09]`

A full-text index is a Lucene index over analyzed terms in `STRING` properties, and each hit
carries a relevance score. Before 2026.09 the only way to query one was a procedure call
(`db.index.fulltext.queryNodes()` / `queryRelationships()`). Neo4j 2026.09 adds the
Cypher 25 `SEARCH` clause, which binds a `MATCH` variable to the index hits, and 2026.10
deprecates the two procedures:

```cypher
CREATE FULLTEXT INDEX namesAndTeams FOR (n:Employee|Manager) ON EACH [n.name, n.team];

CYPHER 25
MATCH (node)
SEARCH node IN (FULLTEXT INDEX namesAndTeams FOR "nils" LIMIT 5) SCORE AS score
RETURN node.name, score
```

`SEARCH` works on simple node and relationship patterns only. The score is relative to one
index, so when you merge full-text hits with vector hits, rank each list on its own instead
of comparing raw scores.

### Vector Indexes and GraphRAG

**The vector index.** Neo4j stores an embedding as a node or relationship property and indexes it
with an HNSW graph inside Lucene. Vector indexes reached GA in 5.13.

```cypher
CREATE VECTOR INDEX chunkEmbedding IF NOT EXISTS
FOR (c:Chunk) ON c.embedding
WITH [c.docType, c.publishedAt]                  // filter properties stored in the index
OPTIONS { indexConfig: {
  `vector.dimensions`: 1024,
  `vector.similarity_function`: 'cosine',
  `vector.quantization.type`: 'binary',          // 'none' | 'scalar' | 'binary'
  `vector.hnsw.m`: 16,
  `vector.hnsw.ef_construction`: 100
}};

CYPHER 25
MATCH (c:Chunk)
SEARCH c IN (VECTOR INDEX chunkEmbedding FOR $queryVector
             WHERE c.docType = 'policy' AND c.publishedAt > date('2025-01-01')
             LIMIT 10) SCORE AS sim
RETURN c.text, sim
```

| Setting | Value | Effect |
|---------|-------|--------|
| `vector.dimensions` | 1 to 4096 | Must match the embedding model; set it so a wrong-length vector is rejected on write |
| `vector.similarity_function` | `cosine` (default) or `euclidean` | Use what the embedding model was trained for |
| `vector.quantization.type` | `binary` (default from 2026.08), `scalar`, `none` | Binary keeps 1 bit per dimension (a 1024-dim float32 vector drops from 4 KB to 128 bytes in the index); scalar keeps 1 byte |
| `vector.default_search_expansion_factor` | 1.0 none, 1.5 scalar, 3.0 binary | Fetches that multiple of `LIMIT` candidates from the quantized index, then re-scores them with the full vectors to recover recall |
| `vector.hnsw.m`, `ef_construction` | 16, 100 | Graph degree and build effort: higher raises recall, memory and build time |

Filtering happens inside the index (`SEARCH ... WHERE`, Cypher 25, from 2026.01) only on the
properties listed in `WITH`, joined only with `AND` (plus `IN` from 2026.06), with no `<>`,
`NOT` or `OR`. A filter outside `SEARCH` runs after the top `LIMIT` hits come back, so a
selective filter can return fewer rows than asked for. A vector index stores one vector property per node or relationship.

**GraphRAG.** Plain vector RAG retrieves the `k` chunks nearest the question and fails on
questions whose answer is spread across many chunks ("what are the main themes across these
5,000 incident reports?") or needs a chain of facts ("which suppliers of our top customer were
named in sanctions filings?"). GraphRAG (Microsoft Research, Edge et al., 2024) adds a graph:

```
  indexing (offline, LLM-heavy)
    chunks --LLM extract--> entities + relationships --> knowledge graph
    knowledge graph --Leiden community detection--> communities at several levels
    each community --LLM--> summary text

  query
    local search : question --vector index--> entry entities --Cypher k-hop--> neighbours,
                   their chunks and relationships --> LLM answer
    global search: question --> map over community summaries --> reduce --> LLM answer
```

In Neo4j both halves live in one store: the vector index finds the entry nodes, and a
traversal such as `MATCH (e)-[:SUPPLIES|NAMED_IN*1..2]-(x)` pulls the connected facts that no
embedding similarity would surface. The cost is indexing: every chunk passes through an LLM
for extraction, and every community through another for its summary, so indexing a corpus costs
many times more than embedding it. Microsoft's LazyGraphRAG (November 2024) defers the
summaries to query time and reports indexing cost equal to vector RAG and about 0.1% of full
GraphRAG. Use GraphRAG when questions are multi-hop or corpus-wide and the corpus changes
slowly; keep plain vector search for single-fact lookups.

### Access Control Graph

```cypher
// RBAC/ABAC via graph:
(:User {id, name})
  -[:MEMBER_OF]→ (:Group {name})
  -[:HAS_ROLE]→ (:Role {name})
  -[:GRANTS]→ (:Permission {action, resource})

// "Can Alice delete documents in project X?":
MATCH (alice:User {name: "Alice"})-[:MEMBER_OF*1..3]->(:Group)-[:HAS_ROLE]->(:Role)-[:GRANTS]->(p:Permission)
WHERE p.action = "delete" AND p.resource = "document"
  AND (p)-[:SCOPED_TO]->(:Project {id: "X"})
RETURN count(p) > 0 AS allowed

// This handles nested group membership automatically (GROUP-IN-GROUP)
// Relational equivalent: 3-5 recursive CTEs + JOINs — much more complex
```

---

## 7. Real-World Examples

- **PayPal**: Uses graph databases for fraud detection — detecting rings of compromised accounts performing circular transactions.
- **LinkedIn**: Social graph for "people you may know" — 2nd-degree connections, common connections.
- **NASA**: Knowledge graph for equipment maintenance, tracking dependencies between systems.
- **Airbnb**: Knowledge graph for recommendations — host-guest interaction patterns, location graphs.
- **eBay**: Shopping graph for product recommendations based on browsing patterns.
- **Twitter**: Built FlockDB, a sharded adjacency-list store on MySQL, for follower edges. It answered one-hop set queries (who follows X, intersections) at high write rates, not deep traversals.

---

## 8. Tradeoffs

| Feature | Graph DB (Neo4j) | PostgreSQL (recursive CTE) | MongoDB |
|---------|-----------------|--------------------------|---------|
| Multi-hop traversal | O(degree) per hop | O(log n) index probe per opened node | `$graphLookup` only, not designed for it |
| Query language | Cypher (intuitive for graphs) | SQL (complex for graphs) | MQL (poor for graphs) |
| ACID | Yes (full) | Yes | Yes (4.0+) |
| Write throughput | Medium | High | High |
| Horizontal scale | Limited | Manual sharding | Built-in |
| Analytics/OLAP | Poor | Good | Good |
| Use case fit | Highly connected data | General relational | Documents |

---

## 9. When to Use / When NOT to Use

**Use graph database when**:
- Data is highly connected and relationships are queried heavily
- Variable-depth traversal (1 to N hops)
- Relationship properties matter (weight, timestamp)
- Fraud detection patterns, social recommendations, access control
- Knowledge graphs, taxonomy traversal

**Do not use when**:
- High write throughput > 50K writes/second (graph DBs are not optimized for this)
- Simple key-value or document lookups (no traversal benefit)
- OLAP aggregations over all data (use ClickHouse or PostgreSQL)
- Hierarchical data with bounded depth (PostgreSQL recursive CTE is sufficient)
- Team is not comfortable with graph data modeling

**PostgreSQL recursive CTE is sufficient when**:
- Depth is bounded (< 5 levels)
- Relationship structure is simple (one relationship type, few properties)
- The rest of the data is relational and adding another database is not worth the operational overhead

The three criteria above resolve into a single decision cascade — ask them in this order:

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    START{"Relationship-<br/>traversal-heavy?"} -->|no| OLAP{"Aggregating over<br/>all rows (OLAP)?"}
    START -->|yes| DEPTH{"Depth bounded<br/>under 5 hops?"}

    OLAP -->|yes| PG1(["PostgreSQL /<br/>ClickHouse"])
    OLAP -->|no| KV(["Key-value /<br/>document store"])

    DEPTH -->|"yes, simple<br/>rel. type"| CTE(["PostgreSQL<br/>recursive CTE"])
    DEPTH -->|"no, variable-depth<br/>or multi-type"| GRAPH@{ icon: "logos:neo4j", form: "square", label: "Neo4j", pos: "b", h: 44 }

    class START,OLAP,DEPTH mathOp
    class PG1,CTE base
    class KV frozen
```

Relationship-traversal-heavy and shallow-and-simple both point away from a graph database; only variable-depth or multi-relationship-type traversal earns the extra operational cost of running Neo4j alongside the primary store.

---

## 10. Common Pitfalls

**Pitfall 1: Modeling everything as a property instead of a relationship**
```cypher
// Broken: friend IDs as a list property
(:User {id: 1, friends: [2, 3, 4, ...]})
// Cannot traverse, index only on id (not list contents), no relationship properties

// Fix: explicit relationships
(:User {id: 1})-[:FRIENDS_WITH {since: date("2024")}]→(:User {id: 2})
// Now: traversal is native, relationship has properties, indexable
```

**Pitfall 2: Supernode problem (high-degree nodes)**
A "celebrity" user with 50 million followers. Every traversal starting from or passing through this user (e.g., "who follows people who follow @celebrity?") must navigate 50M relationships. Solution: (1) Start from the other end (the accounts that the asking user follows) or from a relationship index that also holds the account, for example `CREATE INDEX FOR ()-[f:FOLLOWS]-() ON (f.followeeId, f.since)` with the account id copied into the relationship, so that the plan never expands the high-degree node. A plain predicate on the relationships still reads all 50M of them. (2) Cache popular traversal results. (3) Use sampling for recommendations (don't traverse all 50M edges). (4) Store popularity separately as a property and filter before graph traversal.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph NAIVE["Naive: hits the supernode directly"]
        Q1("query node") --> CEL1{"@celebrity<br/>50M followers"}
        CEL1 --> F1("scans 50M edges")
    end

    subgraph FILTERED["Mitigated: pre-filter first"]
        Q2("query node") --> PRE{"pre-filter<br/>mutual + recent"}
        PRE --> CEL2{"@celebrity<br/>50M followers"}
        CEL2 --> F2("scans hundreds of edges")
    end

    class Q1,Q2 io
    class CEL1 lossN
    class CEL2 io
    class PRE mathOp
    class F1 lossN
    class F2 train
```

A traversal that expands the 50M-follower supernode scans all 50M relationships. Strategy (1) above gets the mutual or recent followers another way (from the asking user's own list, or from an index on account id and date), so the hop reads hundreds of edges.

**Put simply.** The supernode problem is `b^k` with one enormous `b`: "traversal cost is the product
of the degrees along the path, so a single 50-million-degree node multiplies the cost of every path
that touches it." A predicate applied *before* the hop changes `b` itself, and because `b` is a
factor rather than a term, shrinking it shrinks everything downstream of it too. The plan needs an access path
for that predicate: the short list of the other end, or an index.

| Symbol | What it is |
|--------|------------|
| `b` | Branching factor at a hop — the degree of the node you are expanding |
| `k` | Traversal depth |
| `b^k` | Frontier size at depth `k`; total work is the sum over all depths |
| Pre-filter | A predicate evaluated before expanding, replacing `b` with a much smaller `b'` |
| ~100ns | Rough cost of one pointer dereference against a warm page cache |

**Walk one example.** "Who follows people who follow @celebrity?" — a 2-hop query, with and without
the pre-filter. Assume the celebrity has 50M followers, each following ~200 accounts:

```
  naive: expand the supernode first
    hop 1   b1 = 50,000,000                    edges scanned  50,000,000
    hop 2   b2 = 200                           edges scanned  50e6 x 200
                                                            = 10,000,000,000
    time    1.005e10 hops x 100 ns            = 1,005 s     = 16.8 minutes

  mitigated: start from the 500 accounts that the asking user follows,
  and keep the ones that follow @celebrity
    hop 1   b1' = 500                          edges scanned  500
    hop 2   b2  = 200                          edges scanned  500 x 200 = 100,000
    time    100,500 hops x 100 ns             = 0.01 s      = 10 ms

  reduction on hop 1        50,000,000 / 500       = 100,000x
  reduction on total work   10,050,000,000 / 100,500 = 100,000x
```

Note that the pre-filter's 100,000x cut at hop 1 propagates to the total, because hop 2
multiplies whatever hop 1 handed it. This is why the fix must be applied *upstream* of the supernode:
a `WHERE` clause after the expansion still pays the full 10 billion dereferences and only discards
the results afterwards. Same Cypher predicate, two very different query plans — which is exactly what
`PROFILE` is for.

**Pitfall 3: Treating Neo4j as a general database**
A team replaced their entire PostgreSQL with Neo4j. Simple queries like "count all users by country" required full graph scans (no columnar optimization). Customer reports taking 30 minutes. Graph databases are not good at aggregation over all nodes. Fix: use PostgreSQL for tabular analytics, Neo4j only for relationship-heavy queries.

**Pitfall 4: Missing indexes on node properties**
Neo4j without indexes on node properties is equivalent to a full graph scan for every lookup. `MATCH (u:User {email: "alice@example.com"})` — without an index on `User.email`: scans ALL user nodes. Fix: `CREATE INDEX FOR (u:User) ON (u.email)`.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| Neo4j Browser | Graph visualization, Cypher query interface |
| Neo4j GDS | Graph Data Science library (PageRank, community detection) |
| `EXPLAIN` / `PROFILE` | Query plan analysis in Neo4j |
| Amazon Neptune | Managed graph database (Gremlin, openCypher, SPARQL) |
| TigerGraph | Distributed graph for very large graphs |
| JanusGraph | Open-source distributed graph (Cassandra/HBase backend) |
| Memgraph | In-memory graph database |
| ArangoDB | Multi-model (graph + document + KV) |
| Apache AGE | PostgreSQL extension for graph queries |
| SQL/PGQ | In-core property-graph pattern matching over existing tables with `CREATE PROPERTY GRAPH` and `GRAPH_TABLE`, no extension. Not in PostgreSQL 19: the feature was reverted from `REL_19_STABLE` on 7 September 2026 |
| APOC | Neo4j procedures library (utility functions) |
| Neo4j vector index | Approximate nearest-neighbour search over embedding properties. The index setting `vector.quantization.type` defaults to `binary` (one bit per dimension) from 2026.08; with `vector.default_search_expansion_factor` above 1.0 the candidates are re-scored with the unquantized vectors. 2026.09 cut the latency of re-scored binary search about 5x and raised its throughput about 5x. Re-create indexes built before 2026.08 that are not updated often, or they do not get the speed-up |
| GQL (ISO/IEC 39075:2024) | The ISO standard graph query language every engine is converging on |
| Microsoft GraphRAG / LazyGraphRAG | LLM entity extraction, Leiden communities and summaries for retrieval over a knowledge graph |
| Neo4j GraphRAG Python package | Retrievers that combine vector search with Cypher traversal |

---

## 12. Interview Questions with Answers

**Q: How does index-free adjacency in Neo4j differ from a foreign key join in PostgreSQL?**
**Short:** Index-free adjacency gives Neo4j O(1) pointer traversal per hop, while PostgreSQL pays one index search for each node that the join opens.

In PostgreSQL, finding connected data requires a foreign key join — an index lookup (B+tree traversal) to find matching rows. One search costs O(log n), where n is the number of rows. The database pays one index search for each node that it opens, so the cost is (opened nodes) × log n plus the rows that it reads. In Neo4j, each node record stores a direct pointer to its first relationship record. Each relationship record stores pointers to the source and destination nodes plus the next relationship of each node (doubly-linked list of relationships). Traversal: follow pointer from node → relationship → next node — all pointer dereferences at fixed offsets in fixed-size record files. Time per hop: O(1). For 4 hops: O(degree1 × degree2 × degree3 × degree4), proportional to the number of actual connections, not the total graph size. PostgreSQL walks the same number of paths. Neo4j saves the searches, not the paths.

**Q: Design a fraud detection graph schema for detecting ring transactions.**
**Short:** A fraud-ring schema models accounts, people, and devices as nodes so 3-hop SENT_TO cycles and shared-device patterns become simple Cypher matches.

Schema:
- Nodes: `(:Account {id, balance, created_at, risk_score})`, `(:Person {id, name, ssn})`, `(:Device {fingerprint, ip})`
- Relationships: `(:Account)-[:SENT_TO {amount, timestamp, tx_id}]→(:Account)`, `(:Person)-[:OWNS]→(:Account)`, `(:Person)-[:USES]→(:Device)`

Ring pattern (3-hop loop):
```cypher
MATCH ring = (a:Account)-[:SENT_TO]->(b:Account)-[:SENT_TO]->(c:Account)-[:SENT_TO]->(a)
WHERE a.id <> b.id AND b.id <> c.id
  AND all(r IN relationships(ring) WHERE r.timestamp > datetime() - duration('P7D'))
RETURN a.id, b.id, c.id AS ring
```

Advanced: shared device/address detection (money mule network):
```cypher
MATCH (p1:Person)-[:USES]->(d:Device)<-[:USES]-(p2:Person)
WHERE p1 <> p2
MATCH (p1)-[:OWNS]->(a1:Account), (p2)-[:OWNS]->(a2:Account)
RETURN p1.id, p2.id, d.fingerprint AS shared_device, a1.id, a2.id
```

**Q: When would you choose a graph database over PostgreSQL with recursive CTEs?**
**Short:** Graph databases win for variable-depth, multi-relationship traversals, while bounded shallow hierarchies fit fine in PostgreSQL recursive CTEs.

Choose graph database when: (1) Variable-depth traversal with no fixed maximum depth ("who can reach X within any number of hops"). (2) Complex pattern matching across multiple relationship types (fraud rings, supply chain). (3) Relationship properties matter and are frequently queried (when did they connect, how strong is the connection). (4) Graph algorithms (PageRank, community detection, shortest path) are core to the application. Choose PostgreSQL recursive CTEs when: (1) Maximum depth is bounded and small (< 5 levels). (2) The rest of the data is relational and the overhead of running a separate database outweighs the graph traversal benefit. (3) Simple parent-child hierarchy (org chart, file system) — ltree extension may suffice. (4) Team is more comfortable with SQL than Cypher/Gremlin.

**Q: What is the Cypher MERGE statement and when do you use it?**
**Short:** Cypher's MERGE matches an existing pattern or creates it, making graph writes idempotent as long as the matched properties are indexed.

MERGE is a combination of MATCH and CREATE: it matches the pattern if it exists and creates it if not. Essential for idempotent graph updates — prevents duplicate node or relationship creation. `MERGE (u:User {email: "alice@example.com"}) ON CREATE SET u.created_at = datetime() ON MATCH SET u.last_login = datetime()` — creates the user if the email doesn't exist, updates last_login if it does. Common mistake: `MERGE` on a large pattern without indexes — it performs a full scan to find the pattern before deciding to create it. Always ensure all properties used in MERGE conditions are indexed. Use `MERGE` for nodes when you have a natural unique identifier; use CREATE for relationships when you want to allow multiple relationships of the same type between two nodes.

**Q: How does Neo4j GDS (Graph Data Science) library enable graph analytics?**
**Short:** Neo4j GDS projects the graph into an optimized in-memory format and runs parallel algorithms like PageRank, Louvain, and betweenness centrality.

GDS provides in-memory graph projections and algorithm implementations: (1) Project the graph: `CALL gds.graph.project('my-graph', 'User', 'FOLLOWS')` — loads nodes and relationships into an optimized in-memory format. (2) Run algorithms: PageRank (node importance), Louvain community detection (cluster discovery), Dijkstra shortest path (weighted path), betweenness centrality (bridge nodes). (3) Write results back: stream results to application or write as node properties. GDS uses parallel execution (multi-threaded traversals) for large graphs. Use cases: recommendation systems (community detection → recommend within community), content ranking (PageRank for important documents), fraud detection (betweenness centrality to find money mule nodes in transaction networks).

**Q: Why can a Neo4j vector search followed by a `WHERE` filter return fewer rows than its `LIMIT`?**
**Short:** A filter written after the vector search runs on the top LIMIT hits already returned, so selective filters discard most of them; filter inside SEARCH on properties stored in the index instead.

The index returns the `LIMIT` nearest vectors first, and a `WHERE` placed after the `SEARCH` or procedure call then removes the ones that fail the predicate; with `LIMIT 10` and a filter that matches 5% of nodes, you typically get zero to two rows. Since 2026.01 Cypher 25 lets you add filter properties to the index (`CREATE VECTOR INDEX ... WITH [c.docType, c.publishedAt]`) and put the predicate inside `SEARCH c IN (VECTOR INDEX idx FOR $q WHERE c.docType = 'policy' LIMIT 10)`, so the HNSW search itself skips non-matching nodes. The in-index filter has limits: only listed properties, only `AND` (plus `IN` from 2026.06), no `<>`, `NOT` or `OR`. For anything else, over-fetch (a larger `LIMIT`) and filter afterwards, accepting the cost.

**Q: What is the supernode problem and how do you mitigate it?**
**Short:** A supernode's huge relationship count forces any traversal through it to examine millions of edges, so queries must filter or cap before reaching it.

A supernode is a node with extremely high degree (many relationships) — examples: a celebrity user with 50M followers, a highly-connected product in a recommendation graph, an IP address seen in millions of transactions. Problem: any traversal that reaches a supernode must consider all N edges, even if only a few lead to the answer. For a 3-hop traversal that hits a supernode with 50M relationships at hop 2: 50M edges must be examined. Mitigation strategies: (1) Filter before reaching the supernode (use additional predicates to narrow the traversal earlier). (2) Cap the degree of traversal: select only recent connections through a relationship index on the account id and the date, because an index on the date alone returns the recent edges of all nodes and a plain property predicate reads every edge. (3) Cache: precompute traversals from/to supernodes as static properties. (4) Avoid using supernodes as traversal waypoints — start traversals from the query-specific node, not from the supernode. (5) Consider not modeling extremely high-degree relationships in the graph at all — use alternative structures.

**Q: What graph databases work at billion-node scale?**
**Short:** Neo4j scales to billions of nodes on one large-RAM server, while TigerGraph and JanusGraph distribute natively across a cluster.

Neo4j: handles billions of nodes on a single server with high RAM (2-4TB RAM servers handle 10B+ nodes). Not horizontally scalable in the traditional sense — composite databases (built on Fabric) federate queries across separate Neo4j databases, and the application chooses which database holds which data. TigerGraph: natively distributed, handles 100B+ nodes and 1T+ edges across a cluster. Uses parallel graph computation (GSQL parallel traversals). Used by financial institutions for global fraud detection. JanusGraph: distributed graph using Cassandra or HBase as backend storage — horizontally scalable but with higher latency per hop than native graphs. Amazon Neptune: managed, scales to billions of nodes, but latency is higher than on-premise native graphs due to network round trips. At extreme scale (>100B nodes): consider specialized graph processing frameworks like Apache Spark GraphX or Pregel for batch analytics.

**Q: How does Neo4j handle transactions and ACID compliance?**
**Short:** Neo4j gives full ACID guarantees through its transaction log and locking, and in a cluster it commits writes through Raft among the primaries.

Neo4j provides full ACID compliance at the graph level. Write transactions: all changes to nodes and relationships within a transaction are atomic (either all committed or all rolled back). WAL (write-ahead log): changes written to WAL before data files, ensuring crash recovery. Isolation: the default level is read committed, and writers take locks on the nodes and relationships they change, so concurrent writers to the same node wait or deadlock-retry. Constraint enforcement: unique constraints (on node properties), existence constraints. Transaction timeouts: configurable to prevent long-running transactions from holding locks. Cluster: each database has primaries that run Raft, and the Raft leader for that database accepts its writes; a write commits once a majority of primaries has it. Secondaries replicate asynchronously and serve reads (potentially slightly stale). `CALL { ... } IN TRANSACTIONS OF N ROWS`: batch large write operations to avoid memory exhaustion on large imports.

**Q: What are the index types in Neo4j and how do you choose?**
**Short:** Neo4j offers range, text, point, full-text and vector indexes, chosen by whether the predicate is equality or range, substring, spatial, relevance search or similarity.

Neo4j index types: (1) Range index (B+tree based): supports equality, range, prefix, and ordering. Use for: numeric properties (age, price), dates, string prefixes. Default index type. (2) Text index (trigram-based): speeds up `CONTAINS` and `ENDS WITH` on one string property, with no relevance score. Use for: substring filters (`MATCH (u:User) WHERE u.bio CONTAINS "database expert"`). (3) Point index: for spatial properties (latitude, longitude). Use for geospatial queries (within distance, bounding box). (4) Composite index: multiple properties in one index for compound queries. (5) Full-text index: Lucene-based search across multiple node labels and properties, queried in Cypher 25 with the `SEARCH` clause `[2026.09]`. (6) Vector index: HNSW over an embedding property, also queried with `SEARCH`. Create: `CREATE INDEX idx_user_email FOR (u:User) ON (u.email)`. Always create indexes on properties used in MERGE conditions, MATCH patterns, and WHERE clauses on high-cardinality properties.

**Q: How do you model a hierarchical permission system in a graph database?**
**Short:** Modeling RBAC as nested group and role nodes lets inherited-permission queries run as a single variable-depth Cypher traversal instead of nested SQL joins.

RBAC (Role-Based Access Control) graph schema:
```
(:User)-[:MEMBER_OF]→(:Group)-[:SUBGROUP_OF*]→(:Group) // Nested groups
(:Group)-[:HAS_ROLE]→(:Role)-[:GRANTS]→(:Permission {action, resource})
(:Permission)-[:SCOPED_TO]→(:Tenant|Project|Document)
```
Advantages over relational RBAC: inherited permissions through group hierarchies work naturally via variable-depth traversal. Complex permission queries like "what can Alice do?" or "who can delete document 42?" are single Cypher queries — no multi-level SQL JOINs. ABAC (Attribute-Based): add property predicates to the `GRANTS` relationship or permission node (`IF request.time > 9AM AND request.department = "Finance"`). Policy evaluation becomes a graph traversal with property filtering.

**Q: What is the difference between a labeled property graph and an RDF triple store?**
**Short:** A labeled property graph attaches properties directly to nodes and relationships, while an RDF triple store represents everything as subject-predicate-object triples.

Labeled property graph (LPG — used by Neo4j, Amazon Neptune property graph): nodes and relationships are first-class objects with labels (type tags) and properties (key-value pairs attached directly). Relationships have a direction, type, and properties. Query: Cypher or Gremlin. RDF triple store (used by Amazon Neptune RDF, AllegroGraph): data modeled as subject-predicate-object triples. Attributes are additional triples: `(alice, age, 30)` instead of a property. No native relationship properties — must reify relationships as nodes. Query: SPARQL. RDF follows W3C standards for semantic web and linked data. LPG: more intuitive for application development, better performance for typical graph queries. RDF: better for knowledge graph integration, linked data, ontology reasoning. Many public knowledge graphs publish RDF and a SPARQL endpoint (Wikidata, DBpedia).

**Q: What is Gremlin/TinkerPop and how does it differ from Cypher for portability across graph databases?**
**Short:** Gremlin is an imperative, vendor-neutral traversal language portable across graph engines, while Cypher is Neo4j's declarative pattern-matching language.

Gremlin is a vendor-neutral graph traversal language from the Apache TinkerPop project, portable across TinkerPop-enabled systems such as JanusGraph, Amazon Neptune and Azure Cosmos DB for Apache Gremlin. Cypher, by contrast, is Neo4j's own declarative query language, adopted by a handful of other vendors through the openCypher initiative but not natively supported everywhere Gremlin is. Gremlin traversals are written imperatively as a chain of steps — `g.V().has(...).out(...).groupCount()` — describing exactly how to walk the graph, while Cypher is declarative pattern matching where you describe the shape you want and let the query planner decide how to traverse it. The practical tradeoff is portability versus readability: Gremlin is the right choice when a system might migrate between graph engines or must support several simultaneously, while Cypher's declarative style is generally easier to read and lets Neo4j's planner optimize automatically. Amazon Neptune supports Gremlin, openCypher and SPARQL, so a Cypher codebase can move to AWS, but Neptune's openCypher omits Neo4j-specific procedures such as APOC and GDS.

**Q: Why do graph databases have limited write throughput compared to relational or document databases?**
**Short:** Index-free adjacency makes writes expensive because each new relationship must splice into both endpoints' linked pointer chains, capping graph write throughput well below relational databases.

Index-free adjacency, the mechanism that makes traversals fast, requires every write to update a chain of doubly-linked relationship pointers. Adding a single relationship in Neo4j means updating the "first relationship" pointer on both endpoint nodes and splicing the new relationship record into each node's existing chain, which creates lock contention when many writes target the same node concurrently — the supernode problem applied to writes instead of reads. Relational databases and Cassandra, by comparison, can append new rows largely independently of each other, giving them the linear write scaling that graph databases structurally cannot match. This is why graph databases are not recommended above roughly 50K writes/second: beyond that, pointer-chain maintenance and lock contention on high-degree nodes become the bottleneck rather than raw I/O. Route write-heavy ingestion, such as raw event logs, into a database built for appends and only project the relationship-relevant subset into the graph database asynchronously.

**Q: How do you prevent unbounded variable-length traversal queries from causing a performance blowup?**
**Short:** Unbounded variable-length patterns like [:KNOWS*] can expand combinatorially, so every traversal needs an explicit maximum hop count.

A Cypher pattern like `[:KNOWS*]` with no upper bound tells Neo4j to explore paths of any length, and on a dense graph this can expand combinatorially. A few hops from a well-connected node can touch a large fraction of the entire graph before the query even returns a result. Always cap variable-length traversals with an explicit maximum, such as `[:KNOWS*1..6]` instead of `[:KNOWS*]`, so the traversal engine has a hard stop regardless of how connected the graph turns out to be. Combine the depth cap with early filtering predicates, matching on node properties before expanding further, so the traversal prunes unproductive branches instead of exploring them fully first. For genuinely unbounded reachability questions, use a dedicated graph algorithm such as bounded breadth-first search or the GDS shortest-path procedures instead of a raw variable-length MATCH, since these are built to terminate efficiently rather than materialize every path; profile with `EXPLAIN`/`PROFILE` before shipping any variable-length traversal to catch a missing upper bound before it reaches production data volumes.

**Q: How does a Neo4j cluster provide read scaling while keeping reads causally consistent?**
**Short:** A Neo4j cluster uses bookmarks so a client's read on another member waits until that member has applied the client's own prior write.

A Neo4j cluster runs Raft among each database's primaries; the Raft leader accepts that database's writes, and the other primaries plus asynchronous secondaries serve read traffic without going through the leader. To prevent a client from writing on the leader and then immediately reading stale data from a lagging member, Neo4j issues a bookmark after every write — an opaque token representing the transaction's position in the replication stream — that the client passes with its next read request. A member receiving a read with a bookmark waits until it has caught up to that bookmark's position before executing the query, guaranteeing the client always sees at least its own prior writes even though the read was served by a different node than the write. This "causal chaining" gives read-scaling without full linearizability: reads across different clients that never exchange bookmarks can still observe different points in time, but a single client's session is always causally consistent with itself. Use bookmarks explicitly in any workflow where a user's read must reflect their own immediately preceding write, such as showing a freshly created record right after its creation request.

**Q: When would you use Apache AGE, a PostgreSQL graph extension, instead of a standalone graph database like Neo4j?**
**Short:** Apache AGE adds Cypher-style graph queries inside PostgreSQL, trading Neo4j's index-free adjacency performance for a single operational database.

Apache AGE adds a graph query layer (openCypher support) on top of a regular PostgreSQL table, letting graph and relational data live in the same database and be queried in the same transaction. This is the right choice when the graph portion of the workload is modest in scale and connectivity — org charts, small permission graphs, lightweight recommendation joins — and the operational cost of running a second database (Neo4j) outweighs the traversal performance it would provide. AGE inherits PostgreSQL's ACID guarantees, backup tooling, and connection pooling for free, which is a meaningful operational win over standing up a separate Neo4j cluster with its own HA, backup, and monitoring stack. The tradeoff is traversal performance: AGE does not have Neo4j's index-free adjacency, so multi-hop traversals on large or highly connected graphs are meaningfully slower than on a native graph engine. Reach for AGE when the team wants some graph query ergonomics without adding a new database to operate, and migrate to standalone Neo4j once traversal-heavy queries against a large graph become the dominant workload.

**Q: What does GraphRAG add over plain vector RAG, and what does it cost?**
**Short:** GraphRAG extracts entities and relationships into a knowledge graph with summarized communities, answering multi-hop and corpus-wide questions by traversal, at the price of LLM calls per chunk at indexing.

Vector RAG retrieves the chunks nearest the question, which works for single-fact lookups but misses answers spread across many documents or reached through a chain of relationships. GraphRAG (Microsoft Research, 2024) runs an LLM over each chunk to extract entities and relationships, builds a graph, groups it with Leiden community detection, and has an LLM summarize each community. Local search uses a vector index to find entry entities and then traverses their neighbourhood (in Neo4j, a Cypher k-hop `MATCH`); global search maps the question over community summaries and reduces the partial answers. Indexing is the cost: two LLM passes over the corpus can cost far more than embedding it, and the graph must be re-extracted as documents change. LazyGraphRAG defers summarization to query time and reports indexing cost on par with vector RAG. Use GraphRAG for multi-hop or thematic questions over a slowly changing corpus.

**Q: What do binary quantization and the search expansion factor trade in a Neo4j vector index?**
**Short:** Binary quantization stores one bit per dimension, cutting index memory 32x and speeding search; the expansion factor fetches extra candidates and re-scores them with full vectors to win back the recall the bits lose.

A 1024-dimension float32 embedding is 4 KB; binary quantization (`vector.quantization.type = 'binary'`, the default from 2026.08) keeps 128 bytes of it in the HNSW graph, so far more of the index fits in memory and distance computations become bit operations. Distances between bit vectors are coarse, so the nearest neighbours by Hamming distance are not exactly the nearest by cosine. `vector.default_search_expansion_factor` (3.0 for binary, 1.5 for scalar, 1.0 for none) makes the search fetch that multiple of `LIMIT` candidates and re-rank them with the stored full-precision vectors. Raise the factor when recall measured against an exact search falls short, accepting more latency; choose `scalar` or `none` for small indexes where memory is not the constraint.

**Q: What is GQL and why does an ISO standard for graph queries matter?**
**Short:** GQL is ISO/IEC 39075:2024, the first new ISO query-language standard since SQL in 1987, and it ends the vendor-lock-in argument against graph databases.

GQL is the ISO standard graph query language, published as ISO/IEC 39075:2024 in April 2024 — the first entirely new ISO database query language since SQL was standardized in 1987. It matters because "which query language" was for a decade the strongest argument *against* adopting a graph database: Cypher was Neo4j's, Gremlin was TinkerPop's, SPARQL was the RDF world's, GSQL was TigerGraph's, and picking one was picking a vendor. GQL collapses that into the situation SQL created for relational: a standard core that every engine targets, with dialect differences at the edges rather than at the centre. Practically, Neo4j's Cypher already implements the majority of GQL's mandatory features and a substantial share of the optional ones, and publishes a conformance appendix listing what is still missing; openCypher's stated mission has shifted from being a rival specification to helping implementors converge on GQL; and Neptune, TigerGraph and Oracle have conformance work in flight. The guidance for a new project is to write GQL-conformant Cypher — avoid the vendor-specific procedures where a standard construct exists — so the query layer is portable even if the engine is not.

**Q: SQL/PGQ lets a relational database match graph patterns. Does that mean you no longer need a graph database?**
**Short:** SQL/PGQ removes the case for a second database when graph patterns are shallow and read-only over tables you already have, but not when you need deep traversal or graph algorithms.

Sometimes, and the boundary is sharp. SQL/PGQ (ISO SQL:2023 Part 16) lets you declare a property graph as a *view* over existing relational tables with `CREATE PROPERTY GRAPH`, then pattern-match it from ordinary SQL through `GRAPH_TABLE`. Oracle AI Database 26ai ships it. PostgreSQL does not: the SQL/PGQ patch set (47 commits) was committed for 19 and reverted from both `REL_19_STABLE` (commit `2b9e1af`) and master on 7 September 2026, so no Postgres release has it, 20 is the earliest that could, and the in-Postgres options are recursive CTEs or the Apache AGE extension. Where SQL/PGQ is available there is no new storage engine, no ETL and no second copy of the data, which eliminates the biggest real cost of adopting a graph database, namely keeping two systems in sync. For shallow, bounded patterns over data that already lives in the relational store (a permission graph, an org chart, "customers who bought this also bought", a two-hop fraud check) that is the whole answer, and adding Neo4j would be pure operational overhead. The limits come from the design: `GRAPH_TABLE` is read-only, each hop runs as a relational join, and the standard carries no graph-algorithm library. So the moment the workload needs PageRank, community detection, or traversals deep enough that index-free adjacency's O(1)-per-hop beats a join per hop, you still need a native engine. Note also that SQL/PGQ is *not* GQL: they are two different ISO standards addressing the same shape of problem from opposite directions, one as a clause inside SQL and one as a standalone language.

---

## 13. Best Practices

1. Create indexes on all node properties used in MATCH conditions, MERGE patterns, and WHERE clauses.
2. Always use MERGE for idempotent writes, never CREATE for nodes that should be unique.
3. Avoid supernodes (nodes with millions of relationships) — bound degree with timestamps/weights.
4. Keep relationship types specific and meaningful (PURCHASED is better than RELATED_TO).
5. Model relationships with direction that matches your query direction.
6. Use relationship properties for metadata (timestamps, weights, labels) rather than intermediate nodes.
7. Profile traversal queries with EXPLAIN and PROFILE to catch full graph scans.
8. Limit unbounded variable-length traversals with max depth ([:KNOWS*1..6] not [:KNOWS*]).
9. Use APOC library for utility operations (data import, path finding utilities).
10. For production: run a cluster with three primaries for HA and add secondaries for read scale.

---

## 14. Case Study

**Scenario**: A fintech company needs to detect money laundering networks in real-time as transactions are processed. Traditional rule-based systems flag less than 2% of actual fraud. Need: detect ring transactions (A→B→C→A), layering patterns (>3 hops of rapid transfers), and shared infrastructure (two "unrelated" accounts using the same device/IP).

**Graph schema**:
```cypher
// Nodes:
CREATE (:Account {id: $id, balance: $balance, risk_score: 0, created_at: datetime()})
CREATE (:Person {id: $id, name: $name, kyc_level: $level})
CREATE (:Device {fingerprint: $fp, last_ip: $ip})
CREATE (:BankBranch {id: $id, location: $location})

// Relationships:
CREATE (p:Person)-[:OWNS {since: datetime()}]->(a:Account)
CREATE (a1:Account)-[:SENT_TO {amount: $amount, ts: datetime(), tx_id: $id}]->(a2:Account)
CREATE (p:Person)-[:USES {last_seen: datetime()}]->(d:Device)
```

**Real-time fraud queries** (run on each transaction):
```cypher
// Query 1: Ring detection (3-hop)
MATCH (new_account:Account {id: $new_account_id})
MATCH ring = (new_account)-[:SENT_TO*2..5]->(new_account)
WHERE ALL(r IN relationships(ring) WHERE r.ts > datetime() - duration('P1D'))
RETURN count(ring) > 0 AS is_ring, min(length(ring)) AS shortest_ring   // one row, also with no ring

// Query 2: Shared infrastructure (money mule network)
MATCH (a:Account {id: $account_id})<-[:OWNS]-(p:Person)-[:USES]->(d:Device)<-[:USES]-(p2:Person)-[:OWNS]->(a2:Account)
WHERE a.id <> a2.id AND a2.created_at > datetime() - duration('P30D')
RETURN count(DISTINCT a2) AS suspicious_accounts_sharing_device

// Query 3: Rapid transfer chain (layering)
MATCH path = (a:Account {id: $account_id})-[:SENT_TO*3..10]->(:Account)
WHERE ALL(r IN relationships(path) WHERE r.ts > datetime() - duration('PT1H'))
RETURN length(path) AS chain_length, [r IN relationships(path) | r.amount] AS amounts
ORDER BY chain_length DESC LIMIT 5
```

**Performance**:
- Average query time (3-hop ring): 2ms (vs 500ms+ for equivalent PostgreSQL recursive CTE at 10M accounts)
- Real-time scoring: each incoming transaction scored in < 10ms
- Fraud detection rate improved from 2% (rule-based) to 23% (graph patterns)

**The idea behind it.** The `<10ms` real-time budget is really a statement about `b^k`: "a
variable-length pattern `[:SENT_TO*2..5]` visits `b^2 + b^3 + b^4 + b^5` paths, so the depth bound
and the branching factor together decide whether this query fits in the transaction path or belongs
in a batch job." The `*2..5` in the Cypher is not stylistic — it is the cost cap.

| Symbol | What it is |
|--------|------------|
| `b` | Out-degree: how many accounts a typical account has sent money to |
| `*2..5` | Depth bound in the Cypher pattern — the `k` range actually walked |
| `sum b^k` | Total paths explored across all depths in range |
| `r.ts > now - 1 day` | The predicate that keeps `b` small by discarding cold edges before expanding |

**Walk one example.** Query 1 (ring detection) under two different branching factors:

```
  ordinary account, b = 8 (recent SENT_TO edges only, after the 1-day filter)
    depth 2      8^2 =        64 paths
    depth 3      8^3 =       512
    depth 4      8^4 =     4,096
    depth 5      8^5 =    32,768
    total                37,440 paths  x 100 ns  =  3.74 ms   -> inside the 10 ms budget

  money-mule hub, b = 20 (no time filter, or a genuinely busy account)
    total       20^2 + 20^3 + 20^4 + 20^5 = 3,368,400 paths
                                     x 100 ns  =  336.84 ms   -> 34x over budget

  what one extra hop costs at b = 8
    extending *2..5 to *2..6:  + 8^6 = 262,144 paths, 8x the total work
```

The two rows show why the 1-day `r.ts` predicate is load-bearing rather than a business rule: it is
what holds `b` near 8 instead of 20, and `b` sits under an exponent. The stated `2ms vs 500ms+`
PostgreSQL comparison is the same story from the other side — a recursive CTE pays `log2(10M) = 23`
comparisons per expansion on top of the identical path count, a 250x wall-clock gap.

**What the detection-rate numbers mean.** Going from 2% to 23% is an 11.5x improvement in *recall*,
not in accuracy. On 1M transactions at a 1% true fraud rate: rule-based catches `10,000 x 0.02 = 200`
fraudulent transactions and misses 9,800; the graph patterns catch `10,000 x 0.23 = 2,300` and still
miss 7,700. Graph traversal surfaces the structural patterns — rings, shared devices — that no
single-row rule can express; it does not make the problem solved.

**Result**: Graph traversal found patterns invisible to rule-based systems — particularly rings of up to 5 hops and money mule networks identified by shared device fingerprints across "unrelated" accounts.
