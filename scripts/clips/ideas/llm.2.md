
## advanced_rag/advanced_rag.md
**Clips**

- **one-court-mention-opens-three-paths** (A)
  - Heading: 14. Case Study
  - Idea: An ambiguous court name sends the search down three branches, while the topic in the question picks the branch that holds the relevant cases.
  - Rests on: “"Court" maps to 3 different entities: Court of Chancery, Supreme Court, Superior Court.”
  - Steps: 1. Slide the court mention from the question to a fork. 2. Send a search down each of the three court branches. 3. Feed cases from all three branches into a fixed-size context tray until unrelated cases fill it. 4. Replay with the fiduciary-duty phrase attached to the search. 5. Send the search to Chancery and fill the tray from that branch.
  - Numbers: Block 3 names three possible courts and maps the fiduciary-duty example to one.
  - Nearest: `three-names-one-node`. This clip shows one mention opening paths to distinct courts, then the query picking one path.

- **one-edge-counts-for-less-between-hubs** (A)
  - Heading: 4.3 Graph RAG (Microsoft, 2024)
  - Idea: The same single link favors grouping two low-degree nodes but counts against grouping two hubs when their expected link count is higher.
  - Rests on: “Two hubs sharing one edge is NOT evidence they belong together.”
  - Steps: 1. Bring a linked pair into each of two panels. 2. Unfold the extra edges from the hub pair to its neighbors. 3. Drop one tile for each pair’s shared edge onto its scale. 4. Slide each pair’s degree-based counterweight onto the other pan. 5. Draw a group boundary around the low-degree pair and between the hubs to show which grouping each pair’s score favors.
  - Numbers: Use the page’s 10-edge graph and degree-1 pair. Use degree 5 for each hub in a feasible example. The pair scores are `1 - 1/20 = 0.95` and `1 - 25/20 = -0.25`.
  - Nearest: `linkage-rule-changes-which-pair-merges`. This clip shows how edges to outside neighbors change the value of the same link within a pair.

**Page faults**

- “`retrievals   = n_sub x fan_out`” counts candidates as calls. The example makes 3 retrieval calls and gets `3 × 100 = 300` candidates. The generic `llm_calls` formula also counts 5 calls where the example uses 2.
- “cost stays strictly linear in `n_sub`” conflicts with the rerank formula when `dup_rate` rises. The worked example triples raw candidates and raises reranker work from 100 to 180 pairs.
- “Now two HUB nodes, degree 18 each, in a graph where 2m = 20” gives the pair 36 endpoints in a graph with only 20. The modularity formula also shows two sums over `ij` where one is needed.
- “Nodes reachable at exactly hop `h`” treats `d^h` as a distinct-node count. In Block 3’s cycle `A → B → C → A`, hop 3 returns to the seed and adds zero new nodes.
- “This is what you can threshold across models” conflicts with the instruction to recalibrate after a reranker swap. Sigmoid gives `+5.0` the same value, about `0.9933`, on both models and cannot calibrate their scores by itself.
- “Also: cap total nodes visited (500) to prevent token budget overflow.” The default is 50, and the code can add up to 10 neighbors after the last check. A result list with 49 entries can grow to 59.
- “graph-traversed related cases (max 8000 tokens)” describes a cap that `_assemble_context` never checks. It assigns a token count without counting the text. `traverse_case_graph` also ignores `hop_depth` and fixes the Cypher range at `1..2`.

## advanced_rag/agentic_rag.md
none

**Page faults**

- “doubling i from 5 to 10 doubles the calls (11 -> 21)” overstates the increase. `2i + 1` gives 21 calls, about `1.91×` the original 11.
- “dedup after the join instead, and expect the token count to exceed `N x top_k x chunk_size` minus duplicates.” With the stated fixed chunk size and full result sets, that expression is the post-dedup count for the new results.
- “multi-hop queries (70%) are decomposed into four sub-questions, routed to source-typed tools that retrieve from three vector DBs in parallel” conflicts with the stated first round. Q1 and Q2 use SEC filings, and Q3 and Q4 use transcripts. That round names two sources.

## advanced_rag/corrective_rag.md
none

**Page faults**

- “All documents Incorrect/Ambiguous → trigger web search” conflicts with Section 4’s all-Incorrect rule. Five scores of `0.50` trigger web search in Section 6.1, trigger refinement plus web search in Section 6.4, and trigger refinement alone in the medical code.
- “`score ≤ 0.3 → Incorrect (not relevant)`” puts `0.30` in Incorrect. Section 6.4 uses `< 0.3`, so `0.30` goes to Ambiguous. The medical code does the same at `0.35`.
- “counts: 3 correct, 0 ambiguous, 2 incorrect -> route = ALL-CORRECT path” conflicts with “All documents Correct → proceed to generation with retrieved context.” Only three of the five are Correct.
- “Width of the ambiguous band — the fraction of scores routed to refinement” equates width with frequency. The default band is `0.40` wide. If all scores are `0.50`, all scores land in it.
- “raise 0.7  →  fewer docs trusted   →  more web search” conflicts with the all-Incorrect trigger, which depends on the lower cut. “lower 0.3  →  fewer web calls       →  more raw trust” is also wrong about raw trust. A score of `0.28` moves to refinement if the lower cut drops to `0.25`.
- “Infinite refinement loop” labels a case where a single refinement pass returns little or no text. The pipeline has no edge back to refinement.
- “of queries routed to web search” describes a count of document scores in `assert_bucket_health`. Two five-document queries can have 9 of 10 documents marked Incorrect and only 1 of 2 queries sent to web search.
- “PubMed fallback adds 3.2s latency for 22% of queries” uses the total fallback latency as the added time. The table gives `3.2 - 1.1 = 2.1 s` more than the CRAG knowledge-base path.
- “The sentence-level refinement step recovers useful content from 55% of ambiguous documents, saving PubMed API calls for 8% of queries that would otherwise have triggered the fallback.” The medical code sets `all_incorrect` before refinement. The refinement result cannot change that flag or prevent a PubMed call.

