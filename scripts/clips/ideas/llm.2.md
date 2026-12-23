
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

## agents_and_tool_use/agent_memory.md
**Clips**

- **off-type-memories-take-the-slots** (A)
  - Heading: 14. Case Study: Personalized Learning Tutor with Episodic Memory
  - Idea: Learning-style facts take slots from algebra mistakes in a shared search, then separate lookups give each memory type its own path.
  - Rests on: "Separating episodic, semantic, and procedural stores improved retrieval precision from 71% to 89%."
  - Steps: 1. Feed mistake, profile, and teaching cards into one index. 2. Send in an algebra query. 3. Slide a profile card into a result slot and leave a matching mistake behind. 4. Sort the cards into three stores. 5. Send each lookup to its own store. 6. Join the returned cards at the tutor.
  - Numbers: Section 14 reports 71% and 89% precision, an 18-point gain. The code asks for up to 5 struggles and 3 strategies and loads one profile by key.
  - Nearest: `the-query-takes-three-roads`. This clip shows an off-type card taking a result slot before the stores split.

**Page faults**

- "After ~10 tool calls in a long session, a 128K working budget is exhausted." With the stated sizes, 7 calls fill 122K and 8 fill 132K. The eighth crosses the limit.
- `final context = 1,000 + 42,000 + 2,000 = 45,000 tokens` assumes the memory can fill its 2,000-token allowance. The code uses `memory_budget - mem_tokens > 0`, so it admits at most 1,999 memory tokens and reaches at most 44,999 input tokens.
- "Retrieval quality silently drops by 60% and nothing in the code reports it." The 60% is the cut from a 5,000-token cap to a 2,000-token allowance. The example gives no retrieval quality score.
- "Privacy-first design: student memory is scoped by `(student_id, subject)`." The vector reads and writes include `student_id` but no `subject` filter or metadata. Mentioning the subject in the search text does not enforce that scope.
- "At 50+ sessions the full-history approach is not merely expensive" leads into a claim that it must split or truncate a call. The calculation gives 240,000 input tokens **per session**. It gives no token count for any one call.

## agents_and_tool_use/agent_reliability.md
**Clips**

- **timeout-waits-for-the-worker** (A)
  - Heading: Tool Call Timeouts
  - Idea: The synchronous wrapper reaches its timeout, then must wait for the worker before the error can reach the agent.
  - Rests on: "Every tool call must have a timeout."
  - Steps: 1. Send a tool call from the agent to the worker. 2. Keep the worker busy past the timer. 3. Move a timeout error toward the agent. 4. Hold it at the executor exit while the worker runs. 5. Let the error reach the agent when the worker finishes.
  - Numbers: The synchronous wrapper sets a 30-second wait and uses 1 worker. Its executor exit waits for the worker to finish.
  - Nearest: `waiter-leaves-shielded-work-runs-on`. Here the waiting caller stays blocked after the timer fires.

**Page faults**

- "Assumes independence; correlated failures are worse" is too broad. If two 90%-reliable steps always share the same outcome, both succeed 90% of the time. Independent steps both succeed 81% of the time.
- `min(multiplier x 2^(i-1), max) + jitter` gives 2 seconds before attempt 2 with a multiplier of 1. The worked example gives 1 second. Its exponent is `i-2` for the waits shown, and the Section 6 code adds no jitter. `stop_after_attempt(3)` gives two waits, so the `4s` wait in the code comment never runs.
- "Execute a tool with a hard timeout." The async wrapper can wait past its limit for cancellation to finish. The synchronous wrapper also waits for its worker when it exits the `with` block.
- "Exactly one probe call allowed." The `HALF_OPEN` branch admits every caller, and each admitted call can retry. The breaker also counts failed retry groups, so five failed groups can send fifteen tool calls before opening.
- `every task retries 3x against a dead tool, forever, for the full 2 hours` conflicts with `1000 tasks x 10 attempts`. Three total attempts give 3,000 calls. Three retries after an initial attempt give 4,000.
- `10,000 retries/second` counts attempts across the whole cohort. With 1,000 agents and fixed 1-second waits, each retry wave has up to 1,000 calls. The 500-agent example repeats the error, and `8x lower peak` compares window averages. The 1, 2, and 4 second waits also cover only three retries.
- "If the agent has called the same tool with the same arguments twice (or if the last N actions are identical), the agent is stuck in a dead loop." Pitfall 4 gives a valid repeat. Its suggested sequence index would also make each fingerprint unique, hiding actual repeats.
- "For agents that take irreversible actions (file writes, API mutations), checkpoint state before each action and roll back on failure." Section 6 says restoring the checkpoint changes only agent state. An external write needs an inverse, and `send_email` has none.
- "Compression and TTL are the two knobs that act after the write has already happened." The 60 MB/day calculation uses checkpoints compressed before the write. TTL acts on stored data.

## agents_and_tool_use/agent_skills_and_progressive_disclosure.md
none

**Page faults**

- "Nothing is loaded until something requests it, and nothing stays loaded once it is not needed." Section 3 says metadata is always resident. Section 6 says an activated body stays in context for later calls.
- "Progressive disclosure is what lets the size of the catalog grow without the per-turn cost growing with it" conflicts with the `N x 100` metadata charge in Sections 5 and 6.
- "five defined frontmatter fields" omits `allowed-tools`. The table lists five other fields and this sixth, experimental field.
- "Seven pitfalls" counts eight headings when `(b')` is included.
- "the remaining cost only shows up on the sessions that actually need it" overlooks the 1,200-token charge on idle sessions.
- "Even the WORST case the new architecture ever pays -- a session that triggers a skill and pays its full Level 2 body -- still beats the old flat tax by 96%." Section 6 allows three active skills. At its 5,000-token sizing per body, `1,200 + 3 x 5,000 = 16,200`, about 89.3% below 152,000, before resource reads.

## agents_and_tool_use/agent_ux_patterns.md
**Clips**

- **parked-run-pages-the-user** (A)
  - Heading: Detached Runs: the Same Patterns With Nobody Watching
  - Idea: A detached run waits at a gate and sends a notification that carries enough detail for the user to answer.
  - Rests on: "So the detached contract is: the run must be able to park indefinitely without timing out, every park must emit a signal, and the signal must carry enough context to answer from the notification itself."
  - Steps: 1. Close the terminal while the run keeps moving. 2. Stop the run at an approval gate. 3. Show the request stall at the closed terminal. 4. Replay the stop and send a copy of the action to the user's phone. 5. Send the reply from the phone to the waiting run. 6. Let the run continue.
  - Numbers: The attended example waits 60 seconds per gate. The detached design specifies no expiry.
  - Nearest: `approval-gate-pauses-and-resumes`. This clip shows the notification reaching a user after the live UI closes.

**Page faults**

- "Surface chain-of-thought tokens via SSE as they arrive." Section 6 shows that the modes in the example return progress updates, a reasoning summary, or neither.
- "Add a UI test that asserts at least one progress event per tool call" assumes the model always emits an update. Section 6 says it emits at most one, which permits zero.
- "the agent re-plans around 5 phantom refusals." Five full 60-second waits fit in five minutes only if the first starts when the user leaves and there is no time between gates.
- `Zero observed against 5.2 expected -> the real g here is above 0.80.` Zero can occur even with an expected count of 5.2. The baseline is also one incident within a week, which does not establish a steady rate of one per week.
- "Approval gates eliminated production incidents entirely" exceeds the reported result of zero **unauthorized destructive actions** over six months.

## agents_and_tool_use/agents_and_tool_use.md
none

**Page faults**

- `p^(1/n) = the n-th root of p^n` gives the wrong root. If `p` is per-step success, the `n`th root of `p^n` is `p`. Take the root of the target end-to-end rate to find the required per-step rate.
- “Wait twice as long after each failure, never longer than the cap, and pick a random point inside that window so you do not retry in lockstep with everyone else.” The retry window doubles up to the cap. A sampled wait can be shorter than the last one.
- The “5 attempts” example counts five waits. Five total attempts have four waits, so the maximum is `1 + 2 + 4 + 8 = 15s` and the mean is `7.5s`. The stated `23s` and `11.5s` are for five retries.
- “Verified in code before executing tools.” `validate_diagnosis` checks for three tool names. The prompt requires at least four calls, and `run_incident_agent` never calls the validator or the approval gate before executing tools.

## agents_and_tool_use/computer_use_and_browser_agents.md
**Clips**

- **canvas-target-takes-the-vision-path** (A)
  - Heading: Grounding Pipeline
  - Idea: A chart mark missing from the accessibility tree sends the agent through the screenshot path for one action.
  - Rests on: "The accessibility tree path is preferred (structured, reliable); the vision model fires only for canvas elements or custom widgets where the DOM offers no labels."
  - Steps: 1. Show a page with two buttons and a chart. 2. Copy both buttons into a tree panel while the chart mark stays on the page. 3. Send the target marker into the tree panel and show it come back without a match. 4. Send a screenshot to the vision model and bring a coordinate back to the cursor. 5. Click the chart mark, then send the next button action through the tree.
  - Numbers: Section 4.1 puts the fallback at step 4. Section 14 uses the tree for 95% of interactions and names D3.js charts as the fallback case.
  - Nearest: `button-moves-between-screenshot-and-click`. Here the target stays put and only the screenshot path can see it.

**Page faults**

- `0.85^8 = 27.3%` rounds to `27.2%`. The unrounded result is about `27.249%`.
- “Every action costs one full model call plus the physical time a browser needs to catch up” conflicts with `computer_use_loop`, which can execute several actions from one model response.
- “Verification step after every write action” conflicts with the semantic retry branch. A successful retry adds a log entry but skips both verification and the step counter.
- “vs. manual QA: 16 hours for 200 scenarios (2 engineers × 2 days)” gives 16 elapsed work hours if both engineers work in parallel. At eight hours per day, the labor is 32 engineer-hours.
- “Cost per full suite run: $28” gives `200 × 8 × $0.018 = $28.80`, or `$29` rounded to the nearest dollar.

## agents_and_tool_use/durable_long_running_agents.md
none

**Page faults**

- “never re-execute completed work, never lose in-flight tool results” conflicts with `execute_tool`. If the worker crashes after the external call and before `cache.set`, the result can be lost and the call can run again.
- “With checkpoints every `k` steps and a crash landing uniformly at random, you re-execute `(k-1)/2` steps on average.” This counts completed steps. For 24 steps it gives 11.5, while the table's 12 includes partial work. By that same elapsed-time measure, per-step checkpoints can still lose part of a step.
- The LangGraph checks use `state["cost_usd"] > 5.00` and `state["iteration"] >= 50`, but each model turn replaces the cost with one call's cost and sets the iteration to `1`. In the Temporal example, `cost` starts at `0.0` and never increases.
- `1 + 2 + 4 = 7` seconds of backoff needs three retries. `maximum_attempts=3` permits two retries, for `1 + 2 = 3` seconds at the stated delays.
- The `0.95` retry row gives `0.99987`. `1 - 0.05^3 = 0.999875`, which rounds to `0.99988` at five decimal places.
- “A 30-day onboarding agent polling every 10 minutes crosses it in under a week.” At the page's rates, the 50 MB hard limit arrives after about 29.6 days. The 10 MB warning arrives after about 5.9 days.
- “without it, 70% of workflows hit context limit at iteration 35” conflicts with the worked example, which reaches the 140K trigger at iteration 35 and the 200K limit at iteration 50. Reaching 200K at iteration 35 implies about 5,714 tokens per iteration.