## advanced_rag/graph_rag.md
**Clips**

- **one-query-finds-nodes-and-edges** (A)
  - Heading: 6.5 Cheaper Graphs: HippoRAG and LightRAG
  - Idea: LightRAG splits a question into entity and theme keywords, uses them to find nodes and edges, and pulls nearby graph context from both sets of matches.
  - Rests on: “At query time one LLM call extracts two keyword sets: low-level keywords are matched against entity keys (detail questions), high-level keywords against relation keys (theme questions), and one-hop neighbours of the matches are pulled in.”
  - Steps: 1. Feed one question into the keyword extractor. 2. Send entity slips to node keys and theme slips to relation keys. 3. Trace one match to a named node and the other to an edge elsewhere in the graph. 4. Pull the profiles and one-hop neighbors into two piles. 5. Join both piles in the answer’s context tray.
  - Numbers: Section 6.5 gives one extraction call, two keyword sets, and one hop.
  - Nearest: `rank-mass-meets-at-the-bridge`. This clip shows a theme match starting on an edge and an entity match starting on a node.

**Page faults**

- “with an average node degree `d`, hop `h` reaches `d^h` new nodes” treats a tree estimate as a count of distinct nodes. Two neighbors that lead to the same node add only one new node at the next hop.
- “thematic questions cost `$0.0625` instead of being impossible” gives the bill for `25,000` map input tokens at `$2.50` per million. The map outputs and the reduce call add cost.
- “String normalization caught 30% of duplicates; embedding similarity at 0.92 threshold caught another 25%; LLM-assisted resolution handled the remaining ambiguous 500 pairs.” The drop from 62K to 41K entities requires about 21,000 removals. After the first 55%, about 9,450 remain. Five hundred pairs can account for at most 500 more removals.
- “Assemble context from graph paths + source chunks” describes an input the implementation never fetches. `multi_hop_retrieve` returns only node and relationship descriptions from the paths.
- “call it $70 one-time” disagrees with the listed costs. Extraction is `96 × $0.15 + 48 × $0.60 = $43.20`. Adding $3 for summaries and $15 for embeddings gives about $61.20.

## advanced_rag/multimodal_rag.md
**Clips**

- **static-scenes-fill-the-frame-queue** (A)
  - Heading: Audio and Video RAG
  - Idea: A fixed timer keeps sending copies of a still scene to the vision model, while a scene-change sampler sends frames when the picture changes.
  - Rests on: “**Keyframe sampling** is the first cost decision — fixed-interval sampling (one frame every N seconds) is simple but samples static content as expensively as fast-changing content, while scene-change detection samples only where the visual content actually changes and is what makes video RAG affordable at length.”
  - Steps: 1. Run the same video on two tracks. 2. On the timer track, send a copy of the still slide to the vision queue at each tick. 3. On the scene-change track, send the first slide and leave the queue empty while it holds. 4. Cut through several views of a machine and send a frame at each cut. 5. Pull both sets through their vision models and show the stacks of calls.
  - Numbers: The page gives 3,600 calls at 1 frame per second for 1 hour, versus roughly 70 to 360 calls with scene-change detection.
  - Nearest: `short-event-falls-between-sampled-frames`. Here, repeated frames fill the vision queue while the picture holds still.

- **alarm-returns-from-a-blank-transcript** (A)
  - Heading: Audio and Video RAG
  - Idea: Audio search can find an alarm in a span where speech transcription returns no words.
  - Rests on: “A native audio-embedding path — a CLAP-style model jointly trained on audio and text into one embedding space, the audio analogue of what CLIP does for images — beats transcription when the information that matters is not *what was said*: non-speech audio (an alarm, a machine fault tone, applause), prosody and tone (sarcasm, urgency, a raised voice a transcript flattens to plain text), or overlapping speakers that a single-channel ASR model garbles into an unreliable transcript.”
  - Steps: 1. Move a recording with speech and a flashing alarm past a playhead. 2. Feed it to both indexes. 3. Send word cards from the transcript lane and leave a gap at the alarm. 4. Send the alarm waveform to the audio index. 5. Send an alarm query to both indexes. 6. Bring the matching audio span back and snap the playhead to the alarm.
  - Numbers: Each span has two endpoints, `start_s` and `end_s`. The page gives no alarm timestamp.
  - Nearest: `transcript-first-then-frames`. Here, the audio index finds a span that has no transcript hit.

**Page faults**

- “Low-resolution images produce poor CLIP embeddings and unreliable vision LLM descriptions; maintain minimum 300 DPI for document images.” Pitfall 1 says “Extract at minimum 150 DPI, preferably 300 DPI.”
- “A page is 1,024 patch vectors of 128 dimensions, 257.5 KB in float16” gives the wrong raw size. `1,024 × 128 × 2 = 262,144` bytes, or 256 KiB.
- “Every image-token calculation in this file uses GPT-4o's **tile** schedule (85 base + 170 per 512px tile).” The mini example uses 2,833 base tokens and 5,667 per tile.
- “Combining both with weighted merge achieved 87%.” The case study code reranks text and slices the image list separately. It applies neither fusion weight. Its `[:3]` slice can also drop a figure linked from a text hit.
- “86% (-60% escalations)” conflicts with the resolution rates. Escalations fall from 46% to 14%, a relative drop of `32 / 46 = 69.6%`.
- “53% YoY growth” has no prior-year figure in the chart example. The listed Q1 to Q4 increase is `3.2 / 2.1 - 1 ≈ 52.4%`, within 2024.