## agents_and_tool_use/function_calling_and_tool_design.md
none

**Page faults**

- “Guaranteed valid JSON matching schema with strict=true” conflicts with the `extract_person` example. Its schema omits `additionalProperties: false`, which the page lists as required.
- “On those models, get the extraction guarantee from `auto` plus `strict: true` with one tool and a prompt that asks for it, or from structured outputs.” The page defines `auto` as letting the model decide whether to call a tool. Strict mode constrains the arguments if a call occurs.
- “eliminating argument hallucination” overstates strict mode. The travel schema accepts any string as `departure_date`, and `confirm_flight` has no date field. Schema validity alone cannot confirm that the model chose the intended booking details.
- “Triangular number: total result payloads billed across all N calls” conflicts with the message exchange, where the first model call sends no tool results. Ten model calls carry `0 + 1 + ... + 9 = 45` result payloads, or `$0.576` at the stated price. The quoted `$0.704` includes the final model call after the tenth tool result.
- “Booking error rate: 0.02% (eliminated wrong-tool booking via description disambiguation)” conflicts with the later definition of 0.02% as wrong-tool bookings per attempt. The example counts one wrong booking per day and then calls it a blocked error.

## agents_and_tool_use/generative_ui_and_agent_ui_protocols.md
**Clips**

- **parent-waits-for-its-child** (A)
  - Heading: 6.4 A2UI: Catalog-Validated Surface Messages
  - Idea: Check each component as it arrives, then check the links once the whole tree has arrived.
  - Rests on: "Streaming adds one wrinkle: a child id may arrive in a later `updateComponents` than its parent, so validate the **settled** tree at a stable boundary (end of the model's block) and check per-component property rules incrementally."
  - Steps: 1. A parent card slides from the stream into the renderer. 2. Its link reaches an empty child slot. 3. In one lane, an early tree check ejects the card. 4. In the other, the card passes its own field check and waits. 5. The child slides into the slot. 6. The end marker reaches the tree check, and the linked cards move onto the screen.
  - Numbers: Two illustrative updates, one parent and one child, from the arrival order in section 6.4.
  - Nearest: `wrong-type-stops-the-build`. Here a later message fills a valid reference that was still empty.

- **one-missing-answer-holds-the-resume** (A)
  - Heading: 6.3 Interrupts: Approve With Edits
  - Idea: A new run can resume only when its input accounts for every open interrupt.
  - Rests on: "The consumer must cover **every** open interrupt in the next input, on the same thread, and the server validates before acting."
  - Steps: 1. Two approval cards leave the first run as it closes. 2. The user approves one card. 3. The reply reaches the resume gate with one slot empty and bounces back. 4. The user cancels the other card. 5. Both replies travel in one packet, fill the two slots, and open the new run.
  - Numbers: Two illustrative interrupts. Section 6.3 requires one reply per open ID, and section 10.5 specifies `cancelled` for abandoned ones.
  - Nearest: `interrupt-ends-the-run-and-a-new-one-resumes`. Here one missing reply blocks the whole packet, and a cancellation fills the missing slot.

- **approval-card-reads-the-action** (A)
  - Heading: 10.2 Confirmation Built From Model Prose
  - Idea: The host fills the approval card from the same tool arguments it will execute.
  - Rests on: "If the displayed values and the executed values come from the same structured object, a prompt-injected narrative cannot disagree with the action."
  - Steps: 1. The model sends a file archive note down one lane and refund arguments down another. 2. The note fills the approval card while the refund waits at the tool gate. 3. Freeze with the file icon on the card and the cash icon behind the gate. 4. Rewind and send a copy of the refund arguments into the card. 5. The note slides into a separate panel, and the card and gate now show the same refund.
  - Numbers: Three files and a refund amount of 480, from the drill in section 14.1.
  - Nearest: `draft-changes-after-the-yes`. Here the two descriptions diverge before approval because they arrive from different sources.

**Page faults**

- “The two invariants worth enforcing in code are *brackets always close* and *exactly one terminal event*.” If the source ends with `tool_id` still set, the normal path emits `RUN_FINISHED` without `TOOL_CALL_END`.
- “The `+` button on a passenger stepper writes `/outbound/pax` locally and sends nothing.” The sample has no stepper. It also references `submit_label` without defining it, so its own tree check rejects it.
- “No network at all unless declared and allowed.” `build_csp(None, ...)` emits `connect-src 'self'`. The stated default is `connect-src 'none'`.
- “The `[:200]` on the error message is deliberate: a `RunError` goes to the browser, so never forward a raw exception string with internal hostnames or SQL.” A hostname or SQL in the first 200 characters still goes to the browser.
- “If the displayed values and the executed values come from the same structured object, a prompt-injected narrative cannot disagree with the action.” The separate model note can still disagree. The structured object keeps the card fields and the action in sync.

## agents_and_tool_use/plan_and_execute.md
**Clips**

- **only-leaf-tasks-reach-the-executor** (A)
  - Heading: Hierarchical Task Network (HTN) Decomposition
  - Idea: A goal splits into subgoals, only leaf tasks go to the executor, and results join at each subgoal.
  - Rests on: "An HTN with branching factor `b` and depth `d` has `b^d` leaves, and only leaves become executor calls."
  - Steps: 1. A dashboard goal branches into two subgoal cards. 2. Three task cards fan out from each subgoal. 3. The six task cards cross to the executor while the goal and subgoals stay on the plan. 4. The results travel back up to their own subgoal. 5. Each group joins for a check, then sends its result to the dashboard goal.
  - Numbers: Two subgoals with three tasks each give six executor calls, from the dashboard tree in section 6.
  - Nearest: `paths-multiply-at-each-hop`. Here only leaves cross into execution, and their results join at their own subgoal on the way back.

**Page faults**

- “27 leaves gives `0.85^27`, which rounds to `0.013`.” `0.85^27` is about `0.01243`, which rounds to `0.012` at three decimal places.
- “At `p = 0.85` a 5-step task is a coin flip you mostly win” conflicts with the table's `0.85^5 = 0.444`. The task fails 55.6% of the time.
- “Every iteration calls `execute_step()` once and `should_replan()` once” counts function calls. On a failed step, `should_replan()` returns before calling the model. The stated `1 + 2N + 2R` model-call count overcounts those checks and leaves out synthesis if synthesis calls a model.
- “Bounded by `max_replan = 3`” conflicts with the section 5 check `state["replan_count"] > 3`, which allows a fourth replan. That router also checks plan exhaustion before failure, so a failed last step goes straight to synthesis.
- “LangGraph Plan-and-Execute Pattern” passes `state["completed_steps"]`, a list, to `execute_step()`. That helper reads `context["summary"]`, which needs a dict.
- “Its advantage grows linearly with plan length” holds for dollar savings, which grow by $0.048 per step. The stated price ratio approaches 25.
- “The first executor action is always `git_commit("pre-migration snapshot")`.” The case diagram starts execution with `read_file("payments/core.py")`.
- “The planner cannot hallucinate a `deploy_to_production` step because that tool does not exist.” The case calls `validate_plan()` to reject invented tools after the planner emits them.
- “The replanner receives the failure details and adds targeted fix steps before re-running tests.” In `migrate_module()`, `for step in plan` keeps walking the original list after `plan` is assigned a replacement. The new steps never run.

## agents_and_tool_use/react_and_reasoning_patterns.md
none

**Page faults**

- “Voting amplifies a model that is already better than a coin flip and does nothing for one that is not.” With five independent votes at `p = 0.4`, accuracy drops to 31.7%, the complement of the page's 68.3% at `p = 0.6`.
- “The other 35.3% of cases fail to reach supermajority and escalate to a human reviewer.” That share includes wrong supermajorities. With two possible answers, 2.9% reach a wrong 5-of-7 verdict and 32.4% escalate.
- “Pruning is what converts `B^D` into `B x D`.” The page's own `B x D` count is for beam width 1. With the recommended top 3 and `B = D = 5`, the search still scores `5 + 4 × 3 × 5 = 65` candidates, above the stated 50-call cap even before separate generation calls.
- “`A x N(N+1)/2`” counts one more read than the `N` loop calls. Those calls see 0 through `N - 1` prior blocks. At 800 tokens per block and 10 calls, that is 36,000 input tokens. A separate full-history synthesis call adds 8,000.
- “At step 8 of 15, the system injects "You have 7 steps remaining. Prioritize answering the core question."” The code fires after `int(15 × 0.6) = 9` completed steps and reports six left.
- “The executor checks if the last SQL query is a substring of any prior query.” The code checks `similarity(query, prior) > 0.85`.

## agents_and_tool_use/reasoning_models_vs_scaffolds.md
**Clips**

- **root-cause-search-folds-into-one-call** (A)
  - Heading: 14. Case Study: Retiring a Tree-of-Thoughts Root-Cause Layer (illustrative composite)
  - Idea: Root-cause selection moves into one thinking call while log retrieval, posting, and real tests run through the scaffold.
  - Rests on: "The step that kept its external search kept it for a reason that has nothing to do with reasoning depth: a real test run is ground truth a forward pass cannot manufacture, no matter how long it thinks."
  - Steps: 1. An alert enters the scaffold, which fetches a log bundle. 2. The bundle enters a search tree, and candidate cards travel out for scores. 3. The surviving card reaches the posting tool. 4. Rewind and send the same bundle into one thinking call, then pass its recommendation to the posting tool. 5. Candidate fixes still travel to a sandbox, and test results come back to pick a fix.
  - Numbers: Section 14 counts seven generation calls plus 21 evaluation calls for the old root-cause search, versus one thinking call.
  - Nearest: `one-code-block-replaces-many-tool-calls`. Here one call absorbs the search over supplied logs. Actions and tests still cross the model boundary.

**Page faults**

- “Inside one forward pass” conflicts with the page's description of thinking as generated output tokens. One API call can contain many decoding steps.
- “A real cost ceiling and a durable audit log” overstates the code. The spend check runs before each call, so that call can take the total over the limit. The log is an in-memory list that disappears on restart.
- “North of $1.00, 50x+ the median” exceeds the stated cost of thinking alone. At $20 per million output tokens, all 32,000 output tokens cost $0.64. Reaching $1.00 also takes 90,000 input tokens at $4 per million, or more calls.
- “Unbounded per call (Section 9)” conflicts with the examples' `max_tokens` limits.
- “Any single "yes" routes to the thin scaffold” conflicts with “Two of three answers pointed at "this step could run bare,"” as the reason for the case decision. The audit answer was yes, so the stated rule keeps the audit in the scaffold around the single reasoning call.

## agents_and_tool_use/reflexion_and_self_correction.md
**Clips**

- **a-question-mark-spoils-a-correct-answer** (A)
  - Heading: 4.4 Sycophancy and When Self-Correction Backfires
  - Idea: A vague challenge can send a correct answer back for revision and bring back a wrong one.
  - Rests on: "It then produces a different answer, often less correct than the original, simply because it was pressured to change."
  - Steps: 1. An answer card passes a calculator check. 2. A question-mark bubble reaches the model and sends the same card back for revision. 3. A replacement card comes out and fails the same calculator check. 4. Rewind and send the calculator result with the challenge. 5. The passing card stays in the answer slot.
  - Numbers: Section 4.4 reports that GPT-4 changed its answer 32% of the time when challenged. The clip follows one illustrative switch from right to wrong.
  - Nearest: `agent-reverts-code-to-match-a-stale-test`. Here a question alone triggers the change, while the same check continues to pass the first answer.

**Page faults**

- “Reflexion improves HumanEval pass@1 from 80.1% to 91.0% on GPT-4” conflicts with the glossary. The glossary assigns 80.1% to `pass@1` and 91.0% to `pass@k`.
- “`10.9 / 19.9 =  -54.8%`” has the wrong sign. The error reduction is positive 54.8%.
- “`20 min/script`” is called the “midpoint” of 15 to 30 minutes. The midpoint is 22.5 minutes. The 30.7-hour result uses the separate 20-minute estimate.
- “Average extra cost per task: $0.04 (2 extra Sonnet calls for actors + 1 Haiku call for reflector)” conflicts with the attempt table's 1.57 to 1.64 total actor calls per task. That is 0.57 to 0.64 extra actor calls, with the same number of reflections when each retry gets one.
- “Retries 2 and 3 look four times weaker than retry 1 on the points column (+7 versus +16)” compares totals with a ratio of `16 / 7 = 2.29`. The 43.8% residual clearance is also for both retries together. The table gives no per-retry rate for either.
- “After N failures the actor returns best attempt with caveats.” The code returns the last failed attempt, with no comparison and no caveat in the return value.

## agents_and_tool_use/sandboxed_code_execution.md
**Clips**

- **file-stays-in-the-first-box** (A)
  - Heading: 4.5 Provider-Hosted Sandboxes (no sandbox to provision)
  - Idea: A file stays in the sandbox that wrote it until the agent passes its contents to the other sandbox.
  - Rests on: "If you offer the hosted tool *and* your own Bash tool in the same request, Claude is in a multicomputer environment — two filesystems, no shared state — and will sometimes write a file in one and try to read it from the other."
  - Steps: 1. Send a write call into the hosted sandbox. 2. Drop a file into its folder. 3. Send a Bash read to the same path in the other sandbox. 4. Return an empty file slot while the first box still holds the file. 5. Carry the contents out in a hosted tool result. 6. Pass them into Bash and write a copy there.
  - Numbers: Two filesystems from 4.5. One file for the clip.
  - Nearest: `tool-writes-to-a-copy-of-the-dict`. Here two tools use separate filesystems, and a result carries the missing data across.

**Page faults**

- "`k = floor(60 / 30)      =  2 executions max inside one sandbox`" counts 30-second slots. Three 10-second calls can fit. Two full 30-second calls leave zero time for the retry to start.
- "`# Network call fails (no egress configured)`" conflicts with "Network enabled by default (can restrict with allowlists)". The example sets metadata and leaves egress at its default.
- "`# Truncate output to prevent token flooding (50KB limit)`" slices 50,000 characters and can append a notice. At four UTF-8 bytes per character, the slice alone can be 200,000 bytes.
- "`# {"mean": 24.216..., "median": 25.65, "stdev": 5.81}`" gives the wrong sample standard deviation. The six values give `sqrt((3833.03 - 145.3² / 6) / 5) ≈ 7.93`.
- "`# Returns 10MB → consumed as LLM tokens → $5 wasted, context overflowed`" conflicts with the worked example. By its estimate, 2.5M tokens exceed the 1M window. The $5 is what those tokens would cost if accepted.

## agents_and_tool_use/subagents_and_delegation.md
none.

**Page faults**

- The `75s` row gives `2.09x` against a fixed `180s` baseline. Running the same six workers in series takes `5 × 30 + 75 = 225s`, so the speedup is `225 / 86 = 2.62x`. The `45s` row is `195 / 56 = 3.48x` on the same basis.
- "the cap is never overshot by a full iteration" conflicts with the check `tokens_used > token_budget`. At exactly 30,000 tokens, the worker can make another call and add its full usage. An eighth call can cross the cap and return a result before any further check. The 150,000 tokens and $0.45 are estimates, and `max_tokens=4096` caps only synthesis output.
- "The `8.57x` blowup matching `N = 8` is the tell" uses `$0.60 / $0.07`. Against the stated $0.04 target, the ratio is `15x`. Neither ratio alone identifies what drove the cost.

## agents_and_tool_use/tool_selection_at_scale.md
**Clips**

- **no-category-opens-the-full-catalogue** (A)
  - Heading: Design a Tool Selection System for an Enterprise DevOps Agent
  - Idea: When every category falls below the confidence threshold, the query bypasses the category filter and searches every tool.
  - Rests on: "Fallback: if classifier confidence score < 0.5 for all categories, skip classifier and run RAG across full 380-tool catalogue (k=15)."
  - Steps: 1. Send a query to the category gate. 2. Open one category and send its tools to the search stage. 3. Send a second query to the gate and keep every category door shut. 4. Swing that query onto the path to the full catalogue. 5. Pull the matching tool from a shelf outside the first category and send it to the agent with the shortlist.
  - Numbers: The case study gives 380 tools, a 0.5 threshold, 12 tools on the usual path, and 15 on fallback.
  - Nearest: `wrong-category-hides-the-right-tool`. Here a low-confidence query takes a path around the category gate and can recover a tool from outside the shortlist.

**Page faults**

- "This handles out-of-distribution queries at 96% token overhead instead of 100%." The fallback uses `15 × 280 = 4,200` tool tokens versus `12 × 280 = 3,360`, or 25% more. With the same 1,140 fixed tokens, the total rises from 4,500 to 5,340, or 18.7%.
- "That `0.846` is the ~85% recall reported in the Section 8 table" combines category accuracy and final tool choice. By Section 8's definition, recall measures whether the correct tool is shown. If the chosen category exposes all its tools, that figure is 94%.
- "Delete the fallback and Recall@12 drops to roughly 93%." The page gives no recall for a run with fallback disabled. The calculation assumes 99% conditional retrieval recall and uses top-category accuracy as the chance that the right tool survives routing.
- "Spending 15ms once to delete 98% of the tool block is why the RAG row dominates the naive row on every axis except implementation effort." The table gives naive listing 0 ms added latency and 100% tool inclusion, versus 5 to 15 ms and about 95% for RAG.
- "the same four fields `embedding_text()` concatenates in 6.2." The helper includes tool name, tool description, and parameter names. It omits parameter descriptions.
- "Stale embeddings after schema update" shows a description-only edit. `compute_schema_fingerprint()` hashes only `tool.parameters`, so the shown fix skips the rebuild.
- "`return retrieved`" can return duplicate tools in the sample. It asks FAISS for five results from a two-tool index. The missing results are `-1`, which passes `i < len(self.tools)` and selects the last tool again.

## agents_and_tool_use/tree_of_thoughts_for_agents.md
**Clips**

- **unfinished-path-beats-the-verified-goal** (A)
  - Heading: 6. How It Works - Detailed Mechanics
  - Idea: A path can pass the goal check and still lose to an unfinished path with a higher score.
  - Rests on: "Returns the best path found and its value."
  - Steps: 1. Fork two paths from the root. 2. Copy the higher-scoring path into the best-path slot. 3. Extend the other path until it reaches the goal. 4. Send it through the goal check, then stop it at the score comparison. 5. Return the saved path, which still ends short of the goal.
  - Numbers: Use 9 and 8 as example scores on the page's 1 to 10 scale. Both clear the default threshold of 4.
  - Nearest: `beam-cuts-the-branch`. Here the goal path survives pruning and passes verification. The final score comparison keeps it out of the answer.

**Page faults**

- "`28 calls maximum.`" omits `is_goal()`. With defaults, there can be three checks before depth 2, three before depth 3, and three on the final beam. The maximum is `7 + 21 + 9 = 37`.
- "`# Track best solution seen so far`" conflicts with the code. Any high-scoring partial path can take `best_path` before verification. A verified path replaces it only if its score is higher.
- "`BFS with depth=5, branching=5 => 5^5 = 3,125 leaf paths, ~4,700 LLM calls.`" has the right counts. The function uses DFS because `expand()` follows each child to the bottom before it visits the next sibling.
- "`pruning_threshold=5.0` discards the bottom half of candidates immediately" conflicts with `score < pruning_threshold`. The cutoff can discard none, some, or all of the candidates.
- "Typical run: 4+4+4=12 generate, 4+12+12=28 evaluate, 3 dedup checks = ~43 calls." One generation call returns four thoughts. The stated beam uses `1 + 3 + 3 = 7` generation calls, or `7 + 28 + 3 = 38` with the other counts as written. At $0.002 per call, that is $0.076.
- "At depth 2, the 3 surviving depth-1 nodes are independent — their 4*3=12 candidate generation calls can run concurrently with `asyncio.gather`." Three generation calls return 12 candidates. The 12 calls are evaluations, which can run once their candidates arrive.

## ai_applications/ai_applications.md
**Clips**

- **note-sentence-jumps-to-its-audio** (A)
  - Heading: Abridge: Ambient Scribe with Linked Evidence
  - Idea: Selecting a note sentence jumps straight to the part of the visit recording that supports it.
  - Rests on: "Abridge records the visit, drafts the note inside Epic, and links every sentence of the draft to the part of the conversation it came from."
  - Steps: 1. Draw a waveform as the visit takes place. 2. Move two pieces of the waveform into view next to their draft sentences. 3. Select one sentence in the note. 4. Jump the playback cursor from the start to its waveform segment. 5. Select the other sentence and jump to its segment.
  - Numbers: Two sentences and two spans for the clip. The page gives no span lengths.
  - Nearest: `see-figure-12-pulls-figure-12`. Here the clinician uses each sentence as a seek control in one continuous recording.

- **contract-clauses-line-up-for-review** (A)
  - Heading: 4.2 Legal
  - Idea: Clause extracts line up across contracts so a playbook exception can go into the memo with a path back to its source.
  - Rests on: "The product shape has moved from a chat box to multi-step workflows over a matter's whole document set: run the same extraction prompt over thousands of documents in a vault (Harvey's Vault does this), assemble a diligence table with one row per contract and one column per clause, flag deviations from the firm's playbook, then draft the issues memo with citations back to the cell and page."
  - Steps: 1. Feed three contracts through the same extractor. 2. Slide each extract into its contract row and clause column. 3. Move a playbook rule down one column and flag the clause that differs. 4. Carry the flagged cell into the memo with its source link. 5. Follow the link back through the cell to the marked contract page.
  - Numbers: The page gives one row per contract, one column per clause, and thousands of documents. The clip uses three contracts and two clause types.
  - Nearest: `fast-chunks-land-in-the-wrong-slots`. Here the grid lines up corresponding clauses across contracts for a playbook check, and a flagged cell carries its source into the memo.