## advanced_rag/query_transformation.md
**Clips**

- **different-chats-share-one-search** (A)
  - Heading: 6.6 Conversational Query Rewriting (Multi-Turn)
  - Idea: Different chat histories can produce the same standalone question and share a retrieval result, while the same raw question can refer to different products.
  - Rests on: “Cache the retrieval results keyed on the **rewritten** standalone question instead — that key repeats across users, while the raw turn does not.”
  - Steps: 1. Send three questions from separate chats to the rewriter. 2. Pull the product from each history into its question. 3. Send the first question about product A to search and put its results in the cache. 4. Send the second question about A to that same cache entry. 5. Send the question about B past the cache to a separate search.
  - Numbers: Illustrative trace. Three rewrites produce two distinct keys, two searches, and one cache hit.
  - Nearest: `it-gets-a-name-before-search`. Here, completed rewrites converge on one cached result or split by referent.

**Page faults**

- “When to use: when users ask follow-up questions with pronouns, when the domain has jargon, when query phrasing differs sharply from document language.” Section 6.6 shows that the raw-query-only function in §6.1 cannot resolve a pronoun whose referent is in chat history.
- “The retrievals are independent” applies to paraphrases, but §4 puts decomposition in the same family. In §6.5, Q3 waits for Q1 and Q2. The same §4 table also calls step-back a substitute, then says it retrieves alongside the original.
- “after generating 80 candidates from 4 query variants” leaves out the original query included by the case study code. At the §6.3 setting of 20 hits each, four variants plus the original can return 100 hits before deduplication.
- “HyDE showed the largest recall improvement (+29%)” mixes units. Recall from 38% to 67% gains 29 percentage points, or 76.3% relative.
- “at 8,000 tickets/day, this saves approximately 1,200 customer-facing poor responses per day.” The stated 15% applies to poor responses. The calculation applies it to all 8,000 tickets.
- “while the raw turn does not” conflicts with §14, which says “many support tickets reuse the same phrasing for common issues.” The full `(history, question)` key is what differs across those conversations.

## advanced_rag/self_rag.md
none

**Page faults**

- “By skipping retrieval for simple queries, Self-RAG is faster than standard RAG on mixed query distributions.” The mixed workload in §14 skips retrieval on 23% of queries and still averages 2.6 s versus 1.8 s.
- “a fluent, maximally useful hallucination scores `0.0 x 5 = 0.0` and can never be selected.” If all candidates score zero, `max()` still returns the first one.
- “How many candidate drafts are scored before the max is taken” describes `beam_width`, which the function never reads. It scores every relevant passage among the five retrieved.
- “150-250 ms of reflection on top of the generation itself” does not match the listed passes. `5 + 50 + 50 = 105` ms and `10 + 100 + 100 = 210` ms.
- “[Supported] tokens prevent hallucinated claims” conflicts with Pitfall 4, which says the model can emit `[Supported]` when the passage fails to confirm the claim.
- “hybrid (RRF fusion) outperformed either alone by 18% Recall@5” mixes units. The table shows 71% to 89% against dense retrieval, a gain of 18 percentage points or 25.4% relative. It gives no BM25-only result.

## agent_harness_engineering/agent_harness_engineering.md
**Clips**

- **every-pr-waits-for-four-catches** (A)
  - Heading: 6.6 Throughput and review economics
  - Idea: A blocking gate charges every PR for a wait, and the few defects it catches can save less or more time than the whole queue spent waiting.
  - Rests on: “It prevents harm only on the fraction of PRs that are actually defective and that the gate would catch.”
  - Steps: 1. Send the same mix of clean and defective PR cards down two open merge lanes. 2. Move the five defect cards in each lane into post-merge repair and stack their repair time. 3. Replay with a gate that takes a 15-minute block from every card. 4. Divert four defect cards per lane before merge and let the fifth through. 5. Stack the repair time saved beside the wait time paid in each lane.
  - Numbers: Use 100 PRs to show the page's 5% defect rate and 80% catch rate as five defects and four catches. The 15-minute gate costs 1,500 minutes in total. Four catches save 180 minutes at 45 minutes each, or 1,920 at 480 minutes each.
  - Nearest: `examples-drain-down-the-cost-cascade`. Here, every PR pays the gate cost, and four diverted cards account for all the avoided repair time.

**Page faults**

- “about **1,500 pull requests** opened and merged by three engineers, an average of **3.5 PRs per engineer per day**” conflicts with the five-month count if three engineers covered the whole period. Section 6.6 uses about 105 workdays. `3 × 105 × 3.5 ≈ 1,103` PRs. About 1,500 implies an average of 4.1 engineers, consistent with the team growing.
- “a layer may import only earlier layers” conflicts with the grid's same-layer `ok` entries. The code also permits equal ranks.
- “a feature flips to passing only when an independent verifier says so.” The caller supplies `verify`, and the example puts no write restriction on the feature file.
- “It is unacceptable to remove or edit tests.” The accompanying `tests_untouched()` check rejects deletions and renames. It accepts ordinary edits marked `M`.

## agentic_frameworks/agentic_frameworks.md
none

**Page faults**

- “If the only change were doing fewer steps, latency would have fallen ~45% alongside them.” The 44.8% drop is in mean steps. Dividing P99 latency by mean steps gives neither P99 step time nor the guard’s effect on it.
- “8 GB / 96 MB                          =  85x” mixes units. Both calculations give 83.3× in decimal units or 87.4× in binary units. With decimal units, each claim gets 40 MB of the 8 GB ceiling.
- `if state["steps_taken"] > 5: return "escalate"` routes to a node the example never adds.
- “LangChain chains are linear” conflicts with “LCEL (LangChain Expression Language) is a declarative pipeline builder for linear or branching chains with no persistent state between steps”.

## agentic_frameworks/autogen.md
none

**Page faults**

- “With `human_input_mode="TERMINATE"`, it prompts humans only when the assistant says "TERMINATE."” The page’s `is_done` also accepts `task complete` and messages ending in `done.`.
- “For predictable workflows: use `speaker_selection_method="round_robin"` or `"random"`.” Random selection can change the speaker order across runs.
- “With a 1M-token context window (gpt-6.2-sol: 1.05M): effectively unlimited, but costs grow linearly.” Each call’s cost grows linearly. The page’s own totals grow from $0.21 to $1.28 when rounds grow from 20 to 50.
- “still broken after the loop” labels the 9.5% still broken after three turns. The page says later turns recover some of those cases and bring completion to 94%.

## agentic_frameworks/claude_agent_sdk.md
none

**Page faults**

- “Read them as raw multiplications and every row comes out a thousand times too large.” Skipping the division by 1,000,000 makes each exact cost a million times too large.
- “pay full price once, then 90% off” conflicts with the Sonnet 5.5 rates on the page. The write costs $2.50/M against $2/M base, and the $0.10/M read is 95% off base.
- “A team running 100K agent conversations/day was billed $4200/month before they added prompt caching.” At the section’s $3/M rate, one uncached 3,500-token prompt per conversation already costs $31,500 over 30 days.
- “Parent extended thinking enabled (budget 3000 tokens) for final synthesis.” The page says the fixed-budget form returns HTTP 400 on the models in its current lineup. The case needs to name an older parent model or use adaptive thinking.

## agentic_frameworks/crewai.md
none

**Page faults**

- “task_a and task_b can run concurrently when their agents differ” leaves out the execution setting. The sequential example never sets `async_execution=True` on either task.
- “150,000 tokens   -> past a 128K window” compares total tokens across six calls with a per-call limit. The largest inherited context in that example is 50,000 tokens. At 20 tasks with 1,000 tokens each, it is 19,000 per call, even though the total reaches 190,000.

## agentic_frameworks/dspy.md
none

**Page faults**

- “Minimum: 20-50 examples for `BootstrapFewShot`, 100-500 for `MIPRO`.” The optimizer table gives `BootstrapFewShot` a range of 10–50, and the pitfall itself says a team compiled with 10.
- “about 824 LLM calls” counts 780 scoring calls and 44 successful bootstrap runs. The preceding line also lists failed runs, whose count the page never gives.
- “No (stateless programs)” conflicts with Pitfall 6, which says shared modules accumulate history and can mix it across requests.
- `# Normalize: remove $, B, M, spaces for comparison` describes more than the code does. The code removes `$` and commas and trims outer whitespace. It keeps `B`, `M`, and inner spaces. Its substring check also accepts `13` for an expected `3`.
- “MIPRO removed 47.1% of what Bootstrap left behind.” The error rate fell from 17% to 9%, a 47.1% net reduction. The totals alone cannot show which Bootstrap errors MIPRO fixed.

## agentic_frameworks/framework_observability.md
none

**Page faults**

- “it is the *only* row that is stable.” The 30-, 90-, and 365-day rows all reach steady state at 6, 18, and 73 GB.
- “now a 10-point regression clears it.” The band shown is for one daily estimate. Comparing two independent samples of 50 at 90% and 80% gives a 95% margin of about 13.9 points for the difference.

## agentic_frameworks/google_adk.md
**Clips**

- **state-notes-stop-at-different-doors** (A)
  - Heading: 3.2 Session, State, Memory, and Artifacts
  - Idea: A state key's prefix decides which later requests can pick up its value.
  - Rests on: "ADK separates persistence into four services with different lifetimes and scopes:"
  - Steps: 1. An agent sends four colored notes to the invocation, session, user, and app trays. 2. The invocation ends and its note falls away. 3. The next request in the same session picks up three notes. 4. A new session for the same user picks up two. 5. A different user picks up only the app note.
  - Numbers: Four scopes from the State bullet. The later requests pick up 3, 2, and 1 notes.
  - Nearest: `setting-stays-on-the-connection`. Here, crossing each of three boundaries leaves a different note behind.

**Page faults**

- “up to 10 only for drafts that genuinely need multiple revisions.” The fixed critic calls a tool on rejection and then explains what to fix. That takes a second critic model call. Five rejected rounds can take 15 model calls, and approval on round two can take 5.
- “Measured on a product-description workload: 78% of requests approved on iteration 1” gives the first-round share. The calculation assigns all remaining 22% to round five. The first-round share alone does not establish the average.
- “the error is worst exactly where it matters: at `p = 0.5`, `E[c]` is 6.0, not 5.” The shortcut misses by 1 at `p = 0.5` and by 1.24 at the page's `p = 0.78`.

## agentic_frameworks/haystack.md
**Clips**

- **the-query-takes-three-roads** (A)
  - Heading: Pitfall 3: Missing query in multiple pipeline inputs
  - Idea: The query travels to three inputs while the documents travel through the pipeline.
  - Rests on: "Mitigation: design a single-input wrapper component that fans out the query to all consumers."
  - Steps: 1. Send a query card to the embedder. 2. Move the vector to the retriever and the matching documents to the ranker. 3. Stop the document stack at the ranker's empty query slot. 4. Rewind and split the query card at the wrapper. 5. Send copies to the embedder, ranker, and prompt builder. 6. Slide the ranked documents into the prompt beside the waiting query.
  - Numbers: Pitfall 3 shows three query inputs. The vector example retrieves 10 documents and reranks them to 3.
  - Nearest: `send-fans-out-one-node-per-item`. Here, copies of one input meet the document stack at different points along its route.