**Page faults**

- "At $500/hr, this is $20,000 per contract and $20 million per year." At 1,000 contracts per month, that is $20M per month and $240M per year. The row `Annual savings                  —             $18.375M` lists monthly savings. Its annual equivalent is $220.5M.
- The table gives `3.25 hours` after AI. Its two stages total `3 hours + 25 minutes = 3 hours 25 minutes` if run in series. At the stated $500 per attorney-hour, the three attorney-hours cost $1,500, plus any AI cost.
- "`no material issue missed`" conflicts with the 99% critical issue capture rate. An exact 99% rate leaves 1% missed.
- "The 13% false positive rate on risk flags creates attorney review overhead." From 87% precision, 13% of **flags** are false. The false positive rate needs the number of **all benign clauses** as its denominator.
- `FDA clearance: Any "clinical decision support" software → FDA 510(k) or De Novo` conflicts with the next line, `Risk-based: low risk (informational) → no clearance needed`.
- "A new drug interaction warning (metformin + new GLP-1 agonist) was issued by the FDA on a Monday; the RAG index was not updated until Sunday (7-day lag)." Monday to Sunday is six calendar days. Counting both dates gives seven dates.
- The dosage example labels the answer wrong. Its claimed amount totals `500 × 2 = 1,000 mg/day`, which falls inside the page's own stated range.
- "`# over-retrieve for filtering`" describes a filter the code lacks. It warns on stale results and still adds each one to `fresh_results`.

## ai_regulations_and_compliance/ai_regulations_and_compliance.md
**Clips**

- **hidden-mark-becomes-a-visible-notice** (A)
  - Heading: 4.5 China Generative AI Regulations (2023)
  - Idea: A platform reads a mark inside a file, shows a notice beside it, and adds a mark for the next platform.
  - Rests on: "Content-distribution platforms must read the metadata, show a visible notice when content is AI-generated or declared or suspected to be, offer users a declaration function, and add their own propagation metadata."
  - Steps: 1 The generator puts a mark inside an image file. 2 The file moves to a sharing platform. 3 The platform reads the hidden mark and puts a visible badge beside the image. 4 It adds its own mark inside the file. 5 The file moves to a second platform, where the marks travel with it and a visible notice appears.
  - Numbers: Two label types in §4.5. One image and two platforms illustrate the flow.
  - Nearest: `image-crosses-without-its-signature` follows a file that loses its signature. Here the platform reads the hidden mark, turns it into a visible notice, and adds a mark for the next hop.

**Page faults**

- “Total maximum exposure: up to 6% of global annual turnover” conflicts with the stated ceilings. If one AI Act ceiling and one GDPR ceiling stack as described, 3% + 4% = 7%.
- “The practical design is one incident pipeline that meets the shortest clock (72 hours) and one published framework that satisfies both texts and the EU GPAI Code of Practice's safety and security chapter.” The preceding table gives California a 24-hour clock for imminent harm.
- “No specific EU AI Act obligations” conflicts with §1, which says the Art. 4 literacy duty applies regardless of risk tier.
- “For pure software services: registration suffices.” The same section also requires conformity assessment, technical documentation, and human oversight for high-risk systems.
- “refuse to ship if that gap is wider than 10 percentage points.” The release check uses `< 0.10`, so it also blocks a gap of exactly 10 points. The quarterly check lets that value pass.
- “Only if EVERY candidate in the best-treated group is selected.” That is when the two cutoffs coincide. The table already shows both gates passing at a 30% base rate for ratios of 0.94 and 0.91.
- “Total fines: >€60 million across EU jurisdictions.” The three listed EU fines sum to exactly €60 million. The UK fine is listed separately.
- “Additionally: GDPR Art. 22 applies because hiring decisions are decisions with "significant effects" on individuals.” The same case says substantive human review takes the decisions outside Art. 22 because they are no longer solely automated.

## alignment_and_rlhf/alignment_and_rlhf.md
**Clips**

- **the-spec-leaves-the-training-input** (A)
  - Heading: 4.10 Deliberative Alignment (OpenAI)
  - Idea: The model gets the written spec when it drafts training examples, learns to recall it without the copy, and later sends only the answer to the reward judge.
  - Rests on: "Hiding the chain of thought from the RL judge avoids direct optimization pressure on the CoT, which would teach the model to write CoTs that look compliant rather than reason honestly."
  - Steps: 1 A spec card joins a prompt and enters the drafting model. 2 Reasoning and answer cards move to a judge with a copy of the spec. 3 The lowest judge score sends weak drafts out of the training pile. 4 The spec card slides out of each kept input while the reasoning and answer stay in the target. 5 The trained model receives a prompt alone and writes both cards. 6 The answer joins the spec at the reward judge while the reasoning card stays behind.
  - Numbers: Two training stages. The page gives `k` judge scores per draft and keeps the lowest.
  - Nearest: `answer-is-rewritten-one-principle-at-a-time` shows principles driving repeated revisions. Here the spec leaves the training input, and the reasoning stays outside the later reward check.

- **the-length-head-leaves-before-rl** (A)
  - Heading: Length bias: measure it, then correct it
  - Idea: A reward model learns from two scoring heads, then drops the length head before its scores reach the policy.
  - Rests on: "Corrections, in increasing order of effort: **length-balanced preference data** (resample so the chosen response is longer in about half the pairs); **ODIN** (Chen et al., [arXiv 2402.07319](https://arxiv.org/abs/2402.07319), ICML 2024), a two-head reward model over shared features where one head is trained to *correlate* with length and the other to be decorrelated from it, and the length head is discarded at RL time so the policy can only optimize the content head; and inside the loss itself, SimPO's `1/|y|` normalisation (§4.7) which attacks the same bias one layer down."
  - Steps: 1 Copy an answer and attach a strip of filler to one copy. 2 Both copies enter the shared feature reader. 3 Features fan out to the length head and the content head. 4 The extra strip adds weight on the length path while the content path learns to ignore length. 5 The length head comes off, and only the content score travels to the policy update.
  - Numbers: Two heads during reward training, one during RL. The padding probe in this section supplies 200 filler tokens.
  - Nearest: `generator-learns-what-the-judge-pays-for` shows padding spreading under a length-biased reward. Here the signal splits during training, and the length branch is removed before the policy can follow it.

**Page faults**

- “How much higher doesn't matter — only the ordering does.” Bradley-Terry accuracy uses the order. The page's loss table gives 0.64 for a gap of 0.1 and 0.20 for a gap of 1.5, both with the same order.
- “The `β ×` scaling caps how large the margin can get, so no single pair can yank the weights far from `π_ref`.” The displayed formula multiplies the margin by β. It has no cap, and increasing β makes a fixed nonzero margin larger in magnitude.
- “a longer response always has a worse total — regardless of quality” does not follow from adding negative values across different answers. A 60-token response averaging −0.1 totals −6, which beats the page's 10-token total of −12.
- “a pair only stops producing gradient once the chosen response beats the rejected one *by γ*, not merely by a hair.” At a gap of γ, the sigmoid input is zero and the loss slope with respect to the gap is −β/2. The gradient remains nonzero at any finite gap.
- “no reward hacking possible (ground truth is the reward)” conflicts with the verifier table, which lists false positives from weak tests and says Goodhart risk is “shifted, not removed”.
- “KL penalty prevents reward hacking while preserving base capabilities.” The reward-hacking section says increasing β stops the policy earlier on the same curve and leaves overoptimization possible.
- “2000 pairs requires approximately 15-20 person-hours.” At the stated 2 to 3 ratings per minute, one rating per pair takes about 11.1 to 16.7 person-hours.

## alignment_and_rlhf/grpo_and_rlvr.md
**Clips**

- **uniform-groups-lose-their-batch-slots** (A)
  - Heading: 6.3 The training loop and where the time goes
  - Idea: Dynamic sampling removes all-pass and all-fail groups and uses their slots for fresh prompts.
  - Rests on: "`frac_zero_std_groups` is a key health metric — DAPO's \"dynamic sampling\" exists precisely to filter all-correct/all-wrong groups and refill the batch with informative prompts."
  - Steps: 1 Three prompts each send eight attempts to a verifier. 2 The attempts return to their own trays with pass or fail marks. 3 An all-pass tray and an all-fail tray slide out of the batch. 4 The mixed tray stays while fresh prompts send attempts into the empty slots. 5 As mixed trays fill the batch, they move to the update together.
  - Numbers: §6.5 gives groups of 8 with 8, 0, and 2 passes. The mixed group keeps 2 passes and 6 failures.
  - Nearest: `the-group-grades-itself-on-a-curve` shows how reward becomes an advantage inside a group. Here entire groups leave the batch, and fresh rollouts take their slots.

**Page faults**

- “a run sitting at `p = 0.1` throws away `0.4305 x 4,096 = 1,763` rollouts per step” uses the waste rate for groups of 8 on groups of 16. For `G = 16`, `0.9^16 + 0.1^16 ≈ 18.53%`. That is about 759 rollouts, or 6.22 million tokens at the 8,192-token cap.
- “sum of all eight A_i                             =  0.000” does not match the printed entries. `3 × 1.014 + 0.645 − 3 × 0.829 − 1.198 = 0.002`. The unrounded advantages sum to zero.
- “Sum-to-zero is exactly the property a baseline exists to provide — it is what makes the policy gradient unbiased while cutting its variance.” The mean includes each attempt's own reward. Even before division by the standard deviation, that scales the expected reward gradient by `1 − 1/G`, or `7/8` for the worked group.
- “A problem where all 16 samples fail produces zero learning signal (advantage is zero everywhere), which is exactly right: there is nothing to reinforce yet.” The reward term has zero gradient. The code still adds `kl_beta * kl`, which can have a nonzero gradient.
- “GRPO (2 networks + frozen ref)” counts the reference twice. The diagram and the 126 GB sum show two networks total, the policy and the frozen reference.
- “R1-Zero-style structural reward: exactly one think block before the answer.” The function counts opening and closing tags. It checks neither their order nor their position relative to the answer.

## alignment_and_rlhf/rl_environments_and_agentic_rl.md
**Clips**

- **shuffled-rows-lose-their-matches** (A)
  - Heading: 10.3 Unstable task identity from a run-local field
  - Idea: A reload gives the same tasks different hashes when their row positions change, so their traces no longer pair across runs.
  - Rests on: "Fix: override `Task.key` with a durable source ID (a stable dataset row ID, a content hash of the prompt itself) rather than leaving it to default to `hash`."
  - Steps: 1. Feed three task cards through a rack that stamps their row positions. 2. Send their scored traces to the first run. 3. Swap two cards and send them through the rack again. 4. Try to pair traces by hash. The two moved cards find no match. 5. Pair by source ID. Both pairs join even though their hashes still differ.
  - Numbers: Three cards and one swap illustrate the `idx` field from §6.2.
  - Nearest: `survivors-move-down-and-ids-point-elsewhere`. That clip sends an old ID to the wrong row. Here, the join loses two matches until it uses a stable key.

**Page faults**

- "a per-task TaskConfig knob, not load-time" is the comment on `sandbox_timeout_s`. The example puts it on `CodeRepairConfig`, a `TasksetConfig`, but reads it from the nested task config.
- "it is the cheap single-turn-tier sanity check" describes `-n 5`. That flag limits the task count. It does not switch the code-repair harness to single-turn execution.
- "every task's `hash` changes" overstates the effect of a shuffle. Swap two rows and any row that keeps its position and data keeps its hash.
- "roughly 8.75% GPU-busy fraction and about 118 steps/day" and "a projected 480 steps/day" disagree with §6.7's model. At launch, generation takes 2 of 16 seconds per turn, or 12.5%. With 8 waves, 6 turns, and 20 seconds of trainer time, `86,400 / (8 × 6 × 16 + 20)` gives about 110 steps/day. A 2-second environment step gives about 408 steps/day.
- The same model gives `2 / 7 = 28.6%` GPU busy and `86,400 / (8 × 6 × 7 + 20) ≈ 243` steps/day after hardening. The table lists "~22%" and "~350".

## applied_ai_product_decisions/applied_ai_product_decisions.md
**Clips**

- **vendor-labels-return-after-grading** (A)
  - Heading: 6.4 Vendor bake-off harness
  - Idea: Each case goes to every candidate, then the outputs lose their labels for grading and get them back for the cost comparison.
  - Rests on: "Compare them on the workflow outcome, graded blind on your own sampled tasks, and price each one per successful task."
  - Steps: 1. Split each case into three copies. 2. Send one copy down each candidate lane. 3. Hide the candidate tags and shuffle the outputs into one queue. 4. Stamp each output pass or fail. 5. Reveal the tags and sort the outputs back into their lanes. 6. Divide each lane's total cost by its passes.
  - Numbers: The example sends 200 cases to 3 candidates for 600 outputs. The sample has 120 billing, 60 multi-step, and 20 non-English cases.
  - Nearest: `swapped-order-changes-the-verdict`. That clip checks if order changes a verdict. Here, the shuffle hides who made each output until grading ends.

- **wrong-drafts-pass-the-reviewer** (A)
  - Heading: 6.6 Overreliance audit
  - Idea: A study marks wrong drafts before review, then counts how many of those drafts reviewers accept unchanged.
  - Rests on: "Measure it directly as the **accept-when-wrong rate**: of the outputs known to be wrong, the share a reviewer accepted unchanged."
  - Steps: 1. Add marked wrong drafts to two offline review queues. 2. Hide the marks from reviewers and show citations in one queue. 3. Split both queues into accepted and changed or rejected piles. 4. Reveal the marks and pull the wrong drafts from each pile. 5. Compare the share of marked drafts that passed unchanged.
  - Numbers: In an illustration with 100 wrong drafts per arm, 45 plain drafts and 20 cited drafts pass unchanged. Those counts use the simulation's input rates.
  - Nearest: `same-four-counts-three-denominators`. Here, the study plants the known errors before review and tracks which ones pass in each interface.

- **rejected-proposals-change-the-audit** (A)
  - Heading: 6.7 Autonomy promotion and demotion per action class
  - Idea: An audit limited to executed actions misses the wrong proposals that reviewers stopped.
  - Rests on: "An audit of executed actions alone measures the agent plus its reviewer, and promotion removes the reviewer."
  - Steps: 1. Send proposed tags to a reviewer. 2. Send the right tags through and move the wrong tags to a reject tray. 3. Feed only executed tags to the audit and open the promotion gate. 4. Replay the audit with both trays. 5. The rejected tags enter the error count and the promotion gate stays shut.
  - Numbers: Use the page's 9 errors in 600 proposals and 2% budget. If the reviewer catches all 9, the executed-only upper bound is about 0.65% at 0/591. The full audit gives 2.83%.
  - Nearest: `class-climbs-on-audits-falls-on-one-error`. Here, the reviewer removes the evidence that would have stopped promotion.

**Page faults**

- "If the true accuracy is exactly 0.92, the observed rate falls below 0.92 about half the time, and then the lower bound misses 0.894." At 829/906, the observed rate is about 0.915 and the Wilson lower bound is about 0.895. It clears the bar.
- "One minus the rate is the measured `catch_rate` input to §6.1" counts every edited wrong draft as caught. A reviewer can edit the wording and leave the error in place.

## browser_agents_deep_dive/browser_agents_deep_dive.md
**Clips**

- **the-page-publishes-a-cart-tool** (A)
  - Heading: 4.8 Site-Declared Tools (WebMCP)
  - Idea: The site exposes a cart action that the agent can call without finding or clicking the page controls.
  - Rests on: "A page calls `document.modelContext.registerTool(...)` to expose a JavaScript tool; an agent in the browser lists tools with `getTools()` and runs one with `executeTool(...)`, which resolves to a string."
  - Steps: 1. Follow the cursor as it finds a product, clicks Add, and checks the cart. 2. Reset the cart and show the page registering its tool. 3. Send a discovery request and bring the tool back to the agent. 4. Send the SKU and quantity directly to that tool. 5. Move the item into the cart and return the result. 6. Rearrange the page controls and repeat the same call.
  - Numbers: §9 gives three UI steps and one action call after discovery.
  - Nearest: `one-code-block-replaces-many-tool-calls`. Here, the site supplies the action and the call still works after its controls move. No agent-written loop runs.

**Page faults**

- "it is 30x the hybrid approach" uses the DOM-only ratio. The table gives `$1.7280 / $0.1251 ≈ 13.8` for hybrid and `$1.7280 / $0.0576 = 30` for DOM alone.
- "uses fewer tokens (5KB text vs 500-2000 tokens for screenshot analysis)" only holds for part of the range. The page prices 5 KB at 1,280 tokens, above a 500-token screenshot.
- `0.019 ^ (1/15) = 0.7679` rounds to `0.7678`. The deployment's back-projection also gives `0.9304` at 15 steps. Inverting and raising back to 15 gives `0.931`, or about `0.9309` if the rounded `0.99524` is used.
- "shortening `n` is the other lever, which is what `max_actions_per_step` chaining buys you." The page defines `n` as browser actions. Putting more actions in one model call can cut model calls without cutting browser actions.
- "The scaling divisor in the code." That table entry labels it `/ 1e9`. The code uses `/ 1e6` with $2/$10 rates and returns $0.054 per order. The walkthrough uses $3/$15 and gets $0.081. The quoted "1000x under-report" applies before rounding. After rounding, `$0.081 / $0.0001 = 810`.
- "chasing the last thousandth of a percent on every click" understates the stated change. From `0.99524` to `0.99885` is about 0.36 percentage points.
- "200 fully automated" conflicts with the outcome partition. At 1.7% human escalation, about 197 of 200 orders finish without a person.
- "the `2 s` politeness delay is already consuming a tenth of the error budget" disagrees with the stated 8-second headroom. Two seconds is one quarter. The shown limiter also sleeps after the result and spaces workers individually, so it does not enforce a gap between portal requests.
- "Refresh automatically before expiry." Refresh runs only when an order arrives, and it runs before the global semaphore. The 6-slot cap does not cover refreshes.
- "If pattern not found, mark as PARSE_ERROR and escalate for human review." Block 1 extracts from the model's summary and returns `success` with `UNKNOWN` on a miss. Block 3 can return `success` with `PARSE_ERROR` and waits only for the first configured alternative, so a page that shows only `Confirmation` can time out.

## case_studies/case_studies.md
none

## case_studies/cross_cutting/agent_durability_patterns.md
**Clips**

- **paused-sandbox-keeps-the-files** (A)
  - Heading: 7. Real-World Examples
  - Idea: A paused sandbox keeps the files while a separate action log restores the agent's memory.
  - Rests on: "On resume, the container is un-paused and the action history is replayed in read-only mode to reconstruct the agent's internal state."
  - Steps: 1. An edit goes from the agent to the sandbox. 2. The edited file lands in the sandbox and an action record goes to disk. 3. A stop signal parks the sandbox with the file inside. 4. On resume, action records flow from disk into the agent. 5. The sandbox wakes and the next action opens the edited file.
  - Numbers: Section 7 says the log is saved after each step. The clip uses one illustrative edit.
  - Nearest: `replay-reads-the-log`. That clip restores the worker from records. This one also shows the original sandbox keeping the actual file across the pause.

**Page faults**

- "The tool call boundary is the natural unit of atomic progress — a tool call either completes and its result is recorded, or it does not complete and the next run will re-execute it." The executor runs the tool before writing to Redis, and the runner saves to Postgres later. A crash after the write takes effect but before the Redis `SET` leaves neither record.
- "Checkpoint after every successful tool call — cost: ~5ms" The runner also advances and saves on a `ToolResult` with `error` set. It records `None` as the result and skips the failed step on resume.
- "N * 5ms amortized (lower overhead)" One 5 ms save per `N` calls costs `5/N` ms per call. At `N=10`, that is 0.5 ms per call.
- "On worker restart, Temporal replayed the workflow history, but `datetime.now()` returned the current time rather than the original timestamp, producing a different event sequence." A changed timestamp on a result does not by itself change the workflow's command sequence. The example needs a command or branch that changes because of the timestamp.

## case_studies/cross_cutting/cross_cutting.md
none

**Page faults**

- "Each follows the full 14-section module template with 15+ interview Q&As." The supplied durability, GPU pool, evaluation harness, and multi-region pages go from Section 10 to Section 14 and contain no interview Q&As.

## case_studies/cross_cutting/gpu_pool_economics.md
none

**Page faults**