**Page faults**

- “connecting a `str` output to an input expecting `List[str]`” reverses the example. The comments show `replies` as `List[str]` and `writer.text` as `str`. The proposed `replies[0]` also names a socket the generator does not declare.
- “precision tripled” disagrees with the table. `84% / 51% = 1.65`.
- “100% (5 source docs per answer)” disagrees with “one generation call over 3 retrieved documents.” The case gives no path for the other two sources.

## agentic_frameworks/langchain_and_lcel.md
none

**Page faults**

- “unless you tell the provider it repeats” conflicts with “For OpenAI, automatic prefix caching is enabled by default on the GPT-5.x and GPT-6 models.” The same paragraph gives a 5% read rate for `gpt-6.1-sol`, so “charged at a tenth” also has an exception.
- “Caching only ever attacks the fixed prefix, so its leverage is exactly the ratio of static prefix to total prompt.” At the stated read rate, an all-hit workload saves 90% of that prefix's input cost.
- “That badly overestimates.” The sum of step P99s can underestimate chain P99. Give each of four independent steps 1 s on 99% of calls and 2 s on 1%. The step P99s sum to 4 s, but only 96.06% of chains finish in 4 s. Chain P99 is 5 s.
- “The window version is flat: `k` turns is `2k` messages regardless of how long the session runs, so cost per call never moves.” The cap applies once the window fills. Four 500-token messages cost $0.01 at the stated rate. Ten cost $0.025.
- “Race condition in concurrent batch()” describes code that first fails on a single call. `count += 1` reads an unbound local variable.
- “Chroma + BM25 hybrid, k=8, reranked to top 3” disagrees with `search_kwargs={"k": 12}` and the results line reporting `k=12`.

## agentic_frameworks/langgraph.md
**Clips**

- **every-checkpoint-copies-the-blob** (A)
  - Heading: Pitfall 7: Large state objects in checkpointer
  - Idea: A document kept in graph state gets copied into every checkpoint, while a reference lets each checkpoint store only its ID.
  - Rests on: "State with large blobs (retrieved documents, binary data) gets checkpointed after every node."
  - Steps: 1. Put a document bundle in the state tray. 2. Move the tray through ten serial nodes. 3. At each stop, send a full copy to checkpoint storage. 4. Reset and move the bundle to external storage, leaving an ID in the tray. 5. Run the tray through the same nodes and send only ID cards to checkpoint storage. 6. Have a node use the ID to fetch the bundle.
  - Numbers: Pitfall 7 gives 100 KB versus about 2 KB per checkpoint. Ten checkpoints across 1,000 runs per day write 1 GB versus 20 MB, a 50-fold drop.
  - Nearest: `handoff-documents-are-billed-again-at-every-call`. Here, copies pile up in checkpoint storage while the live state stays the same size.

**Page faults**

- “Splitting one node into three for readability triples checkpoint volume” conflicts with the ten-node example. The run grows from 10 to 12 writes, a 20% increase.
- “Human review required for: 12% of PRs (those with critical findings)” conflicts with `interrupt_before=["post_to_github"]`, which pauses every run that reaches the posting node. The code also routes critical cases to `human_approval` without adding that node.
- “False positive rate: 8% after prompt tuning (reduced from 31% with generic security prompts)” uses a different denominator from the queue calculation. Multiplying by the 120 flagged PRs requires the share of flagged PRs that are false alarms.

## agentic_frameworks/litellm_routing.md
none

**Page faults**

- “by A3        0.0002       =  0.02%” counts arrivals. A3 serves `0.0002 × 0.95 = 0.019%` of requests.
- “expected added latency  =  0.01 x 10s          =  100ms  (mean)” omits the second wait. The two waits before fallback attempts add `0.01 × 10 s + 0.0002 × 10 s = 102 ms`.
- “save 12% of the spend and you served 12% of the calls from Redis instead of a provider.” The page says a cache hit still costs an embedding call. The savings also depend on the completion cost of each hit, so the spend share alone cannot give the hit rate.
- “Why raising the threshold is not free money.” The paragraph describes lowering it, which admits more matches.

## agentic_frameworks/llamaindex.md
none

**Page faults**

- “The bound that converts `N` from model-chosen into engineer-chosen” describes a prompt instruction. The shown code neither checks the count nor discards extra sub-questions.
- “For complex questions: 8 sub-questions × (1 retrieval + 1 synthesis) on a frontier model = $0.80/query.” That prices the eight branches. The page also shows a question-generation call before the split and a synthesis call after the join.

## agentic_frameworks/mastra_typescript.md
none

**Page faults**

- `t_sequential = n x t` omits the cold start, although the page says “cold start is paid once either way.” With four calls of 3.88 s each, the sequential total is `0.12 + 4 × 3.88 = 15.64 s`. The parallel measurement gives the slowest call's duration under the page's model. It does not establish that all four calls took 3.88 s.

## agentic_frameworks/microsoft_agent_framework.md
**Clips**

- **wrong-type-stops-the-build** (A)
  - Heading: Building a Typed `Workflow`
  - Idea: A typed workflow rejects a connection between incompatible executors before any document enters.
  - Rests on: "Edges are typed (`ScanRequest` -> `ScanResult`); wiring `scan`'s output to an executor expecting a different type fails at build time rather than at run time, unlike AutoGen's untyped message-passing runtime."
  - Steps: 1. Slide a document toward the workflow entrance. 2. Bring the square `ScanResult` plug to a round `ScanRequest` socket. 3. The plug stops at the socket and the entrance stays shut. 4. Slide in an executor with a square socket and snap the plug in. 5. Let the document enter and the result cross the link.
  - Numbers: Two message types from the example. The downstream executor is illustrative.
  - Nearest: `new-producer-old-consumer-cannot-read`. Here the connection fails before the first message travels.

**Page faults**

- "`GraphFlow` (also data-flow)" in §3 conflicts with §8, which labels it "Control-flow: an extension over AutoGen's broadcast/event-driven runtime".
- "Edges are typed (`ScanRequest` -> `ScanResult`)" mislabels the shown edge. The only edge carries `ScanRequest`. The `scan` executor emits `ScanResult` after that edge.
- "a matching `@response_handler` resumes execution" conflicts with the example, which decorates `response_handler` with `@executor`.
- "a framework at 1.15.0 minor-version cadence" uses 1.15.0 where the overview and comparison table list 1.26.0.

## agentic_frameworks/openai_agents_sdk.md
**Clips**

- **the-checker-spawns-another-checker** (A)
  - Heading: Pitfall 3: Guardrail that itself uses the same LLM call indefinitely
  - Idea: A checker with its own output guard starts another check before it can return, so unfinished calls stack up.
  - Rests on: "# If quality_checker had output_guardrails=[check_quality], infinite recursion"
  - Steps: 1. Move an answer from the main agent to its checker. 2. Move the checker's verdict toward the return path. 3. Its own output guard sends the verdict into a second checker. 4. Repeat and leave the earlier calls waiting above it. 5. Replay with the checker's guard removed so its verdict returns and the answer leaves.
  - Numbers: One main agent and one checker from the pitfall. Show three nested calls for illustration.
  - Nearest: `handoff-ping-pong-hits-the-turn-cap`. Here each call stays open while a deeper copy starts.

**Page faults**

- "# At runtime: AttributeError when issue_refund accesses ctx.context.subscription_tier" blames the missing `Agent[CustomerContext]` annotation. The runtime value comes from `context=ctx`. The annotation helps the static checker.
- "Output guardrail validates that ticket category matches handoff target (catches misroutes before submission)" is credited with reducing tickets handed to the wrong specialist. §5 says "output guardrails validate only the final output", which comes after the handoff.
- "47% of tickets close without human" uses all tickets as the denominator. The worked example applies 47% to correctly routed tickets, giving `0.96 × 0.47 = 45.12%` of all tickets.

## agentic_frameworks/pydantic_ai.md
none

**Page faults**

- "Agent runs until output matches schema." §5 gives a cap of three retries, so a run can end with a validation failure.
- "constraints that make the historically most common bug *unrepresentable* rather than merely unlikely" overstates the schema. `amount_cents: int` accepts `49` for a $49 refund even though the intended value is `4900`.

## agentic_frameworks/semantic_kernel.md
none

**Page faults**

- "Decomposition applied to a task that needs none is pure overhead, and at volume it is $73,000/year of it." The example includes a final answer turn and gives $0.030 per task, then uses $0.025 in the comparison. With the final turn, the loop costs 6× the direct call, 83.3% of its spend is extra, and the annual difference is `(300 - 50) × 365 = $91,250`.

## agentic_frameworks/smolagents.md
none

**Page faults**

- "Total: 55 LLM calls" counts 55 tool invocations. With one model turn per invocation, the final answer takes a 56th turn.
- The code in that comparison calls `get_capital(c)` twice per country. The shown block makes `1 + 54 + 27 = 82` tool calls for the same work.

## agentic_frameworks/strands_aws.md
none

**Page faults**

- "~$300/day total cost; saves ~150 engineer-hours/day across the team" conflicts with the stated volume and rates. At 200 to 500 alarms per day, `$0.04` per alarm gives $8 to $20 per day. Saving 8 to 12 minutes per alarm gives about 27 to 100 engineer-hours per day.

## agentic_frameworks/structured_outputs_and_instructor.md
**Clips**

- **the-sku-rule-moves-past-extraction** (A)
  - Heading: Common Pitfalls
  - Idea: Moving a business rule after extraction lets the real SKU reach human review instead of sending the same invoice back to the model.
  - Rests on: "A model asked to invent a SKU matching `^[A-Z]{3}-\d{6}$` fails whenever the invoice's real SKU is formatted differently, and retrying cannot help, because the document does not contain what the schema demands."
  - Steps: 1. Feed an invoice into the extractor. 2. Slide its copied SKU into the format gate, where it gets stuck. 3. Send the error back to the extractor and watch the same SKU hit the gate again. 4. Move the gate past the extraction exit. 5. Let the copied SKU leave the extractor and have the gate send it to the human review tray.
  - Numbers: The page's rule requires three letters and six digits. `ABC-123456` is the page's example. `AB-123456` is an illustrative mismatch.
  - Nearest: `retries-fail-on-the-same-documents`. Here moving the same rule changes where the original value goes.

**Page faults**

- "wrong type for int field" describes an output with `"years": "five"`. The expected field is `years_experience`, which is missing from that output.
- "Retry API call (up to max_retries=3)" describes three retries after the first call. The worked example caps the run at three attempts total.
- "paying for 1.3 extractions every time you ask for one" conflicts with the worked mean of `1 + 0.30 + 0.09 = 1.39` calls. The table labels this mean "Expected LLM calls per successful extraction", but it includes runs that fail all three attempts.
- "The 39% cost overhead is the part teams notice." That is the overhead over one call. Against the relaxed schema in the worked example, the overhead is about 32%.
- "# Process all invoices concurrently (rate limit: 50 concurrent)" conflicts with `asyncio.Semaphore(10)`.
- "# Soft validation: flag if amount doesn't match, but don't fail" conflicts with the `pass` branch, which records no flag.
- "8 minutes/day (500 invoices)" uses a daily label for the stated monthly volume of 500 invoices.
- "the time saving would roughly halve" conflicts with the worked review time. At the same time per invoice, 250 reviews take about 23 hours per month. Savings fall from 54.25 to about 40 hours, a drop of about 26%.