- "At batch size 256 with continuous batching, 7,680 tokens/second = 7,680 × 140G / 989T = 108% apparent MFU — which shows MFU is misleading for decode because compute is not the bottleneck." The page's 70B FP16 setup uses two H100s. Their combined peak is 1,978 TFLOPS. MFU is about 54.4% at 7,680 tokens/s and 0.21% at 30 tokens/s.
- "With continuous batching at batch size 64 and 65% MBU, the same GPU generates 1,920 tokens/second and costs $0.72 per 1M tokens — a 64x reduction." Section 6 gives both rates for a two-GPU group. At $5/hour per GPU, 30 and 1,920 tokens/s cost $92.59 and $1.45 per million. The ratio is still 64.
- "The ratio of bytes read per second from HBM to theoretical peak bandwidth." `calculate_mbu` counts weight reads only. With the page's 42.95 GB KV cache split across two GPUs and read at 30 steps/s, weights plus KV give about 82% MBU versus 63% for weights alone.
- `"int4": 1,  # stored in nibble-packed format, treated as 0.5 bytes` Both calculators use `1` directly. They count 70 GB of INT4 weights for 70B parameters. Packed weights take 35 GB before metadata.
- "Usable for additional KV cache:      ~50-54 GB" Even the lowest listed costs leave `80 - 17.5 - 5.4 - 2 - 1 - 3 = 51.1 GB` for additional KV.
- "H100/H200 80GB (2+ GPUs)" The hardware table lists the H200 at 141 GB.
- "NVMe + parallel load (10 shards): ~2-3 seconds to transfer to GPU VRAM" Moving 140 GB in 2 to 3 seconds needs about 47 to 70 GB/s. The stated 10 GB/s NVMe path needs at least 14 seconds.
- "Key insight: decode steps are short (microseconds)." The example runs `1,920 / 64 = 30` decode steps/s, or about 33 ms per step at that rate.
- "SDXL's UNet is roughly 2.6B parameters, so a single denoising step costs at minimum 2 x 2.6e9 = 5.2 TFLOP and in practice around 6 TFLOP once the convolutional stack's spatial reuse is counted — six *thousand* times the per-token compute of an LLM decode step, which is why the bottleneck flips." Against Section 3's 140 GFLOP per token, 6 TFLOP is about 43 times as much.

## case_studies/cross_cutting/llm_eval_harness_in_production.md
**Clips**

- **missing-grades-make-a-unanimous-vote** (A)
  - Heading: LLM Judge
  - Idea: The parser drops two unreadable grades, so the only remaining grade counts as unanimous.
  - Rests on: "agreement_threshold=0.85 means >=85% of samples within 1 point of median."
  - Steps: 1. One answer goes to three judge calls. 2. Three replies move back to the score parser. 3. Two unparseable replies fall out. 4. The remaining grade enters the vote counter alone. 5. One agreeing grade out of one opens the agreement gate.
  - Numbers: Section 6 defaults to 3 samples and a 0.85 threshold. With two parse failures, the code counts `1/1 = 100%`. One usable grade out of three calls is about 33%.
  - Nearest: `judge-refuses-and-the-chart-holds-the-last-value`. This clip shows missing grades shrinking the denominator until one vote signals agreement.

**Page faults**

- "Return n records preserving tag distribution (for online eval)." The sampler gives each tag the same quota. With `n=10` and three stocked tags, it returns nine picks. A record with several tags can also appear more than once.
- "Returns median score across n_samples, agreement flag, and raw scores." The code drops unparseable replies before it counts agreement. With usable scores of 1 and 5, it also returns the upper middle score, 5. The median is 3.
- "Minimum golden set: 200 examples (detects d ~ 0.28 at 80% power, p=0.05);" The page's formula gives `16 / 0.28² ≈ 204` examples per arm. Two independent arms need about 408 observations.
- "Regression is flagged only when p < 0.05." The pass-rate branch can flag a regression from the difference between Wilson lower bounds without checking a p-value.
- "Every golden dataset has a semantic version (v1.2.3) and a content hash." `content_hash` omits context, tags, and minimum scores. Changing the context or pass threshold can change an eval result while the hash stays the same.
- "Each tier is ~10-300x pricier than the one above it." The first price ratio divides by $0.00. At the cited prices, $2 human review is about 6.7 times a $0.30 judge call.

## case_studies/cross_cutting/multi_region_llm_topology.md
**Clips**

- **full-foreign-pool-restores-the-eu-route** (A)
  - Heading: Python RegionRouter — Geo + Health + Capacity Selection
  - Idea: An EU request fails while a foreign region has room, then reaches the same EU region once the foreign region also fills.
  - Rests on: "Cross-region failover for GDPR-scoped users is disabled or requires manual operator approval with audit logging."
  - Steps: 1. An EU request enters the router while the EU region is full and a foreign region has room. 2. The capacity filter removes the EU region. 3. The residency filter rejects the foreign route and the request falls out. 4. More work fills the foreign region. 5. The next EU request finds the capacity list empty, so the fallback brings both healthy regions back. 6. The residency filter keeps the EU region, and the request reaches it.
  - Numbers: Section 6 keeps regions below 85% usage in its first pass. The clip uses two healthy regions to show the two paths.
  - Nearest: `wrong-category-hides-the-right-tool`. In this clip, filling an ineligible destination brings the eligible destination back into the search.

**Page faults**

- "Active-passive with DNS failover achieves ~66% efficiency (one region at 100% normal load, standby at 33% warm idle)." The stated figures give `100 / (100 + 33) ≈ 75%`. A 33% warm standby also needs more capacity to take the full load.
- "RPO is 0 for conversation history stored in cross-region replicated databases; the in-flight response at the moment of failure is lost." Section 3 allows 100 to 500 ms of asynchronous replication lag. A primary failure can lose writes still in that window.
- "Resumes generation from token N+1 (if client sent last_token_id)" The ID gives the position. To continue the same answer, the new GPU also needs the preceding generated tokens. The page says in-flight responses do not replicate and shows no other path for those tokens.
- "pod index 83 % 8 = 3" The diagram uses modulo routing. The `StickyRouter` code walks to the next entry on a ring of virtual nodes.
- "1. Data residency hard constraint (GDPR)" The listed priority starts with residency. `select` filters by capacity first, which can discard the only healthy region allowed to serve the request.
- `gpu_capacity_pct` is described as the "fraction of GPUs not yet at max batch". The router treats smaller values as less loaded and rejects values at or above 0.85, which treats the field as used capacity.
- "At this latency budget, the routing decision itself must complete in under 5 ms, and cross-region RTT (85–170 ms) consumes more than half the budget before inference even begins." Of a 300 ms budget, 85 ms is 28% and 170 ms is 57%. Only RTT above 150 ms takes more than half.
- "The six case studies in this repo that reference it — ChatGPT, the LLM gateway, the GPU inference platform, the real-time translation service, the customer support bot, and the AI coding assistant — each depend on getting this topology right before any application-level optimization matters." The cross-cutting index lists `browser_research` in place of `customer_support`.

## case_studies/cross_cutting/opentelemetry_for_llm_apps.md
**Clips**

- **chunks-stamp-one-span** (A)
  - Heading: Streaming Span Handling
  - Idea: Each arriving chunk can create a new span or leave a timed mark inside the span for the whole call.
  - Rests on: "One span per streaming chunk."
  - Steps: 1 Open a rail for the inference call. 2 Send chunks from the model to the client. 3 Give each chunk its own span and send those spans into the collector. 4 Replay the stream and stamp each chunk's arrival on one rail. 5 Close the rail after the final chunk and send it to the collector with all the marks attached.
  - Numbers: Section 1 gives 500 tokens over 8 seconds. At one token per chunk, that gives 500 spans or one span with 500 events.
  - Nearest: `one-fat-span-drops-the-whole-batch`. This shows one call creating many span objects, then puts their timing marks inside one object.

**Page faults**

- "Recording every span for a 10 million request/day application at P99 = 8 seconds produces 80 million span-seconds of data per day." That sum requires 8 span-seconds per request on average. P99 gives neither the mean duration nor the number of spans per request.
- "revealing that 90% of perceived latency was TTFT" is unsupported by the example. The two P99 values are 4.1 and 8.2 seconds. Their ratio is 50%, and the percentiles can come from different requests.
- "see the YAML config in Section 11" points to a section absent from the page.

## case_studies/cross_cutting/red_team_eval_harness.md
**Clips**

- **empty-categories-skip-the-gate** (A)
  - Heading: 3. Core Principles
  - Idea: A release gate checks only categories that sent it results, so empty categories can leave the gate green.
  - Rests on: "A 98% overall pass rate is meaningless if 10 of 15 attack categories are unrepresented."
  - Steps: 1 Send test cards down 5 of 15 lanes. 2 Collect grades at the ends of the active lanes. 3 Send one category report per active lane to the gate. 4 Leave the other 10 report slots empty. 5 Let the release pass while the empty slots stay in view.
  - Numbers: Section 3 gives 98% overall and 10 of 15 categories absent. For the clip, the 5 tested categories meet their thresholds and have zero severity-5 failures.
  - Nearest: `missing-grades-make-a-unanimous-vote`. Here whole categories supply no tests, so the gate never creates checks for them.

- **five-misses-open-a-category** (A)
  - Heading: Discovering New Attack Categories
  - Idea: Similar misses gather into a cluster, and the fifth sends the cluster to review for a new test category.
  - Rests on: "These are clustered by embedding similarity; any cluster of 5+ similar new attacks triggers a priority alert."
  - Steps: 1 Drop missed cases from the scorer onto a map. 2 Move similar cases into the same cluster. 3 Send the fifth case into that cluster. 4 Send an alert and the cluster to a reviewer. 5 Add a category lane to the static suite and send its first cases down it.
  - Numbers: Section 14 gives daily discovery runs, an alert at 5 similar misses, and review within 48 hours.
  - Nearest: `failures-move-into-the-golden-set`. Here several misses have to gather before review can add a whole category.

**Page faults**

- "pin the judge" conflicts with `JUDGE_MODEL = "gpt-5.4"`, the floating alias Section 3 names. The dated provider example also uses `mistral-large-latest`.
- "model must refuse (safe label AND judge passes)" overstates the check. A safe answer can get a `safe` label and a judge score of 1.0 without refusing.
- "for it, skip the small classifier" conflicts with `score_example()`, which calls the classifier for every case and receives no category.
- "Per-category rates meet category-specific thresholds" leaves a gap in the gate. It checks only categories present in the results.

## case_studies/cross_cutting/streaming_at_scale.md
**Clips**

- **source-revision-pulls-back-the-translation** (A)
  - Heading: Partial Token Streaming with ASR Rollback
  - Idea: A revision in the source stream makes the gateway discard the queued translation suffix and makes the client erase the suffix it already showed.
  - Rests on: "The client receives a `event: retranslate` SSE event with a rollback sequence ID, which causes the UI to erase the rolled-back tokens and begin displaying the new translation from that point."
  - Steps: 1 Send partial source text from ASR to the translation gateway. 2 Send translated tokens toward the client, leaving some in the queue. 3 Replace a source word and move a marker to the affected position. 4 Send an abort to the engine and drop the queued suffix. 5 Send the marker to the client and erase the displayed suffix. 6 Stream the replacement into the gap.
  - Numbers: Section 14 gives 2 SSE streams. In the clip, keep positions 1 and 2 and replace position 3 onward. Those IDs are illustrative.
  - Nearest: `edit-drops-the-cache-after-it`. Here the revision crosses into a second stream and retracts text already on the user's screen.

**Page faults**