## agentic_workflow_patterns/agentic_workflow_patterns.md
**Clips**

- **fast-chunks-land-in-the-wrong-slots** (A)
  - Heading: Pitfall 3: Parallelization with shared mutable state
  - Idea: A merge that trusts arrival order puts each summary under the wrong section when workers finish out of order.
  - Rests on: "What breaks is the mapping from chunk index to result, which silently scrambles any downstream merge that assumes positional order:"
  - Steps: 1. Send three colored sections to three workers. 2. Let their summaries return in order 2, 3, 1. 3. Drop each summary into the next open slot. 4. Slide the original sections above the slots to reveal the mismatches. 5. Replay with section tags that send each summary to its own slot.
  - Numbers: Three sections and finish order 2, 3, 1 are clip inputs. The page supplies the index-based fix.
  - Nearest: `second-message-overtakes-the-first`. Here, the merge assigns the overtaking results to the wrong source sections.

- **wrong-turns-make-the-router-look-cheaper** (A)
  - Heading: Pattern 2: Routing
  - Idea: Sending complex work to the cheap model lowers the bill while adding wrong answers.
  - Rests on: "Cost went down and quality went down together."
  - Steps: 1. Feed simple and complex tickets into a router. 2. Send six simple tickets down the expensive lane and collect the bill. 3. Replay with the same six wrong turns, then divert four complex tickets to the cheap lane. 4. Let those four leave with wrong answers. 5. Put the smaller bill beside the four failed tickets.
  - Numbers: Section 6 uses 60 simple and 40 complex tickets per 100, with rates of $0.15 and $5 per million input tokens. Moving four tickets from expensive to cheap cuts the blended rate from $2.381 to $2.187.
  - Nearest: `wrong-category-hides-the-right-tool`. Here, routing errors move tickets both ways, and the cheaper errors hide the quality loss on the cost dashboard.

**Page faults**

- “A chain succeeds only if *every* step succeeds, so per-step reliabilities multiply:” This requires independence or conditional step rates. If the same 5% of runs fail every step, ten steps each pass 95% of runs and the chain still passes 95%.
- The `T_parallel` formula omits whole waves. At 20 chunks and 8 workers, it gives 6 minutes including the merge. The table correctly gives 7. “As `W` grows, the parallel term goes to zero” also conflicts with the table. It bottoms out at one 2-minute wave.
- “Cost stays the same.” The sectioning table adds a merge and gives `1.05x`. That multiplier is a call-count ratio. The page gives no token counts that establish the same cost ratio.
- The voting row says `5 + 1 synthesis` and `6.00x`. `voting_pipeline` counts votes in Python after five model calls. Section 7 also gives a five-call cost.
- “If the classifier has 90% accuracy and misroutes 10% of simple queries to the expensive model:” With all complex queries correct, the example routes 54 + 40 = 94 of 100 correctly. The 90% applies to simple queries.
- “Each round is 2 calls, so 3 rounds = 6x a single call” conflicts with the worked table, which charges `8x` at `r = 3` and starts at `2x` for `r = 0`. At the cap, the code returns a fresh draft that the evaluator has never scored.
- Pitfall 2 calls its fix a “safe default route”. The page’s `classify_query` returns a `RouteType`; the handlers use string keys. Every lookup in `fixed_router` falls back to the expensive model.
- “Chunk boundary splitting a clause mid-sentence: fixed by overlapping chunks by 200 tokens and deduplicating at merge.” The shown slices never overlap. With eight slices, floor division can also drop up to seven trailing characters.
- “Programmatic gate after parallel extraction: if the merged JSON is missing parties or effective_date, the document is flagged for manual review rather than continuing through the pipeline.” The code calls `classify_risk` with the merged data and has no manual-review branch.
- The cost derivation lists `low-risk summary (haiku, 60% of docs)` at $0.0004, then charges it to medium- and high-risk documents too. Applying it only to low-risk documents gives $0.04514 blended. The shown code has no summary call.

## agents_and_tool_use/agent_cost_and_token_budget.md
**Clips**

- **one-more-token-reprices-the-request** (A)
  - Heading: 4.1 Pricing Reference (2026-10-19)
  - Idea: A single fresh token can push a mostly cached prompt over the threshold and move every billing meter to the higher rate.
  - Rests on: "Haiku 5.5 bills the whole request at the higher row once its prompt, cache reads and writes included, passes 100K tokens."
  - Steps: 1. Feed cached and fresh token stacks into a shared prompt counter. 2. Send both stacks and the generated output through the lower-rate lanes. 3. Replay with one extra fresh token. 4. Let the prompt cross the threshold. 5. Send the full stacks and the output through the higher-rate lanes.
  - Numbers: Use 99,000 cache-read tokens and 1,000 fresh tokens, then add one fresh token. The threshold and fivefold rates come from the pricing table. The split is illustrative.
  - Nearest: `one-more-byte-proves-the-body-is-too-large`. Here, the request goes through and the extra token reprices everything already in it.