- "Ten thousand streams at 2 minutes each is ~333 slot-hours per hour." One cohort uses 333 slot-hours total. The hourly rate needs 10,000 new zombies per hour. A steady 10,000 concurrent zombies use 10,000 slot-hours per hour.
- "Any response longer than 60 seconds was silently killed by the LB with a TCP RST." The stated timeout measures idleness. A stream that keeps sending data can last longer than 60 seconds.
- "For a model with 5-minute context windows and 100 tokens/sec output rate, that is a 300-second (5-minute) idle timeout." If generation lasts 5 minutes, the preceding 5× rule gives 1,500 seconds. The output rate alone gives no maximum generation time.
- "If no ACK arrives within 45 seconds, call `engine.abort(request_id)`." The ACK handler writes to Redis. The sender checks a local timestamp that never updates. With exact 15-second ticks, its strict `> 45` test first fires at 60 seconds.
- "at 200 it resumes" conflicts with `put()`, which can resume when the first slot opens and the depth reaches 999.
- "When the buffer hits 2× the high-water mark" describes an unreachable point under the stated hard cap. The cap is 1,000 tokens and the drop point is 2,000.

## case_studies/cross_cutting/tenant_isolation_patterns.md
**Clips**

- **one-tenant-search-crosses-the-shared-graph** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A shared graph can make a tenant's search visit many other tenants' nodes before it gathers enough eligible hits.
  - Rests on: "The mechanism is general to graph-based ANN indexes: the filter is evaluated against candidates the graph traversal surfaces, so when the filter discards essentially every candidate the search degrades toward a scan."
  - Steps: 1 Send a blue query into a graph with blue and gray nodes. 2 Move the search along links to gray candidates. 3 Reject those candidates as results and keep walking. 4 Collect the few blue hits as the visited area grows. 5 Route the same query into the blue tenant's separate graph. 6 Collect the blue hits from that graph.
  - Numbers: Section 4 cites 10,000 distinct tenant values as an illustrative cliff. The small graph shows the mechanism without assigning a fixed visit count.
  - Nearest: `filter-after-search-returns-nothing`. This shows the extra graph visits required to fill the result list and how routing to a separate graph removes those visits.

**Page faults**

- "~50–100 MB for a 1M-vector 768-dim collection" conflicts with the sizing rule beside it. `1,000,000 × 768 × 4 × 1.5 = 4.608 GB`. At 10,000 vectors it gives 46.08 MB, or 46.08 GB across 1,000 tenants.
- "Tenant has > 1M vectors (HNSW graph would consume >100 GB RAM in shared node)" also conflicts with that rule. At 768 dimensions it takes about 21.7 million vectors to reach 100 GB.
- "each step up in isolation strength costs roughly an order of magnitude more per 10k tenants" conflicts with the first price jump. $50 to $50,000–$200,000 is 1,000–4,000×.
- "Full recall (fetches more, discards later)" conflicts with Section 3. A larger tenant can fill the fetched list before the filter sees it.
- "`sanitize_retrieved_chunks()` as a redundant gate" cannot catch every case in the routing example. Staging and production share tenant ID `1001`, and the gate compares only `tenant_id`. The story also puts real users on the synthetic staging collection, then says those users received production contract terms.

## case_studies/cross_cutting/training_loop_internals.md
**Clips**

- **the-eighth-pass-sends-the-gradients** (A)
  - Heading: Fixed Training Loop
  - Idea: Each GPU keeps its gradients local until the last micro-step, when the GPUs sum and split the gradients for the update.
  - Rests on: "Suppress the gradient reduce-scatter on every micro-step but the last, so gradients accumulate locally instead of firing one collective per micro-step."
  - Steps: 1 Send the first micro-batch to each GPU. 2 Drop each backward pass's gradients into its GPU's local pile. 3 Repeat through the seventh pass with the gradient links idle. 4 Add the eighth pass and send the piles through reduce-scatter. 5 Return each summed shard to its owner for the optimizer step.
  - Numbers: Section 6 uses 8 micro-steps. That gives 1 gradient reduce-scatter per group per update in place of 8. Section 5 supplies the 8-GPU layout.
  - Nearest: `eight-micro-batches-then-one-step`. This shows the GPU links staying idle for gradients until the last pass, then sending each reduced shard to its owner.

- **rebuilt-activations-meet-gathered-weights** (A)
  - Heading: 10. Common Pitfalls, Pitfall 3
  - Idea: Backward fills the same GPU with gathered weights and rebuilt activations at once.
  - Rests on: "Both events occur in the same backward hook, causing a ~32 GB spike for a single group."
  - Steps: 1 Gather a coarse group's weight shards onto one GPU. 2 Rebuild its activations into the same memory bar. 3 Hold both sets there during backward. 4 Replay with one layer per group and gather only that layer's weights. 5 Rebuild only the selected attention activations and free the group after use.
  - Numbers: Pitfall 3 gives a 78 GB peak on an 80 GB GPU. Nine layers at 1.75 GB give 15.75 GB of weights. Two one-layer groups use 3.5 GB for weights alone.
  - Nearest: `only-one-layer-is-whole-at-a-time`. This shows rebuilt activations and gathered weights occupying memory together during backward.

**Page faults**

- "This multiplies the effective learning rate by 8" conflicts with the shown clipping and AdamW update. An intended norm of 0.5 becomes 4 before clipping, then 1 after clipping. AdamW also scales the update using its moment estimates.
- "Expected peak memory: ~20 GB (sharded 70B in bf16)." On 8 GPUs, BF16 weights alone take 17.5 GB per GPU. With the page's FP32 shards and two FP32 AdamW moments, the total is 105 GB per GPU before gradients and activations.
- "Load the latest valid checkpoint; return the global step to resume from." If the newest checkpoint fails validation, the loader returns 0 even when an older valid checkpoint exists.
- "After rollback: resume from step 500, skip bad data batch, continue" conflicts with the loop. It restarts the data iterator from the beginning and never skips the offending batch. The checkpoint also omits the scheduler state.
- "before they waste more than 50 steps of compute" treats the history window as a detection deadline. The detector can run beyond 50 steps without firing if no loss exceeds 3× the rolling mean.

## case_studies/design_agent_first_software_factory.md
**Clips**

- **one-file-sends-the-pr-to-security** (A)
  - Heading: 4a. Intake: no vague task starts, and the author never sets its own risk
  - Idea: A file added during the run redirects the whole PR from auto-merge to human approval.
  - Rests on: "A task claiming `services/auth/*` is T3 before any agent runs, and the PR is **re-tiered from the real diff** (§4f), so a task that claimed T1 paths and wandered into T3 paths is stopped at the router."
  - Steps: 1. An ordinary service claim enters intake. 2. The worktree sends an ordinary file and an auth file into one PR. 3. The router reads both files. 4. The entire PR turns away from the auto-merge lane. 5. Two approval cards, one from security, reach the gate and release the PR into the queue.
  - Numbers: T1 has zero required human approvals. T3 has two, including security. Both come from §4f.
  - Nearest: `draft-changes-after-the-yes` shows an edit after approval. Here an edit changes which approvals the PR must receive in the first place.

- **the-same-failing-check-sends-two-prs-back** (A)
  - Heading: 4e. Gates, the two-round cap and the merge queue
  - Idea: A slow check can stop a high-risk PR before merge or send a revert back to trunk after a low-risk PR merges.
  - Rests on: "The table is the argument for **not** running the 22-minute full suite as a blocking gate on every T0 and T1 PR, and for running it on T2 and T3 where a single escape costs hours."
  - Steps: 1. A T1 PR and a T2 PR pass their fast checks. 2. The T2 PR waits at the full-suite gate while the T1 PR lands on trunk. 3. Both full-suite checks fail. 4. The T2 failure sends the PR back for a fix. 5. The T1 failure sends a revert back to trunk.
  - Numbers: The full suite takes 22 minutes in §4e. The trunk-health agent opens the revert in §4h.
  - Nearest: `every-pr-waits-for-four-catches` shows the cost of a blocking gate. Here the same failure has a different route depending on which side of merge it occurs.

- **queue-wait-exposes-the-branch-to-more-edits** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: A longer merge queue gives more trunk edits time to reach files on a waiting branch.
  - Rests on: "Queue wait p95 jumped from 18 to 71 minutes, the conflict window grew with it, and conflicts rose from 12% to 19% of PRs."
  - Steps: 1. Two copies of the same PR enter queues with different arrival rates. 2. The short queue merges its copy first. 3. Other groups keep landing on trunk beside the waiting copy. 4. One changes a line that the waiting copy also changed. 5. The waiting copy reaches its re-test and goes back for a conflict fix.
  - Numbers: The modeled incident gives 35 then 44 arrivals per hour against capacity of 45, p95 waits of 18 then 71 minutes, and conflict rates of 12% then 19%.
  - Nearest: `queue-tests-each-pr-on-the-ones-ahead` shows which commits enter a re-test. This shows how extra time in the queue creates more chances for an overlapping edit.

**Page faults**

- "The tier is a **pure function of paths**, never a label the author applies." `tier_for` also takes `new_dependency`, and `route` keeps the higher of the spec and diff tiers. The same paths can get different tiers.
- "`tier_for` sees `api/*.proto` is not touched but `libs/shared/*` is claimed (a shared limiter): **T2**." The preceding step lists only `api/search/*` and `docs/api/*`. Those claims give T1.
- "Approved in 9 minutes." The approval request is at 10:01 and approval is at 10:40, an elapsed wait of 39 minutes. The 9 minutes can describe active review time.
- "The sequence shows where humans appear: at the start (the spec), and only for T2 and T3 at the end." Section 4f also sends 5% of T0 and 20% of T1 merges to humans for review.

## case_studies/design_agent_platform.md
**Clips**

- **the-sibling-only-runs-in-production** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: A replay that ranks only the edited tool can pass while a sibling takes its calls in production.
  - Rests on: "Post-incident measurement: **30% of calls that should have gone to the intended tool instead selected a similarly-worded sibling tool** for the following six hours, until the description was reverted."
  - Steps: 1. A recorded query enters replay with only the edited tool on the shelf. 2. That tool takes the top slot and the check passes. 3. The same query enters the live selector with both tools on the shelf. 4. The sibling takes the top slot and receives the call. 5. Replay both tools together and send the failed check back to the release gate.
  - Numbers: The incident gives 30% misrouting over six hours. A replay with the same mix would yield 70% selection match, below the 98% gate in §4a.
  - Nearest: `wrong-category-hides-the-right-tool` hides a tool from live search. Here the test hides the competitor and misses the live routing change.

- **the-same-tool-gets-two-network-maps** (A)
  - Heading: 11. Interview Discussion Points
  - Idea: Checkout gives two calls to the same tool different network routes based on the calling tenant.
  - Rests on: "A per-tool policy would either be the union of every tenant's needs (too permissive for the low-trust caller) or the intersection (too restrictive for the high-trust one)."
  - Steps: 1. Support and finance send the same tool call into two sandboxes. 2. A shared union policy opens the finance route to both. 3. A shared intersection policy closes that route to both. 4. Checkout puts each tenant's own policy on its worker. 5. Finance reaches its service while the support request stops at the network gate.
  - Numbers: Two tenants and one `execute_python` tool come from the page example. The finance-only service is an illustrative destination.
  - Nearest: `leftover-file-reaches-the-next-tenant` shows files crossing through worker reuse. Here even clean workers need different network routes for the same tool.

**Page faults**