- **compaction-cannot-reset-the-counter** (A)
  - Heading: Token-Aware Agent Wrapper
  - Idea: The wrapper shrinks the prompt, but its lifetime input counter stays above the trigger and sends the short history back for compaction on the next turn.
  - Rests on: "When input_tokens approaches 70% of the agent's working token budget, summarize all-but-last-N tool results."
  - Steps: 1. Feed each call’s fresh input into a running counter. 2. Cross the trigger and send old messages to the summarizer. 3. Slide a short summary into their place while leaving the counter where it was. 4. Run one model call and append its tool exchange. 5. Send the shortened history back to the summarizer because the counter is still above the trigger.
  - Numbers: The wrapper uses 70% of 200,000 tokens, or 140,000. In the clip, nine messages become six, then the next tool exchange brings the list back to eight, enough to compact again.
  - Nearest: `compaction-block-takes-the-place-of-old-turns`. Here, the next turn compacts again because the trigger measures lifetime input.

**Page faults**

- “Ten calls, but you paid for 14.5 calls' worth of a flat context.” The $0.870 bill buys 145 calls at $0.006 each. It is 14.5 times the cost of the flat ten-call run.
- “When input_tokens approaches 70% of the agent's working token budget, summarize all-but-last-N tool results.” The wrapper checks lifetime fresh input against 140,000 tokens. Compaction leaves that counter unchanged, and cached input never enters it.
- “Summarize all but the last 4 tool result pairs using a cheap model.” `messages[-4:]` keeps four messages, typically two pairs in this wrapper. `early[:20]` also leaves any remaining older messages out of the summary.
- “Pre-allocate a budget; track usage after every call; terminate with partial result on exceedance.” The wrapper checks spend before the main call, so the call can overshoot. It leaves the compaction call unbilled and returns a budget error string.
- “Start cheap, escalate on confidence threshold or explicit hard-step detection.” The wrapper switches from Haiku to Sonnet after two calls without checking confidence or difficulty.

## agents_and_tool_use/agent_evaluation_and_benchmarking.md
**Clips**

- **the-world-moves-before-the-answer-arrives** (A)
  - Heading: GAIA Benchmark
  - Idea: The same action succeeds in a task that waits and fails in a live simulation because the world changes while the agent thinks.
  - Rests on: "The world keeps moving while the agent thinks, so an agent that reaches the right answer too late fails, and a slow-but-accurate scaffold can score worse than a fast approximate one."
  - Steps: 1. Give two agents the same task and show an open boarding door in both scenes. 2. Let both think while a clock runs. 3. Close the door in the live scene and keep it open in the waiting scene. 4. Send the same boarding action to both doors. 5. Replay the live scene with the action arriving before the door closes.
  - Numbers: The page gives no task deadline. The door and its timing are illustrative.
  - Nearest: `queued-command-meets-new-state`. Here, the same action and delay run against two benchmark worlds, one that waits and one that advances.

- **the-answer-comes-before-the-question** (A)
  - Heading: BrowseComp
  - Idea: An author starts with a verified fact and keeps only questions that hide the search path while leaving an exact answer to grade.
  - Rests on: "If you are building a research-agent eval, write your questions backwards from a fact you have already verified, and reject any question a bare model answers without tools."
  - Steps: 1. Follow a web trail to an obscure fact. 2. Put a copy of the fact in the grader. 3. Carry clues back along the trail and build a question from them. 4. Discard a draft when the fact appears in the first search results. 5. Send a surviving draft to the agent, then slide its answer over the grader’s copy to check the match.
  - Numbers: The page gives 1,266 published questions. It gives no fixed clue count.
  - Nearest: `break-a-passing-repo-and-the-test-is-the-judge`. Here, the author keeps the fact fixed and changes the clues until the shortcut search fails.

- **detours-vanish-from-the-step-score** (A)
  - Heading: Trajectory-Level Evaluation
  - Idea: An agent can take many useless steps and still get a perfect step score because the score leaves those steps out.
  - Rests on: "Watch what the denominator excludes: an agent that takes 9 correct necessary steps plus 30 pointless ones still scores `9/9 = 1.000` on step success rate."
  - Steps: 1. Send two agents toward the same goal. 2. Let one take the direct route while the other loops through side paths. 3. Drop both completed runs into the outcome checker and let both pass. 4. Feed only the necessary steps into the step scorer. 5. Feed every step into the efficiency counter and show the detours pile up there.
  - Numbers: The page gives nine correct necessary steps and 30 detours. The direct run uses nine steps and the other uses 39. Both score 9/9.
  - Nearest: `loop-shows-only-in-the-trace`. Here, even the step-quality score stays perfect because it excludes the steps that waste work.

**Page faults**

- “It is 800 human-written scenarios spread across capability configurations of 200 each” lists five configurations. Five times 200 gives 1,000 slots. The page would need to state where they overlap.
- “Multimodal    517 test instances (617 total with the 102-instance dev split)” gives 619 when added. The Pro breakdown also leaves 858 of its stated 1,865 tasks unaccounted for. The listed public and private counts add to 1,007.
- “1.31% -> 95.00% on Verified is a 72x climb in roughly two years,” starts from a Full score, as the table shows. The claim that “the 33-point drop is what removing the answer key from the training corpus costs” also compares different splits and systems without isolating that effect.
- “the 27-point gap between the agent and the humans who *gave up after two hours*” conflicts with the displayed rates. The gap is 22.3 points against the 29.2% solve rate, or about 26.2 points after adjusting for the 86.4% match rate.
- `pass@2 = 1 - (2/5)(1/5) / ... ≈ 0.84` conflicts with the stated draw from five observed runs. The two failure draws have probabilities 2/5 and 1/4, so the result is 0.90. The later section correctly gives 0.84 for two fresh independent runs.
- “Judging every trace costs more than the agent itself, so judge a fixed slice and accept that you are measuring the population through a straw.” The page’s rates give $240/day to judge all traces and $350/day to run the agent. The $26/day combined estimate also leaves out the nightly judge call and safety run shown in the code.