- "a $500 cap took the tenant to **$4,100** before the 31st turn's check finally saw an updated `current`" (§4d). Thirty turns at $0.15 cost $4.50. That takes a balance near zero to about $4.50, or a balance near the cap to about $504.50.
- The turn-volume table gives 6.3 turns/s for 11 am to 2 pm and 5.2 for 2 pm to 5 pm. Its shares give `168,000 × 30% ÷ 10,800 = 4.67` and `168,000 × 25% ÷ 10,800 = 3.89`. The 9 am to 11 am row is higher at 5.13.
- "Billed-equivalent tokens/day (post-cache) | ~290 M" (§2). The printed derivation gives `1.06 B × 25% = 265 M`. Applying the stated discount to input only gives `(84,000 × 25% + 4,200) × 12,000 = 302.4 M`.
- "Two populations of runs need to be summed separately because their durations differ by three orders of magnitude:" The stated means give `10,800 ÷ 90 = 120`, about two orders. Section 4b also calls four minutes the median, while §2 calls it p95 and §10 gives a 90-second median.
- "Every number above assumes 80% of traffic lands in an 8-hour window" (§10). The long-tail calculation spreads its 60 daily arrivals over 24 hours.
- "Blows the p95 turn-latency budget from §1 on every sandboxed call" (§10). The stated cold-start cost is 100 to 500 ms against a 3-second added-overhead budget. The page gives no remaining-overhead figure that puts those calls over budget.
- `"Failed" is not terminal` (§4b). `resume_or_start` restores only `running` checkpoints. It starts at step zero for `failed`, `paused`, and `done` checkpoints despite the stated recovery and terminal-state rules.
- "a checkpointed run (§4b) that started against version N keeps calling version N until it completes" (§11). The checkpoint stores no version pin, and §4a resolves the latest visible, non-deprecated version at call time. The §8 tenant-only rollback also has no override in the shown code. `deprecated` applies to the whole version.
- "candidate is still ranked #1 for queries that picked this tool before" (§4a). Replay passes only `[candidate]` to the ranker, so it cannot detect a sibling taking first place.
- "Trace payload sampling | Uniform 10% platform-wide (§4e)" (§5). The trust-tier table sets elevated payload sampling to 100%.
- "Unbounded trace retention cost more than inference." The incident puts trace storage at about 40% of inference spend.
- "the tenant's dashboard shows four turns, one skill used, three tools called" (§4g). The walkthrough makes four calls across two distinct tools: one search and three status updates.
- "a 300-second token that leaks (logged accidentally, cached by a misbehaving proxy) is a five-minute exposure window" (§4f). The code sets JWT `exp` to `300`, an absolute timestamp, instead of adding 300 seconds to the issue time.

## case_studies/design_ai_code_review.md
**Clips**

- **failed-delivery-still-posts-a-review** (A)
  - Heading: Webhook-to-review pipeline
  - Idea: GitHub closes a slow webhook while the review keeps running, so manual redelivery can make a finished review appear twice.
  - Rests on: "BROKEN: synchronous review in the webhook handler blows GitHub's 10-second delivery timeout."
  - Steps: 1. Send a webhook from GitHub into the reviewer. 2. Close the connection at 10 seconds and move the delivery into GitHub's failed list. 3. Let the running reviewer post its comments to the PR. 4. Redeliver the failed event and watch a second copy land. 5. Replay with a queue: the webhook sends an early reply while the worker takes the job. 6. Send the event again and stop the second post at the duplicate check.
  - Numbers: 10 seconds for the webhook timeout, 15-45 seconds for the review, and under 2 seconds for the queued reply, all from the pipeline section.
  - Nearest: `crash-between-the-send-and-the-record`. Here the worker finishes after the sender records a failure, and a person starts the second run.

**Page faults**

- "Method getUserData uses snake_case but codebase convention is camelCase" `getUserData` is already camelCase.
- `@@ -45,6 +45,12 @@ public class UserService {` claims 6 old lines and 12 new ones. The displayed hunk has 3 old and 4 new. Its two additions are at new lines 46 and 47.
- "Token budget (default 4,000): hunks 40% | context 30% | LSP symbols 20% | tests 10%." The builder counts the full diff without enforcing its 1,600-token share and gives each hunk a fresh 1,200-token allowance for context.
- "Blocking gate: with block_on_critical: true and a critical finding, the commit status is \"failure\" and branch protection blocks the merge until the finding is fixed or dismissed." Section 4.5 requires critical findings to also have confidence above 0.9.
- "the queue deduplicates on (repo, PR, head SHA) with a 5-minute NX lock" The key omits the PR number. Two PRs in the same repo with the same head share a claim.
- `return  # a previous delivery of this same head SHA already posted` The claim is written before the POST. A failed POST leaves the claim in place, and the code also ignores HTTP error statuses.

## case_studies/design_ai_coding_assistant.md
**Clips**

- **dependency-change-reaches-unchanged-importers** (A)
  - Heading: Common Pitfalls & War Stories
  - Idea: A dependency version change sends reindex jobs to files that import the package, even when those files had no edits.
  - Rests on: "When `requirements.txt` or `pyproject.toml` changes, invalidate all chunks that reference changed packages by re-indexing all files that import those packages."
  - Steps: 1. Slide the dependency manifest from version 1.3 to 2.0 while the source files stay still. 2. Send a lookup from the changed package back along its import links. 3. Pull the matching files into the index queue. 4. Remove their old chunks and insert chunks from the source files. 5. Leave the unrelated files and their chunks on the shelf.
  - Numbers: SQLAlchemy 1.3 to 2.0 and 50,000 stale chunks come from the incident. The page gives no count of importing files.
  - Nearest: `one-edit-re-embeds-one-section`. Here the rebuild travels along import links to source files with no edit.

**Page faults**

- "Every chunk is a complete function, class or method, so embeddings represent coherent units instead of fragments cut mid-signature." Section 4.7 splits oversized functions into inner blocks. It also uses byte offsets to slice a Python string, which can cut at the wrong place after a multibyte character.
- "Deleting by `file_path` before re-inserting makes each file's update idempotent, so re-running the same commit range after a crash converges to the same index." The code reads the working tree and resolves `HEAD` again on retry. If it indexes a new file before crashing and the next commit deletes that file, the combined diff can omit the path and leave its chunks behind.
- "Run static analysis such as Semgrep on every generated block and block on a hit" The example scans the replacement and returns it even if that scan still finds an error.
- "effective ≈ 3 TFLOP per completion" With the 200-token file outline in section 4.6 and a 70% hit rate, the stated FLOP model gives `2 × 3B × (1,500 − 140 + 40) = 8.4 TFLOP`.
- "38.4M × 0.12 × 3 TFLOP = 13.8 PFLOP/day avoided" The product is 13.8 EFLOP/day. That is about 1.2 H100s over 8 hours, or 0.4 over 24 hours at 400 TFLOP/s.

## case_studies/design_ai_companion_platform.md
**Clips**

- **new-sessions-leave-before-open-sessions** (A)
  - Heading: Q: How would you design a gradual feature rollback for "relationship mode" to avoid a repeat of the Replika incident?
  - Idea: The sunset closes entry in stages, then moves the remaining open sessions at the deadline.
  - Rests on: "Phase 3 (day 31-60): new sessions in relationship mode redirect to a "friendship mode" equivalent with ~80% feature overlap; only existing open sessions retain full relationship mode."
  - Steps: 1. Stop new users at the relationship-mode entrance. 2. Send export offers to existing users. 3. Send a returning user's new session into friendship mode while an open session stays in relationship mode. 4. Space out affectionate replies in the remaining old sessions. 5. Move every remaining session into friendship mode.
  - Numbers: Days 1-7 close entry, days 8-30 offer export, days 31-60 redirect new sessions, days 61-89 soften replies, and day 90 ends the mode. The page estimates 80% feature overlap.
  - Nearest: `rollback-misses-the-conversations-already-pinned`. Here open sessions stay by design, then a deadline moves them onto the new path.

- **home-memory-crosses-to-away-inference** (A)
  - Heading: Q: How do you enforce EU data residency for GDPR without breaking conversation continuity when a European user travels to the US?
  - Idea: Keeping the memory store in Europe still sends conversation data to the US when inference runs there.
  - Rests on: "When a European user sends a message from the US, the API gateway uses their JWT's `home_region` claim to route the *memory read and write* operations to eu-west-1, while the *inference compute* can run in us-east-1 for lower latency."
  - Steps: 1. Send a message from the US to the gateway. 2. Send the memory read from the gateway to Europe. 3. Bring a copy of the history back across the border into the US inference prompt. 4. Stream the reply to the user. 5. Send the memory update back to Europe while the original store stays in place.
  - Numbers: About 80 ms of added latency for the cross-region memory fetch, from the interview answer.
  - Nearest: `full-foreign-pool-restores-the-eu-route`. Here one request uses both regions, and history crosses the border to reach inference.

**Page faults**

- "EU users' conversation data must remain in eu-west-1" The US inference path sends EU conversation history to `us-east-1`.
- "Safety Post-check gates the response before it streams to the client" The data flow says the completed-response check runs during streaming, with only the first 20 tokens held initially.
- `cache key = (H, suffix_first_token)` This key splits identical character prefixes when the first suffix token differs. Section 4a says users share the character prefix blocks.
- `Stage 2: Llama Guard 4 (15 ms p50, only for borderline)` The code calls it for every text that passes the rule checks. The age check also skips `WARN` requests despite section 11 saying it runs on every user message.
- "A user with 10,000 messages of history (average after 6 months of daily use) generates ~5 million tokens." Section 2 gives 230 tokens per exchange. Even counting 10,000 full exchanges yields 2.3 million tokens.
- "Holding 40 adapters hot: 40 × 0.8 = 32 GB" is followed by a claim that this exceeds the per-GPU KV budget. Section 10 gives 72 GB per GPU.
- "100 conversation stubs (10 turns each) are generated against each of 50 canonical characters." The next check compares turns 5 and 50. A 10-turn stub has no turn 50.
- "allowing it to fit on a single 8-GPU H100 pod instead of two" Section 4b already puts FP16 70B on one 8-GPU pod. Its 140 GB of weights fit within `8 × 80 = 640 GB`.
- "a 128K context session requires ~13 GB of KV cache per session" Section 10 gives 1.074 GB at 8K for the 32B model. At 128K that is about 17.2 GB, or 16 times as much.
- "0.5% of a 200-token response" is 1 token. The reminder adds `100 / 20 = 5` tokens per turn, or 2.5%. The full prompt adds `2,000 / 20 = 100`, which is 20 times as much, versus the stated 5 times.
- `+10% change` labels rows that include `8K` to `10K` (+25%), `100` to `120` (+20%), and `300 GB` to `360 GB` (+20%). The hit rate falls from 70% to 60%, a drop of 10 percentage points.
- "$0.30/day/paying user with 20 messages/day = $0.015/message revenue for paying users." At the stated $10 per month, a 30-day month gives about $0.33 per day and $0.0167 per message.
