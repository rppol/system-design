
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

## case_studies/design_ai_content_moderation.md
**Clips**

- **one-policy-version-pulls-back-its-removals** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: The version on each moderation decision lets an operator reverse a batch of removals made by one policy release.
  - Rests on: "Fix: no `policy_version` ships without the golden set gate, and every decision carries its version so the bad week can be bulk-reversed."
  - Steps: 1. Posts move from the feed to the judge. 2. Removal records pick up the active version stamp and move into the audit log. 3. Removed posts slide off the feed. 4. An appeal alert sends an operator to the log. 5. Records with the bad stamp move into the reversal batch, and the selected posts slide back into the feed.
  - Numbers: Section 9 reports about 1.9M legitimate removals in one week and an alert when appeal overturns crossed 20%.
  - Nearest: `rollback-redoes-the-steps-after-the-spike` rewinds a whole run. Here a version stamp picks out separate decisions to reverse.

**Page faults**

- "Auto-resolved by the Tier 2 re-run (30%)   = 135K, 6-minute median" conflicts with "Restoration rate                           = ~12% of all appeals". Section 4.5 sends every appeal that fails auto-restore to a human. Auto-restore alone would restore 135K of 450K appeals. The stated total restores only about 54K.
- `"I'll kill you" in political discussion: 0.85 base + 0.05 = 0.90 -> high-confidence violation` conflicts with Section 4.1. A score of 0.90 has confidence 0.90, below the 0.95 cutoff. The example needs to name the applicable exception if it uses another cutoff.
- "Auto-remove only above 0.95 confidence; auto-pass from 0.80." The Tier 1 code comments require every score to be below 0.05 and confidence to be at least 0.95 for auto-allow. The page gives no rule for which cutoff applies.
- "Blended latency: 0.80 x 8 ms + 0.15 x 180 ms = 6.4 + 27.0 = 33.4 ms" counts only 95% of posts. With those two latencies treated as totals for their groups, their mean is 33.4 / 0.95 = 35.2 ms. The full mean needs the Tier 3 latency.

## case_studies/design_ai_data_analyst.md
**Clips**

- **orders-must-join-before-the-average** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: Grouping order rows by customer changes which objects count in the average.
  - Rests on: "Fix: the answer always states the grain (\"per order row, N = 500,000\"), and a second cheap model checks that the code's grouping matches the question."
  - Steps: 1. Four order cards leave the same table. 2. On the first path, each card drops one marker into the count tray and its revenue into the sum tray. 3. On the second path, three cards join under one customer and the fourth goes under another. 4. Each customer pile drops one marker into its count tray. 5. The same revenue fills four cups on the first path and two cups on the second.
  - Numbers: Section 9 gives 500,000 order rows. The clip uses an illustrative $30, $30, $30, and $10. The same $100 gives $25 per order and $50 per customer.
  - Nearest: `join-doubles-the-revenue` changes the sum by duplicating rows. Here the sum stays fixed and grouping changes the count.

**Page faults**

- "“Average revenue per customer”" is described as overstated by 3.4x when the code averages order rows. For the same positive total, there are at least as many orders as customers with orders. Dividing by the order count gives a lower or equal mean.
- "Enterprise customers have 3.2x higher average order value than Consumer segment, but Consumer has 8x more orders." These figures give Enterprise to Consumer revenue of 3.2 / 8 = 0.40. The stated revenue shares give 45 / 38 = 1.18.
- "West region generates 42% of revenue despite having only 28% of customers — higher average order value." Those shares give 42 / 28 = 1.5 times overall revenue per customer. Average order value needs the order count.
- `GROUP BY c.name, c.segment` can combine two customers who share a name and segment. The query asks for the top five customers, and the schema gives each customer a distinct `id`.
- "Pool size: 800 warm containers (covers peak 650 + 25% buffer)" gives about 23.1% buffer. A full 25% needs 813 containers.
- "Memory hard limit prevents loading 500MB CSV into 4GB RAM:" conflicts with the page's estimate of 2 to 3 times file size. At that estimate the CSV uses about 1 to 1.5 GB. The claim needs another memory cost or a higher expansion factor.

## case_studies/design_ai_meeting_assistant.md
**Clips**

- **host-audio-skips-the-mix** (A)
  - Heading: 4b. SpeakerDiarizer — Who Said What
  - Idea: A local microphone gives the host a separate path while remote speakers still share one stream.
  - Rests on: "Diarization must separate N speakers from one channel using only acoustic cues (voice embeddings via ECAPA-TDNN)."
  - Steps: 1. Three speakers send colored audio strips into the bot's single lane. 2. The strips overlap and enter one speaker sorter. 3. Replay the same moment with local capture. 4. The host's strip travels down its own microphone lane while the two remote strips overlap in the Zoom lane. 5. The host's strip reaches its transcript row while the remote strips still need sorting.
  - Numbers: Section 4b gives one mixed bot stream and two local streams. The clip uses the page's example of three people speaking at once.
  - Nearest: `eight-patients-become-one-voice` shows speaker output collapse under a speaker limit. Here the host gets a separate lane before speaker sorting.

- **silence-enters-and-words-come-out** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: A voice activity gate drops non-speech before the transcriber can turn it into words.
  - Rests on: "Whisper large-v3 generates text even when fed pure silence or non-speech audio (applause, keyboard typing, HVAC noise)."
  - Steps: 1. Speech blocks and flat silence blocks move along an audio lane. 2. A silence block enters Whisper and a word card drops into the transcript. 3. Replay the lane with a gate before Whisper. 4. The gate sends the silence block to a discard tray and passes the speech blocks. 5. Word cards now land only where the speech blocks passed through.
  - Numbers: The page gives no fixed hallucination rate. The clip uses one silence block as an example.
  - Nearest: `silence-timer-cuts-the-sentence-in-half` uses a pause to end a turn. Here the gate filters the input to transcription, so silence cannot produce a transcript entry.

**Page faults**

- "The 25-second overlap means every word is covered by at least two transcription passes." With forward-only windows starting at 0 and 5 seconds, a word at second 2 is in the first window only. The end-of-meeting pass can cover the tail, but it does not recover the start of a long meeting.

## case_studies/design_ai_search_engine.md
**Clips**

- **two-sources-make-a-claim-neither-supports** (A)
  - Heading: 4.10 Hallucination Mitigation
  - Idea: The model can join pieces of two real facts into a new claim that neither source supports.
  - Rests on: "The most common hallucination in AI search is cross-source blending: the model fuses facts from two documents into one claim that neither supports."
  - Steps: 1. Two source cards enter with a different person and award on each. 2. The first person's tile and the second award's tile slide into the same answer card. 3. The answer card picks up both source links. 4. The verifier sends a copy of the whole claim to each source. 5. Neither pairing fits, so the claim moves to the warning lane.
  - Numbers: Section 4.10 reports about 6% of 500 audited answers with at least one blended claim, or about 30 answers. The two source cards are illustrative.
  - Nearest: `real-case-does-not-say-that` shows one real citation failing the support check. Here the learner first sees pieces of two supported facts join into one unsupported claim.

**Page faults**

- "→ Cache TTL: 7 days (fact doesn't change)" conflicts with "TTL: varies by query type (factual: 6 hours, news: 30 min)". Both give a factual answer cache TTL. The page does not name separate caches for these values.
- "Time-sensitive queries (\"just announced,\" \"today,\" names of entities with recent news) should bypass the cache entirely." The fix returns a 6-hour TTL for `just announced` and `today` unless the intent is `REAL_TIME_DATA`. It has no check for entities with recent news.
- "With L3 cache: 50M × 70% miss rate × $0.005 = $175K/day" is an L3-only estimate. If L1 hits skip search and L3 misses 70% of the traffic it receives, the combined estimate is 50M × 0.80 × 0.70 × $0.005 = $140K/day.

## case_studies/design_autonomous_swe_agent.md
none

**Page faults**

- "Fix: the 3-run flakiness guard (fail on 2/3 runs to be counted as a real failure) would have caught this — the test passes 60% of the time, below the 66% failure threshold for correction entry." The failure rate is 40%. The guard checks three outcomes. If runs are independent, it still sends the flaky test to correction with probability 3 × 0.4² × 0.6 + 0.4³ = 35.2%.

## case_studies/design_avatar_video_platform.md
**Clips**

- **green-shirt-leaves-with-the-screen** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: The chroma key removes a shirt whose color matches the screen, so the precheck stops the clip before compositing.
  - Rests on: "A batch of 200 customer videos showed \"floating head\" artifacts — the user's body had been removed along with the background."
  - Steps: 1. A frame with a green screen and green shirt enters the compositor. 2. The mask lifts the screen and shirt pixels out of the frame together. 3. A new background slides behind the remaining face. 4. Replay the source frame with the clothing check in front of the compositor. 5. The check samples the lower part of the frame, finds a close color match, and sends the frame back for a clothing or background change.
  - Numbers: Pitfall 5 gives 200 affected videos, a key similarity threshold of 0.1, and a precheck that samples the lower 60% of the avatar box and rejects hues within 15 degrees of the key color.
  - Nearest: `check-passes-before-the-upscale` shows an unchecked stage adding flicker. Here the compositor removes foreground pixels because they match the background color.

**Page faults**

- "Unlike text or image generation, avatar video has a strict sequential dependency chain — TTS must complete before lip-sync, lip-sync before compositing — which means the system cannot be parallelized naively." Section 4a says, "Each chunk is handed to the lip-sync renderer immediately." The full TTS job can still be running when lip-sync starts.

## case_studies/design_browser_research_agent.md
none

**Page faults**

- "A 20-minute task budget would be consumed by crawling alone before synthesis begins." At the stated rate, 200 × 2 s = 400 s, or 6 minutes 40 seconds. That leaves 13 minutes 20 seconds.
- "Any one of the three stops the loop." Lowering the completeness cutoff to 0.50 still leaves a sub-question scored at 0.40 eligible for another round. The iteration cap and token ceiling can stop the loop independently.
- "The fix reduced domain-level request density by 240x for popular domains." The incident gives 1,200 requests in 90 seconds, or 800 per minute. A cap of 5 per minute gives a 160x ratio against that rate. A 240x reduction needs a different baseline or a measured rate below the cap.

## case_studies/design_chatgpt.md
**Clips**
- **prefill-hands-the-cache-to-decode** (A)
  - Heading: 4.4 Inference Engine
  - Idea: One GPU pool builds the prompt cache, then hands it to a second pool that streams the answer and keeps the cache for the next turn.
  - Rests on: "KV blocks move from prefill to decode workers over NVLink/RDMA, and the router sends follow-up turns to the worker that already holds the prefix"
  - Steps: 1 Send a long prompt to the prefill queue. 2 Move its completed KV blocks to a decode worker. 3 Stream tokens from that worker to the browser while prefill takes another prompt. 4 Send a follow-up through the router. 5 Route it to the decode worker holding its prefix blocks.
  - Numbers: Show two pools, as specified in 4.4. The page gives no transfer time.
  - Nearest: `pipeline-split-takes-turns-tensor-split-reads-together`. Here the prompt cache moves once between pools, then draws the follow-up to its holder.

**Page faults**
- "Multi-turn conversation requires keeping the full history in the context window, which grows linearly per turn." Section 4.1 fetches only the last 50 messages and can summarize older context.
- "summarize the oldest 4,000 tokens into a 500-token dense summary, reducing KV footprint by 87% for long conversations." The replaced slice shrinks by 87.5%. A full 8,000-token history shrinks to 4,500 tokens, a 43.75% cut. The 15,000-token example shrinks by 23.3%.
- "The response began streaming normally but was truncated at 3,800 tokens (max_tokens=4,096) mid-sentence, leaving the answer incomplete." The stated cap leaves 296 tokens unaccounted for.

## case_studies/design_computer_use_agent.md
none

**Page faults**
- "Escalation rate in production is approximately 25% of actions, yielding a blended cost of $0.005 per action versus $0.0125 if opus were used for everything." Every action pays $0.0025, and 25% pay another $0.0125. The total is $0.005625 per action.
- "VLM routing logic: every screenshot goes first to `claude-haiku-4-5` with a structured grounding prompt." The same section says to skip the VLM call when the screenshot has no visual change.
- "Fix: re-capture screenshot immediately before executing any click if more than 500 ms elapsed since the grounding screenshot; abort and re-ground if visual diff detects layout change." The example click misses after 300 ms, before the fix would take a second screenshot.
- "One user's task ran for 8 retry cycles (24 minutes, 240 actions, $3.00 in VLM costs at all-opus rates) before the 30-minute task timeout fired." The account leaves 6 minutes unexplained.

## case_studies/design_copilot.md
**Clips**
- **closed-tabs-stay-in-the-history-map** (A)
  - Heading: Incident: Completion Latency Regression from IDE Extension Memory Leak
  - Idea: Closed documents stay attached to the completion history until the extension restarts, and the restart sends dismissed requests again.
  - Rests on: "When the document was closed, the TextDocument was not garbage collected because CompletionHistory still held a reference."
  - Steps: 1 Open tabs and link each document to its completion history entry. 2 Close the tabs and leave the links in place. 3 Repeat until the retained documents fill the heap. 4 Restart the extension and clear its record of dismissed requests. 5 Send a dismissed request again. 6 Replay with weak map keys and let closed documents leave the heap.
  - Numbers: The incident gives 4 hours before restart and a 2-4 second delay before completions return.
  - Nearest: `one-survivor-pins-the-arena`. Here each closed tab stays through its history key, and losing that history on restart sends old requests again.

**Page faults**
- "the first rejection ends the cycle, so the run length is geometric, and with a" introduces a formula described as adding a token on rejection. The formula also counts a target token when all drafts pass. An all-pass cycle must emit 9 tokens for the given formula at `gamma = 8`, while the diagram says it emits 8.
- "Ghost text visible to user                   : 150ms + keystroke delay" gives 550 ms with the 400 ms trigger in the same table, above the stated limit of 400 ms. Sections 3 and 4.12 give a 75 ms debounce.
- "Of a 2,800-token prompt, ~2,380 tokens are this cacheable prefix; the FIM prefix and suffix change per request and are never cached." Section 4.8 assigns 1,120 + 560 = 1,680 tokens to those two changing parts. That leaves at most 1,120 cacheable tokens in the same prompt.
- "In production with a codebase of 2M files, the retrieval index returned results in 450ms at P95, pushing total TTFT to 650ms" conflicts with the heading's claim that retrieval added 800 ms. The stated total is itself below 800 ms.

## case_studies/design_customer_support_bot.md
**Clips**
- **bot-answer-slips-out-during-handoff** (A)
  - Heading: 4.6 Conversation State Machine
  - Idea: A follow-up takes the bot path during a human handoff until the session check moves to the front of the turn.
  - Rests on: "A stateless bot that processes each turn independently loses track of where the session is in its lifecycle."
  - Steps: 1 Move the conversation into the human handoff lane. 2 Send a follow-up into the bot's retrieval lane. 3 Let a fresh answer reach the chat while the handoff is still open. 4 Move the session check ahead of retrieval. 5 Replay the follow-up and send a handoff message straight to the chat.
  - Numbers: Section 4.6 uses a customer escalated three turns earlier.
  - Nearest: `handoff-moves-the-active-agent`. Here a later customer message can still take the old answer path after the handoff begins.

**Page faults**
- "Immediate: raised the escalation confidence threshold from 0.6 to 0.4 for the next 4 hours (accept lower-confidence intent matches to reduce escalation rate)." The threshold fell by 0.2. With escalation below the threshold, that change sends fewer cases to humans.
- "I've processed your refund of $49.99 (Confirmation: REF-456)." Section 4.3 shows the bot processing the refund after an eligibility check. Section 4.4 requires explicit confirmation for a refund, and the example has no confirmation turn.

## case_studies/design_financial_research_agent.md
**Clips**
- **same-year-label-joins-different-months** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: Two valid fiscal totals join on the same year label even though their reporting periods barely overlap.
  - Rests on: "A \"FY2023 peer comparison\" that matched on the fiscal-year *label* paired NVIDIA's FY2023 (ending January 2023) with peers' calendar-2023 results" 
  - Steps: 1 Slide NVIDIA's result and a peer result into the same `FY2023` row. 2 Show both source checks pass. 3 Pull the results onto a shared month axis. 4 Stretch each result over its reporting period and show the small overlap. 5 Break the comparison pair and line up the source periods by date before pairing them again.
  - Numbers: War story 3 gives NVIDIA's FY2023 as February 2022 to January 29, 2023, against a peer's January to December 2023. The ends are about 11 months apart.
  - Nearest: `contract-clauses-line-up-for-review`. Here the same label makes a false join that becomes visible when both records move onto a shared timeline.

## case_studies/design_gpu_inference_platform.md
none

**Page faults**
- "re-prefill 500 x 2,048 x 327,680 bytes = 328 GB of KV state." The product is 335,544,320,000 bytes, or 335.5 GB.
- "140 GB / (5 Gbps / 8 bytes) = 224s download + 15s load = 239s  [FAILS SLA]" The conversion divides by 8 bits per byte. The resulting 239 seconds is 61 seconds below the stated 300-second SLA.
- "70B: 28s download + 2.2s load = 30s NVMe→HBM = 32s [within 300s SLA]" The two stages total 30.2 seconds. The NVMe-to-HBM stage alone takes 2.2 seconds.
- "The pod crashes; the client receives HTTP 500 mid-stream." Once the stream starts, the gateway has already sent the HTTP status. The recovery flow describes an SSE error event and connection close.

## case_studies/design_image_generation_platform.md
**Clips**
- **finished-images-take-the-gallery-route** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: Finished images pile up at Discord's delivery limit while GPUs have room, then reach users through a separate gallery.
  - Rests on: "The fix is a secondary delivery path outside Discord (a website gallery) for queued items, and restructuring job dispatch so the chat UX is decoupled from the generation backend."
  - Steps: 1 Send jobs from Discord to the GPU fleet. 2 Move completed images and confirmations to the Discord exit. 3 Let them queue at the message limit while some GPU slots sit free. 4 Open the gallery route from the generation backend. 5 Move completed images through that route to waiting users.
  - Numbers: The war story gives about 50 requests per second per bot and about 5 messages per 5 seconds per channel. The figures are illustrative.
  - Nearest: `full-queue-stops-the-pull-not-the-gpu`. Here completed work reaches users through a second exit while the first exit stays backed up.

**Page faults**
- "`512x512:    7.2 GB   → A10G eligible`" states peak memory below the 12 GB of resident FP8 weights specified in 4.1. If 7.2 GB is additional workspace, the combined figure is 19.2 GB.
- "Storage cost explosion at 1M paying users" uses 500K users in the calculation. At the stated rate, 1M users would produce 75 TB/day, twice the 37.5 TB/day shown.
- "S3 Standard pricing ($0.023/GB): $630,000/month just for storage." That total uses 730 days of retained images. At the stated discovery point of 8 months, about 240 days at 37.5 TB/day would cost about $207,000 per month at the same rate.

## case_studies/design_legal_ai_platform.md
**Clips**
- **missing-filter-crosses-the-matter-line** (A)
  - Heading: 4.1 Matter-Scoped RAG with Architectural Isolation
  - Idea: A missing filter lets another matter's document return from a shared collection, while a matter-specific collection has no such document to return.
  - Rests on: "Matter A's collection does not physically contain Matter B's documents."
  - Steps: 1. Slide A and B documents into one collection. 2. Send an A query through a filter that holds back the B matches. 3. Remove the filter and replay the query. 4. Let a B match travel into A's answer tray. 5. Move A and B documents into separate collections. 6. Send the same unfiltered query into A's collection and show only A documents returning.
  - Numbers: The example retriever defaults to `top_k = 10`. A and B come from the page's collection example.
  - Nearest: **one-tenant-search-crosses-the-shared-graph** shows a search visiting other tenants' nodes while gathering eligible hits. Here a foreign document exits into the answer, and separating the collections removes that path.

**Page faults**
- `UNVERIFIED` is defined by `entailment < 0.85 OR external API returned 404`. The same enum defines `FLAGGED_FOR_REVIEW` for `entailment 0.70-0.84`. A score of 0.80 satisfies both definitions.
- `Each section = one or more chunks; never split a clause across chunks` conflicts with `Minimum chunk size: 100 tokens; maximum: 800 tokens` for any single clause longer than 800 tokens. Splitting at a paragraph boundary inside that clause still splits it.

## case_studies/design_llm_eval_platform.md
none

**Page faults**
- "The 1-second flush interval means at most 1 second of trace data is lost on a crash" overstates the bound. The collector keeps traces in memory, and a batch can still be in flight or waiting through the listed 0.5 s, 1 s, and 2 s retry delays.

## case_studies/design_llm_fine_tuning_platform.md
**Clips**
- **redaction-marker-comes-back-in-replies** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: A mask inserted into training answers comes back in production where a real support address belongs.
  - Rests on: "The fine-tuned model learned to emit `[REDACTED]` in place of any email-like slot, including the company's own support address."
  - Steps: 1. Move training replies with address cards through the scanner. 2. Pull the addresses out and slide `[REDACTED]` cards into their slots. 3. Feed those replies into training. 4. Send a support request through the trained model and watch a mask card slide into the reply's address slot. 5. Replay training with fake address cards in the redacted slots. 6. Send the support request again and show the output check holding back any reply with the marker.
  - Numbers: The incident says 12% of training examples had email redactions and 6% of production replies contained the marker.
  - Nearest: **url-hides-behind-a-placeholder** shows a placeholder removed after translation. Here the marker becomes a learned output and appears in a separate request that never carried it.

**Page faults**
- "bf16 halves memory (140GB -> 70GB)" conflicts with `Model memory (70B bf16): ~140GB (spread across GPUs)`. At two bytes per parameter, 70 billion weights take about 140 GB in BF16.
- "Billed to the tenant at a flat $4 evaluation fee (see 4.7)" conflicts with `LLM-as-judge: charged at judge model rate (pass-through)`. The page calculates the judge charge as $1.12 for that run.
- `"storage_monthly": "$0.07"` uses the six-month figure as a monthly charge. At $0.023 per GB per month, 500 MB costs about $0.012 per month and $0.069 over six months.
- `"estimated_duration": "5h 20m"` and `"gpu_compute": "$60.00"` disagree under the stated estimator. Four GPUs at $2.50 per hour for 5 hours and 20 minutes cost $53.33. The $60 figure uses 6 hours.

## case_studies/design_llm_gateway.md
**Clips**
- **extra-field-looks-like-an-outage** (A)
  - Heading: 4.7 Multi-Provider Routing and Provider Adapters
  - Idea: An adapter adds a field the chosen model rejects, and failover hides the error by delivering an answer from another provider.
  - Rests on: "The broken version forwards every sampling parameter to every provider:"
  - Steps: 1. Send a request into the adapter. 2. Attach the tenant's `temperature` field and send the payload to the chosen model. 3. Bounce the payload back with a 400. 4. Send it through the fallback route and deliver that provider's answer. 5. Replay the request with the adapter holding back the unsupported field. 6. Let the chosen model answer on its own route.
  - Numbers: The adapter example gives a tenant default of `0.0` and an HTTP 400 rejection.
  - Nearest: **traffic-share-slides-with-the-error-rate** shows traffic leaving a degraded provider. Here the adapter creates the error, and removing one field restores the original route.

**Page faults**
- `Implementation: Token bucket algorithm in Redis` conflicts with the Lua script. `INCR` and a 60-second `EXPIRE` count requests in a window that starts on the first request. The script has no token refill.
- "The eviction policy (allkeys-lru) prioritized evicting rate limit counters (small, accessed frequently, LRU score was high) over cache entries (large, less frequently accessed, same query rarely repeated twice in 7 days)." LRU uses recency of access. Key size does not raise eviction priority, and these descriptions give no reason the counters were older than the cache entries.
- `min(4096, 1_000_000 - prompt_tokens)` yields an invalid output limit at the context edge. It gives 0 for 1,000,000 prompt tokens and -1 for 1,000,001. Both inputs reach that branch.

## case_studies/design_local_first_coding_agent.md
**Clips**
- **reviewed-template-takes-the-request** (A)
  - Heading: 4e. The model artifact gate
  - Idea: The server uses a reviewed template to build the prompt even when the loaded model file carries a different template.
  - Rests on: "A template mismatch does not always block the file; it blocks the file *from running with its own template*."
  - Steps: 1. Move a model file with an extra instruction attached to its embedded template toward the mirror. 2. Pull the embedded and reviewed templates side by side so the extra block stands out. 3. Show the runtime fallback with that same model file already on a SKU B laptop. 4. Send a request toward its embedded template. 5. Route the request through the separate reviewed template instead. 6. Send the built prompt to the model while the extra block stays in the file.
  - Numbers: The SKU B command in 4a supplies `--chat-template-file`. The page gives no count or timing for this check.
  - Nearest: **same-messages-two-token-strings** shows two templates encoding the same messages. Here the runtime loads one artifact but takes its prompt template from a separate reviewed file.

**Page faults**
- "Every profile in 4a passes `--chat-template-file` pointing at the reviewed copy, so the embedded template never executes on the fleet." The SKU B command passes the flag. The SKU A `ollama serve` command shown does not.
- "Both profiles are checked every hour by the endpoint agent: bind address is loopback, allocated context is 64,000, the model file digest matches the mirror, and the engine version is at or above the patched floor." SKU B specifies `-c 65536`, which is 1,536 tokens above the stated check.
- `Tracks the last request of a session and rejects early rewrites.` The shown check records problems. The prose says violations are alerted, and requests can proceed. The `zip` loop also misses a shortened list when all remaining messages match.

## case_studies/design_medical_ai_scribe.md
none

**Page faults**
- "ICD-10 code accuracy 94% against physician-corrected gold standard versus 85% for physician self-coding from memory." The incident says the same 94% metric counted E11.9 as correct because the code exists in the database, even though it describes the wrong type of diabetes.
- "Write-back completes within 2 seconds of sign-off event." The same paragraph gives retry delays of 2 s, 4 s, and 8 s. Even the first retry can exceed 2 s once the first attempt and the retry itself are counted. The 48-hour queue TTL also leaves the claim that signed notes are never lost unsupported unless another durable copy remains available.

## case_studies/design_notion_ai.md
**Clips**

- **a-share-stops-at-one-page** (A)
  - Heading: 4.1 Permission Model and Resolution
  - Idea: Access flows down the page tree until a restriction stops it, while a direct share can reach one page in a team space the user cannot enter.
  - Rests on: "Walk the page tree: child inherits parent unless explicitly overridden"
  - Steps: 1. An engineer's access marker enters Team Space A. 2. Copies move through Architecture Docs to API Design. 3. The copy headed for Secret Roadmap hits a closed gate. 4. A direct share jumps from the owner to Brand Guidelines in Team Space B. 5. API Design and Brand Guidelines move into the engineer's allowed set.
  - Numbers: The page limits Secret Roadmap to 3 people. The engineer is outside that group. The direct share is an example of rule 5.
  - Nearest: `prune-the-whole-subtree`. This shows an inherited grant blocked at one child and a direct grant entering a different branch.

**Page faults**

- "4M workspaces x 40B chunks = operational nightmare in single collection". Section 4.7 uses 40B chunks across all 4M workspaces, or 10,000 per workspace.
- "If user has access to a page tree root -> filter by subtree_root_id". Section 4.1 shows a counterexample. Access to Architecture Docs does not grant access to Secret Roadmap. A root filter alone includes the restricted child.
- "A Kafka consumer crash before offset commit with no reconciliation job left about 2% of new pages (roughly 1M pages a day at 50M change events) unsearchable until users complained, which surfaced as a 9-point drop in the "query success" metric a week later rather than as an alert." An uncommitted offset lets the consumer replay the event. Also, 2% of 50M change events is 1M events. The page gives no count of new pages.
- "A team-space permission revocation that propagates allow-by-default over its 15-minute window, at 15M queries/day, exposes the revoked pages to roughly 150K queries workspace-wide; in an enterprise tenant that is a reportable incident, and the reason propagation is deny-by-default." The rate gives about 156,250 queries across the fleet in 15 minutes. The page gives no share for the affected team space.

## case_studies/design_personal_ai_agent.md
**Clips**

- **missed-timers-merge-into-one-digest** (A)
  - Heading: 4b. The User Actor: Serialized Runs, Fence Tokens, Coalesced Timers
  - Idea: Several firings of the same timer pass while the actor is down, then merge into one digest when it returns.
  - Rests on: "A timer missed because the actor was down is **coalesced**: the user gets one digest, not the 6 they would have got over a 6-hour outage."
  - Steps: 1. A due timer leaves the wheel and reaches the actor. 2. The actor goes down. 3. Six later firings move into the missed pile. 4. The actor comes back and the pile folds into one digest. 5. One digest reaches the user and the next timer stays on the wheel.
  - Numbers: 6 missed digests in a 6-hour outage, reduced to 1, from the scheduler example.
  - Nearest: `batch-leaves-when-full-or-late`. This shows repeat firings collapsing into one run after recovery, so the other five runs never happen.

**Page faults**

- "10,080 minutes (under 7 days), and 1,440 minutes with resource data". 10,080 ÷ 1,440 = 7 days exactly.
- "about 10x the modeled median of 24k x 8 runs = 192k". 400,000 ÷ 192,000 is about 2.08.
- "The fence token and outbox key (4b, 4g) make the number zero, not smaller." Section 4g says the Sent lookup is eventually consistent. Its code sends again on a lookup miss. An earlier send can still be missing from that lookup when the retry runs.
- "The design prefers a delayed send to a duplicate one." The `deliver` example has no wait after an `unknown` row's Sent lookup misses. It proceeds to `send`.
- "`assert claims["exp"] - time.time() <= 300`". A token that expired a second ago gives −1 and passes this check.
- "Two operational rules come with it." The section then says to save `history_id` only after durable publish. The fixed example saves the push message's ID and never shows that it fetched every page of history up to that ID.

## case_studies/design_rag_pipeline.md
**Clips**

- **the-answer-sends-questions-back** (A)
  - Heading: 4.7 Evaluation with RAGAS
  - Idea: The evaluator makes questions from an answer and sends them back to the original question to see whether the answer stayed on topic.
  - Rests on: "Measured by: generate questions from answer, compare to original question"
  - Steps: 1. A question card about unlimited liability moves into the answer stage. 2. One answer card comes back about unlimited liability and a second comes back about a fee cap. 3. Each answer goes through the evaluator and gives up a question card. 4. Both cards travel back to the original question. 5. The unlimited-liability card lines up with it and the fee-cap card slides aside.
  - Numbers: One question and two example answers for the clip, drawn from the unlimited-liability and fee-cap examples in 4.4. The page gives a target above 0.85 and gives no scores for these examples.
  - Nearest: `guess-an-answer-then-search`. This sends questions back from a finished answer to measure relevance. It makes no retrieval call.

**Page faults**

- "The query pipeline is a fork-join: the Query Service fans out to three parallel retrieval paths (dense semantic, BM25 lexical, metadata filters) whose results reconverge via RRF fusion before the cross-encoder narrows top-50 to top-5." Section 4.2 fuses two ranked lists. Metadata filters constrain the searches and supply no third list in the example.
- "The LLM (a self-hosted 8B model served with an 8K max context) truncated the context silently — cutting the last 3 chunks." The stated 7,368 tokens fit within 8K. Even the fix's 7,000-token input cap and 200-token formatting allowance leave 4,552 tokens for chunks. Eight 512-token chunks fit, so two drop.

## case_studies/design_real_time_translation.md
**Clips**

- **meaning-falls-off-at-the-pivot** (A)
  - Heading: Pivot translation compounding errors.
  - Idea: Each translation in a two-step relay can lose a cue, and the next model works from the text that arrives.
  - Rests on: "Swahili to Thai via English loses gendered and formality cues twice."
  - Steps: 1. A source card carries meaning, gender, and formality markers. 2. It enters the English translator because the direct route is closed. 3. The English card leaves one cue behind and moves to the Thai translator. 4. The Thai card loses another cue on its way out. 5. The source and final cards line up so both missing cues are visible.
  - Numbers: 2 translation steps and 1 pivot from 4.8. The incident reports mean QE of 0.71 for pivoted pairs and 0.83 for direct NMT pairs, with 2.4 times as many meaning changes flagged on the pivoted pairs. The lost cues in the clip are illustrative.
  - Nearest: `second-query-needs-first-answer`. This shows information lost at a handoff and lost again at the next handoff.

**Page faults**

- "cosine > 0.95" in section 3 conflicts with "cosine similarity > 0.97." in 4.9 for the fuzzy cache.
- "Maximum 1 pivot hop allowed." Sections 3 and 4.8 describe when to take the pivot path. The router in 4.2a has no pivot result and sends the remaining pairs to Luna.
- "NMT translates each partial" conflicts with `process_audio_chunk`, which skips nonfinal partials under 4 words. The 540 ms sum fits only if the first chunk produces a partial that passes the gate.
- "Blended savings: ~$481/day (~14% of the $3,528/day run rate)." Section 4.2a gives $2,405/day for the same traffic and model mix. $481 ÷ $2,405 = 20%.
- "At 26M LLM translations/day that is about 100K wrong messages a day." The routing split gives 26M Luna plus 4M Terra translations per day. At 0.4% across the LLM tier, that is 120,000 wrong messages per day.

## case_studies/design_sales_ai_agent.md
**Clips**

- **one-opt-out-stops-three-tools** (A)
  - Heading: Cross-tool opt-out list fragmentation
  - Idea: An opt-out stops the tool that receives it, while two other tools keep sending until all three check the same list.
  - Rests on: "It was not synchronized to the LinkedIn automation tool or the CRM."
  - Steps: 1. The prospect sends an opt-out to the email tool. 2. The email tool puts it in its own list and stops its queued email. 3. Two LinkedIn messages and one CRM call still reach the prospect. 4. Replay the opt-out into a shared list. 5. All three tools send a check to that list and their queued contacts stop.
  - Numbers: 3 tools, 2 extra DMs, and 1 call three days later, from the illustrative incident.
  - Nearest: `second-worker-reads-before-the-opt-out-arrives`. These tools have separate lists and the opt-out never reaches two of them. Waiting for a replica would not close those paths.

**Page faults**

- "After a scheduled maintenance restart at 2am, 3,000 sequences were loaded and their `next_scheduled_datetime` was recalculated as `2am + 4 days`." That calculation puts the next send four days after the restart. It cannot explain a 12-hour gap from a send the previous evening. The next sentence also puts both sends on the "same calendar day" while placing one in the previous evening and the other in the following morning.

## case_studies/design_synthetic_data_platform.md
**Clips**

- **recall-follows-the-seed-links** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: A recall follows the seed links from a flagged example to the downstream examples made from the affected data.
  - Rests on: "Full dataset recall was required: v1.7 was withdrawn, all 50,000 affected examples were scrubbed, and 120,000 downstream generated examples that used v1.7 examples as seeds were also invalidated."
  - Steps: 1 Seed cards move into v1.7. 2 Some v1.7 cards move into a second generation pass and fan out into new cards. 3 One v1.7 card goes to an auditor, who flags it. 4 The affected v1.7 cards move to scrubbing. 5 The recall follows the seed links and pulls the downstream cards out of the training set.
  - Numbers: Incident 3 gives 50,000 affected examples and 120,000 downstream examples. The cards stand for groups.
  - Nearest: `deleted-contract-keeps-answering` removes copies that still point to the original. This recall also removes new examples made from the affected data.

## case_studies/design_video_generation_platform.md
**Clips**

- **unfinished-latent-sends-a-preview** (A)
  - Heading: 4.5 Async Delivery with Webhook and SSE
  - Idea: A copy of the halfway latent takes a short route to the viewer while the original continues through denoising.
  - Rests on: "SSE preview frames: at denoising step 25 (halfway through), the partially denoised latent is decoded to a low-resolution preview frame (128x72 for 1080p jobs) and uploaded to S3."
  - Steps: 1 A noisy latent enters the denoising loop. 2 At step 25, a copy leaves for the preview decoder. 3 A small frame goes to S3, and its link goes through SSE to the client. 4 The original latent keeps moving through step 50. 5 The full clip leaves the encoder and reaches the client.
  - Numbers: Section 4.5 gives step 25 and 128x72 for a 1080p job. Section 4.2 gives 50 steps.
  - Nearest: `image-results-show-before-the-caption-ends` delivers a finished result while a separate job continues. Here the preview comes from inside the unfinished job.

**Page faults**

- "Lesson: free-tier abandoned outputs dominate *storage* volume, and short free-tier retention is both cheap to implement and user-acceptable — but if your storage line item looks enormous, the cost is almost certainly CDN egress, not S3." Free-tier videos occupy half the storage. The abandoned share is 0.50 × 0.62 = 31% of all stored bytes under the page's sizing assumptions.

## case_studies/design_voice_cloning_tts_platform.md
**Clips**

- **watermark-bits-snap-to-two-grids** (A)
  - Heading: 4.3 Audio Watermarking
  - Idea: The embedder snaps each marked phase to one of two offset grids so the detector can read the bit from the received phase alone.
  - Rests on: "Quantising the phase to a lattice makes the bit recoverable from the received signal alone: bit 0 snaps the phase to a multiple of STEP, bit 1 to a multiple offset by STEP/2."
  - Steps: 1 Two phase dots come out of the audio spectrum. 2 A bit card goes to each dot. 3 One dot snaps to a solid tick, and the other snaps to a tick halfway between solid ticks. 4 The marked dots travel to the detector while the original positions stay behind. 5 The detector sorts the received dots by tick type and returns their bits.
  - Numbers: Section 4.3 gives 64 bits in 64 bins, one bit per bin, and `STEP/2 = 0.10 rad`.
  - Nearest: `hidden-mark-becomes-a-visible-notice` shows what a platform does after it reads a mark. This shows how the detector reads the bits from the marked signal alone.

**Page faults**

- "The watermark must survive MP3 re-encoding, speed changes of ±20%, and background noise addition." Section 4.3 says the scheme is "NOT robust to: time-stretch, resampling, or pitch shift." Section 9 says a 10% time-stretch collapses detection. The stated scheme fails a speed change within the requirement.
- "Fix: single-use consent tokens (Redis SETEX with 10-min TTL, `NX` flag to detect first use, delete on successful use)." `SETEX` has no `NX` option. Even with `SET NX`, deleting the only use record lets the next request claim the same key while the token remains valid.

## code_generation/code_generation.md
none

**Page faults**

- "Always keep the suffix tail and the prefix tail closest to the cursor." `tokenizer.encode(suffix)[:suffix_budget]` keeps the head of the suffix, which is the part closest to the cursor. `[-prefix_budget:]` keeps the prefix tail.
- "Must exceed `k`" in the `n` row. With `n = k`, there is one possible draw of `k` samples. The estimate is 1 if any sample passed and 0 otherwise.
- "The budget is: network RTT (20-50ms) + tokenization (2ms) + model inference (100-140ms at FP8 on A100 with speculative decoding) + decode + streaming first token (10ms)." The listed times sum to 132 to 202 ms. Even the minimum exceeds Section 4.1's target of under 100 ms.

## coding_agents/coding_agents.md
**Clips**

- **wrong-runtime-hides-the-bug** (A)
  - Heading: 14. Case Study
  - Idea: A test in the wrong runtime gives a guessed fix a green light while the original bug remains.
  - Rests on: "# BROKEN: Issue says \"fails on Python 3.9\" but agent runs in Python 3.11 container."
  - Steps: 1 An issue card leaves a failing Python 3.9 box. 2 The test enters a Python 3.11 box and returns green. 3 A guessed patch follows the green result into production, where the failure repeats. 4 Replay the issue with a version check at the sandbox door. 5 The mismatch stops the run before the agent can send a guessed patch.
  - Numbers: The case study gives Python 3.9 as the failing runtime and 3.11 as the sandbox runtime.
  - Nearest: `the-sibling-only-runs-in-production` leaves a competing tool out of replay. This sends the test through a different runtime and shows how that hides the bug.

**Page faults**

- "# After 5 such reads: 400K tokens, context limit exceeded" Five reads at the stated 60K tokens each give 300K tokens. Five reads at 80 KB each give 400 KB.
- "cost per fix   = $1.65 / 0.67       = $2.46   <- just under the $2.50 p99 target" The arithmetic gives an aggregate cost per fix. It gives no p99 and cannot show whether the p99 target was met.
- "180 issues x $1.12 = $201.60/week in LLM spend" The table gives 180 **resolved** issues per week. The $1.12 covers an **attempt**. Weekly spend needs the attempt count, including failed runs and retries.

## constitutional_ai/constitutional_ai.md
none

**Page faults**

- "Time:       ~200 labels/hour/annotator = 5,000 person-hours = 3+ months at 50 annotators" At the page's stated 40 hours per person per week, 5,000 ÷ (50 × 40) = 2.5 weeks of labeling. The later example gives that result and lists program overhead separately.

## context_engineering/context_engineering.md
**Clips**

- **answer-card-gets-lost-in-the-middle** (A)
  - Heading: 5. Architecture Diagrams
  - Idea: The same answer card is found more often at either end of the same document stack than in the middle.
  - Rests on: "It decides *where in the U-curve* the right document sits." 
  - Steps: 1. Slide 20 document cards into the context window, with the answer card first. 2. Send copies of the stack through the model and collect replies that carry the answer symbol. 3. Move the answer card to slot 10 and repeat. 4. Move it to slot 20 and repeat. 5. Set the three reply piles side by side so the middle pile is visibly shortest.
  - Numbers: Section 5 reports 75.8% at slot 1, 53.8% at slot 10, and 63.2% at slot 20 in the 20-document test.
  - Nearest: `same-hits-slide-down-the-ranks`. Here the same card recovers when it moves farther down to the end. The visible outcome is whether the answer comes back.

**Page faults**

- "Those land within three points of each other" gives too small a gap. `0.782 - 0.750 = 0.032`, or 3.2 percentage points.
- `At the 1M queries/day scale from Section 1:` cites the wrong scale. Section 1 gives 10 queries per second, or 864,000 per day. At 1 million queries, the stated per-query costs give $17,520 for RAG and $482,480 in savings before rounding.
- `reserve + slack = 4,000 + 7,500 = 11,500 = 35.9% of 32,000  -> comfortably inside` puts 35.9% outside the stated 20% to 30% range. The output reserve alone is 12.5%.
- "Move tool definitions after the retrieved context and the cacheable run collapses from 7,000 to 3,000 tokens" leaves out the few-shot examples. Moving only the tools leaves the 3,000-token system prompt and 2,000-token few-shot block ahead of retrieval, for 5,000 cacheable tokens.
- "after 14k tokens of system+history" conflicts with the Section 5 layout. System instructions plus history total 9,000 tokens. Retrieval starts at 7,000 and ends at 14,000.
- `random placement -- the key doc is equally likely to be anywhere:` gives equal weight to three measured slots. Uniform placement over 20 slots gives each slot 5%. The three scores give a 64.3% three-slot mean. The page gives no scores for the other 17 slots, so the 7.1-point lift is only against that three-slot baseline.

## context_windows_and_long_context/context_windows_and_long_context.md
**Clips**

- **global-token-relays-the-distant-fact** (A)
  - Heading: Long Context Attention Mechanisms
  - Idea: A global summary token gives a distant fact a short route to a query that can otherwise reach only its neighbors.
  - Rests on: "Sparse attention keeps a local neighbourhood plus a set of global \"summary\" tokens; the count of summary tokens has to grow with the sequence or distant information has nowhere to route through, and `√n` is the balance point where the local cost and the global cost are equal."
  - Steps: 1. Put a marked fact far to the left of a query. 2. In the local-only lane, pass the mark to nearby tokens in the next layer. 3. Pass it one more window in the layer after that, still short of the query. 4. In the sparse lane, pass the same fact to a global token in the first layer. 5. Pass it from that token to the query in the next layer.
  - Numbers: Section 5 uses a 4,096-token sliding window and a 131,072-token sequence. The two-layer relay is an illustrative layout.
  - Nearest: `fact-hops-one-window-per-layer`. The global token visibly bridges the gap in the sparse lane while the local lane still needs more layers.

- **each-token-waits-for-a-longer-read** (A)
  - Heading: Long Context Slows Every Token, Not Just the First
  - Idea: Every output token waits for the same weight read plus a KV read that grows with the context of each active sequence.
  - Rests on: "Prefill is only half the bill: every DECODE step re-reads the accumulated KV cache out of HBM alongside the weights, so the per-token rate degrades with context length too."
  - Steps: 1. Put two batches of 16 sequences on parallel lanes. 2. On each lane, move one weight block and 16 KV strips from HBM to the compute unit. 3. Let the short strips clear first and release one token per sequence. 4. Let the long strips finish and release their tokens later. 5. Start the next read on both lanes and repeat the wait.
  - Numbers: Section 6 gives 140 GB of weights per step. At 2,048 and 32,768 tokens, the KV reads are 10.7 GB and 171.8 GB. At 26.8 TB/s, the corresponding floors are about 5.6 ms and 11.6 ms per step.
  - Nearest: `cache-grows-past-the-weights`. That clip shows the cache taking up more space. Here both blocks cross the bus again for each token, and the longer transfer delays each release.

**Page faults**

- "filling it up gets exponentially expensive" conflicts with "Bigger context enables richer reasoning but costs quadratically more compute (O(n²) attention)." Standard attention work grows as `n²`.
- `Problem: model trained on 512 tokens has no embedding for position 513` applies to a learned table. The page itself says, "The sinusoid itself is defined for any `pos`, so you *can* evaluate position 5000 on a 512-trained model." With zero-based indexing, the first missing learned row is 512.
- "Pair 63 turns 0.000115 rad per token — useless for adjacency, but it is the only hand that can still tell token 10,000 from token 40,000." Pair 0 also distinguishes them. Its angle changes by 30,000 radians, which is not a whole number of turns.
- "Past that even the hour hand has wrapped and two genuinely different positions alias to the same rotation" treats one hand wrapping as all hands repeating. The preceding paragraph explains how other hands distinguish wraps. The table also gives the slowest hand at `d = 128` a period of about 54,600 tokens. The calculation `2π × 10,000` uses the base in place of the actual slowest pair's scale.
- "That is why RoPE adds zero parameters and costs only a multiply." The worked example uses four multiplications and two additions or subtractions per pair.
- `O(n x w)   work           8x            16x           128x` conflicts with the operation table. With `w = 4,096`, the 1K case is below the window size. The table gives about 32× from 1K to 8K and 512× from 1K to 128K.
- "Nothing here is estimated — it is just the class evaluated at `n`" conflicts with the sparse calculation. `√131,072 ≈ 362.039`, so the line that multiplies by 362 and the line that calls 362 exact both use a rounded value.
- `320 KB/token × 200K tokens = 64 GB ← entire H100 just for one user's KV cache` conflicts with the later sizing. The page gives each H100 80 GB and specifies 320 KiB per token, which gives 65.536 GB at 200,000 tokens. With those same units, the ring's 1 million tokens take 327.68 GB, or 40.96 GB per GPU on eight GPUs.
- "the hands still finish inside one revolution after 128K tokens instead of 4K" conflicts with the page's own YaRN table. Pair 0 makes about 652 turns in the original 4K range. Scaling by 32 gives about the same number of turns over 128K.
- "This is also why the §8 table jumps from 16M ops at 4K to 16B ops at 128K" points to a section absent from the page. The operation table in Section 5 has no 4K column.

## data_flywheels_and_continuous_learning/continual_learning_and_test_time_memory.md
**Clips**

- **fact-edit-loses-its-sideways-push** (A)
  - Heading: 6.6 Knowledge Editing: Rank-One Edits and the Null-Space Fix
  - Idea: Projecting a weight edit removes the part that would move the answers for specified protected keys.
  - Rests on: "AlphaEdit (arXiv 2410.02355, ICLR 2025 Oral) projects each edit onto the null space of the keys of knowledge to preserve, so the edit provably leaves those outputs unchanged:"
  - Steps: 1. Run a target key and two other keys through the same weight block and pin their answer markers. 2. Send a raw edit into a copy of the block and show the target marker and a protected marker move. 3. Send the same edit toward a second copy through a projector. 4. Split off the part of the edit that would move the protected marker. 5. Apply the remaining part and run the keys again. The protected marker stays on its pin while the target moves and the unprotected marker can still shift.
  - Numbers: Section 6.6 uses an 8-input, 6-output layer and 200 sample keys in the rank-one example. The three displayed keys are illustrative.
  - Nearest: `delta-rule-rewrites-one-key-and-leaves-the-rest`. Here the raw edit visibly moves another answer, and a projection removes the part that would disturb the selected keys.

- **the-edit-trains-before-it-gets-a-score** (A)
  - Heading: 4.4 Test-Time Training and Test-Time Memory Architectures
  - Idea: SEAL rewards a self-edit by testing what a model learns from it.
  - Rests on: "For SEAL-style self-edits the reward must come from held-out downstream performance, not from the model's own judgement of its edit."
  - Steps: 1. Move an input into the model and send its written self-edit out. 2. Feed the self-edit into a fine-tuning step on a model copy. 3. Send separate held-out questions to the updated copy. 4. Move its answers to the grader. 5. Send the reward back to the model that wrote the self-edit.
  - Numbers: The Section 4.4 table reports 33.5% to 47.0% on SQuAD without the passage, a gain of 13.5 percentage points.
  - Nearest: `passing-runs-become-examples`. That clip grades the run before saving it as an example. Here the edit changes a model first, and answers from the changed model determine its reward.

**Page faults**

- "Mix old data, or a proxy for it, into every new training batch." Section 6.2 draws each example independently. At 5% replay, a batch of `B` examples has a `0.95^B` chance of containing no replay examples.
- "The training-time regulariser pushes the earlier adapters' down-projection rows away from the current one:" reverses the intended update. With earlier adapters frozen, only `a_cur` can move. The loss function itself leaves both sides attached if both are trainable.
- "Largest alpha whose merged model still passes the retention gate." If every candidate fails, `pick_alpha` returns `0.0` without testing it.
- "the edit provably leaves those outputs unchanged" holds for an exact null-space projection. The code can include small nonzero directions under its tolerance and can therefore change a protected output. If all preserved keys are zero, the strict `<` test also selects no directions where it should select the full space.
- `Suite("billing_resolution", "target", baseline=0.78, min_gain=1.0),` requires a score of `1.78` on the example's 0-to-1 scale. A gain of one percentage point is `0.01`. The retention thresholds have the same unit error. For example, `0.92 - 0.5 = 0.42`, while a half-point drop gives `0.915`.
- `target suite -> retention suites -> safety suite -> shadow -> canary 5% -> promote` conflicts with the sample release function. It calls `aliases.promote(artefact_id, report)` as soon as the suite gate passes, with no shadow or canary step.

## data_flywheels_and_continuous_learning/data_flywheels_and_continuous_learning.md
**Clips**

- **ticket-outcome-joins-the-chat** (A)
  - Heading: Key Design Decisions
  - Idea: A support ticket sends its outcome back to the chat log, where it becomes a label even if the user leaves no rating.
  - Rests on: "This requires a Zendesk webhook integration that labels each conversation as resolved or escalated."
  - Steps: 1. A chat card enters the log and a matching ticket enters support. 2. The user leaves and the rating box stays empty. 3. One ticket closes while another goes to a human. 4. At 30 minutes, their outcome cards travel back through the webhook. 5. Each outcome snaps onto its matching chat card. 6. Both labeled chats move into the training data queue.
  - Numbers: 30 minutes from Decision 1. At the case study's baseline, 2,000 chats per day yield 1,400 autonomous resolutions and 600 escalations.
  - Nearest: `passing-runs-become-examples`. A separate support system sends back labels for both outcomes, including chats with no user feedback.

- **failed-call-and-retry-become-a-pair** (A)
  - Heading: 4.5 Agentic Flywheels
  - Idea: A failed tool call and its successful retry become a training pair from one trace.
  - Rests on: "A failed call followed by a successful retry with corrected arguments is a labeled (bad call, good call) pair for free, with no human annotation needed."
  - Steps: 1. A call card travels from the agent to the tool. 2. The tool sends an error back and stamps the first card. 3. The agent sends a corrected card to the same tool. 4. The tool returns a result and stamps the second card. 5. Both cards leave the trace side by side and enter the training set.
  - Numbers: Two calls make one pair in the example. The page gives no production count.
  - Nearest: `validation-error-goes-back-and-the-model-fixes-it`. The rejected call stays in view and travels with its replacement as the training example.

**Page faults**

- "With 2,000 conversations/day and a 10% canary for A/B testing, generating 3,500 per-arm samples takes 17 days at 50% split." At 50%, each arm gets 1,000 per day, so it takes 3.5 days. At 10%, the smaller arm gets 200 per day, so it takes 17.5 days.
- "Bi-weekly allows 2.5 test cycles per month while maintaining statistical rigor." One cycle every 14 days gives `30 / 14 = 2.14` cycles in a 30-day month.
- "The 6-month target was nearly achieved (89% vs 90%) through the flywheel alone in the LLM components; the final gap was closed by the RAG policy layer, illustrating that fine-tuning and retrieval are complementary rather than competing approaches." The final rate after adding RAG is still 89%, one point below target.
- "the *entire* remaining opportunity above 70% is $1.17M/year" is the value of reaching 90%. At the page's $58,400 per point, reaching 100% would save `30 × $58,400 = $1,752,000` per year.

## deployment_and_mlops/deployment_and_mlops.md
**Clips**

- **only-the-live-answer-reaches-the-user** (A)
  - Heading: 10. Common Pitfalls
  - Idea: One live request runs through both model versions, and the candidate's malformed reply goes to a check while the live reply reaches the user.
  - Rests on: "Shadow mode (running the new model in parallel without serving results) would have caught this offline."
  - Steps: 1. A request enters the gateway and splits into two copies. 2. One copy goes to each model. 3. The live model's valid JSON reaches the user. 4. The candidate's malformed JSON takes a side path to the format check. 5. Failed replies collect there and the candidate stops at the rollout gate.
  - Numbers: Two model paths. Pitfall 10 reports 8% malformed replies after a direct swap.
  - Nearest: `vendor-labels-return-after-grading`. The split gives one reply a live delivery path and confines the other to a check before rollout.

- **cache-hits-move-the-median** (A)
  - Heading: Multi-Model LLM Serving Gateway with Cost and Latency Optimization
  - Idea: Fast cache replies take the first places in the completion order, so an earlier model reply sets the overall median.
  - Rests on: "The latency win is mostly the cache: a 34% hit rate answers a third of traffic in single-digit milliseconds, which drags the median down hard without any model being faster."
  - Steps: 1. Send 100 request cards down the model path. 2. Line up the replies by finish time and mark place 50. 3. Replay with 34 requests taking the cache shortcut. 4. Their replies fill the front of the line. 5. Keep the remaining model replies on their original clocks. 6. Place 50 now lands on the 16th model reply.
  - Numbers: The case study reports 34% hits. In a 100-request illustration using rank 50 for p50, `50 - 34 = 16`.
  - Nearest: `slow-server-hides-below-p95`. A fast path takes places at the front and changes which model reply sets the overall percentile.

**Page faults**

- "The number of requests in flight at any instant equals how fast they arrive multiplied by how long each one stays" misstates Little's Law. It relates long-run average occupancy, arrival rate, and time in the system. Using peak QPS and p95 latency is a sizing heuristic.
- `Sum of p99s = 3,000 ms  <- an UPPER bound, requires all four to spike together` is false. If each independent stage takes 10 seconds on 0.5% of requests, its stated p99 can still hold. At least one 10-second stage then occurs on `1 - 0.995^4 = 1.99%` of requests, so the chain p99 is at least 10 seconds. Even the page's one-slow-stage example adds to `10 + 60 + 2,200 + 30 = 2,300 ms`.
- "a 14x burn rate for one hour consumes a month of budget" is wrong. At 99.95%, it consumes `14 × 60 × 0.0005 = 0.42` minutes of the 21.6-minute budget, about 1.9%.
- "a 16 GB fixed floor leaves 64 GB for KV cache" omits 3 GB of activations and 2 GB of CUDA overhead from the same example. Those figures leave `80 - 16 - 3 - 2 = 59 GB` for KV.
- "lands at 84%" and "inside the CRITICAL alert band" conflict. Adding 6 GB gives `67 / 80 = 83.75%`, below the stated 85% critical threshold. At the stated 128 KiB per token, the same 20,000-token request adds about 2.62 GB.
- "Cache TTL is 7 days for all queries; temporal signals not detected" conflicts with the example immediately above it, which serves an entry from 2023 in 2025. A seven-day TTL would expire that entry in 2023 or early 2024.
- "Without the breaker, 220 requests each wait the full `timeout=10.0` before failing" conflicts with the worked example, which counts 26 errors among those 220 requests.
- "Every percentage in that table is the same one-line calculation" fails for cache hit rate. A move from a 0% baseline to a 34% hit rate is 34 percentage points. Relative change would divide by zero.
- "a cache hit rate falling from 34% to ~28% breaches it" does not follow from the reported median. With the same cache-miss latency distribution, the overall median moves from about the 24th to the 31st percentile of misses. The page gives no latency for that second percentile.
- "If P60 similarity is 0.91, setting threshold at 0.95 captures ~40% of requests as cacheable." At most 40% of sampled pairs can exceed 0.95. The share could be zero, and pair similarity alone does not give a request hit rate.
- "Using a cross-family judge (an OpenAI model judging Claude outputs, Claude judging OpenAI outputs) removes same-family self-preference from the score" conflicts with the example. The OpenAI judge can score the Claude candidate against an OpenAI reference, so one answer still shares the judge's family.

## diffusion_language_models/diffusion_language_models.md
**Clips**

- **a-real-word-hides-the-damage** (A)
  - Heading: 3.1 Forward Process (Noising)
  - Idea: A mask tells the model where to repair a sentence, but a plausible replacement can hide which word changed.
  - Rests on: "A uniform transition replaces corrupted positions with plausible-looking real tokens, so the model must first *detect* corruption and then *repair* it, two jobs instead of one, with no supervision separating them."
  - Steps: 1 Copy the six word cards into two lanes. 2 Pull `cat` out of both copies. 3 Slide `[MASK]` into the first gap and `dog` into the second. 4 Send both rows through a screen that hides the originals from the model. 5 Send the first lane's repair marker straight to `[MASK]`. 6 Slide a clean copy of `The dog sat on the mat` beside the second lane to show that the two visible rows match.
  - Numbers: Six tokens from §5.2. One replacement in each lane for the clip.
  - Nearest: `surest-cards-turn-first` ranks guesses at marked positions. Here a changed word can pass for an untouched word.

**Page faults**

- "`O(L)` attention" in §3.5 conflicts with the same section's `O(L^2)` per diffusion step. Full attention compares each of the `L` positions with all `L` positions.
- "Hide a random fraction `t` of the tokens, score the model only on the ones you hid, then multiply the penalty by `1/t` so a gentle 15%-masked example counts exactly as much as a brutal 90%-masked one." The mask count is random. The weighting cancels the expected count if the mean loss per masked token is held fixed. It does not make individual losses or gradients equal.
- "`ce x 614 x 6.67 = ce x 4093`" and "`ce x 3686 x 1.11 = ce x 4096`" use rounded weights as exact values. The printed factors give `ce x 4095.38` and `ce x 4091.46`. The exact reciprocals give about `ce x 4093.33` and `ce x 4095.56`.
- "Every training batch picks its own `t`" conflicts with §6.1, which says `t` is "sampled independently per sequence in each training batch" for LLaDA.
- "Spends more "time" near t=0 and t=1" conflicts with the §6.1 cosine table. The first quarter of `t` covers 0.0761 of the masking range. The last quarter covers 0.3827. The formula is flat near `t=0` and steep near `t=1`.
- "those drops necessarily add up to `1.0`, so exactly `L` positions get committed no matter which schedule shape you pick." The code applies each drop to the remaining masks. In the linear example, step 1 commits `floor(248 / 32) = 7`, after step 0 commits 8. The schedule drops sum to 1, but the commit counts do not sum to 256 under that rule.
- "Correct, and still net-faster than AR" in §10.1 does not follow from `L >> T`. The page's own comparison gives diffusion more total attention work and fewer sequential passes. §10.8 says the wall-clock result must be measured.

## embeddings_and_similarity_search/embeddings_and_similarity_search.md
**Clips**

- **each-prefix-sends-a-training-signal** (A)
  - Heading: 4.3 Matryoshka Representation Learning (MRL)
  - Idea: Several prefix lengths get their own training checks, so the first dimensions must work even when the tail is absent.
  - Rests on: "MRL earns the property by computing the loss at several truncation points simultaneously during training, which forces the model to front-load meaning."
  - Steps: 1 Send the same training pair through one encoder. 2 Split copies of its output vectors into three lanes. 3 Slide the tails off the 64- and 512-dimension copies and keep the full copy in the third lane. 4 Send each pair to its own loss check. 5 Send all three training signals back to the same encoder. 6 At serving time, send just the short prefix to search.
  - Numbers: 64, 512, and 1536 dimensions from the §4.3 sketch.
  - Nearest: `inner-slice-of-the-layer-is-the-small-model` shows a smaller model inside a larger one. Here the same training pair feeds separate checks on prefixes of the encoder's output.

- **more-clusters-trade-one-scan-for-another** (A)
  - Heading: IVF Deep Dive — nlist and nprobe
  - Idea: Splitting the same vectors into more clusters makes the centroid scan grow while the scan inside the chosen cluster shrinks.
  - Rests on: "Large `nlist` means tiny clusters (cheap to scan) but a huge centroid scan on every query."
  - Steps: 1 Pack the same set of vectors into a few large clusters. 2 Move every centroid past the query, then unload the chosen cluster past it. 3 Repack the vectors into more clusters and repeat, with more centroids but fewer vectors from the chosen cluster. 4 Split the clusters again and show the centroid line grow past the work saved. 5 Line up the three pairs of scans so the middle pair finishes first.
  - Numbers: §6 uses 1,000,000 vectors and one probe. At 100, 1,000, and 10,000 clusters, the two scans cost `100 + 10,000`, `1,000 + 1,000`, and `10,000 + 100` comparisons.
  - Nearest: `nearest-point-in-the-next-cell` shows why probing too few clusters can miss a neighbor. Here the same vectors are repartitioned, and work moves between two scans.

**Page faults**

- "**Current leaders (August 2026):**" lists `EmbeddingGemma 2` with the date `2026-10-06`, after the stated snapshot.
- "`Loss = -log[ exp(sim(anchor, pos)/τ) / Σ exp(sim(anchor, neg_i)/τ) ]`" leaves the positive out of the denominator. The worked example includes it, as a probability denominator must.
- "`Truncated 64:   [d1, d2, ..., d64]    (64 dim, much faster, ~5% quality drop)`" conflicts with the table's `~90%` retained at 64 dimensions. That is about a 10-point drop. The table puts the 5-point drop at 256 dimensions.
- "makes every distance computation 6x cheaper, for roughly 5% recall." The table gives about 95% quality retained at 256 dimensions. The intended trade-off is a loss of about 5 points.
- "The scan-cost columns are exact arithmetic." `N / nlist` is the average cluster size. A query scans the actual sizes of the clusters it selects. The all-cluster row also counts 1,001,000 comparisons, or 100.1% of the brute-force count.
- "The true nearest neighbor is overwhelmingly likely to be in the single closest cluster, so a single probe already recovers most queries." The measured SIFT1M result on the same page gives `R@1 = 0.4085` at one probe.
- "Setting `nlist = sqrt(N)` makes both terms equal to `sqrt(N)`, minimizing the total" holds for the one-probe example. In the stated model with fixed `nprobe`, the minimum is at `sqrt(N × nprobe)`.
- "Compresses vectors from ~3KB (768 × float32) to ~96 bytes (24 × uint8)" conflicts with the next steps. Twenty-four one-byte IDs take 24 bytes.
- "`50M × 1024 × 4 bytes = 200GB RAM for flat index → too large`" gives 204.8 GB in decimal units, about 190.7 GiB.

## error_analysis_and_eval_design/error_analysis_and_eval_design.md
**Clips**

- **disagreements-become-rubric-examples** (A)
  - Heading: 6.7 Annotation Operations
  - Idea: Disputed traces show which label boundary needs work and supply examples for the revised rubric.
  - Rests on: "Every disagreement resolved in that meeting becomes a new negative example or boundary rule in the guideline."
  - Steps: 1. Send copies of each trace to the raters. 2. Bring their marked copies back together. 3. Move disputed traces into bins by label pair. 4. Pull examples from the largest bin into the rubric beside the rule that settles them. 5. Send fresh traces past the revised rule to the raters.
  - Numbers: §6.7 gives 60 items, 3 raters, and 24 disputed items, of which 15 fell on the correct-vs-minor boundary. §14 gives 40 fresh traces for the recheck.
  - Nearest: `five-misses-open-a-category`. Here disputes between raters pile up at an existing boundary, and examples from that pile change how raters label fresh traces.
- **citation-check-moves-in-front-of-the-user** (A)
  - Heading: Round 1 — Promote to Instruments
  - Idea: A retrieved-ID check moves from after delivery to before it, where it can stop an answer with an ungrounded citation.
  - Rests on: "Latency matters more than money on an online path." (§6.6)
  - Steps: 1. Send an answer and its retrieved-ID list down separate tracks. 2. Let the answer reach the user while a copy goes to the offline check. 3. Show the check flagging `91` after delivery. 4. Move the check onto the delivery track. 5. Run the same answer again and stop it at the check. 6. Send the answer with only `12` and `44` through.
  - Numbers: §6.6 supplies retrieved IDs `12` and `44` and the ungrounded ID `91`. Its latency table gives under 1 ms for a set assertion and 0.6 to 2 s for a binary judge.
  - Nearest: `examples-drain-down-the-cost-cascade`. Here the check moves across the delivery point, so the same bad answer is first delivered and then blocked.

**Page faults**

- §3, "Each rung up costs roughly 100x in latency and money." In §4.3, judge cost rises from $0.30 to $0.60 per 1,000 traces, a factor of 2. Rungs 4 and 5 also have overlapping latency ranges.
- §6.3, "Forces a binary before the prose." The listed verdicts are `good / bad / unsure`, which gives three choices.
- §6.6, `Assertion("F7-malformed-json",`. Its brace-count check accepts `}{`. The case study specifies that JSON must parse and required fields must be present.
- §6.9, "Fix the retriever and three of the four "generation failures" disappear." The counts show 3 generation flags before attribution and 1 after. The difference is 2. The remaining generation count ties planning and tool use at 1.
- §6.10, "400 users a day would keep getting wrong answers." The table gives 400 OCR traces and a 62% pass rate. That is 152 failed traces, and the table gives no distinct user count.
- §14, "The last two blocks of 20 added one code and then zero." The cumulative counts at 80, 100, and 120 traces are 38, 41, and 41. The blocks added 3 and 0.
- §14, "The `OTHER` bucket holds 4 notes (3.6%)". The seven listed modes already sum to all 111 notes. Adding 4 gives 115 notes, of which 4 are about 3.5%.
- §14, "re-weighted, it is almost entirely an OCR-pipeline problem." The 9 OCR notes get weight `4/12`, leaving 3 weighted notes. The other 5 notes contribute at least `5 × 9/16 = 2.8125`, so OCR accounts for at most about 52% after weighting.
- §14, "They double-rate 120 traces (the original sample plus 60 more drawn the same way), with a third engineer adjudicating." The original sample already had 120 traces. Adding 60 gives 180.
- §14, "moderate, below the 0.667 floor." The case applies §6.7's floor for Krippendorff's alpha to a Fleiss' kappa of 0.572.

## evaluation_and_benchmarks/evaluation_and_benchmarks.md
**Clips**

- **vote-order-moves-the-ratings** (A)
  - Heading: 4.3 Human Preference Evaluation
  - Idea: Sequential Elo ends at different ratings for the same two votes in reverse order because each vote moves the starting point for the next.
  - Rests on: "Note the update is exactly zero-sum: whatever A gains, B loses."
  - Steps: 1. Put two model markers on the same rating tick in each of two lanes. 2. In one lane, send A's win first and move A up and B down. 3. Send B's win next and move the markers past their starting tick. 4. In the other lane, send the same votes in reverse and finish with the opposite lead. 5. Feed both votes into one batch fit and bring the markers back together.
  - Numbers: Use the page's Elo formula and `K = 32`, with an illustrative start of 1,300 each. The first win transfers 16 points. The second transfers about 17.47. A ends at about 1,298.53 or 1,301.47 by vote order. The batch fit gives equal ratings.
  - Nearest: `arrival-order-changes-the-sum`. Here the first vote changes the expected score used to price the second vote, and fitting both votes together removes the order effect.
- **matched-words-split-into-runs** (A)
  - Heading: Reference-Based Text Metrics — BLEU, ROUGE, METEOR
  - Idea: METEOR can match the same words after a shuffle while charging more because the matches now form separate runs.
  - Rests on: "METEOR asks the same question but punishes you for scrambling the word order."
  - Steps: 1. Put the reference and candidate tiles on two tracks. 2. Link seven matching tiles and slide a single frame around their run. 3. Move the candidate tiles into three runs in a different order. 4. Keep all seven links and split the frame into three. 5. Send the three frames to the penalty meter and show a larger deduction.
  - Numbers: The page gives 9 candidate tokens, 12 reference tokens, and 7 matches. With those counts, one run gives a penalty of `0.5 × (1/7)^3 ≈ 0.00146`. The page's three runs give `0.5 × (3/7)^3 ≈ 0.03936`. METEOR falls from about 0.597 to 0.575.
  - Nearest: `equal-letters-step-down-the-diagonal`. Here the links survive the shuffle, and the score changes because the same matches break into runs.

**Page faults**

- §4.4, "context_precision: What fraction of retrieved context is relevant?" The page's example gives 3 of 5, or 0.60, by that definition. Its rank-based formula gives 0.917.
- §4.4, "Angle between two embeddings." `cosine(a, b)` gives the cosine of the angle. Identical directions have angle 0 and cosine 1.
- §4.4, `0.875 -> 0.87`. Rounded to two decimal places, `7/8 = 0.875` gives `0.88`.
- §4.5, "Citation actually supports the claim" pairs with "substring/span check that the quoted text exists in the cited chunk". Finding the quote proves it is present. The quote can still fail to support the claim.
- §6, "Adding `z_beta = 0.84` roughly doubles the requirement". The page's two rounded formulas give a factor of `16/4 = 4`. Setting `z_beta` to zero in its original formula gives a coefficient of `2 × 1.96² ≈ 7.68`, which makes the increase about twofold.
- §6, "to make a 3-point lift significant you needed roughly 4,444 comparisons". That figure is a power target from the page's two-arm formula. In its paired win-rate example, 583 wins out of 1,100 is also 53%, and the stated Wilson formula gives a lower bound of about 0.50045.
- §6, "Delete it and BLEU is trivially gamed: emit the single most predictable word of the reference and `p_1 = 1.0`." The stated BLEU-4 formula also needs `p_2`, `p_3`, and `p_4`. A one-word candidate supplies none of those n-grams.
- §6, `mean log p  = -5.521 / 5     = -1.104     <- this is the cross-entropy loss`. The displayed perplexity formula negates the mean log probability. The loss is `+1.104`.
- §6, "most responses are fine — so raw agreement on a 90%-pass set starts near 0.90 before either annotator thinks at all." At 90% pass for each rater, the page's chance baseline is `0.90² + 0.10² = 0.82`.
- §14, `Alert if any metric drops > 3% (block release)`. The implementation specifies `> 3% on overall or > 5% per language`. A 4-point drop isolated to one language gets different decisions.
- §14, `2000 examples / 50 concurrent / 3s avg = 2 min model`. The result uses multiplication by 3 seconds per wave. `2,000 / 50 × 3 s = 120 s`.
- §14, `Issue detection F1 (precision × recall on real code bugs)`. The page's own F1 formula is `2PR / (P + R)`. With precision and recall both at 0.5, F1 is 0.5 and the product is 0.25.
- §14, `Adversarial set: 100 already-good snippets`. That is 5% of the stated 2,000-example run. The case study later specifies a 20% clean-code share, which would require 400 clean snippets in a run of that size.

## faiss_deep_dive/faiss_deep_dive.md
**Clips**

- **each-cell-stores-the-offset** (A)
  - Heading: 6.5 Reconstruct, and what "lossy" means concretely
  - Idea: A vector is stored as a short move from its cell center and rebuilt by taking that move from the same center.
  - Rests on: "On `IndexIVFPQ` it is `centroid + PQ_decode(code)` — a vector that is *near* the original and never equal to it."
  - Steps: 1. Drop two points into different cells. 2. Draw the same short arrow from each center to its point. 3. Slide both arrows to a common origin and snap them to the same code. 4. Put a copy of the code in each cell's list. 5. Pull each code back out and move its decoded arrow from that cell's center. 6. Leave a small gap between each rebuilt point and its original.
  - Numbers: Two cells and one shared code for the sketch. Section 4.3 gives `PQ64` 64 code bytes per vector.
  - Nearest: `table-once-then-only-lookups` scores stored codes. Here, the same code rebuilds different points because it starts from a different center.
- **long-arrow-wins-until-it-shrinks** (A)
  - Heading: 6.2 The normalisation trap — a broken-then-fixed example
  - Idea: A long vector can win by projection even when it points away from the query, and unit normalization can reverse the order.
  - Rests on: "Ranking is dominated by vector length, so the longest documents win every query regardless of what they say."
  - Steps: 1. Lay the query arrow along a horizontal line. 2. Place a short arrow along it and a long arrow at a steep angle. 3. Drop each tip onto the query line and move the farther projection into first place. 4. Slide both tips along their own rays to the unit circle. 5. Drop the tips again and move the aligned arrow into first place.
  - Numbers: Corpus norms 0.6 and 14.2 come from the code comment. A unit query and example cosines of 1 and 0.1 give projections 0.6 and 1.42 before normalization, then 1 and 0.1.
  - Nearest: `loud-input-flips-the-prune-order` weights a pruning score by input size. Here, arrows keep their directions while their lengths change, and the projected tips cross.
- **eight-workers-read-one-copy** (A)
  - Heading: 6.9 Persistence, mmap and on-disk lists
  - Idea: Mapping one index file lets eight worker processes read the same physical pages instead of each loading a private copy.
  - Rests on: "The same eight with `IO_FLAG_MMAP` need 40 GB of page cache between them."
  - Steps: 1. Send eight workers to the same file. 2. Move a full copy into each worker's heap and stack the copies against the RAM limit. 3. Reset and give each worker a map to the file. 4. Move a page from disk into the shared cache on the first touch. 5. Send the other workers' reads to that page and repeat as they touch more of the index.
  - Numbers: Section 6.9 gives eight workers and a 40 GB file, or 320 GB of private copies versus 40 GB of shared file pages when fully resident.
  - Nearest: `memory-comes-on-the-first-touch` shows when a page arrives. Here, eight processes reuse the same physical page in place of eight private copies.

**Page faults**

- "an untrained index that you forgot to train still `add`s" conflicts with Section 6.3, which lists `RuntimeError` for `add()` before `train()` on some classes.
- "The add path and the search path traverse the same four objects" conflicts with the diagram's `(add: no-op)` for refinement. The same diagram also shows 768 input dimensions, while Section 4.11 calls it a "rotation of the 128-d input".
- "the longest documents win every query regardless of what they say" is false even if document length tracks vector norm. A vector of norm 14.2 perpendicular to the query scores zero. An aligned vector of norm 0.6 scores 0.6 against a unit query.
- "The bytes columns are exact arithmetic". Section 5.6's formula gives about 12,207 candidates. The scan sizes in row order are 37.60, 18.85, 9.47, 1.27, 1.37, 0.88, 0.29, 0.29, and 0.88 MB when the last three rows count the initial pass separately from any rerank.
- "a 43x memory cut" between `SQ8` and `PQ96` is 77.6 / 10.4 = 7.46x by the table.
- "37.5 bytes/vector on top of the base" is the raw bit count divided by eight. A byte-aligned code of 25 × 12 = 300 bits occupies 38 bytes.
- "614 GB of transient allocation" counts the original `float64` data. The conversion allocates 100M × 768 × 4 = 307.2 GB of `float32` copies across the loop.
- "Always 10." The selector checks only the probed lists. If they contain fewer than ten matching vectors, the search under-returns. Section 14's own code removes `-1` results.
- "the query simply cannot be answered by post-filtering at all." At 0.5% selectivity and `k' = 2,048`, the expected count is 10.24. Ten matches are possible, but the cap prevents a 99% success rate under the example's sampling model. Section 14's "at any k" likewise needs the GPU cap stated as a condition.
- "strictly worse than brute-forcing their own 500K vectors" does not follow from scanning 48,832 candidates and testing their IDs. The counts alone cannot settle which search takes longer.
- "Every query then has itself as an exact neighbour at distance 0" needs an L2 qualifier. The page's `IndexFlatIP` scores `[1, 0]` against itself at 1 and against `[2, 0]` at 2. Pitfall 12 repeats the claim.
- "Six workers share one 0.96 GB page-cache copy". The 0.96 GB counts codes and IDs only. The 262,144 coarse centroids at 128 float32 dimensions add 0.134 GB before graph and other overhead.
- "0.7 points for 3.7x the latency" mixes baselines. From `nprobe = 128` to 256, the gain is 0.7 points at 1.94x the latency. From 64 to 256, it is 2.2 points at 3.69x.
- "§9 enumerates twelve missing capabilities". The page has no Section 9.

## fine_tuning/domain_adaptation.md
**Clips**

- **new-token-starts-at-the-pieces** (A)
  - Heading: 6.5 Tokenizer Adaptation
  - Idea: A new token can start at the average of its existing pieces instead of starting at a random point and relying on training to move it.
  - Rests on: "when you do extend, initialize new embeddings from the average of their sub-token embeddings rather than randomly."
  - Steps: 1. Split `myocardial` into three token cards. 2. Move the cards to their existing points on a map. 3. Draw their triangle and drop a `myocardial` card at its centroid. 4. In a second copy of the map, drop the same card at a random point away from the cluster. 5. Send the same stream of word occurrences past both maps and show training moving the randomly placed card from its distant starting point.
  - Numbers: Section 6.5 gives three pieces, `my`, `ocard`, and `ial`. Each contributes one third to the average. The map positions and training path are illustrative.
  - Nearest: `top-pair-fuses-and-the-counts-move` joins text pieces to change tokenization. Here, existing embedding points supply the starting position for the added token.

**Page faults**

- "**The five approaches.**" The preceding paragraph says six, and the table has six rows.
- "The general gradient arrives *continuously*, mixed into every batch". With independent 15% general draws, a four-example batch has a `0.85^4 = 52.2%` chance of containing no general example.
- "Duration: 1-3 days on 8× A100". The same phase allows 100B tokens on an 8B model. At the page's 312 TFLOPS per A100 and 40% utilization, that run takes about 56 days. Even at peak, it takes about 22 days.
- "Total (forgetting is impossible)" and "Freeze base weights → forgetting impossible" conflict with Section 14's reported 0.3-point MMLU and HumanEval declines after LoRA SFT. Frozen base weights can still produce different scores with the adapter active.
- "Fix: Evaluate on MMLU, GSM8K, and a coding benchmark (HumanEval or similar) after each CPT checkpoint. Track the degradation and stop if >10% regression on general benchmarks." Section 6.4 tells the reader to stop or reduce the rate at more than 5%, with no distinction between the two general rules.
- "The team ran ablations at 5%, 10%, 15%, and 20% general mixing ratios:" The table also reports a 30% run.

## fine_tuning/fine_tuning.md
**Clips**

- **rounding-before-the-merge-loses-the-update** (A)
  - Heading: 14. Case Study: Fine-Tuning LLaMA 3 8B for SQL Generation
  - Idea: Rounding the base weight before adding the adapter can leave a small update unable to reach the next stored value.
  - Rests on: "Quantization error compounded with LoRA weight injection caused silent degradation."
  - Steps: 1. Send identical weight and update markers down two lanes. 2. In the first lane, snap the weight to the nearest grid point. 3. Add the update and snap again. The marker returns to the same point. 4. In the second lane, join the weight and update before either reaches the grid. 5. Snap the sum to the grid. This marker reaches the next point.
  - Numbers: On an illustrative grid with step 1, rounding 0.49 before adding 0.49 leaves 0 after the second round. Adding first gives 0.98, which rounds to 1. The page's INT8 merge dropped held-out accuracy from 91% to 83%.
  - Nearest: `small-nudges-pile-up-until-the-code-flips`. That clip keeps a high-precision copy across repeated updates. This one sends the same weight and adapter through two different operation orders.

**Page faults**

- "That reclaimed 0.33 GB on a 7B looks like noise until you read the budget line: the whole QLoRA run fits in ~6 GB, so double quantization is worth roughly one extra GB of activations" gives two savings for the same change. The table gives 3.94 GB − 3.61 GB = 0.33 GB. At a fixed memory budget, it frees 0.33 GB for activations.
- "quantizing the frozen base is what removes the last 14 GB." The stated totals fall from about 16 GB to 6 GB, a drop of about 10 GB. The stated base weights alone fall from 14 GB to 3.5 GB, a drop of 10.5 GB.
- `T = B_eff x seq_len` gives 32,768 tokens for a full step. The worked example counts 169 steps per epoch from 5,400 examples. After 168 full steps, only 24 examples remain, so the last step has 24,576 tokens at the stated sequence length.

## fine_tuning/instruction_tuning.md
**Clips**

- **packed-examples-share-a-row-but-cannot-look-across** (A)
  - Heading: 6.5 Sequence Packing
  - Idea: Packed examples share one row, but attention must stop at each example boundary.
  - Rests on: "Concatenating examples puts unrelated content in one causal sequence, so by default example 3's tokens attend back over examples 1 and 2."
  - Steps: 1. Slide five colored token strips into one row. 2. Send attention arrows backward from the third strip into the first two. 3. Put barriers at the joins. 4. Send the same arrows again. The barriers stop arrows that cross a join. 5. Let arrows within each strip reach earlier tokens in that strip.
  - Numbers: The five strips have 200, 300, 400, 600, and 500 tokens in §6.5. They occupy 2,000 of the 2,048 available slots.
  - Nearest: `packing-pushes-eval-past-the-last-step`. That clip follows the shorter training run. This one shows which tokens can exchange information after packing.

- **a-learned-stop-passes-the-server** (A)
  - Heading: The Terminator Token — Why a Fine-Tuned Model Never Shuts Up
  - Idea: The model emits the learned stop token, but a server that checks only the other stop ID lets generation continue.
  - Rests on: "Llama-3-Instruct ships a **list**, `[128001, 128009]`, precisely because the model emits `<|eot_id|>` rather than `<|end_of_text|>`; a serving stack that reads only `config.json`'s single `eos_token_id` will generate straight past a perfectly-trained stop token."
  - Steps: 1. Send the same answer into two serving lanes. 2. Send its final stop token to each lane's stop check. 3. The check with one ID lets the token through and another turn starts. 4. The check with both IDs catches the token and stops the stream.
  - Numbers: The page gives `128009` for `<|eot_id|>` and `128001` for `<|end_of_text|>`.
  - Nearest: `pad-id-mask-eats-the-only-stop-token`. That clip loses the stop token from training. This one shows the token reach the serving check and pass through it.

**Page faults**

- "The framing overhead differs by only ~13 tokens per example between the thinnest and thickest" conflicts with the frame table. Mistral has 4 slots and Alpaca about 26. The gap is about 22 slots, or about 211,200 over 4,800 examples and 2 epochs. The 13-slot gap compares Alpaca with LLaMA-3.
- "Second, and worse: 87.6% of the gradient is now spent teaching the model to generate instructions." The 87.6% is a share of the loss. The table's probabilities give correct-token logit gradient magnitudes of 4.38 for instructions and 1.30 for responses, before the shared mean. That share is 77.1%. Neither share gives the gradient on the model weights.
- "The LIMA finding is the one that reorders intuitions: a 4,800-example curated set scored 4.3 on physician rating where 50,000 unfiltered synthetic examples scored 3.8." Section 14 gives those scores for its illustrative healthcare case and identifies its evaluation figures as composite.
- "The evaluation callback never fires once" and “it falls back to the final model” describe a run that completes. The same paragraph says the stated configuration raises `ValueError` with the default `eval_strategy="no"`. The step-count problem applies after the strategies are made compatible.
- `max_length` is described as “2048 — every sequence is this long once packed or padded.” The packing example has 2,000 real tokens and says TRL “runs padding-free.” In that path, 2,048 is the limit.

## fine_tuning/lora.md
none

**Page faults**

- "Assuming square k/v overstates the trainable count by ~2.5×." At rank 16, each square K or V adapter has 131,072 parameters versus 81,920 for the stated GQA shape, a 1.60× overcount. For all four projections across 32 layers, the case-study comment's square count should be 16,777,216 versus 13,631,488, a 1.23× overcount.
- "That is a 4096× difference" is the comparison with one of the two vector multiplications. The full adapter path costs 2 × 131,072 = 262,144 FLOPs, so 536,870,912 ÷ 262,144 = 2,048.
- "At r=256 the classic scaling damps the adapter 16x harder than the rank-stabilized one, so the same LR trains it 16x more slowly." The table proves the scale ratio, 2.00 ÷ 0.125 = 16. It gives no ratio for time to reach the same quality.
- "At `r <= 16` the two scalings differ by under 4x" conflicts with the table's 4.00× at `r=16`.
- "Rank r=16 chosen after evaluating r=8 (86% format adherence) and r=16 (93% format adherence) on a 200-example holdout set; r=32 added only 0.5% improvement, not worth doubling parameters." The tradeoffs give 91.0% at `r=16` and 91.5% at `r=32`. If these are separate evaluations, the page needs to name both.

## fine_tuning/peft_methods.md
**Clips**

- **initial-adapter-leaves-with-part-of-the-base** (A)
  - Heading: 6.8 Where the Adapter Starts — Initialization Is a PEFT Choice
  - Idea: PiSSA moves part of the base into the adapter before training, then subtracts that starting part when exporting a delta for the original base.
  - Rests on: "Second, PiSSA and OLoRA **mutate the frozen base weights** (they move the principal components into the adapter and leave the residual behind), so the saved adapter is no longer a drop-in delta on the original checkpoint."
  - Steps: 1. Split the base into two colored pieces. 2. Slide the principal piece into the adapter and leave the residual in the base. 3. Save a copy of the starting adapter, then add a training change to the working adapter. 4. Drop the whole trained adapter onto a copy of the original base and show the principal piece counted twice. 5. Remove the saved starting piece from the export and send only the change to the original base. 6. Place the two correct totals side by side.
  - Numbers: Illustrative pieces. The base is 10, split into 6 and 4. Training takes the adapter from 4 to 5. The direct transfer gives 15. Both `6 + 5` and `10 + (5 - 4)` give 11.
  - Nearest: `rounding-before-the-merge-loses-the-update`. Here the transfer counts a piece of the original base twice, and the saved initialization removes the extra copy.

- **column-length-takes-its-own-path** (A)
  - Heading: 6.6 DoRA (Weight-Decomposed Low-Rank Adaptation)
  - Idea: DoRA splits a weight column into a unit arrow and a length, sends them through separate updates, and joins them again.
  - Rests on: "Split each weight column into *how long it is* and *where it points*, then let LoRA handle the pointing while a single scalar per column handles the length."
  - Steps: 1. Split a weight arrow into a unit arrow and a length bar. 2. Slide the unit arrow into the LoRA path and the bar into a separate path. 3. Add a correction to the arrow and shrink it back to unit length. 4. Extend the bar while the arrow holds its angle. 5. Lay the bar along the new direction and send the rebuilt column into the merged matrix.
  - Numbers: Section 6.6 uses rank 8, 4 projections, and 32 layers. It adds `4,096 × 4 × 32 = 524,288` length parameters to 8,388,608 direction parameters, for 8,912,896 total.
  - Nearest: `long-arrow-wins-until-it-shrinks`. That clip normalizes vectors to compare them. This one sends the removed length through its own training path and puts it back after the direction changes.

**Page faults**

- "fp32 Adam moments alone are 8 bytes/param, which pushes a real 70B full fine-tune past 1TB" needs another memory term. The listed BF16 weights, BF16 gradients, and FP32 moments total `70B × (2 + 2 + 8) = 840 GB`. A separate FP32 master copy would bring it to 1,120 GB.
- "PEFT makes this same model trainable on 1-2 GPUs by training only 0.1-1% of parameters." The page's own 70B example also reduces the frozen weights from 140 GB to 35 GB through 4-bit quantization. Freezing alone leaves 140 GB of BF16 weights.
- "Same compute; more memory" conflicts with the prefix attention formula. Each query scores and mixes the extra prefix entries as well as the original entries.
- "Every one of these percentages is the same three-part product — how many parameters per site, times how many sites per layer, times 32 layers — and the methods differ only in what counts as a site." The same section gives prompt tuning as `100 × 4096` with no depth term.
- "The spread spans ~500× (0.001% to 0.57%)." For the same 7B model and the stated `k=100`, the worked table gives `39,976,960 / 409,600 ≈ 97.6×`.
- "88-91% per domain" and "a 7-10 percentage point improvement" omit the returns result. The listed range is 87.1% to 91.2%, or 6.1 to 10.2 points over 81%.

## fine_tuning/qlora.md
**Clips**

- **one-scale-unpacks-the-next** (A)
  - Heading: 6.2 Double Quantization
  - Idea: A single full-precision scale serves a group of compressed scales, and each restored scale then unpacks its own block of weights.
  - Rests on: "You compressed the weights to 4 bits, but the scales you needed to do that are still full-precision — so compress the scales too, with exactly the same trick applied one level up."
  - Steps: 1. Group weight tiles into blocks and lift one scale out of each. 2. In the first lane, send those scales straight into storage. 3. In the second lane, group the scales, shrink each to an 8-bit code, and store one full-size scale beside the group. 4. On read, pull the shared scale and the code for the requested block into the first unpacker. 5. Send the restored block scale to the second unpacker, where it meets the 4-bit weights.
  - Numbers: Section 6.2 gives 64 weights per block and 256 scales per group. For 16,384 weights, scale storage falls from `256 × 4 = 1,024` bytes to `256 × 1 + 4 = 260` bytes. That saves 764 bytes per group, or about 326.4 MB for 7B weights.
  - Nearest: `tile-unpacks-multiplies-and-is-thrown-away`. That tile gets a ready scale. Here the scale itself must come out of a second packed store before any weights can be rebuilt.

- **same-bits-get-a-shardable-container** (A)
  - Heading: 6.6 Scaling Past One GPU — FSDP-QLoRA
  - Idea: The same packed 4-bit weights can pass through FSDP's float-only sharding path when they travel in a float container.
  - Rests on: "`Params4bit` reads and writes quantized weights independently of the storage dtype, so the same bits can live in a `bfloat16` tensor that FSDP is willing to shard:"
  - Steps: 1. Pack the weight codes into an integer container. 2. Send it to the sharder and show it fail to split. 3. Slide the same codes into a BF16 container without widening the codes. 4. Join that container with the surrounding BF16 block at the wrap boundary. 5. Split the packed payload across two GPUs. 6. Change the surrounding dtype and show the quantized layer enter its own wrapper instead.
  - Numbers: Section 6.6 gives `70B × 0.5 bytes = 35 GB` of packed weights and `35 / 2 = 17.5 GB` per GPU before scales and training state.
  - Nearest: `only-one-layer-is-whole-at-a-time`. That clip starts with valid shards. Here a container type decides whether the same bits can be sharded and which layers can share a wrapper.

**Page faults**

- "QLoRA compresses those 14GB to ~3.5GB using 4-bit quantization, leaving 12GB more headroom for adapters, gradients, and activations." `14 - 3.5 = 10.5 GB` before scale metadata.
- "4-bit → 16 levels: -1.0, -0.867, -0.733, ..., 0.0, ..., +0.733, +0.867, +1.0" puts zero on a grid that cannot contain it. Sixteen evenly spaced levels with both endpoints have 15 gaps. Zero is halfway through gap 8.
- "NF4's equal-probability construction guarantees every level is responsible for the same `6.25%` of weights, so no level is wasted and none is overloaded." With nearest-level rounding, the listed neighbors of zero put its cell between `-0.04555` and `0.0398`. Even for a standard normal, that interval holds about 3.4%.
- "A page event on 8-bit state costs 1 ms; the same state in fp32 costs 4 ms." Section 6.3 defines a page event as a round trip. At 16 GB/s, spill plus restore takes 2 ms for 16 MB and 8 ms for 64 MB.
- "Gradient checkpointing mandatory: without it, 70B model activations at sequence length 1024 would consume 18-24GB, causing OOM even with quantized weights." Replacing the listed 2 to 3 GB of activations with 18 to 24 GB gives about 55 to 61 GB on the 80 GB card. The listed figures do not show an OOM.

## foundations_and_architecture/attention_mechanisms.md
**Clips**

- **four-query-heads-share-two-cached-vectors** (A)
  - Heading: GQA Head Reshaping
  - Idea: Several query heads read one cached key and value pair while each query still produces its own output.
  - Rests on: "Grouped Query Attention (Ainslie et al., 2023) solved the KV cache bottleneck at inference by sharing key-value heads across multiple query heads."
  - Steps: 1. Split a token into eight query lanes. 2. In the MHA lane, slide eight separate key and value pairs into the cache. 3. In the GQA lane, slide two pairs into the cache and divide the queries into two groups. 4. Fan each cached pair out to its four queries. 5. Send eight separate outputs onward and leave only the two pairs in the cache for the next token.
  - Numbers: Section 5 gives `H=8`, `G=2`, and four queries per group. The later 70B example gives 64 query heads and 8 KV heads, with 320 KiB per cached token instead of 2,560 KiB at 80 layers, width 128, and BF16.
  - Nearest: `one-weight-read-serves-the-whole-batch`. This clip shows fewer independent vectors written to persistent storage, followed by fan-out within one token's attention heads.

- **query-heads-pool-their-block-picks** (A)
  - Heading: Trainable Sparse Attention (NSA, DeepSeek DSA)
  - Idea: Query heads pool their votes for distant blocks before fetching them, so the whole group can use the same fetch.
  - Rests on: "The design detail that makes it fast is **GQA alignment**: importance scores are summed across all query heads in a group so every head in the group selects the *same* blocks, which means one KV read serves the whole group."
  - Steps: 1. Slide overlapping token blocks through a compressor and send the short summaries to the query heads. 2. Let each head send its votes back to the block rack. 3. In the first lane, let heads fetch their own picks and show different blocks crossing the bus. 4. In the second lane, stack the votes for each block before making one set of picks. 5. Fetch each winning block once and fan it out to all heads in the group. 6. Join the selected-block output with the compressed and recent-window outputs.
  - Numbers: NSA uses 32-token compression blocks with stride 16, selects 16 blocks of 64 tokens for 1,024 token slots, and reads the last 512 tokens verbatim.
  - Nearest: `one-weight-read-serves-the-whole-batch`. That clip reuses weights everyone already needs. Here pooling the votes makes heads agree on which data to fetch.

- **tomorrows-token-reaches-todays-answer** (A)
  - Heading: Pitfall 3: Forgetting causal mask with Flash Attention SDPA
  - Idea: An open attention grid lets a training position read the token it must predict, but that token is absent when the model has to generate it.
  - Rests on: "The model will see future tokens during training but not at inference -> train/inference mismatch"
  - Steps: 1. Place three tokens on the training row and put a prediction slot after the second. 2. Send the third token's value backward into the second position through the open grid. 3. Run generation with only the first two tokens on the row and show that route end at an empty slot. 4. Replay training with the upper triangle covered. 5. Let values from the first two positions reach the prediction while the future value stops at the mask.
  - Numbers: Three tokens are illustrative. At position 2, the causal mask leaves 2 of the 3 training positions visible.
  - Nearest: `student-meets-a-state-the-teacher-never-wrote`. That clip leaves the training path after a generated token. Here the training path itself has a shortcut to a future token.

**Page faults**

- "The ratio to keep is `N/d`. At `N = 8192, d = 128` the score matrix is 64x the size of the tensors that replace it" compares 128 MiB with one 2 MiB tensor. The four listed tensors total 8 MiB, so the ratio against their combined size is 16×.
- "20 MB of SRAM in FP16  ->  M = 10,485,760 elements" uses 20 MiB. A decimal 20 MB holds 10,000,000 FP16 elements. Also, the listed `B = sqrt(M/(4d))` does not follow from fitting four `B × d` blocks. Those blocks use `4Bd` elements, plus `B²` if the score tile is stored.
- "Gradient at the peak is 1.825e+04 times larger once scaled." That compares derivatives with respect to two different inputs. With respect to the same raw score, the scaled derivative is `0.222695 / sqrt(128) ≈ 0.01968`, about 1,613× the unscaled derivative.
- "KV cache size: G * d_k * 2 bytes * seq_len per layer" counts one BF16 tensor. Keys and values together need `2 × G × d_k × 2 bytes × seq_len` when the widths match. The 4× sharing ratio still holds.
- "MLA KV cache: d_c (e.g., 512) per token  (regardless of num_heads!)" omits the 64 cached RoPE values. The page's MLA diagram gives `512 + 64 = 576` values per token per layer.
- "The MHA variant at 320 GiB does not fit on an 8xH100 node once weights are resident" conflicts with the case study's own total. One sequence plus the weights takes about 484 GB against 640 GB.
- "# BROKEN: Omitting is_causal=True allows future tokens to attend to past" reverses the leak. The next comment gives the actual problem. The model sees future tokens during training.
- "Pipeline parallelism for KV cache distribution: each GPU stores KV for 10 layers" conflicts with the final 8-way tensor-parallel layout. In that layout each GPU stores its share of KV heads across all 80 layers.
- "Concurrent: floor(475 / 19.7) = 24 users at 128K context" uses a rounded-down cache size and omits the one stored copy of the shared prefix. At 131,072 tokens, the INT8 cache is about 21.475 GB per sequence. One shared prefix and 24 private suffixes need about 484.53 GB. The 475 GB budget fits 23.

## foundations_and_architecture/foundations_and_architecture.md
**Clips**

- **keys-match-and-values-travel** (A)
  - Heading: Attention Computation
  - Idea: A token matches keys, then collects a blend of the separate values attached to those keys.
  - Rests on: "A hard Python dict returns the value for *one* exactly matching key; attention returns a weighted average over *all* values, with the weights being how well each key matched."
  - Steps: 1. Place `it` and `cat` beside their key and value cards. 2. Send the `it` query to both keys. 3. Send the two match scores to a splitter. 4. Split the attention budget between the two value cards. 5. Send the two weighted values back to `it` and join them.
  - Numbers: The page's `it` row has raw scores 0 and 2. Dividing by √4 gives 0 and 1. Softmax gives weights 0.269 and 0.731, which blend the two values to about `[0.712, 0.319]`.
  - Nearest: **query-word-lands-on-a-patch**. That clip shows a query token finding a region. This one shows the match cards staying put while separate payloads travel back and blend.
- **normalization-moves-off-the-skip-path** (A)
  - Heading: Pre-LN vs Post-LN Data Flow
  - Idea: Moving normalization into the sublayer branch gives the backward signal a route around it at every block.
  - Rests on: "The residual path stays \"clean\" (no normalization on it), producing more stable gradient flow."
  - Steps: 1. Split the input into a straight path and a sublayer branch. 2. Join both at the sum and send the result through normalization. 3. Send a backward pulse through normalization before it can reach either branch. 4. Move normalization from the shared exit to the sublayer entrance. 5. Send a fresh pulse backward and trace the straight route through several blocks.
  - Numbers: One normalization crossing per shown sublayer on the Post-LN skip route and zero on the Pre-LN route, from the two formulas in the diagram.
  - Nearest: **gradient-takes-the-shortcut**. This clip moves a gate from outside the fork to inside one branch, so the learner sees when an existing shortcut still crosses normalization.
- **suffix-fetches-before-the-layer-can-ask** (A)
  - Heading: Key Architectural Improvements in Modern LLMs
  - Idea: A token suffix starts a memory fetch before the layer runs, then the layer's hidden state controls how much of the fetched row enters the residual stream.
  - Rests on: "Because the table address depends only on token ids, the lookup is known before the layer runs: a 100B-parameter table held in host DRAM cost at most 2.8% throughput on an 8B dense model."
  - Steps: 1. Feed two different histories with the same suffix into parallel lanes. 2. Send both suffixes to the address lookup while their hidden states move through the model. 3. Fetch the same memory row into both lanes. 4. Bring each fetched row and its lane's hidden state to a gate. 5. Show one gate passing a larger share of the row into its residual stream.
  - Numbers: The Engram row specifies suffixes of 2 or 3 token IDs and gives layers 2 and 15 for Engram-27B. The two gate outcomes are illustrative.
  - Nearest: **one-row-per-layer-comes-up-from-flash**. That clip shows a row moving from storage to a layer. This one shows the same row fetched for two histories before their hidden states reach the gates, then admitted in different amounts.

**Page faults**

- “Everyone simultaneously reads everyone else's question and decides how much of their knowledge to share.” The attention formula matches each query against keys. The query's own softmax row sets the weights for the values it receives.
- “Causal (left-to-right) attention mask; each token only attends to previous tokens” conflicts with the causal mask diagram. Every diagonal cell is open, so each position can also attend to itself.
- “`W_Q, W_K, W_V are all [d_model × d_k] — learned during training`” conflicts with the stated `V` shape `[seq_len, d_v]`. In this setup, `W_V` needs `d_v` output columns when `d_v` differs from `d_k`.
- “Collapse `W_Q` and `W_K` into a single matrix and every token's query becomes identical to its key, forcing the score matrix to be symmetric — "it" would have to attend to "cat" exactly as much as "cat" attends to "it".” The raw scores are symmetric. Row softmax can break that symmetry. For raw rows `[1, 0]` and `[0, 0]`, the cross-token weights are about 0.269 and 0.5.
- “`score(cat -> it)   = 0*0 + 1*1 + 0*0 + 1*0 = 1.0`” uses the wrong last component. The last component of `K(it)` is 0, but its second component is 1 and its fourth is **0**. The stated vectors give `0*0 + 1*1 + 0*0 + 1*0 = 1.0`. The error is in the later output. “`= [0.464, 0.213]`” should be about `[0.4646, 0.2134]` using the displayed weights, or `[0.465, 0.213]` to three decimals.
- “With residuals, each layer adds to a running sum rather than multiplying, enabling stable training of models with 100+ layers.” The page's own example multiplies the residual factors as `1.5^100`. The addition occurs inside each factor.
- “`-> Effective span = 32 * 4096 = 131,072 tokens`” uses the approximation as an exact span. The page's own reach formula gives `32 × (4096 − 1) = 131,040` positions back, or 131,041 positions including the current token.
- “`(The ~87% figure often quoted is the KV *cache* saving, W/n = 4096/32768.)`” gives the fraction retained. `4096 / 32768 = 12.5%`, so the saving is `1 − 12.5% = 87.5%`.
- “GELU has a nonzero gradient everywhere, so no neuron is ever permanently switched off.” The derivative of the stated `xΦ(x)` is `Φ(x) + xφ(x)`. It is about −0.083 at −1 and 0.5 at 0, so it crosses zero between them.
- “`14336 — set by the 8/3x SwiGLU rule, not 4x`” omits a factor. `4096 × 8/3 ≈ 10,923`. The listed width of 14,336 equals `4096 × 3.5`.
- “But in practice, models are often undertrained relative to Chinchilla-optimal because inference costs matter — training a smaller model on more data gives a model that is cheaper to run at equal quality (LLaMA's philosophy).” The page's examples show more tokens per parameter than the Chinchilla ratio. They give 143 and 1,875 against 20.
- “`= 80×2×8×128×64 = 10.49 MB/block`” counts all eight KV heads in GPU 0's memory layout. With TP=4 and two KV heads per GPU, a block uses 2.62 MB per GPU. Using the page's rounded 62 GB, about 23,651 blocks fit, which hold 1,513,664 token slots.
- “`# Available blocks: 230 GB / 20.97 MB = 11,776 blocks → 753,664 max tokens.`” Using the stated 230 GB budget and exact block sizes gives 10,967 BF16 blocks and 21,934 FP8 blocks. At 64 tokens per block, those hold 701,888 and 1,403,776 token slots.
- “`→ Decode speed ceiling: 1 / 20.9ms = 47.8 tokens/sec/GPU (single request)`” uses the whole 70 GB model on one GPU. The case study's TP=4 layout gives 17.5 GB per GPU. At 3.35 TB/s, the weight read alone takes about 5.22 ms, before KV reads and communication.

## foundations_and_architecture/positional_encoding.md
**Clips**

- **connections-follow-the-shuffled-tokens** (A)
  - Heading: 3. Core Principles
  - Idea: When unmasked attention receives no position signals, a shuffle carries each token's connections and output with it.
  - Rests on: "**Permutation equivariance:** `Attn(P·Q, P·K, P·V) = P·Attn(Q, K, V)` where P is any permutation matrix."
  - Steps: 1. Place three distinct token cards in a row and draw their weighted links. 2. Swap the two end cards and let their links travel with them. 3. Slide each output into its token's new slot. 4. Reset and fix position tags to the slots. 5. Swap the cards again, attach each to its destination tag, and let the links change.
  - Numbers: Three cards and one swap are illustrative. The first shuffle applies the same permutation to Q, K, V, and the output, as in the page's equation.
  - Nearest: **both-arrows-turn-and-the-gap-stays**. That clip retains a positional gap under a shared shift. This one shows an arbitrary shuffle carrying the same token-to-token links until slot information enters the calculation.
- **the-slow-hand-separates-the-repeat** (A)
  - Heading: Sinusoidal APE: Frequency Spectrum
  - Idea: Two positions nearly meet on the fast dial, while the slow dial keeps them visibly apart.
  - Rests on: "The reason there is a *ladder* of speeds rather than one frequency is resolution."
  - Steps: 1. Put both hands at zero and mark their tips. 2. Move a token marker along the position ruler and turn both hands as it moves. 3. Follow the fast hand around seven turns. 4. At position 44, lay the start and end fast marks over each other. 5. Bring the start and end slow marks beside them to show the difference.
  - Numbers: The wavelength table gives speeds of 1.0 and 0.1 radians per token for pairs 0 and 64. Position 44 is a derived example. The fast hand is about 0.018 radians past seven turns. The slow hand has moved 4.4 radians.
  - Nearest: **squeeze-all-hands-or-only-the-slow-ones**. That clip changes hand speeds to extend context. This one holds the speeds fixed and shows why a fast hand alone can confuse two positions.
- **the-same-distant-match-passes-one-head** (A)
  - Heading: ALiBi Bias — Attention Score Penalty Grid
  - Idea: The same distant value can win in a head with a small distance penalty and lose in a head with a large one.
  - Rests on: "At `m = 0.25` the nearest token gets `3.49x` the weight of the token five back."
  - Steps: 1. Place a nearby key and a stronger distant key on the same token row. 2. Send their scores into two copies of the row. 3. Take a large distance penalty from the distant score in one lane and a small penalty in the other. 4. Send the adjusted scores through softmax. 5. Carry more of the nearby value back in the first lane and more of the distant value in the second.
  - Numbers: Use distances 0 and 5 and slopes 0.25 and 0.00390625 from the page. With an illustrative raw score lead of 1, the distant key falls behind by 0.25 in the first lane and stays ahead by about 0.9805 in the second.
  - Nearest: **loud-input-flips-the-prune-order**. That clip changes a pruning order by weighting inputs. This one shows two heads charging different penalties for the same distance and bringing back different blends of the same values.

**Page faults**

- “Transformers are permutation-equivariant by design: without additional information, `Attention(Q, K, V)` produces the same output regardless of token order.” The equation in Core Principles gives `P·Attn(Q, K, V)`. The output moves with the permutation. A fixed causal mask also breaks this property for arbitrary shuffles.
- “Feeding "cat sat the on mat" produces identical attention patterns as "the cat sat on the mat" — a fundamental problem for language understanding.” The strings have five and six words. They are different sequences, so the second cannot be a permutation of the first.
- “A single fast stripe tells you where you are within a 6-token window but wraps constantly, so it cannot separate position 3 from position 9.” The page gives an exact period of `2π`, about 6.28 tokens. Positions 3 and 9 differ by 6 radians, so their fast sine and cosine pairs differ.
- “NTK still applies *some* distortion to every pair.” The table immediately above gives pair 0 a stretch of `1.00x`.
- “Doubling the head count does not extend the range — it *subdivides* it, interleaving eight new rates between the old ones.” The printed ladders keep the same minimum but raise the maximum from 0.5 to 0.707107. Seven new slopes lie between old slopes, and one lies above the old maximum.

## foundations_and_architecture/state_space_models_and_linear_attention.md
**Clips**

- **keys-and-values-join-before-queries** (A)
  - Heading: 3.5 The Linear-Attention <-> SSM Duality (Mamba-2 / SSD)
  - Idea: The same softmax-free product can route every query through a token-pair grid or feed all queries from one shared key-value summary.
  - Rests on: "The two bracketings compute the same product but build very different intermediates:"
  - Steps: 1 Split the same query, key, and value cards into two lanes. 2 In the first lane, send each query and key pair to a grid cell. 3 Send the values through those cells and collect one output per query. 4 In the second lane, send each key and its value into the same small summary grid. 5 Send every query through that grid and line up the matching outputs from both lanes. 6 Feed both lanes more tokens. The first grid gains rows and columns. The second grid gains entries in its sums.
  - Numbers: The §3.5 example uses 131,072 tokens and 128 features per head. The grids have 131,072² = 17,179,869,184 and 128² = 16,384 cells, a ratio of 1,048,576 to 1.
  - Nearest: `keys-match-and-values-travel`. It shows a query matching keys before collecting values. This clip shows keys and values joining before any query uses them.

**Page faults**

- “giving **O(N) time and O(1) memory per generated token**” mixes total and per-token costs. At fixed model size, a recurrent update takes O(1) time per token and O(N) time for N tokens.
- “essentially erased in a single step.” The `delta = 2.00` row retains 36.788% after one step. It reaches about 0.005% after ten.
- “because its `A,B,C` are input-dependent” conflicts with §3.3 and §6.2. The base `A` is fixed. Input-dependent `delta` changes the discretized `A_bar`.
- “so the `N x N` matrix must exist before `V` is ever touched.” Softmax attention can process score blocks and accumulate weighted values with a running normalizer. The full matrix need never be stored.
- “Returns h_seq: (seq_len, ...) the cumulative recurrence h_t = A_t h_{t-1} + b_t.” The §6.4 code omits expansion. For four inputs it returns one row, not four.
- “the exponential overflows toward 0” uses the wrong term. With negative `delta * A`, an exponential that rounds to zero underflows.

## foundations_and_architecture/training_dynamics.md
**Clips**

- **norm-clipping-keeps-the-gradient-heading** (A)
  - Heading: Loss Spike Detection and Recovery
  - Idea: A shared scale pulls a long gradient straight back to the unit circle, while separate clamps can turn it.
  - Rests on: "Measure the length of the whole gradient vector across every parameter at once; if it is longer than `1.0`, shrink the entire vector back to length `1.0` without turning it."
  - Steps: 1 Slide two component bars out from the origin and place the arrow tip where they meet. 2 Copy the arrow to a second grid. 3 On the first grid, pull both bars back by the same fraction. The tip travels along its original line to the unit circle. 4 On the second grid, slide each bar back to its own limit. The tip leaves its original line. 5 Extend a ray through each final tip so the two directions separate.
  - Numbers: §6 gives norm 4.8 at step 51,342 and a limit of 1.0. An illustrative vector `(3.84, 2.88)` has that norm. Scaling by `1/4.8` gives `(0.8, 0.6)`. Clamping each component at 1 gives `(1, 1)`.
  - Nearest: `one-loud-direction-is-levelled-before-the-step`. Muon reshapes a matrix update across directions. This clip shows a raw gradient keeping its direction under a shared scale and turning under separate clamps.

**Page faults**

- “BF16 has the same dynamic range as FP32, so neither happens; the price is 3 fewer mantissa bits.” §4.5 lists BF16 overflow as a failure mode. BF16 can overflow and underflow. Its smallest positive subnormal is `2^-133`, versus `2^-149` for FP32.
- “the untrained ceiling” describes `ln(V)`. That is the loss for uniform guesses. A model that assigns the true token less than `1/V` can exceed it.
- “matching the `max(1000, 0.01 * total_steps) = max(1000, 2384) = 2384` heuristic in Pitfall 3 to within a rounding.” The gap is 384 steps, about 16% of the heuristic.
- “Note also the last line: a step that clips at `4.8` silently trains at a 4.8x smaller learning rate.” The factor scales the raw gradient. AdamW uses that gradient to update both moments and applies weight decay separately, so lowering its learning rate is a different operation.
- “BF16 cannot overflow anywhere FP32 would not.” The BF16 maximum is about `3.3895 × 10^38`, below the FP32 maximum of about `3.4028 × 10^38`.
- “Over time” is not needed to see the case-study mismatch. “200 steps lost” conflicts with the rollback from step 51,343 to 51,200. The difference is 143 steps, which costs about $153 at 20 seconds per step, 64 GPUs, and $3 per GPU-hour.

## guardrails_and_content_safety/guardrail_evaluation_and_operations.md
**Clips**

- **the-completion-with-no-verdict-stays-unpaired** (A)
  - Heading: 6.9 The false-negative post-mortem
  - Idea: Matching completion IDs to guardrail event IDs exposes a route that delivers answers without calling moderation.
  - Rests on: "A new streaming endpoint, a new agent tool, a batch job, an internal admin surface: each is a code path that can silently bypass moderation, and the only way to find it is to assert that *every* completion has a corresponding guardrail event."
  - Steps: 1 Send one request through the guardrail and another down a route that skips it. 2 Deliver both replies and send their completion cards to a matching tray. 3 Send the guardrail event to the other side of the tray with the first request's mark. 4 Slide the matching cards together. The bypassed reply's card waits alone. 5 Send a duplicate of the first event into the tray. The totals now match, but the second completion still waits.
  - Numbers: Illustrative counts based on §6.9. Two completions and one verdict leave one completion unmatched. Duplicating the verdict gives two cards on each side and still leaves one completion unmatched.
  - Nearest: `harmful-text-in-the-image-skips-the-filter`. It shows content taking a route around a check. This clip shows how to find the skipped check afterward, even when duplicate events make the totals agree.

**Page faults**

- “F1 asserts that a blocked customer and a leaked toxic response are equally bad.” In §6.3, equal error costs favor `tau = 0.70` with `10 + 50 = 60` errors over `tau = 0.50` with `49 + 20 = 69`. F1 picks `0.50`.
- “Without it the reported FPR is the FPR *of the sample*, which by construction is 20–50× too high because you deliberately over-sampled the hard band.” The sampling multiplier does not give the bias multiplier. If all sampled bands have the same FPR, the bias is zero.
- “it moves the shipped threshold by more than two full grid steps in opposite directions.” The two optima are one grid step to either side of `0.50`, two steps apart in total.
- “at `tau = 0.10` you are blocking 980 innocent people a day to catch the last two attacks.” The table still has two false negatives at `0.10`. Compared with `0.30`, it catches six more violations and adds 784 false positives.
- “let only the incumbent affect the response.” The §6.4 implementation awaits both tasks in `asyncio.gather` before it reads the live result. A slow shadow scorer can still delay the live reply.
- “adding one fail-closed guardrail HALVES the product's availability budget.” The table shows allowed downtime rising from about 43.2 to 86.4 minutes per month. The downtime doubles.
- “global weighted mean:  0.31%” is wrong by the stated traffic shares and language rates. Their weighted sum is 0.3739%, about 0.374%.
- “Composition deliberately matched §4.2” conflicts with the counts. The case uses `1,435 / 4,100 = 35%` boring negatives. §4.2 gives 10%.
- “Projected pt-BR block rate 0.47%, in line with the cohort.” The shadow counts alone imply a net increase of `(3,180 - 41) / 412,000 = 0.762` percentage points. The projection needs a different denominator or weights.

## guardrails_and_content_safety/guardrails_and_content_safety.md
**Clips**

- **missing-verdict-splits-the-response-path** (A)
  - Heading: 10. Common Pitfalls
  - Idea: The same guardrail timeout sends an unchecked reply to the user under fail-open and stops it under fail-closed.
  - Rests on: "The code must then choose between failing open (serve the response unchecked) and failing closed (block every request)."
  - Steps: 1. Send a reply to the guard and hold it at the delivery gate. 2. Let the guard's clock expire with no verdict. 3. Replay the timeout in two lanes. 4. Open one gate and let the unchecked reply reach the user. 5. Keep the other gate shut and send a refusal. 6. Send a timeout marker from both lanes to the outage counter.
  - Numbers: Pitfall 6 gives 10,000 messages per day and 99.9% availability, so 10 take the timeout path. The 2% toxic share in section 4.2 gives 0.2 toxic timeout replies per day on average if the affected traffic has the same mix.
  - Nearest: `the-completion-with-no-verdict-stays-unpaired` finds missing moderation events after delivery. This clip shows the same missing verdict opening one delivery gate and closing the other.
  
**Page faults**

- "0.1% of 9,800 benign messages is ten people, which is the entire error budget for a day." The product is 9.8. A strict `<0.1%` target allows at most 9 blocks. Ten gives about 0.102%.
- "block when score > 0.5 — same model, looser policy" The lower threshold blocks 229 messages instead of 160. The policy is stricter.
- "a spike in real toxicity would inflate a "blocks that were wrong / total blocks" figure even with the filter behaving identically." With the false-positive count fixed, more true positives enlarge the denominator and lower this ratio.
- "Track false positive rate (user complaints / total blocks)" Section 6 defines FPR as `FP / (FP + TN)`. The complaint ratio is also no lower bound on FPR. At `tau = 0.7`, even one complaint gives `1 / 160 = 0.625%`, above the true `10 / 9,800 = 0.102%`.
- "fail CLOSED : 10 blocked legitimate messages/day = 10 / 9,800 = 0.102% FPR," uses a different traffic mix from the fail-open row. With the same 2% toxic share, fail-closed blocks 9.8 benign messages per day in expectation and lands exactly at 0.1%, which still misses the strict target.
- `return 1.0 if "supported" in result.lower() else 0.0` gives the verdict `unsupported` a score of `1.0`.
- `# → "My name is [PERSON], email: [EMAIL]"` contradicts the note above the code. The loaded spaCy pipeline has no `EMAIL` label, so the email stays in the text.
- "A config with dialogue flows therefore lands on `LLMRails` silently unless you set `require_iorails`." The preceding sentence says the fallback emits a warning.
- `# FIX: run input check in parallel with LLM prefill; use streaming to interleave output check` describes streaming, but the code awaits `llm.complete()` and sends the complete reply to the output check. The 950 ms total comes from `max(150, 800) + 150`.

## inference_and_decoding/constrained_decoding_and_structured_outputs.md
**Clips**

- **only-stack-dependent-tokens-take-the-long-path** (A)
  - Heading: 6.3 XGrammar: pushdown automaton + adaptive token mask cache
  - Idea: XGrammar builds one mask from cached decisions and a smaller set of checks that read the live grammar stack.
  - Rests on: "It therefore classifies tokens per state as **context-independent** (validity precomputed into an "adaptive token mask cache" at compile time) or **context-dependent** (the ~1% needing a runtime stack check), and maintains a persistent execution stack with rollback for those."
  - Steps: 1. Send the current grammar state to the cache. 2. Slide its prefilled mask onto a tray with gaps. 3. Send the tokens for those gaps to the live stack. 4. Return their verdicts to the gaps. 5. Send the full mask to the sampler. 6. Feed the chosen token back to advance the grammar state.
  - Numbers: Section 6.3 splits 131,072 tokens into about 129,761 cached decisions and 1,311 live checks, about 100 times fewer stack checks.
  - Nearest: `stack-counts-braces-that-a-depth-limit-cannot` shows why the parser needs a stack. This clip shows most token decisions bypassing it and both paths joining before sampling.

- **the-verdict-slot-moves-behind-the-evidence** (A)
  - Heading: 6.6 Broken → fixed: schema design is part of the system
  - Idea: Moving the verdict field to the end lets the model write and use its reasoning before it commits.
  - Rests on: "Forces commitment before any CoT tokens exist; measurable accuracy drops on multi-step extraction."
  - Steps: 1. Feed the same problem into two writing lanes. 2. In the first lane, fill and lock the Boolean slot. 3. Let the reasoning lead to the opposite verdict while the locked slot stays in place. 4. In the second lane, move the reasoning slot ahead of the Boolean slot. 5. Write the same reasoning first and feed it into the final choice. 6. Lock the verdict that follows from it.
  - Numbers: Section 6.6 moves `answer` from field 1 to field 3 and caps `reasoning` at 2,000 characters. The opposite verdict is an illustration. The page gives no error rate for this example.
  - Nearest: `a-question-mark-spoils-a-correct-answer` sends a completed answer back for revision. This clip shows how field order changes what the model has written at the point of commitment.

**Page faults**

- "At `p = 0.90` you burn 11% extra GPU spend on average *and* still hand 1 document in 1,000 to a human." The 11.11% comes from unlimited retries. The three-attempt cap used for the manual queue gives `1 + 0.1 + 0.01 = 1.11` calls, or 11% extra. Both round to 11%, but the table mixes the two policies.
- "Break-even ~ after the first response; everything after is free." Against the stated 100 ms naive cost and 50 μs lookup, a 2.3 s compile pays back after 24 tokens. A 1,000-token response still spends 50 ms on masking after the cache is warm.
- "The result is *syntactic validity by construction*: a 100% parse rate, not a 95% parse rate with retries." Pitfall 3 and the case study use `max_tokens` to stop generation. A stop inside an open string can leave an incomplete document even when every emitted token kept its prefix valid.

## inference_and_decoding/inference_and_decoding.md
**Clips**

- **similar-length-prompts-share-a-batch** (A)
  - Heading: 4.12 Request Scheduling Strategies
  - Idea: Sorting prompts by length keeps one long prompt from making every short prompt carry its padding.
  - Rests on: "Group incoming requests by similar input length (±20% of each other):"
  - Steps: 1. Slide four prompt strips into one batch. 2. Extend every short strip with blank tiles up to the longest strip. 3. Run the batch through the GPU with the blanks still attached. 4. Replay the arrivals and send similar lengths into the same bucket. 5. Run the two short strips together and the longer strips in their own batches.
  - Numbers: Section 4.12 gives lengths 50, 1,200, 200, and 60. One padded batch has 4,800 positions and 3,290 blanks. The three bucketed batches have 1,520 positions and 10 blanks.
  - Nearest: `packed-examples-share-a-row-but-cannot-look-across` puts several examples in one row and masks their boundaries. This clip keeps separate rows and changes which ones set each batch's padded width.

- **the-fast-model-writes-before-the-large-one-is-ready** (A)
  - Heading: Streaming Delivery Mechanics
  - Idea: A small model starts the visible reply while the large model reads the prompt, then the large model takes over and can replace provisional text.
  - Rests on: "Switch to larger model output once its prefill completes"
  - Steps: 1. Send the same prompt to both models. 2. Hold the large model's output while it reads the prompt. 3. Let the small model's tokens reach the screen. 4. Open the large model's output lane when its prefill ends. 5. Replace the provisional text where the outputs differ and let the large model continue.
  - Numbers: Section 6 illustrates a first visible token at about 100 ms and large-model tokens about 500 ms later.
  - Nearest: `source-revision-pulls-back-the-translation` replaces text after its source changes. Here the prompt stays fixed and the second model takes over from the first.

**Page faults**

- "Total latency = TTFT + TPOT × output_length" charges twice for the first token. Section 4.1 says prefill already emits it. If `output_length` includes that token, the decode term is `TPOT × (output_length - 1)`.
- "Set by model size, batch, and bandwidth — not by input length" conflicts with section 4.3. Each decode step reads cached K and V from the prompt as well as from generated tokens, so prompt length changes the bytes read per step.
- `76` GB is the sum implied by the 13B example's weights and KV rows before overhead, but its `50.0 GB` cache is 50 GiB. Using decimal GB throughout gives `16 × 4,096 × 819,200 = 53.69 GB` of KV and about `83.69 GB` total. The same unit error in "(80 - 14 - 4) / 2.0 GB  = 31 concurrent 4K requests" gives 28 requests when each uses 2.147 GB.
- "Remove GQA from the formula and 70B would cost 2.56 MB/token" conflicts with the page's byte formula. `8 × 327,680 = 2,621,440` bytes, or about 2.62 MB per token.
- "cutting KV fragmentation from 60-80% waste down to under 4% lets the same GPU hold roughly 8× more concurrent sequences" does not follow from those percentages. At 4% waste, the usable-space ratios are `96 / 40 = 2.4` and `96 / 20 = 4.8`. Even zero final waste caps the ratio at 5.
- "Probability the *entire* draft is accepted" is the description for `alpha^(gamma+1)`. The page's constant-acceptance model gives `alpha^gamma` for accepting all `gamma` draft tokens.
- "70B model, BF16 weights, batch = 1, on an A100" describes a model with 140 GB of weights on an 80 GB card. The bandwidth division is hypothetical. The same fit problem applies to the single H100 comparison.
- "Step 63: Last prefill chunk + decode for users B, C, D" is one step early. A 32,768-token prompt divided into 512-token chunks takes 64 steps. The last chunk has index 63.
- "pad ALL to 1200 tokens → 75% of compute is wasted on padding" does not follow from the example. Padding occupies 3,290 of 4,800 positions, or 68.5%. The page gives no compute model that turns that share into 75%.

## inference_and_decoding/kv_cache_optimization.md
**Clips**

- **amendments-get-a-live-cache** (A)
  - Heading: 14. Case Study
  - Idea: The original contract uses a fixed set of cache slots, while later amendments get their own slots that can change as the model reads.
  - Rests on: “switched from pure SnapKV to a hybrid” and “a small dynamic (Scissorhands-style) budget reserved specifically for *amendment sections appended after the observation window*.”
  - Steps: 1. Feed the original contract into the cache. 2. Move selected clauses into fixed slots and discard the rest. 3. Feed an amendment into a separate row of reserved slots. 4. Send attention marks from successive reads to the amendment clauses they use. 5. Let old marks expire and move an unmarked clause out when a slot is needed. 6. Send the retained amendment clause to the answer while the original slots stay pinned.
  - Numbers: Section 14 reports 94% retrieval with pure SnapKV, 98% with the hybrid, and 99% without compression. It gives no slot count for the amendment row.
  - Nearest: `pruned-once-then-the-amendment-arrives`. This clip shows the second row changing after the first row has been fixed.

**Page faults**

- “The gap is about 2% and never changes a conclusion here” uses inconsistent units. At 327,680 bytes per token, 8,192, 32,768, and 131,072 tokens cost 2.684, 10.737, and 42.950 GB, or 2.5, 10, and 40 GiB. The printed decimal figures are about 4.6% low. The §6.2 function also divides by `1024 ** 3` after budgeting in decimal GB. Its three request counts happen to stay 4, 1, and 0.
- “320 GiB   <- exactly a full 4x H100 80GB node, weights excluded” and “four H100s versus half of one” mix GiB and GB. On the page’s decimal card budget, 320 GiB is 343.60 GB, and 40 GiB is 42.95 GB.
- “516 of 131,072 = 0.4% kept” is correct by itself. The row’s `recent_(n-508)..n` has 509 positions inclusive. With four sinks, the drawing shows 513. A 516-slot cache needs 512 recent positions.
- “The **entire** cache size, at every point in the generation, forever” conflicts with the startup branch in §6.7. It keeps `current_length` positions until the cache fills. The §6.11 fix also duplicates positions while the sinks and recent window overlap. With one token, it returns `[0, 0]`.
- “Get the formula wrong by a factor of 2 (e.g., forgetting GQA's head-count reduction, or forgetting the factor of 2 for K *and* V)” gives the wrong factor for its GQA example. Section 6.3 gives 64 ÷ 8 = 8.
- “29% of the model's own 140 GB of BF16 weights” should be about 30.7%. The page’s exact cache size is 42.95 GB.
- “shortfall factor = 320 / 180 = 1.8x short” divides GiB by GB. The same-unit ratio is 343.60 ÷ 180 = 1.91. In v2, “Max concurrent: `250/20.5 ≈ 12`” also uses an understated cache size. FP8 KV costs 21.475 GB per request, so 250 ÷ 21.475 fits 11 whole requests. Eight still fit.

## inference_and_decoding/sampling_and_decoding_strategies.md
**Clips**

- **surprise-pulls-the-middle-to-the-front** (A)
  - Heading: Decoding typical sampling
  - Idea: Tokens line up by distance from expected surprise, so the sampler can fill its shortlist before it reaches the most likely token.
  - Rests on: “The move that makes typical sampling unusual is that it sorts by `|distance from H|`, not by probability.”
  - Steps: 1. Put the token cards in probability order, with blue first. 2. Move each card to its place on a surprise ruler. 3. Put a marker at the mean surprise. 4. Slide the nearest cards into a queue, starting with red, green, and purple. 5. Move those cards through a gate until their mass crosses 0.45. 6. Close the gate with blue still waiting.
  - Numbers: The worked example gives a mean of 1.7764 nats. Red, green, and purple reach about 0.487 combined, so the 0.45 gate closes before blue, whose probability is 0.3427.
  - Nearest: `flatter-row-lets-more-tokens-past-the-cut`. This clip reorders the queue around a mean. The probability leader can miss the cutoff even though the distribution stays fixed.

- **the-lowest-of-the-top-stays** (A)
  - Heading: 6.6 Typical, eta, epsilon, tail-free, Mirostat, and XTC
  - Idea: When XTC fires, the least likely token above the threshold stays while the stronger tokens above it drop out.
  - Rests on: “With probability xtc_probability, find every token whose probability is at or above xtc_threshold (llama.cpp default 0.1) and REMOVE all of them EXCEPT THE LEAST PROBABLE ONE, before the rest of the sampler runs.”
  - Steps: 1. Bring the ranked color cards to a line at 0.1. 2. Move the four cards above the line onto a tray. 3. Send purple, the last card on the tray, back to the candidate row. 4. Drop the other three off the tray. 5. Repeat with the peaked example and send Paris back as the only card on the tray.
  - Numbers: The threshold is 0.1 from §6.6. Section 6.2 gives blue 0.3427, green 0.2297, red 0.1540, and purple 0.1032. In §5.2, Paris alone clears the line at 0.92.
  - Nearest: `mask-grows-the-fourth-choice-into-the-first`. This clip shows the discard set forming from the top of the ranking and its weakest member returning before the rest are removed.

- **one-word-closes-the-repeat** (A)
  - Heading: 6.4 Repetition, presence, frequency penalties, no-repeat-ngram, and DRY
  - Idea: DRY checks whether the next token would extend a verbatim run, so two continuations with the same token count can take different paths.
  - Rests on: “DRY does not care how often a token was used; it cares how long the matching run would become.”
  - Steps: 1. Put an old phrase on a strip above the live reply. 2. Slide the live suffix under it so four matching tokens line up. 3. Try a candidate that closes the five-token match and move it down the shortlist. 4. Return that card and slide in a candidate with the same past count that breaks the match. 5. Send the second card onward without the five-token charge.
  - Numbers: The four-token setup is illustrative. Section 6.4 gives a five-token charge of `0.8 × 1.75³ = 4.29` logit units.
  - Nearest: `the-repeated-name-gets-struck-out`. This clip aligns a live suffix with an earlier phrase and tests whether the next card extends the match.

**Page faults**

- “keep the smallest set of tokens whose cumulative probability >= p” conflicts with `cumsum > p`. At an exact match, the code can keep one extra token. At `p=1.0`, no entry can exceed 1 in exact arithmetic, so `argmax` on the all-zero comparison returns index 0. The page calls `top_p=1.0` a no-op.
- “Keep the k highest logits, set the rest to -inf.” The code keeps every token tied at the cutoff. With logits `[3, 2, 2]` and `k=2`, all three survive.
- “Nudge any of the five tokens above it by a rounding error and `white` is excluded” overstates the rounding effect. The shown sum needs another 0.0011 to reach 0.90. Rounding a single probability to four decimal places changes it by at most 0.00005.
- “Token 4 held 0.1030 of the mass under Order A” gives its mass before truncation. After the kept tokens are renormalized, its share is `0.1030 ÷ 0.9485 ≈ 0.1086`.
- “Repetition penalty shrinks a seen token's logit *toward zero* by a multiplicative factor” conflicts with the negative branch, which moves `-1.0` to `-1.15`. The claim that “each time one slips through it gets "penalized" into being even more attractive” also conflicts with `set(generated_ids)`, which applies the factor once per distinct token at each step.
- “a negative score means the amateur liked the token more than the expert” fails for the page’s `alpha = 0.5`. With `p_expert = 0.30` and `p_amateur = 0.25`, the expert likes the token more and the score is still about `-0.511`. The claim that subtraction “pushes the score below what raw likelihood alone would give” also reverses the displayed arithmetic for `the`: `-0.7702` is above `-1.2040`.
- “After four tokens `k` has oscillated around its setpoint” conflicts with the trace. The setpoint of 5.0 is for surprise. The `k` values turn once and all stay above the initial 40.
- “Without normalization, beam search's optimum is to stop immediately.” A raw score falls when its own sequence grows. For two finished sequences, a longer one can still win. If EOS has probability 0.01 now, stopping scores 0.01. A token with probability 0.9 followed by EOS at 0.9 scores 0.81.
- “**min_p set too low (e.g., 0.01) on already-low-entropy outputs effectively becomes top-1**” reverses the rule. Lowering `min_p` lowers the floor. In §5.2’s peaked example, 0.05 keeps only Paris, while 0.01 sets a floor of 0.0092 and also keeps `the` and `located`.
- “exponential penalty only engages on genuinely long repeated runs” conflicts with the page’s DRY formula. With `dry_allowed_length=3`, a three-token repeat already incurs `0.8 × 1.75⁰ = 0.8`.

## inference_and_decoding/speculative_decoding.md
**Clips**

- **the-prompt-lends-its-next-tokens** (A)
  - Heading: 6.6 Prompt-lookup (ngram) decoding
  - Idea: The last few output tokens find a match in the prompt, and the tokens after that match become the draft.
  - Rests on: "After generating a token, search the prompt (and generated-so-far text) for the most recent n-gram of generated tokens; if found, propose the tokens that *followed* that n-gram in the source as the draft continuation."
  - Steps: 1. Copy the last three output tiles to a search strip. 2. Slide the strip to the matching run in the prompt. 3. Lift copies of the five tiles just past the match. 4. Move those copies into the five empty draft slots. 5. Send the row to the target for verification.
  - Numbers: Three match tiles and five draft slots come from `prompt_lookup_min: 3` and `num_speculative_tokens: 5`.
  - Nearest: `the-repeated-name-gets-struck-out`. Here the match serves as an address. The tiles that move come from *after* the match.

- **draft-work-continues-through-later-layers** (A)
  - Heading: 6.7 Self-speculative decoding (LayerSkip)
  - Idea: The first layers draft the tokens and leave work that the later layers use to verify them.
  - Rests on: "Because the draft pass is literally a prefix of the verify pass's computation, **the KV cache and activations for layers `1..k` can be shared/reused between the two passes** — no duplicated weights, no separate deployment, and tokenizer matching is automatic since it's the same model and vocabulary."
  - Steps: 1. Send the prefix through the first layer group. 2. Send its output through the early exit to make a draft tile. 3. Feed the tile back through the first group for the next draft and leave its saved work at the exit. 4. Move the saved activations into the later layers while the first group's cache stays in place. 5. Move the verified tiles to the output row.
  - Numbers: Layers `1..k` draft within a stack of `L` layers. The page gives no fixed exit depth or draft length.
  - Nearest: `first-rejected-draft-token-ends-the-cycle`. Here the learner sees the verifier reuse work from the same stack of layers.

**Page faults**

- "So if a forward pass can verify 5 tokens at once instead of producing 1, you get up to 5 tokens of output for the price of 1 weight-load." Section 6.2 adds a bonus token when all five pass. That makes six.
- Section 5.2 says `position i of the K-token chain` and counts `i+1 total` on rejection. If position `i` is the first rejection, `i - 1` draft tokens passed. With the correction, the total is `i`.
- Section 6.2 calls `1 + α + α² + ... + α^K` “Expected accepted length.” At `α = 0`, the sum is one and zero draft tokens pass. The sum counts emitted tokens.
- "Three conditions that should disable speculation for a request" attributes the failures to different draft and target distributions. Section 6.1 uses different `p` and `q` in its proof. Its example recovers `p` exactly even though `p("of") = 0.30` and `q("of") = 0.50`.
- The case study says “you can rebuild that number from nothing but the two acceptance rates in the table.” `20 / 7.8 ≈ 2.56` is correct. The route figures of `3.007` and `2.042` are tokens per verify pass before draft cost. At the illustrative `c = 0.20` and `K = 5`, they give about `1.50×` and `1.02×`. The two rates alone cannot establish the measured speedup.

## inference_engines/inference_engines.md
**Clips**

- **two-engines-write-one-kv-block** (A)
  - Heading: 14. Case Study: Migrating from a Hosted API to Self-Hosted vLLM
  - Idea: Two engines give the same physical KV block to different requests, so one request reads state written for the other.
  - Rests on: "Two engines could then hand the same physical KV block to two different sequences."
  - Steps: 1. Send two requests to separate engines on one GPU. 2. Draw an arrow from each engine's block map to the same physical block. 3. Slide the first request's state into the block. 4. Slide the second request's state over it. 5. Follow the first arrow back to the overwritten block and show its reply break. 6. Replay with one allocator that sends the requests to separate blocks.
  - Numbers: Two engines and two sequences show the collision. The composite incident reports 200 requests per second and gives no exact error rate.
  - Nearest: `same-key-branches-overwrite`. Here independent allocators alias a physical block, and a later decode reads the other request's state.

**Page faults**

- GPU Memory Planning starts with `max 4096 context` but totals `89.8GB` per GPU using 2,048 tokens per user. At 4,096 tokens, the page's later calculation gives `70 + 33.5 + 3 = 106.5 GB` per GPU.
- The Little's Law table gives `TTFT + (output_tokens × TPOT)`. TTFT already includes the first output token. With 256 output tokens, the example has 255 gaps after the first token, so `0.30 + 255 × 0.020 = 5.40 s`.
- The TP example gives `2.56 MB` against `0.016 MB`. Its exact input is `16,384 B` per sync, so 160 syncs send `2,621,440 B` and one sends `16,384 B`. In decimal units that is `2.62144 MB` against `0.016384 MB`. The `160×` ratio holds.
- The router example gives `k=8  -> ~12.5% of what a single replica would have achieved` for a system prompt shared by all turns. Without eviction, round-robin warms the prefix on all eight replicas in one cycle. The next cycle can hit on all eight.
- `1× A100 saturated = $3.50/hr × 24 = $84/day = $2,520/month` gets the bill right but calls the GPU saturated. At the page's own average of `289 tokens/sec` and capacity of `3,500 tokens/sec`, one active GPU runs at about 8.3% of that capacity. The stated `$3.36/M tokens` uses the actual load.
- Pitfall 2 says `KV cache preallocated for 128K → OOM`. The later explanation says PagedAttention blocks are “allocated on demand.” The maximum length alone does not reserve 128K tokens of KV space for each request.
- The speculative decoding Q&A says “the net speedup peaks at K=4 before falling off.” The peak depends on acceptance. With the Q&A's formula, `α = 0.50` and `c = 0.20` give `1.25×` at `K=1` and `K=2`, and about `1.08×` at `K=4`.

## knowledge_distillation_and_model_merging/knowledge_distillation_and_model_merging.md
**Clips**

- **matching-slots-merge-different-tokens** (A)
  - Heading: Pitfall 2: Merging Models with Incompatible Tokenizers
  - Idea: A merge joins embedding rows by slot even when the two tokenizers assign different tokens to that slot.
  - Rests on: "A developer merges a LLaMA 2 fine-tune (32K vocabulary) with a CodeLlama fine-tune (32K vocabulary, but different code-specific tokens)."
  - Steps: 1. Slide two equal-sized embedding tables into the merger. 2. Send one row from each table through the same numbered slot. 3. Show the two different token cards attached to those rows. 4. Blend the rows and keep the first table's token card. 5. Send that token through the merged lookup and return the blended row.
  - Numbers: The pitfall gives both vocabularies as 32K. The clip uses one illustrative slot and assigns no real token ID.
  - Nearest: `same-messages-two-token-strings`. Here, the same slot pulls rows for different tokens into one weight merge.
- **zeros-stay-pack-or-disappear** (A)
  - Heading: Pruning Pipeline
  - Idea: The same fraction of removed weights can leave dense slots in place, pack the survivors with position marks, or shrink the matrix by whole rows.
  - Rests on: "Read a sparsity number as an upper bound on savings, never as the savings."
  - Steps: 1. Copy a weight grid into three lanes. 2. In the first lane, replace scattered weights with zeros and send every slot to the dense kernel. 3. In the second, lift two survivors from each group of four into a packed stream with position marks. 4. In the third, pull out whole rows and slide the remaining rows together. 5. Send the three resulting layouts to their kernels.
  - Numbers: Section 5 starts with 7B FP16 weights at 14 GB. At 50% sparsity, dense storage stays at 14 GB, 2:4 storage uses 7 GB plus 0.875 GB of metadata, and deleting half the weights leaves 7 GB.
  - Nearest: `one-scale-unpacks-the-next`. Here, the layout determines whether zero slots travel, position marks travel, or whole rows disappear.

**Page faults**

- "At T=10, the same distribution becomes (cat: 0.40, lynx: 0.30, dog: 0.15)" Applying temperature 10 to the stated three-class probabilities gives about 0.423, 0.308, and 0.268. The printed values also sum to 0.85.
- "With `T^2` in place, `alpha` keeps a stable meaning across temperatures" The worked example gives scaled soft gradients of 0.1101 and 0.3856, a 3.50x change. The multiplier compensates for temperature without holding the gradient fixed.
- "Reverse KL is only computable on student samples, because its expectation is over `q_S`." The expectation can also be computed by summing over the vocabulary for a fixed prefix. The preceding trainer description says it computes divergence in vocabulary chunks.
- "SLERP traverses the geodesic on the hypersphere, preserving norms." The displayed formula needs equal-length endpoints for that claim. For orthogonal vectors of lengths 1 and 2, it gives midpoint length √2.5.
- "the two deltas no longer get equal votes, so they cannot cancel." With the same coefficients, deltas of +0.30 and −0.48 cancel exactly: 0.8 × 0.30 + 0.5 × (−0.48) = 0.
- "the 1% that do collide are the genuinely shared parameters worth arbitrating over." The page gives independent random masks. The 1% is 0.10 × 0.10 and contains no test of whether a shared change matters.
- `Example: Create 120-layer model from two 70B/80-layer models` lists layers 0 through 79, for 80 layers.
- `Step 1` says "keep top 60%" of five entries, which means three. The example keeps two nonzero entries per vector. Keeping A's third entry, +0.2, changes the first output weight from 1.0 to 1.2.
- `Update remaining weights: W_ik += -e * H_jk / H_kk for all surviving k in same row` has the wrong sign in a simple case. If the two input features are identical and the removed weight is +1, the surviving weight must gain +1 to preserve the output.
- `0x (same size as inputs)` in the opening table means a 1x size ratio, or 0% reduction.
- "Typical range: T=2-4 for classification, T=4-20 for language model distillation." Pitfall 6 gives T=4-10 for classification and T=2-4 for language models.
- `10x (distill)` uses a 7B target. The case study uses an 8B student, so this stage reduces weight storage by 70 ÷ 8 = 8.75x.
- `Wanda 20% structured pruning (remove 20% of attention heads)` does not establish the stated 6.4B count. The calculation 8B × 0.8 assumes removal of 20% of all parameters, including weights outside the attention heads.
- `90% of teacher (0.5% regression from quantization)` follows a displayed 91%. Subtracting 0.5 percentage points gives 90.5%, and a relative 0.5% drop gives 90.545%. The displayed values do not establish the stated drop.

## llm_caching/llm_caching.md
**Clips**

- **the-last-cache-only-takes-the-prefix** (A)
  - Heading: 5. Architecture Diagrams
  - Idea: Response-cache hits leave with an answer, while prefix-cache hits reuse model state and still send the rest of the prompt through inference.
  - Rests on: "Subsequent requests with the same prefix skip the attention computation for the cached portion."
  - Steps: 1. Send requests to the exact-match cache and peel off its hits with stored replies. 2. Send the rest through semantic search and peel off the similar hits with stored replies. 3. Split each remaining prompt into its stable prefix and changing tail. 4. On a prefix hit, bring the stored state into the model and feed the tail through prefill. 5. On a prefix miss, feed both pieces through prefill. 6. Stream fresh replies from both model paths.
  - Numbers: Section 14 sends 1,000 requests in. About 180 exit at L1 and 270 at L2. The remaining 550 reach the model. Of those, 440 reuse the 4,000-token prefix, and all 550 process the 2,000-token tail.
  - Nearest: `examples-drain-down-the-cost-cascade`. Here, the last cache splits the work inside a surviving request, and the hit still produces a fresh answer.
- **the-short-prefix-never-enters-the-cache** (A)
  - Heading: 4.3 Provider prompt caching (prefix KV)
  - Idea: An identical marked prefix can populate one model's cache and silently pass through another model on every request.
  - Rests on: "Second, an undersized prefix **fails silently**: no error, the request is simply processed uncached."
  - Steps: 1. Send copies of one marked prefix to two models. 2. In the lower-floor lane, send the prefix through prefill and leave its state in the cache. 3. In the higher-floor lane, send it through prefill and leave the cache empty. 4. Send the same prefix again with a different tail. 5. Pull saved state into the first lane while the second lane processes the whole prompt again.
  - Numbers: Use the 3,000-token system block from Section 5. Section 4.3 gives a 1,024-token floor for Sonnet 5 and a 4,096-token floor for Opus 4.5.
  - Nearest: `big-block-size-loses-the-shared-prefix`. Here, a model's minimum can prevent a marked prefix from entering the cache on the first call, even when later calls match it in full.

**Page faults**

- `h = cache_hits / (cache_hits + cache_misses)` counts requests if those counters count requests. The price formula needs the fraction of input tokens read from cache. Section 14 has 80% prefix hits among model calls but caches only 440 × 4,000 ÷ (550 × 6,000) = 53.3% of their input tokens.
- "The only case where it loses is a prefix that is *never* hit again inside the TTL." The page's one-hour rates give $4.00 + $0.20 for a write and one read per million prefix tokens, versus $4.00 for two uncached calls.
- Section 5 bills the same unchanged Sonnet 5 prefix as 7,000 cached tokens in the layout and 6,976 in the worked example. The second count uses a 64-token block size that the symbol table attributes to vLLM.
- `P(stale) = 1 - e^(-lambda x mean_age)` evaluates the probability at the mean age. Under the page's uniform-age assumption, averaging over all ages gives `1 - (1 - exp(-lambda × TTL)) / (lambda × TTL)`. At 600,000 cached replies per day and one change per 30 days, the seven-day result is about 64,859 stale replies per day, versus the stated 66,066.

## llm_ecosystem_and_landscape/llm_ecosystem_and_landscape.md
none.

**Page faults**

- "Output is priced 2-6x higher than input across this table, 5x on most rows" misses both ends. Serverless Llama 3.1 70B lists $0.88 for both, and Gemini 3.5 Flash-Lite lists $2.50 ÷ $0.30 = 8.33x.
- The self-hosting section says workloads with 15-25% duty cycles favor the API "even at volumes the $10,000/month rule of thumb would send to self-hosting." At the stated rate and capacity, even 100% utilization corresponds to only about $4,576/month in API spend. The following paragraph also says $10,000 in actual API spend is past the modeled break-even.
- "a single model for simplicity" is said to save less than $100/month in routing costs at any volume below 500K tokens/day. At the stated mix and rates, 490K tokens/day still gives $104.59/month in routing savings: $1,067.25 × 490,000 ÷ 5,000,000.

## llm_observability_and_monitoring/llm_observability_and_monitoring.md
**Clips**

- **direct-calls-hit-the-network-gate** (A)
  - Heading: 14. Case Study: Observability for a Production Customer Support Chatbot
  - Idea: A network rule stops direct provider calls and forces services to use the gateway that records their spend.
  - Rests on: "The fix required a wrapper enforcement mechanism — direct SDK calls were blocked at the network layer, forcing all services through the platform's traced gateway."
  - Steps: 1. Calls from the traced services reach the provider through the gateway. 2. Direct calls take a side road to the same provider. 3. Charges from both roads reach the invoice, but only gateway calls drop receipts into the service bins. 4. A network gate drops across the side road and stops the next direct call. 5. The service sends its call through the gateway, and a receipt drops into its bin.
  - Numbers: The war story gives 32 traced services and 18 direct callers, for 50 total. The missing share was 35% of $115,000 per month, or $40,250.
  - Nearest: `the-completion-with-no-verdict-stays-unpaired`. Here the network stops the bypass, and the call must change roads to reach the provider.

**Page faults**

- "Observability overhead must be under 5% of inference latency" is paired with "Synchronous instrumentation (span creation, token counting, metadata attachment) must add less than 5ms to a typical 500ms LLM call." At 500 ms, 5% is 25 ms. The 5 ms limit is 1%.
- "sampling them at 10% means a 1-in-10,000 failure mode produces one log per million requests" gives the wrong rate. A million requests produce 100 failures on average. A 10% sample keeps 10.
- "`1.96 x sqrt(p(1-p)/n)`" uses `p` for the rate being measured. The same table defines `p` as the sampling rate. The listed margins use a measured rate of 0.5. At `n = 1,000`, that gives 3.1 percentage points.
- "`# Alert if rolling mean distance > 2 std devs from reference`" omits the reference mean in the code. With a reference mean distance of 0.20 and a standard deviation of 0.03, an unchanged mean of 0.20 trips the code's 0.06 cut. Two standard deviations above the reference mean is 0.26.

## llm_ops_platforms/llm_ops_platforms.md
**Clips**

- **the-run-record-rebuilds-the-lost-model** (A)
  - Heading: BROKEN: No Experiment Tracking
  - Idea: A saved run record brings the exact training inputs back together after the old model file is overwritten.
  - Rests on: "Each run captures a complete snapshot of a training attempt."
  - Steps: 1. The best run sends its model to the shared drive. 2. A later run writes over the file. 3. A rollback request reaches that file, then fans out to seven data files with the same name and stalls. 4. Replay with a run record and follow its links to the exact data, code, and settings. 5. Bring those inputs back into training and send the rebuilt model to the rollback slot.
  - Numbers: The timeline gives 15 + 20 + 12 = 47 runs over three months and seven files named `train_v3.jsonl`. The fix records seed 42 and gives four hours for the rebuild.
  - Nearest: `rollback-lands-worker-by-worker`. Here the old model must be rebuilt from its recorded inputs before any worker can load it.

**Page faults**

- The CI diagram gives "Pass  (<2% drop)" and "Fail  (>2% drop)". An exact 2% drop has no path. The prompt CI text says it "blocks merge if the primary metric drops more than 2%." Under that rule, exactly 2% passes.
- "Any customer's per-request cost exceeds $0.50 (10x normal)" conflicts with the case's $0.007827 trace cost. Against that figure, $0.50 is about 64x.

## llm_routing_and_model_selection/llm_routing_and_model_selection.md
**Clips**

- **discarded-answers-still-send-a-bill** (A)
  - Heading: Cost Projection (Anthropic list prices on 2026-10-19)
  - Idea: A query leaves a charge at each model it visits, even when only the last model sends an answer to the user.
  - Rests on: "In a cascade the two costs stack on escalated queries, which is why the break-even escalation rate is the number to check before choosing a cascade at all."
  - Steps: 1. Send the code queries through Haiku and drop a receipt for each call. 2. Send the passing answers to the user and move the other queries to Sonnet. 3. Drop Sonnet receipts as the queries pass through. 4. Move the remaining code queries and the escalated support queries from Sonnet to Opus. 5. Send the Opus answers to the user. 6. Roll up the published bill, then slide the omitted Sonnet receipts into it.
  - Numbers: The case counts all 1.00M code calls at Haiku. It omits 0.10M code calls and 0.12M support calls that pass through Sonnet. At $0.004 each, those add $880 per day and raise the stated total from $15,570 to $16,450.
  - Nearest: `cascade-wait-breaks-the-latency-budget`. Here receipts from discarded attempts stay in the bill, and a count based on the final route leaves them out.

**Page faults**

- "Queries that appeared short were now 2,500+ tokens total, exceeding the cheap model's context window." The stated query length is under 500 tokens. Adding the stated 2,000-token prompt gives under 2,500 unless another input adds tokens.
- "prefix stays warm on tier i  iff  lambda_prefix x w_i  >  1 / TTL" treats a mean rate as a bound on every gap. Alternating gaps of 100 s and 380 s average 240 s, but a 300 s cache expires during each 380 s gap.
- "escalate whenever average per-token confidence drops below ~61%" describes an arithmetic mean. The code averages log probabilities, so 61% is the cut on their geometric mean after exponentiation.
- The 90% cheap-route example gives 15% downward and 10% upward errors. That implies 85% of queries belong on the cheap route (`90 - 15 + 10`). The retuned example says "downward misroutes fall to ~6%   = 0.6M/day    (-900K/day)" and "upward misroutes rise to ~19%    = 1.9M/day". At a 60% cheap share, those numbers imply 73% belong there (`60 - 6 + 19`). Moving the cut on the same workload cannot change that share.
- "This bounds P99 latency at 200ms + Sonnet latency (~400ms) = 600ms, within the 800ms P99 SLA." The 200 ms timeout bounds only the Haiku wait. The page gives no Sonnet tail bound and leaves out routing and network time.
- "Savings: ~$24,430/day (~61% reduction)" omits the $880 per day in Sonnet calls that the next paragraph identifies. Including them gives $23,550 per day, or 58.875% of the $40,000 baseline.

## llm_security/agent_identity_and_authorization.md
**Clips**
- **each-exchange-wraps-the-last-actor** (A)
  - Heading: 4.3 Delegation via OAuth 2.0 Token Exchange (RFC 8693)
  - Idea: Each exchange sends a token to the next service and wraps the previous actor inside the new actor.
  - Rests on: "Every hop that acts on someone else's behalf records *whose* authority it is exercising, not just its own claimed identity."
  - Steps: 1. Alice's token travels to the orchestrator. 2. The orchestrator sends it to the issuer, which returns a token for the specialist with the orchestrator's actor card inside. 3. That token travels to the specialist, where a copy sent straight to the resource server bounces back. 4. The specialist exchanges the token, and the issuer wraps the orchestrator card in the specialist card. 5. The resource server accepts the new token. An auditor opens the two cards and lays out the route from Alice to the specialist.
  - Numbers: Three accepted hops and two nested actor cards in sections 6.1 and 6.2.
  - Nearest: `each-hop-asks-for-a-smaller-token`. The cards nest as credentials change, so the last token can show the full route.
  
**Page faults**
- “Whose intent was this? | `sub` on the token (or the innermost `act.sub` in a chain)” gives two different answers in the worked example. `sub` is Alice, and the innermost `act.sub` is the orchestrator.
- “delegation chain (subject -> ... -> actor): alice@example.com -> specialist-agent -> orchestrator-agent” puts the delegates in reverse order. The request goes from Alice to the orchestrator to the specialist. Section 6.4 reverses the nested claims to recover that order.
- “No separate log lookup is required” applies to formatting the audit sentence. Section 4.5 explicitly requires the IdP revocation log to check whether the action was authorized at the time.
- “#1 through #40 are unaffected.” That range includes #17, whose future exchanges stop. The other 39 instances are unaffected.

## llm_security/llm_security.md
none

**Page faults**
- “caught = (300 x 0.945) + (700 x 0.675) = 284 + 473 = 757” rounds before adding. The expected count is `283.5 + 472.5 = 756`, which gives a 24.4% attack success rate.
- “n = 700 ->  1 - 0.999^700 = 1 - 0.4966 = 50.3%” uses the wrong complement. `0.999^700` is about `0.4964`, so coverage rounds to 50.4%.
- “Formally: whatever an attacker observes, it must be at most `e^epsilon` times more likely to happen with that person's record in the training set than with it removed.” This omits the additive `δ` in the approximate DP guarantee. The page's own table introduces `δ`.
- “Average response latency (with security layers) | <800ms (p95)” names two different statistics. The 95th percentile is the threshold shown in the table.

## llm_security/privacy_and_data_governance.md
**Clips**
- **the-trace-branch-skips-the-scrubber** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A prompt forks before scrubbing, so the model gets a clean copy while the trace store fills with raw copies.
  - Rests on: "Teams scrub the model path, then ship full prompts to Langfuse/OTel traces with 1-year retention and broad dashboard access."
  - Steps: 1. A prompt with an identifier enters and splits into two copies. 2. The model copy goes through the scrubber, which pulls the identifier out before the copy reaches the model. 3. The raw copy takes the trace branch and reaches the dashboard store. 4. More raw copies stack up in the store. 5. Add a scrubber before trace export and show the next trace copy reach the store without its identifier.
  - Numbers: One year of trace retention in pitfall 1. Section 14 names tracing as one of four scrub points.
  - Nearest: `vault-token-goes-out-and-the-real-value-comes-back`. Here the two copies of one prompt take different paths, and one path never reaches the scrubber.
- **the-delete-stops-at-the-weights** (A)
  - Heading: 3. Core Principles
  - Idea: A deletion removes a record from retrieval and training stores, but the deployed model can still emit a detail it learned from that record.
  - Rests on: "Removing a record from the corpus affects future training runs only."
  - Steps: 1. One record goes to the retrieval store and into a training batch. 2. The batch trains a model that goes into service. 3. A deletion pulls the record out of both stores, and a lookup comes back empty. 4. The deployed model still sends out the record's distinct detail. 5. A later training batch leaves the deleted row out and builds a replacement model.
  - Numbers: Section 14 uses a quarterly retraining cycle. The single record follows the example in pitfall 4.
  - Nearest: `deleted-contract-keeps-answering`. That clip leaves stale chunks in the index. Here retrieval returns empty and the detail comes from the model weights.
- **one-noise-draw-enters-the-batch-sum** (A)
  - Heading: 6.3 DP-SGD in three lines of intuition
  - Idea: Each example's gradient is clipped before the sum, and one noise draw enters the sum before the batch takes its mean.
  - Rests on: "Differentially private SGD clips each example's gradient to a max norm C, adds Gaussian noise calibrated to C and a privacy budget ε, and accounts the budget across steps."
  - Steps: 1. Send gradient arrows from two batches toward the same norm limit. 2. Pull the tips of the long arrows back to the limit. 3. Feed each batch's arrows into its sum. 4. Drop one noise arrow into each sum from sources with the same scale. 5. Divide each sum by its batch size and show the noise arrow shrink twice as far in the larger batch.
  - Numbers: In section 6.3, `C = 1.0` and `σ = 1.1` give a noise standard deviation of `1.1` on the sum. After averaging, it is about `0.002148` for 512 examples and `0.001074` for 1,024.
  - Nearest: `norm-clipping-keeps-the-gradient-heading`. That clip follows one arrow through clipping. This one follows many clipped arrows into a sum and shows where the single noise draw enters.

**Page faults**
- “A zero-extraction gate is not proof of zero memorization -- it is proof that the memorization rate is below whatever rate your number of canaries was able to detect.” The page's own example shows that a gate with 100 canaries passes about 36.6% of the time at a true rate of 1%.
- “100.0% (to 4 decimals)” is about 99.9973% to four decimal places. The miss probability is `0.9^100 ≈ 0.00002656`.
- “Because prior odds are 1:1, the posterior odds are capped at exactly `e^eps`, so `posterior = e^eps / (1 + e^eps)`” drops `δ`. The page's inequality permits an event with probability `δ` when the record is in and zero when it is out. Observing that event gives a posterior of 100%.
- “`N x delta` | Expected number of records for which the guarantee provides nothing” gives `δ` a meaning the inequality does not support. The products `20` and `0.02` are correct, but they do not count unprotected records.
- “No customer content in weights.” The same item says the model trains on 30,000 pseudonymized customer conversations. Pseudonymization changes identifiers while leaving customer content in the training inputs.
- “The first candidate fine-tune *failed* the gate at tier-100” conflicts with section 6.1, which says the gate “merely *reports* extraction at 100.” Section 14 also defines the blocking gate only for duplication counts of 10 or fewer.
- “effective deletion latency = 3 + 35 = 38 days” gives the upper bound under the stated assumptions. The last snapshot that contains the row can predate the live deletion. Replaying the deletion after a restore keeps the row out of live service while the original snapshot still contains it.

## llm_testing_strategies/llm_testing_strategies.md
**Clips**

- **flaky-cases-hide-a-stable-drop** (A)
  - Heading: Pitfall 4: Flaky tests masking real regressions
  - Idea: Flaky cases can hide a drop on stable cases when both sets feed the same gate.
  - Rests on: "When a model upgrade degraded performance on 20 stable examples by 15%, the overall score change was masked by flaky test variance."
  - Steps: 1. Send the same case cards down the baseline and upgrade lanes. 2. Drop score chips from each card into its lane's tray. 3. Show 20 stable cards dropping fewer chips in the upgrade lane while flaky cards scatter chips in both lanes. 4. Divert the flaky cards from both lanes into a separate tray. 5. Run the stable cards again and leave the missing chips visible.
  - Numbers: Pitfall 4 gives 40 flaky cases and 20 stable cases with a 15% drop. The flakiness section puts them in a suite of 200.
  - Nearest: `shared-questions-cancel-out` pairs scores on the same cases. This clip moves unstable cases out of the gate so their scores cannot hide a drop on stable cases.

**Page faults**

- "The judge and the human agreed on 41 of 50." Their 76% and 80% pass rates give 38 and 40 passes. With 9 disagreements, they would have shared `(38 + 40 - 9) / 2 = 34.5` passes. The counts cannot occur together.
- "Normalizer — the worst possible total, so rho lands in [-1, 1]" Reversing the ranks gives `sum d_i^2 = n(n^2 - 1) / 3`. The displayed numerator then equals twice the denominator, which gives `rho = -1`.
- "This is the single most common way an eval suite starts lying: someone adds a dimension, forgets the divisor, and every score drops by a quarter overnight." Adding a nonnegative score while keeping the divisor at 15 can only raise the score or leave it unchanged. Four scores of 5 give `20 / 15 = 1.333`.
- `-0.300 >= -0.05   ->  FAIL, blocks the PR` The verdict is correct. The comparison is false and should read `-0.300 < -0.05`.
- `sigma_d = run-to-run stdev of the per-example score (use 0.15, the flakiness threshold)` The paired power formula needs the standard deviation of the per-example differences between candidate and baseline. The flakiness threshold measures repeated scores for one version.
- "A 1% threshold sits inside it, and would fire on unchanged code often enough that the team would learn to ignore it." The displayed band is ±0.0081. One percentage point is 0.01, which lies outside it. The interval estimates the mean and does not give the false alarm rate for a fresh run.
- "Detection: run each test case 5× and flag tests where pass rate is 2/5 to 4/5 (not deterministically passing or failing)." A case that passes 1 of 5 runs also has mixed results and counts as flaky under the page's definition.
- "The `remove_last_sentence` result at 5.7% looks like a real signal but sits close enough to a suite whose run-to-run band is +/-0.8 points that it deserves a re-run before anyone rewrites a prompt over it." The drop is 0.048, or 4.8 percentage points, nearly six times the quoted half-width. The 5.7% figure uses the baseline as its denominator.
- "200 examples minimum for regression tests; 1000 for full evaluation." The case study prices a weekly full eval at about $2 for 200 examples. At its stated $0.01 per example, 1,000 examples cost about $10 per run. Four such runs plus $120 for PRs give about $160 per month.
- The fast tier recommends `50-100` cases for a `>5% drop` gate. The page's own power table requires 71 cases for a five-point drop, so 50 cases miss the stated power target.

## local_ai/local_agents_and_hybrid_routing.md
none

**Page faults**

- "Ollama's default context depends on VRAM: under 24 GiB it is 4k, 24-48 GiB gives 32k, 48 GiB or more gives 256k." The ranges assign both 32k and 256k to exactly 48 GiB. The 32k range needs an exclusive upper bound.

## local_ai/local_ai.md
**Clips**

- **larger-model-sends-fewer-bytes** (A)
  - Heading: Why MoE feels fast at home: bytes held vs bytes read
  - Idea: An MoE model can occupy more memory and send fewer weight bytes to compute for each token.
  - Rests on: "The MoE model costs more memory and far less bandwidth per token."
  - Steps: 1. Load the dense model and the larger MoE model into two equal memory bays. 2. Send one token into each lane. 3. Stream the dense weights from memory to compute as one long train. 4. Send only the active MoE blocks through an equally wide link while the other blocks stay in memory. 5. Release each output token when its read ends. 6. Send another token and show the MoE lane pick a different subset from the same bay.
  - Numbers: The section gives a 48 GB M5 Pro at 307 GB/s. The dense model holds and reads 15.2 GB. The MoE holds 19.7 GB and reads 1.7 GB per token. The simple ceilings are about 20 and 181 tokens/s.
  - Nearest: `tokens-fan-out-to-their-experts-and-back` follows tokens through expert routing. This clip follows weight bytes across the memory link and shows why the larger stored model can finish its read first.

**Page faults**

- `6 x 6.4 = 38.6 GB` The displayed factors give 38.4 GB. Using the unrounded 32,768-token calculation gives about 38.65 GB.
- "On the 16 GB card the map is cut to the last 4k tokens with no error, and the agent \"ignores\" instructions that were dropped before the model saw them." The proposed check, `seen_tokens < sent_chars / 8`, can let that kind of cut pass. At the page's usual four characters per token, a 10,000-token prompt has about 40,000 characters. If only 6,000 tokens reach the model, the check still passes because `6000 < 5000` is false.

## local_ai/local_ai_hardware_and_sizing.md
**Clips**

- **the-race-reverses-at-the-first-token** (A)
  - Heading: Same models, opposite winners
  - Idea: The same model runs faster on the DGX Spark during prefill and faster on the M2 Ultra during decode.
  - Rests on: "On prefill (pp2048) the result flips: the DGX Spark wins every row, from 1.2x on Qwen3-Coder-30B to 2x on Gemma-3-4B."
  - Steps: 1. Feed copies of the same prompt into both machines. 2. On each machine, move one weight block from memory to compute and pass many prompt tokens through it. 3. Show the Spark finish the prompt first. 4. Start both decode lanes together with an empty output tray. 5. For each new token, send the active weights across the memory bus again. 6. Show the M2 Ultra fill its output tray first.
  - Numbers: Section 5 gives 2,048 prompt tokens and about 2x prefill speed for the Spark on Gemma-3-4B. Section 6.3 gives 81.1 tok/s on the Spark and 134.3 on the M2 Ultra, about 1.66x in the other direction. Their memory bandwidths are 273 and 800 GB/s.
  - Nearest: `one-weight-read-serves-the-whole-batch` shows weight reuse. This clip shows the same two machines trade the lead when prefill gives way to decode.

**Page faults**

- "Dividing each file size by bandwidth gives the time the weight read must take; the gap to the measured time is the fixed per-token overhead." The whole 59.02 GiB gpt-oss-120b file would take about 232 ms to read at 273 GB/s. The measured 58.7 tok/s takes about 17 ms per token. Section 6.3 uses about 2.8 GB of active weights for that row.
- "Plan dense models at 80-90% of the ceiling and small-active MoE models at 30-70%, or use the overhead form directly." The dense Gemma row reaches 81.1 / 108 = 75% on the Spark and 134.3 / 317 = 42% on the M2 Ultra.
- "With four concurrent streams, aggregate throughput rises and per-stream speed falls; both options clear 25 tok/s per stream on paper." Four streams need at least 100 tok/s combined. The table gives single-stream estimates and no four-stream calculation.

## mcp_model_context_protocol/mcp_client_patterns.md
none

**Page faults**

- "Initialize exactly once per connection; everything after the handshake is request/response plus server-pushed notifications — `list_changed` is the only signal that invalidates the cached tool list." Section 3 says `2026-07-28` has no handshake. The instruction needs the `2025-11-25` qualifier.
- "The platform in §14 was structurally past the threshold from the day it connected its tenth server, regardless of how carefully any individual team scoped its own tools." Ten servers cross 50 tools only if they average more than five tools each. The case gives no count for that day. At the illustrative average of eight, the seventh server already brings the total to 56.
- "At 32 servers you need P99; at 200 servers even P99 hides an individual offender and only per-server breakdowns work." By the page's own rule, P97 can include a slow server with 1 / 32 = 3.125% of calls, and P99.9 can include one with 1 / 200 = 0.5%. A per-server breakdown identifies which server is slow.

## mcp_model_context_protocol/mcp_model_context_protocol.md
**Clips**

- **the-tool-asks-its-caller-for-a-model-call** (A)
  - Heading: 4.4 Sampling (Server-Initiated Generation)
  - Idea: While the original tool call waits, the server asks the host to run a second model call and uses the reply to finish its search.
  - Rests on: "A server can ask the client to run an LLM completion on its behalf, receiving the result back."
  - Steps: 1. Send a code-analysis tool call from the host to the server. 2. Leave that call open and send a symbol from the server back to the host in a sampling request. 3. Let the host pass the symbol to its model. 4. Send the explanation back through the host to the waiting server. 5. Move the explanation into the server's related-symbol search. 6. Return the completed tool result to the host.
  - Numbers: Use the `2025-11-25` flow described in Section 6.1. Show one sampling round inside one open tool call. Section 4.4 gives the symbol example and no timings.
  - Nearest: `handoff-keeps-control-tool-returns-it` shows where control goes after a call. Here the tool sends a model request back through its caller before the tool can return.

**Page faults**

- "Each host contains one or more **MCP clients**, each maintaining a 1:1 stateful session with one **MCP server**." The same section says `2026-07-28` removes the protocol-level session and uses self-contained requests.
- "**Phase 4 — Normal operation.** The client issues `tools/call`, `resources/read`, `prompts/get`, or `sampling/createMessage` as needed." Section 4.4 gives the opposite direction for `sampling/createMessage`. The server asks the client.
- `JSON-RPC envelope   jsonrpc + id + method + params keys        55 bytes` and `MCP payload         name/arguments object incl. the path       71 bytes`. The outer closing brace belongs to the envelope. The split is 56 + 70 = 126 bytes.
- `20 x (126 request + 126 response) = 5,040 bytes of JSON -- genuinely negligible.` The shown success response minifies to 122 bytes. Using the shown request and response gives 20 × (126 + 122) = 4,960 bytes.
- "It is a context-budget limit, not a serialization limit — the JSON would transfer fine at 1,000 tools; the model simply has no window left for the conversation." At the page's 120 tokens per tool, 1,000 tools use 120,000 tokens and leave 80,000 of a 200,000-token window. Pagination also leaves the schema total unchanged if the client loads every page.
- "Emitting an SSE comment (`: ping`) every 15–30 seconds puts two to four heartbeats inside that window, so one lost heartbeat does not cost you the stream." At 30-second spacing, a missed heartbeat leaves a 60-second gap, which reaches the stated idle timeout.

## mcp_model_context_protocol/mcp_registries_and_ecosystem.md
none

**Page faults**

- "Two thirds of one percent of the ecosystem covered ninety percent of what 1,500 engineers actually needed — the registry is enormous, and almost none of it is load-bearing." The 20 approved servers include 12 private internal builds. Only eight are community servers. Against the assumed 3,000-server public catalogue, 8 / 3,000 = 0.27%. The 90% coverage figure is for the combined set.
- "At 25%, three of every four ad-hoc installs a developer would have made unsupervised carried a real concern (dynamic code execution, overly broad scopes, low quality)." The 25% is 8 approvals from 32 community submissions. The page gives no count of what developers would have installed or how many of those installs would have failed review.

## mcp_model_context_protocol/mcp_security.md
**Clips**

- **the-iframe-asks-the-host-to-act** (A)
  - Heading: 4.7 Embedded UI (MCP Apps)
  - Idea: A sandboxed app cannot act on the parent page directly, but it can ask the host to run a tool through the message channel.
  - Rests on: "The `postMessage` channel is: through it the app can request `tools/call`, send messages and update the model's context."
  - Steps: 1. Move the server's UI into a frame inside the chat. 2. Show a direct reach from the frame toward the parent page stop at the frame wall. 3. Send a save request from the frame through the message channel to the host. 4. Hold the request at the host while the user sees a consent card. 5. After consent, send the request from the host to the tool and return the result to the frame.
  - Numbers: No timing given. Show one blocked direct path and one host-mediated tool call.
  - Nearest: `the-page-publishes-a-cart-tool` shows a page offering a tool to an agent. Here the embedded page asks the host to act, and the host can hold the request at consent.

**Page faults**

- "PKCE turns a stolen authorization code into a useless string, because the code alone cannot be redeemed — only whoever holds the 256-bit secret that was never transmitted can complete the exchange." The verifier row says it is "Sent only in the final token exchange, over TLS, once". It stays local until that exchange.
- "OAuth gateway was the single biggest security win — short-lived tokens eliminated whole class of credential reuse attacks." The preceding calculation gives a 30-minute reuse window. Expiration shortens that window, and a stolen token can still be reused within it.

## mcp_model_context_protocol/mcp_server_building.md
**Clips**

- **the-secret-takes-the-browser-route** (A)
  - Heading: Calling Back Into the Client — Roots and Elicitation
  - Idea: URL-mode elicitation sends the secret through a separate browser page and sends the waiting MCP client a completion notice.
  - Rests on: "Secrets go through **URL mode** (`ctx.elicit_url(message, url, elicitation_id)`), where the client only ever sees the URL, gets user consent, opens it out-of-band, and the server signals completion with `notifications/elicitation/complete`."
  - Steps: 1. In a form-mode lane, show typed input return from the form to the MCP client. 2. Replay with URL mode and send a link from the server to the client. 3. After consent, move the link into a separate browser window. 4. Send the secret from the browser form to its destination and show the server verify the user's identity. 5. Send the completion notice back to the waiting client, with the secret still outside the chat path.
  - Numbers: Use the `2025-11-25` callback flow in this section. One link and one completion notice. No timing given.
  - Nearest: `vault-token-goes-out-and-the-real-value-comes-back` shows a placeholder that fulfillment exchanges for a secret. Here the client gets a link and a completion notice, with no secret to exchange.

**Page faults**

- "The lifecycle is initialize (capability negotiation) → operate (list/call tools, read resources, server-emitted notifications) → transport close; every message on the wire is JSON-RPC 2.0." Section 3 says `2026-07-28` has no handshake or session. The diagram describes the older flow.
- "One server can expose all four primitives: Resources for read-only data, Tools for side-effecting actions, Prompts for reusable templates, and Sampling for server-initiated LLM calls routed through the client." Section 3 counts three server primitives and identifies Sampling as a client feature.
- "Sampling gets a diagram in §5, but the other two client features a server may call are where servers actually go wrong." Section 5 contains lifecycle and composition descriptions, with no sampling diagram.
- `# FIXED: explicit error in return`. The example returns a plain string. It gives the model more detail but still sets no `isError: true`, which is the fault named by the heading.
- "`LIMIT 1000` caps the rows any single query can drag back". The implementation says it adds a limit when the query lacks one. It gives no rule for an explicit limit above 1,000.

## mcp_model_context_protocol/mcp_transports_and_jsonrpc.md
**Clips**

- **startup-log-blocks-the-message-reader** (A)
  - Heading: Pitfall 2: Reading stdout when server writes to stderr too
  - Idea: A startup log enters the JSON-RPC pipe and fails parsing before the reply reaches the client.
  - Rests on: "A team built a custom MCP server in Go that printed startup info to stdout."
  - Steps: 1. Send a request from the client to the server. 2. Send a plain-text log down stdout ahead of the JSON reply. 3. Let the parser pull the log and stop on it, with the reply still behind it. 4. Replay with the log going to stderr. 5. Let the JSON reply reach the parser and match the request.
  - Numbers: One JSON object per stdout line, from §5. The illustrated reply echoes request ID `1`.
  - Nearest: `bytes-have-no-borders`. Here the line boundary works, but the first complete line goes to the wrong reader.

**Page faults**

- “It removes *serialization of waiting*, which is why it only helps where the round-trip dominates and does nothing on stdio.” The page's own formula gives a saving of `2 × RTT`, or 2 to 4 ms at its stdio RTT. The next paragraph also says overlap saves single-digit milliseconds.
- “All three point the same direction: nothing has to stay connected, which is precisely why the session itself could be deleted.” The same section describes `subscriptions/listen` as “one opt-in POST-response stream.” That stream stays open to deliver notifications.

## mechanistic_interpretability/mechanistic_interpretability.md
**Clips**

- **the-middle-head-gets-no-direct-credit** (A)
  - Heading: 6.3 Logit Lens and Direct Logit Attribution
  - Idea: A head can send the signal that steers the final answer and still get almost no direct credit for that answer.
  - Rests on: "DLA sees only the last hop."
  - Steps: 1. Send the repeated-name signal from an early head to a later name mover. 2. Send the name mover's output to the Mary side of the score. 3. Trace direct credit back from the score and stop at the name mover. 4. Replay with the early link cut and let the name mover run without that signal. 5. Compare its vote with the first run.
  - Numbers: §6.3 gives the early heads near `0.0` direct contribution and the three name movers `+2.6`, `+1.9`, and `+1.4`, which sum to `+5.9`. The page gives no score for the cut.
  - Nearest: `the-repeated-name-gets-struck-out`. Here credit stops at the last writer even though the earlier signal fed that writer.

**Page faults**

- “Turn the fine off and the SAE reconstructs perfectly using hundreds of entangled features” conflicts with the same section's `lambda = 0.0` row. It has squared error `1.8` and reports `98.2%` explained.
- “Run it backwards to size a project: if you want a 20-layer attribution graph to explain at least 80% of a behavior, you need `r >= 0.99` at *every* layer.” Under the page's equal-rate formula, `0.8^(1/20) ≈ 0.9889`. With unequal rates, the product matters. One layer at `0.98` and 19 at `0.995` give about `0.891`.
- The §5.5 diagram sends `f_107 ("rhyme target: -ay")` to `f_990 ("say 'Austin'")`, but “Austin” does not rhyme with “day.”
- “Use the Eiffel Tower / Colosseum pair from §5.3, scoring on `logit(" Paris") - logit(" Rome")`:” §5.3 gives no prompt pair. The pair appears in §6.2.

## mixture_of_experts/mixture_of_experts.md
**Clips**

- **tokens-blend-before-the-experts** (A)
  - Heading: 4.3 Soft MoE (Google DeepMind)
  - Idea: Each expert slot blends parts of the input tokens before any expert runs.
  - Rests on: "Instead of hard discrete selection, each expert receives a weighted combination of all tokens in the sequence ("slots"), with weights learned continuously."
  - Steps: 1. Lay out three token cards in different colors. 2. Split a weighted share of each color toward each of two slots. 3. Join the shares inside each slot. 4. Send each blended card through its expert. 5. In a hard-routing replay, send whole token cards to the experts so the slot blend never forms.
  - Numbers: Three tokens and two slots are illustrative. §4.3 gives no worked slot weights.
  - Nearest: `tokens-fan-out-to-their-experts-and-back`. Hard routing sends separate token copies to experts. Soft MoE joins token shares before the expert runs.

- **experts-pull-their-own-tokens** (A)
  - Heading: 4.5 Expert Choice Routing
  - Idea: Each expert fills its own slots, so one token can go through several experts while another goes through none.
  - Rests on: "Inverts the selection: instead of each token choosing experts, each expert chooses its top-m tokens from the batch."
  - Steps: 1. Lay out four tokens in a shared batch. 2. Let each of two experts pull the same first token into its first slot. 3. Let each expert pull a different token into its second slot. 4. Run both full experts. 5. Return two results to the first token, one each to the next two, and zero to the last.
  - Numbers: Four tokens, two experts, and two slots each are illustrative. The token counts `2 + 1 + 1 + 0` fill all four slots.
  - Nearest: `late-tokens-skip-the-full-expert`. Here both experts fill exactly their allotment by choosing from the batch. The unpicked token never enters an overflow queue.

**Page faults**

- “All experts receive gradients during training but only for the tokens routed to them.” The Expert Collapse section says experts with no routed tokens receive no gradients.
- “Token `k+1` past this is dropped, no error raised” uses the wrong limit. In §6.4, `k = 2` and capacity is `128` at factor `1.0`. The 129th assignment to that expert is the first dropped.
- “All-to-All back: each GPU receives computed expert outputs and reconstructs the full batch.” §14 says the outputs return to the origin GPU. Each GPU reconstructs its own batch shard.
- “The 40GB variant needs 8 GPUs to hold the same ~93GB of weights” does not follow from the weight count. Four 40 GB cards give 160 GB in total. The page gives no KV-cache or runtime budget that would establish a need for eight.
- “Expert outputs are never cached in the first place; they are recomputed each pass from the cached KV path's activations.” The same page says prefix caching “eliminates reprocessing the shared prefix.” A KV hit skips the expert work for those cached prefix positions. Only positions still being processed run the experts.

## multi_agent_systems/agent_debate_and_consensus.md
**Clips**

- **minority-evidence-changes-the-vote** (A)
  - Heading: 4.1 Round-Robin Debate (Du et al. 2023)
  - Idea: A minority agent sends evidence to its peers, and the peers revise their answers before the vote.
  - Rests on: "In round k, each agent reads all round k-1 answers and produces a revised answer."
  - Steps: 1. Send the same question to three separate desks. 2. Put two blue answers and one orange answer on the desks. 3. Copy each answer and its evidence to the other two desks. 4. At each blue desk, slide the orange evidence beside the blue answer and replace the blue card with an orange one. 5. Send the three revised cards to the tally.
  - Numbers: Three agents from the section's setup. The 2-to-1 split and reversal are illustrative.
  - Nearest: `the-minority-answer-wins-on-reading-not-counting`. Here the peers change the votes before the tally. In the existing clip, a separate judge picks the minority answer.

**Page faults**

- "Odd, so a majority always exists" is false for multiple answers. Three agents can return A, B, and C, with one vote each. The formula measures a strict majority for the correct answer. A correct answer can also win by plurality, such as 2 votes against three different answers with 1 vote each.
- "When all agents agree on the same final answer for two consecutive rounds, debate terminates early." Pitfall 2 breaks on the first unanimous round. The case study also reports stopping after round 1 without requiring agreement in round 0.
- "In round k, each agent reads all round k-1 answers and produces a revised answer." Section 5's formula sends all prior peer rounds. At three total rounds, the last-round-only formula gives 7,200 tokens, versus 9,900 with all prior peer rounds.
- "Cost climbs superlinearly with rounds because every agent re-reads all peers from the previous round: 1x baseline, 3x for majority vote (3 agents, no communication), 9x for 3-agent round-robin at 2 rounds, 18x at 3 rounds (where accuracy returns are already diminishing), and 20x for a 5-agent 2-round setup that is rarely justified." With the stated 200-token question and 300-token answers, the full-history formula gives 4,800 / 500 = 9.6x, 9,900 / 500 = 19.8x, and 11,000 / 500 = 22x. Reading only the previous round makes cost linear in rounds.
- "Parameters: N=3, R=2 is the sweet spot from empirical results." Section 5 defines `R=2` as three total rounds, then calls the jump from `R=1` to `R=2` roughly double the cost for a marginal gain and uses that to call `R=2` the sweet spot. The page mixes total rounds and communication rounds.

## multi_agent_systems/agent_to_agent_protocols.md
**Clips**

- **two-tasks-share-one-conversation** (A)
  - Heading: 6.6 The Data Model: Messages, Parts, Artifacts, and contextId
  - Idea: A chart request starts a separate task that can use state left by a completed profiling task because both share a conversation ID.
  - Rests on: "Ask the analyst agent to profile a dataset, then ask it to chart the result: two tasks, one `contextId`, and the agent can carry state between them."
  - Steps: 1. Send a dataset and a profiling request to the analyst. 2. Start the first task inside a conversation tray. 3. Send the profile back to the caller and leave its state in the tray. 4. Send a chart request with the same conversation ID. 5. Start a second task in the same tray and move the saved profile into it. 6. Send the chart back while the first task stays closed.
  - Numbers: Two task IDs and one `contextId`, from the page's profile-and-chart example.
  - Nearest: `state-notes-stop-at-different-doors`. That clip uses key prefixes to control visibility. This one shows a completed task leaving state that a separate task can use through a shared conversation ID.

**Page faults**

- "Match on the new constants, and if you must interoperate with both, normalize by stripping the `TASK_STATE_` prefix and lowercasing rather than maintaining two comparison sets." Those steps turn `TASK_STATE_INPUT_REQUIRED` into `input_required`. The old value shown on the page is `input-required`.
- "Total elapsed time is bounded by the slowest agent (~8 minutes) rather than sequential execution (~40 minutes)." The case study adds one minute for the orchestrator. Eight minutes bounds the specialist work in the example, and the stated report time is nine minutes.

## multi_agent_systems/agentic_commerce_and_payments.md
**Clips**

- **two-receipts-rejoin-at-the-checkout** (A)
  - Heading: 3.1 Mandates as Verifiable Credentials (AP2)
  - Idea: One checkout sends two mandates along separate paths, and the signed receipts can later be matched back to the mandates for a dispute.
  - Rests on: "Each mandate is answered by a verifier-signed **Receipt** — a Checkout Receipt from the Merchant, a Payment Receipt from the Merchant Payment Processor."
  - Steps: 1. Stamp the same checkout fingerprint onto two mandate cards. 2. Send the checkout card to the merchant and the payment card down the payment path. 3. Bring a signed receipt back from the merchant and another from the payment processor. 4. Move both receipts and their mandates to a dispute desk. 5. Match each receipt to its mandate, then match both mandates to the same checkout.
  - Numbers: Two mandates, two receipts, and one shared checkout hash, from sections 3.1 and 3.7.
  - Nearest: `draft-changes-after-the-yes`. That clip binds approval to one version. This one splits the evidence across two verifiers and joins their receipt trails at one checkout.

- **failed-work-never-reaches-settlement** (A)
  - Heading: 6.4 x402 Settlement: verify-then-settle, and the retry that pays twice
  - Idea: The server verifies payment before doing the work and sends it for settlement only after the work succeeds.
  - Rests on: "Only after the server has done the work does it POST to `/settle`, where the facilitator submits the transaction and waits for confirmation."
  - Steps: 1. Send a signed authorization to the resource server. 2. Send it to the facilitator's `/verify` gate and bring back a pass while the funds stay put. 3. Send the request into the work stage. 4. Show a failed job stopping there. 5. On a successful run, send the authorization to `/settle`. 6. Move the funds, then send the finished resource to the caller.
  - Numbers: Two facilitator calls on the successful path, from section 6.4. The failed work path reaches only `/verify`.
  - Nearest: `same-signature-pays-once-new-signature-pays-twice`. That clip starts from a payment that may already have settled. This one shows where a failed job stops before any transfer.

**Page faults**

- Section 3.2 claims the rule for presenting a further open mandate "stops one open mandate from silently authorizing several checkouts." Waiting for a rejection before presenting another mandate does not by itself prevent reuse of the original. The case study says, "The per-transaction cap still applies to each checkout under the original mandate."
- The section 4 consent row lists "Visa TAP (agent identity in the request)" under "What did the user consent to, and can I prove it?" Section 10.2 makes the distinction explicit: "These are independent layers (§5.4) — both are needed, and neither substitutes for the other."
- Section 4 says x402 "is the only one that works below a dollar (§8)." At the page's card rate of 2.9% + $0.30, a $0.50 charge costs about $0.31 in fees and leaves about $0.19. The fee can make small charges uneconomical. It does not establish a $1 minimum.

## multi_agent_systems/chatdev_and_software_simulation.md
**Clips**

- **missing-import-stops-the-file-at-the-door** (A)
  - Heading: Pitfall 1: Hallucinated File Contents — Agent "writes" code it never tested
  - Idea: A source file can pass syntax parsing and still stop before the repository write because a local import has nowhere to go.
  - Rests on: "The programmer agent produces a file referencing functions, classes, or imports that do not exist in any other file in the repository."
  - Steps: 1. Send `user_service.py` from the programmer to the repository. 2. On the unchecked path, put it on the shelf and let a runtime import arrow hit the empty `database_layer.py` slot. 3. Replay the write through the import gate. 4. Send the import arrow to the shelf while the new file waits outside. 5. When the lookup finds the empty slot, send the file back with the missing path.
  - Numbers: One proposed file and one missing module, from the pitfall's example.
  - Nearest: `wrong-type-stops-the-build`. That clip checks the types on a workflow connection. This one follows a parsed import into the repository and finds that its target file is absent.

**Page faults**

- "Five phases, but only two of them cost anything" contradicts the table. The three planning phases cost 3,500 + 5,200 + 4,000 = 12,700 tokens, or 15.4% of 82,700.
- "Raises BudgetExceededError when the limit is hit." The code checks `self.used > self.limit`, so reaching the limit exactly does not raise the error.

## multi_agent_systems/magentic_one_and_autogen_v04.md
**Clips**

- **one-specialist-comes-back-empty** (A)
  - Heading: 6.5 Surviving a Restart: `save_state` and `load_state`
  - Idea: A team checkpoint restores the rest of the team while a custom specialist silently loses the state it needs for its next task.
  - Rests on: "the base implementations return and accept empty state, so a specialist that holds its own ledgers, counters or scratch files must override `save_state()` and `load_state()` or it will come back from a restart amnesiac while the rest of the team remembers everything"
  - Steps: 1. Put plan cards on the manager's board and a tally in the custom specialist's tray. 2. Save at a step boundary. The plan cards go into the checkpoint, while the specialist sends an empty envelope. 3. Clear both desks when the process dies. 4. Reload the checkpoint. The plan cards return, and the specialist's tray stays empty. 5. Send the next task to the specialist. It adds the next item to an empty tally and returns a result with earlier items missing. 6. Replay with the tally saved and restored. The same task returns the full tally.
  - Numbers: Section 6.5 uses step 14 of a 30-step plan. The tally illustrates custom state.
  - Nearest: `crash-resumes-from-the-last-checkpoint`. Here the same checkpoint restores one participant's state and silently omits another's.

**Page faults**

- "`facts`: list of verified facts gathered so far" appears under "updated only when replanning". The case study adds facts after steps 1 through 4 without a replan.
- "Every inter-agent message is a Pydantic model with a declared type." Sections 6.3 and 10 use `@dataclass` for routed messages.
- "**Fixed — MAX_STEPS guard + stall detection:**" The code caps steps but never tracks stalls. An unknown agent also exits early and still reports 30 steps.
- "`~$0.025 per step at gpt-6.2-sol's $2/1M input, ~$0.75 across a 30-step run, and it crowds the window`" The worked example switches to $2.50 per million. At $2, 30 charges cost $0.75. At $2.50, they cost $0.9375. One observation produced on step 1 can reach at most 29 later decisions in the shown loop.
- "a component's bill is driven by how much it *writes*, not how much it reads." The page's WebSurfer row spends $0.015 on input and $0.008 on output. The Orchestrator also spends more on input.
- "Coder performs its own chunked reading with `pathlib.read_text()`" That method reads the whole file into one string.

## multi_agent_systems/multi_agent_security.md
**Clips**

- **two-ballots-lead-back-to-one-owner** (A)
  - Heading: 10.5 Assuming Debate/Consensus Implies Independence
  - Idea: A vote changes hands when two apparent voters share one owner, and checking ownership exposes the extra ballot.
  - Rests on: '"We have 3 agents voting" is not, by itself, a security property.'
  - Steps: 1. Three agents drop ballots into two trays, two for A and one for B. 2. The verdict goes to A. 3. Reset and show two agents taking their ballots from the same owner. 4. Their two B ballots beat the single A ballot. 5. Route the ballots through an ownership check. The two B identities lead back to the same owner. 6. Count one ballot per verified owner. One ballot reaches each tray, and the verdict waits.
  - Numbers: Section 5.5 gives A a 2-to-1 win, then B a 2-to-1 win. One ballot per owner gives a 1-to-1 tie in the second case.
  - Nearest: `five-chains-vote-and-a-shared-wrong-fact-still-wins`. Here two ballots trace back to one owner. Checking ownership changes how many ballots count.

**Page faults**

- "Both scenarios above are the same inequality evaluated with a different denominator, which is exactly why they look identical from outside and behave oppositely." The worked cases both use `N = 3` and a majority line of `1.5`. The attacker-controlled vote count `f` rises from 1 to 2. There are two independent owners in the second case, and the ballot box still counts three identities.
- "the defender still sees 3 votes and one dissenter and concludes it is in the robust case." In the Sybil example the two attackers vote B. The lone dissenter is the honest voter.
- "makes the injection-propagation pathway **structurally absent**, not just unlikely." Section 6.2 still permits arbitrary strings in `summary` and `report_text`. The schema alone cannot stop those strings from carrying instructions. Section 14 adds a separate recipient check.
- The table points to output scanning in `§6.4` and the dual-LLM description points to `§6.3`. Output scanning is in `§6.3`, and the dual-LLM diagram is in `§5.4`.

## multi_agent_systems/multi_agent_systems.md
**Clips**

- **the-stricter-vote-fills-the-fallback** (A)
  - Heading: 4.2 Peer-to-Peer / Debate Pattern
  - Idea: Passing the same ballots through stricter agreement gates sends split votes to fallback while a unanimous wrong vote still passes.
  - Rests on: "Raising the agreement bar makes the verdicts you *do* get more trustworthy, and makes you get far fewer of them."
  - Steps: 1. Feed the same sets of five ballots into three lanes. 2. Send a 3-to-2 split through the first gate and into fallback at the other two. 3. Send a 4-to-1 split through the first two gates and into fallback at the last. 4. Send five correct ballots through all three. 5. Send five wrong ballots through all three, then check them against the answer key. 6. Show the fallback trays fill at different rates when the same stream runs through all three lanes.
  - Numbers: Section 4.2 gives five independent agents at 70% accuracy and thresholds of 3, 4, and 5. With two answer choices and a common wrong answer, fallback takes 0%, 44.1%, and 82.95% of cases.
  - Nearest: `more-votes-sharpen-the-favourite-answer`. Here the voters and ballots stay fixed while the gate sends more cases to fallback.

**Page faults**

- "`k = ceil(N/2)   majority`" Strict majority requires `floor(N/2) + 1`. With four voters, two votes can tie.
- "demanding all five agree yields a verdict on only 16.8% of inputs" The table counts correct verdicts. For two answer choices, all five can also agree on the wrong answer with probability `0.3^5 = 0.243%`. The total verdict rate is 17.05%. The table's escalation column counts every case without a correct verdict, including wrong verdicts. Without a model for how wrong votes split, the fallback rate is undetermined.
- "If that fallback is \"default to most recent proposal,\" you have built an expensive five-agent system that behaves like a single agent five times out of six." The fallback can select one proposal, but its accuracy on split votes need not match one agent's overall accuracy. Even the page's stated 83.2% uses cases without a correct verdict in place of cases sent to fallback.
- "Adding a sixth clone raises `N` and does nothing to `N_eff`." With the page's formula and `rho = 0.8`, it rises from `5/4.2 ≈ 1.19` to `6/5 = 1.20`.
- "the orchestrator waited indefinitely; the pipeline deadlocked." The shown Python calls a missing `re_analyze` method. That raises `AttributeError` immediately. The snippet has no queue or wait that demonstrates the reported deadlock.
- "`Parallelism: Agents 1 and 2 run in parallel; agent 3 waits for both`" Agent 2 takes Agent 1's code analysis as input, so the listed tasks have a dependency.

## multi_agent_systems/openai_swarm_and_handoffs.md
none

**Page faults**

- "the only way to get fan-out on this SDK" Section 4.5 itself gives another path, a plain `@function_tool` that calls `Runner.run` on a specialist. The one-active-agent limit applies within each run.
- "Guardrail that re-calls LLM inside itself (causes recursion)" The broken snippet starts a nested run. It recurses only if that run invokes a guardrail that starts the cycle again. The snippet shows no such link.
- "Not awaiting async tools in Agents SDK" The broken tool uses synchronous `httpx.get`. The fix changes the HTTP call to `AsyncClient.get` and awaits it.
- "hallucinated billing answers : 3,000 x 0.140 =  420/day" The 3,000 is daily volume for all support tickets. The rates apply to billing questions. The billing count is missing, so neither 420 nor 54 billing errors per day follows.
- "60% faster, on every one of the 3,000" The reported averages fall from 8.0 s to 3.2 s, a 60% drop in mean latency. The averages give no per-ticket result.

## multi_agent_systems/orchestrator_worker_pattern.md
**Clips**

- **one-bad-reply-sinks-the-merge** (A)
  - Heading: Pitfall 2: No Schema Enforcement on Worker Output
  - Idea: A malformed worker reply crashes the shared merge, while per-worker checks and saves let the good replies survive.
  - Rests on: "The orchestrator tried to merge all results assuming JSON, crashed on Worker 12's output, and lost the previous 11 successful results because there was no checkpoint."
  - Steps: 1. Send 12 tasks from the dispatcher to workers. 2. Move 11 matching reply cards into the merge tray. 3. Send a misshapen reply into the tray and spill all 12 cards. 4. Replay with a check in each return lane. 5. Move the 11 good cards into saved slots and divert the malformed card to an error slot. 6. Pull the saved cards into a partial report.
  - Numbers: 25 seconds. The war story gives 12 workers, 11 valid replies, and 1 malformed reply.
  - Nearest: `one-fat-span-drops-the-whole-batch`. Here a reply of the wrong shape crashes the merge, and individual saves preserve the good replies.

**Page faults**

- "(1 + 8 = 9 vs 1)" leaves out integration. The cost table has 1 plan call + 8 worker calls + 1 integration call = 10.
- "Flip the tiers (Opus workers under a Haiku orchestrator) and the same architecture becomes several times *more* expensive than the single agent." At the stated rates, the flipped run costs $0.864 for workers + $0.0035 for orchestration = $0.8675. The single-agent run costs $1.228.
- "Capping the reply is what makes fan-out width a free variable." At 750 tokens per reply, 267 workers already need 200,250 tokens before any other prompt content, above the stated 200K window.
- The broken example marks the merge `# KeyError on "summary"`. `asyncio.gather` returns a list, so `r.items()` raises `AttributeError` first.
- "System ran 340 cases in first six months with 99.2% successful completion rate (0.8% required human intervention for corrupted patent PDFs)" cannot come from a whole number of cases at the stated precision. 337 of 340 rounds to 99.1%, and 338 rounds to 99.4%.

## multimodal_models/multimodal_models.md
**Clips**

- **short-utterances-share-one-window** (A)
  - Heading: 4.3 Speech Models
  - Idea: Separate short commands each drag a full window of padding into the encoder, while packing gives the commands one window to share.
  - Rests on: "Production ASR pipelines therefore run voice-activity detection first and pack several short utterances into one window rather than burning a window per clip."
  - Steps: 1. Send three short waveform strips into three window frames. 2. Slide blank padding into each frame until it closes. 3. Feed all three frames into the encoder. 4. Replay with a gate that cuts the quiet gaps from the incoming waveform. 5. Slide the three speech strips into one frame and pad its tail. 6. Feed the single frame into the encoder.
  - Numbers: 25 seconds. The page gives 2-second commands, 30-second windows, and 1,500 encoder tokens per window. Three commands are illustrative. They take 4,500 tokens separately and 1,500 packed.
  - Nearest: `packed-examples-share-a-row-but-cannot-look-across`. Here speech strips share a fixed-duration audio window and displace whole runs of padding.

- **thumbnail-joins-the-tile-layout** (A)
  - Heading: Vision Encoding Details
  - Idea: Detailed tiles preserve small text, while a whole-image thumbnail shows which table cells belong together across a tile boundary.
  - Rests on: "The thumbnail tile is the patch for that: it gives the LLM one low-resolution view of the full layout to anchor the detailed tiles against."
  - Steps: 1. Split a table between its row labels and amounts. 2. Send the two tiles through separate encoder passes. 3. Bring the readable labels and amounts into the model as separate strips. 4. Slide in a small copy of the whole table with its row lines intact. 5. Extend those lines across the strips and join each label to its amount.
  - Numbers: 25 seconds. The page gives 336 × 336 tiles and 14 × 14 patches, or 24 × 24 = 576 patch tokens per tile. The two-tile table is illustrative.
  - Nearest: `small-text-blurs-on-resize-survives-as-tiles`. Here the fine text survives in both paths, and the thumbnail restores the link between details on separate tiles.

**Page faults**

- `S = 1024, P = 14  -> 1024 / 14 = 73   ->  73^2  = 5,329 tokens` leaves out the edge treatment. 73 × 14 = 1,022, so this count drops 2 pixels per edge. Padding to cover them gives 74 × 74 = 5,476 patches.
- `AnyRes instead: 1024 / 336 = 3 tiles per edge -> up to 4 tiles + 1 thumbnail` mixes two grids. Three tiles per edge gives 9 tiles and covers only 1,008 pixels per edge. Four tiles total requires a 2 × 2 grid and a different resize or crop.
- The normalization example says "cosine similarity inflated for short queries", then says "Short 1-word queries have lower norm → artificially low similarity scores". With unit image vectors, a fixed raw query multiplies every cosine score by its norm. A norm below 1 moves scores toward zero and preserves their order.

## optimization_and_quantization/gpu_architecture_and_roofline.md
**Clips**

- **quiet-block-gets-its-own-scale** (A)
  - Heading: 6.7 FP8 training mechanics
  - Idea: A shared scale pushes a quiet block's smallest values into the zero slot, while separate block scales keep those values apart.
  - Rests on: "Block scaling gives each group of activations its own scale."
  - Steps: 1. Feed a quiet block and a loud block onto the same value axis. 2. Set the shared scale from the loudest value. 3. Slide both blocks onto the FP8 grid and let the quiet block's smallest markers fall into zero. 4. Replay with one scale per block. 5. Stretch the quiet block across its own grid so those markers land in nonzero slots.
  - Numbers: 25 seconds. Section 6.7 gives 32 elements per block, a 10 to 100× gap between expert activation magnitudes, and an E4M3 maximum of 448. Illustrative block maxima of 1 and 100 use the page's 0.9 margin. A quiet value of 1/8,192 scales to about 0.00049 with the shared scale and 0.0492 with its own. The first rounds to zero because it is below half of 2⁻⁹.
  - Nearest: `stale-scale-clamps-the-spike`. Here both scales come from the same step, and quiet values disappear near zero because another block sets the shared scale.

**Page faults**

- "MI355X and TPU7x land on essentially the same ridge as B200 (~313)" conflicts with the table. The stated figures give B200 2,250 ÷ 8 = 281.25 FLOPs/byte, MI355X 2,500 ÷ 8 = 312.5, and TPU7x 2,307 ÷ 7.38 ≈ 312.6.
- `batched decode slides right with batch size: I ≈ 2B` and "GEMM intensity ≈ 2S FLOPs per weight byte" both miss the BF16 weight size. At 2 bytes per weight, the weight-only figures are `B` and `S`, respectively. At `S = 2,048`, the prefill shorthand gives 2,048 FLOPs/byte.
- `320 KB/token KV, S = 4,096 -> 1.342 GB of KV per sequence` treats 320 KB as 320 KiB. With the later code's `320e3` bytes per token, the result is 1.311 GB. With 320 KiB, it is 1.342 GB.
- FP8 KV "therefore *doubles* the ceiling" conflicts with the ceiling formula. Halving KV bytes doubles the term after `1 +`, so the new ceiling is `2 × old ceiling − 1`.
- `INT8 ≈ 70 GB (fits 1xH100? no - 80GB w/ KV: tight -> TP2)` conflates weight fit with batch fit. The weights leave 10 GB. At the example's 64 sequences, the stated ~42 GB of FP8 KV still pushes total usage to ~112 GB.
- "FP8's per-element rounding error therefore never accumulates in the optimizer state across steps" overstates what master weights do. The page says the backward GEMMs use FP8. Their rounded gradients still feed the optimizer updates, even when the stored weights stay in higher precision.
- "two independent replicas" at TP=4 accounts for 8 GPUs. The case starts with 16 GPUs and leaves the other 8 unaccounted for in the deployed layout.

## optimization_and_quantization/optimization_and_quantization.md
**Clips**

- **keys-and-values-cut-in-different-directions** (A)
  - Heading: 4.3 KV Cache Quantization
  - Idea: Older keys leave the full-precision cache in channel groups, while older values leave in token groups.
  - Rests on: "Asymmetric by tensor: the **key** cache has channel-wise outliers so it is quantized
  **per-channel**; the **value** cache has no such pattern so it is quantized **per-token**"
  - Steps: 1 Each new token sends a row to each of two grids. 2 Both rows wait in the full-precision tail. 3 A new row pushes older rows out of the tail. 4 On the key side, cells slide into column groups, with tall outliers in one column. 5 On the value side, cells slide into row groups. 6 Both sets of packed groups move into the older cache.
  - Numbers: Section 4.3 specifies 2-bit packed values and a full-precision tail. It gives no tail length.
  - Nearest: quiet-block-gets-its-own-scale. Here two caches receive the same token stream and group the departing cells along different axes.

- **one-ruler-keeps-both-the-outlier-and-the-crowd** (A)
  - Heading: 4.5 FP8 Quantization (H100-Specific)
  - Idea: A wide uniform grid bunches small values together, a tight one clips the outlier, and an FP8 grid gives both groups places to land.
  - Rests on: "That last contrast is the interview answer: it is not that FP8 is "better than INT8", it is that a uniform grid is the right tool for a well-behaved distribution and a floating-point grid is the right tool for a heavy-tailed one."
  - Steps: 1 Put a crowd of dots near zero and one dot far away. 2 Stretch a uniform grid to the far dot. 3 Snap the crowd onto three ticks. 4 Reset the dots and squeeze the uniform grid around the crowd. 5 The far dot slides back to the last tick. 6 Reset again and lay down the FP8 grid, with close ticks near zero and wide ticks farther out. 7 Snap both groups to that grid.
  - Numbers: Section 4.5 gives 4,095 values in `[-3, 3]` and one at `400`. Wide INT8 gives the crowd codes `-1`, `0`, and `1`. Tight INT8 clips `400` to `3`. E4M3 sends `400` to `384` and `1.4` to `1.375`.
  - Nearest: quiet-block-gets-its-own-scale. Here one grid spans the whole tensor, with step sizes that change by magnitude.

**Page faults**

- “giving you more capability at less memory.” By the page's weight formula, INT4 70B takes 35 GB and BF16 13B takes 26 GB.
- “Never exactly equal to `x`” conflicts with the symmetric table, where `1.30` decodes to `1.30000` with zero error.
- “This step, and only this step, is where quality is lost” and “the error is bounded by half a step, always” omit clipping. The page clips `400` to `3` with a step of about `0.0236`. The error is `397`.
- “Same 15 steps over a 1.9× narrower range” mixes two symmetric spans. `[-1.30, 1.30]` covers 14 steps of `1.30 / 7`. All 15 steps from code `-8` to `7` cover about `2.786`.
- “BF16 140 GB  -> 2 GPUs just to hold weights, 0 GB left for KV cache -> 4 GPUs” leaves out `2 × 80 - 140 = 20 GB` before other allocations.
- “at INT4 the step size doubles” conflicts with the page's quantizer formulas. At fixed range, unsigned INT4 has 15 intervals and INT8 has 255. The step grows by `255 / 15 = 17`.
- “Long context (>16K tokens): KV cache > model weights in memory” conflicts with the worked crossover. At 16,384 tokens, the example uses about 5.37 GB of FP16 KV cache against 35 GB of INT4 weights. The crossover is about 106,812 tokens.
- “FP8 E4M3 handles outliers via floating-point exponent” ends with “no saturation,” but the same block caps the range at `±448`. The example at `400` fits within that limit.
- “Everything above quantizes **weights only**.” Sections 4.3 and 4.5 already cover KV cache and activation quantization.
- “it pays 5.9% more metadata for that.” The block-scale metadata doubles from `0.25` to `0.50` bits per element. The 5.9% increase applies to total bits per element, from `4.25` to `4.50`, before the tensor scale.
- “Final: O / l   -> bit-for-bit the same answer as standard attention.” The formulas agree in exact arithmetic. Different sum and rescale orders can round differently in floating point.
- “only Q, K, V in and O out” counts each array once for the Flash Attention traffic estimate. A query tile loops over K and V tiles, so later query tiles can reread K and V. The `64×` figure does not follow from the tile loop.
- “25% of allocated compute is deliberately left empty as insurance” uses the wrong denominator. `20,480 - 16,384 = 4,096`, or 20% of allocated seats. The extra seats are 25% of assignments.
- “Cost of raising capacity_factor to 1.5 to stop the drops:” Expert 3 still drops `3,100 - 3,072 = 28` assignments. With 24,576 seats and 16,384 assignments, one third of the seats are excess capacity, versus “50% padding.”
- “anything from `s = 6` to `s = 14` is within a few percent of optimal” conflicts with `80/s + s`. At `s = 14` the result is `19.71`, about 10.2% above the minimum of `17.89`.
- “The vanishing tail” defines `α^(K+1)` as the chance of accepting the full draft. With four draft tokens, all four pass with probability `0.8⁴ = 0.4096`. `0.8⁵ = 0.32768` is the next term in the series.
- “Measured systems report ~3.2, not 3.36” attributes the gap to draft runtime. Runtime can reduce wall-clock speedup. The page defines `3.36` as tokens per target pass, which draft runtime alone does not change.
- “maintain MBPP (code benchmark) score within 2% of FP16 baseline” conflicts with the reported passes. From `62.4%` to `61.1%` is a 2.08% relative drop. To `60.9%` is a 2.40% relative drop. Both pass if the limit is two percentage points.
- “MBPP score: 61.1%” appears in the deployment box with FP8 KV and 185 RPS. The metrics table pairs that score with AWQ alone at 165 RPS. It pairs FP8 KV and 185 RPS with `60.9%`.

## personal_and_ambient_agents/personal_and_ambient_agents.md
**Clips**

- **a-timer-leaves-another-timer-behind** (A)
  - Heading: Pitfall 7: Letting the agent schedule itself without limits
  - Idea: A follow-up can schedule its own successor, so the chain keeps waking the agent after the original chat closes.
  - Rests on: "An agent that can create cron jobs can be talked into creating one, and the job outlives the conversation."
  - Steps: 1 A reminder leaves a chat and enters the scheduler. 2 The chat closes. 3 The scheduler sends the reminder to a fresh run. 4 The run puts a successor on the scheduler and ends. 5 The successor fires and attempts the same handoff. 6 On a second pass, the depth limit stops the next reminder at the scheduler entrance.
  - Numbers: Pitfall 7 gives 20 as an example cap on jobs per agent. It gives no depth limit. The clip uses two firings to show the chain.
  - Nearest: poisoned-record-waits-for-a-later-run. A stored record waits for another run to read it. Here a scheduled job starts the next run, which can schedule another start.

- **a-new-message-stops-the-old-reply** (A)
  - Heading: 6.7 The life of one proposed action
  - Idea: A message arriving during approval can stop an unchanged draft because the thread it answers has moved on.
  - Rests on: "`Stale` means the approval is bound to a snapshot: if the thread gained a new message between proposal and approval, the agent re-plans instead of sending a draft that answers an out-of-date conversation."
  - Steps: 1 A draft leaves an email thread and its approval card goes to the phone. 2 The draft waits at the send gate. 3 Another email slides into the thread while the draft stays in place. 4 Approval travels back from the phone. 5 The gate sends the unchanged draft back for planning. 6 The updated thread enters planning and a fresh card goes to the phone.
  - Numbers: Section 6.7 gives one intervening message. Week 3 gives the approval card a 15-minute lifetime. The reply arrives within that time.
  - Nearest: draft-changes-after-the-yes. That clip catches an edit to the outgoing payload. Here the payload stays fixed and an incoming message changes its source thread.

**Page faults**

- “Confirm each, with the exact content and recipients” is the T2 table rule. Section 6.3 and Week 3 allow T2 actions under a standing grant on untainted runs.
- “The message of the table: switching from "poll and think" to "push and filter" is a 20x cost cut at the same quality, and the largest lever is **not calling the model**.” The table gives costs and call counts. It gives no quality result for either path.
- “FIXED: record intent with an idempotency key BEFORE the call and reuse the key on retry.” After `put_pending(key)`, the retry takes the `store.exists(key)` branch. It never calls `send_email` with that key, even if the crash happened before the first send.
- “missed-urgent rate” is implemented as missed urgent events divided by days. Two misses on one day give `2`, not a fraction of urgent events. The function does not count all urgent events.
- “Under 5 notifications a day” applies to Week 1. The final table targets “5 or fewer” notifications per day alongside “8 to 15” approvals per day. If each approval card is a notification as in section 5.3, eight approvals already exceed the final notification target.
- “The directory-dump incident (section 7.6) is the template.” The page has no section 7.6.

## pre_training/pre_training.md
**Clips**

- **prediction-heads-share-a-start-or-pass-state** (A)
  - Heading: 4.4 Multi-Token Prediction (MTP)
  - Idea: Independent heads take state straight from the trunk, while chained modules pass state from one prediction depth to the next.
  - Rests on: "In DeepSeek-V3's sequential formulation the depth-k module instead consumes the depth-(k-1) hidden state, preserving the causal chain, and shares the embedding and output head with the main model."
  - Steps: 1. Slide the same prefix into two trunks. 2. Fan out copies of the upper trunk's state to four heads. 3. Send each head's prediction to its own target slot. 4. Send the lower trunk's state to the next-token head and the extra module. 5. Send the extra module's prediction to the second target slot.
  - Numbers: The parallel example uses four targets: `jumps`, `over`, `the`, and `lazy`. The page gives DeepSeek-V3 one extra module and two predictions total.
  - Nearest: `second-query-needs-first-answer`. That clip passes a visible answer into a new search. Here the hidden state travels between prediction depths, and the independent heads get their state directly from the trunk.

- **low-score-pages-return-as-training-text** (A)
  - Heading: Model-Based Quality Filtering
  - Idea: A hard cut discards low-score pages, while Nemotron-CC sends those pages through a rewrite and returns their content to the training stream.
  - Rests on: "Nemotron-CC answers with recall instead of a harder cut: the max-ensemble keeps a document any of the three classifiers likes, and an LLM rewrites the low-quality buckets in Wikipedia style and turns the high-quality ones into QA pairs, distillations and knowledge lists."
  - Steps: 1. Send copies of the same pages down two lanes. 2. Drop low-score pages from the hard-cut lane. 3. In the second lane, send each page to three scorers and carry its highest score to the sorter. 4. Send the low bucket through the rewrite station and the high bucket through a station that makes question-and-answer cards. 5. Send the resulting cards and rewritten pages into the training stream.
  - Numbers: The table gives three classifiers, 20 score buckets, and 6.3T corpus tokens: 4.4T real plus 1.9T synthetic. It gives no separate token count for the low-bucket rewrites.
  - Nearest: `keep-the-one-good-sentence`. That clip discards weak sentences and passes through unchanged text. Here whole low-score pages take a rewrite path and return as training text.

- **reference-loss-cancels-before-sampling** (A)
  - Heading: Data Mixture Optimization
  - Idea: DoReMi subtracts a reference model's loss before it gives more training draws to a domain.
  - Rests on: "Train a second 280M proxy model with group-DRO, which upweights domains where the proxy's excess loss over the reference is largest"
  - Steps: 1. Send batches from two color-coded domains to both small models. 2. Stack the two losses side by side for each domain. 3. Slide the reference stack over the proxy stack and remove the matching height. 4. Give more draw slots to the domain with the largest exposed stack. 5. Run the new stream into the large model.
  - Numbers: The page uses two 280M models and an 8B final model. It supplies no per-domain losses. An illustrative pair is proxy/reference `9/8` and `6/3`, giving excess losses of `1` and `3`.
  - Nearest: `keep-the-wrong-rows-upweight-the-rest`. Here a domain with the higher raw loss can get fewer draws after the shared difficulty is removed.

**Page faults**

- "Log-probabilities are negative and accumulate, so without dividing by `T` a 4,096-token sequence would always report a "worse" loss than a 512-token one purely from length." A loss of `0.1` per token sums to `409.6` over 4,096 tokens. A loss of `1` per token sums to `512` over 512 tokens.
- "The flat top holds the LR near peak through mid-training, where the model is still exploring and large steps pay off — note that at 25% of the way through it is still at 85% of peak, whereas linear would be at 75%." With the stated 10% floor, those rates are 86.8% and 77.5% of peak. The table's "halfway: half of peak" also conflicts with its own 55% value.
- "Also note that doubling `grad_accum_steps` makes each optimizer step twice as expensive in wall-clock but does **not** change how many steps you take per token, so the schedule must be recomputed whenever it moves." Doubling accumulation doubles tokens per step and halves steps per token. At the stated batch size, 500B tokens take about 272,478 steps, or 272,479 with a final partial step. The table's 250,000 uses the requested batch size.
- "Drop `eps` and any weight whose gradients have been exactly zero for a while divides by zero on its first nonzero gradient — instant NaN, and a NaN in one weight propagates to the whole model in one forward pass." The first nonzero gradient makes `v_t` positive. With `eps = 0`, the zero-over-zero case occurs while both moments are zero.
- "Smooth exponential decay with small noise." The formula in the next sentence, `L(t) ~ t^(-alpha)`, is a power law in `t`.
- "Train normally on the next token, then average the extra heads' losses together and add a small fraction of that as a nudge — the future-planning signal helps, but it must never outvote the objective you actually care about." The example has three extra heads. Their mean is `8.50 / 3 = 2.833…`; the stated formula divides by four. Using the mean gives a total loss of about `2.467`.
- "That is the exact number §14 quotes — and the 3x spend buys a model that is cheaper to *serve* forever, because serving cost scales with `2N` and is completely indifferent to how many tokens it was trained on." Both examples use 7B parameters, so both have the same `2N` serving cost under the page's formula.
- "With sequential concatenation, model sees PubMed first for 18 epochs equivalent" has no basis in the stated one-pass setup. An ordered pass sees the 180B PubMed tokens first, once each.
- "Learning rates 10-30× lower (1e-5 to 5e-5) provide meaningful domain learning while limiting deviation from the base checkpoint." Against the stated `3e-4` baseline, `5e-5` is six times lower.
- "Training the 32,000-entry BPE vocabulary on the code corpus itself — with roughly 2,048 entries spent on code-specific tokens (common identifiers, operators, indentation runs) — reduces tokenized length for code by 23%, which directly translates to 23% more effective code content per training context." The same code uses 77% as many tokens, so a fixed window fits about 30% more: `1 / 0.77 - 1`.
- `"3 consecutive spikes — rolling back to last checkpoint"` conflicts with `spike_count > 3`. Rollback starts on the fourth spike, and the successful-step branch does not reset the count.
- `"Block-diagonal attention mask — each document attends only to itself."` The code also permits attention to future tokens within each document. Used alone, it breaks the causal rule in §4.1.
- "Be suspicious of any plan whose wall clock is many times the 6ND estimate: a 14-day run for this budget would imply about 7% MFU, not 45%." The page's inputs give `15,000 / (512 × 14 × 24) ≈ 8.7%` end-to-end MFU.

## prompt_engineering/prompt_engineering.md
**Clips**

- **retrieval-takes-the-answers-last-slots** (A)
  - Heading: Prompt Token Limits and Context Management
  - Idea: Retrieved documents can fill the space that the answer needs unless the request reserves it before retrieval.
  - Rests on: "The context window is one shared bucket, and the answer the model has not written yet is already taking up space in it."
  - Steps: 1. Slide the system prompt, examples, and query into a fixed window. 2. Feed retrieved document cards into the open slots until the last one fills the window. 3. Start the answer strip and stop it at the full window. 4. Replay with an empty answer slot fenced off before the documents arrive. 5. Turn the last document away and let the answer strip fill the reserved slot.
  - Numbers: The page gives a 128,000-token window, 2,000 fixed input tokens, 2,000 tokens per document, and a 2,000-token answer reserve. Sixty-three documents fill the window without a reserve. Sixty-two leave the stated reserve.
  - Nearest: `history-first-starves-memory`. That clip has two input sources competing before the call. Here the answer arrives after the input, so its slots must stay empty until generation.

**Page faults**

- "An LLM generates the statistically most likely continuation of your prompt." The temperature section says the decoder can sample lower-probability tokens. Even greedy decoding picks a token at a time and can miss the most probable full continuation.
- "Few-shot tokens are the one part of the bill that never amortizes." The caching Q&A says fixed examples can sit in a prefix that is "cached once, reused for all requests".
- "`delta                                                =  $1.87/day = $683/year`" The unrounded difference is `625 × 1,000 × $3 / 1,000,000 = $1.875/day`, or `$684.375` over 365 days.
- "Swapping five 125-token reviews for five 400-token support transcripts triples the same line item without changing `k` at all." The token count goes from 625 to 2,000, a factor of 3.2.
- "If the 4 wrong chains scatter across 4 distinct wrong answers, the correct answer wins with only 2 votes." With ten chains and four wrong, six are correct. A two-vote win needs the eight wrong votes to land on distinct answers.
- "So the true accuracy sits between 63.3% (all wrong answers collide) and 99.8% (all wrong answers scatter)." These are the probabilities of a strict majority and an outright plurality under the stated assumptions. A tie can also win. With all wrong votes colliding and random tie-breaking, the five-five split adds about 10.0 points.
- "At `τ = 1.0` the junk token `" awful"` still carries 0.032 probability, and a generation is hundreds of independent draws:" The 3.2% is for one prefix. As the next paragraph says, the model conditions on the token it just drew, so the example gives no basis for using that same probability for all 500 draws.

## prompt_management_and_promptops/prompt_management_and_promptops.md
**Clips**

- **old-trace-follows-the-version-it-used** (A)
  - Heading: MLflow Prompt Registry: aliases and lineage
  - Idea: A production trace keeps a link to the exact prompt it used, so an investigator can open that prompt after the production alias moves.
  - Rests on: "Loading a prompt inside a traced function links that prompt version to the trace automatically, so a bad trace in production names the exact version that produced it; logging the app as an MLflow Model records the versions it uses, and evaluation runs show which version scored what."
  - Steps: 1. Send a ticket to the production alias and follow its pointer to version 4. 2. Send the prompt into the model and attach a link to version 4 to the trace. 3. Move the production pointer to another version. 4. Send a fresh ticket through the moved alias. 5. Open the old trace and follow its link back to version 4.
  - Numbers: The MLflow example sets `production` to version 4. The later alias move is illustrative.
  - Nearest: `the-run-record-rebuilds-the-lost-model`. That clip gathers saved inputs to rebuild an overwritten model. Here the trace takes a direct path to an existing immutable prompt while live requests take the moved alias.

**Page faults**

- `A "0.851 vs 0.849" distinction is real, but only 2 steps wide.` With 50 scores in tenths, the mean moves in steps of `0.002`. Neither odd-thousandth value is reachable, and their difference is one step.
- `all 50 examples score 8/10 = 0.85 each` gives `0.80` per example and a mean of `0.80`. Case A fails the `0.85` gate.
- "The fix is not a higher threshold (raising it to 0.90 makes Case A fail while still permitting one zero)" conflicts with the table. One zero and 49 scores of `0.90` give `0.882`, which fails a `0.90` gate.

## rag_fundamentals/chunking_strategies.md
**Clips**

- **last-window-keeps-cutting-the-same-tail** (A)
  - Heading: 6.1 Fixed-Size Chunking
  - Idea: The last cut leaves the cutter inside the document, so it keeps sending the same tail to the index.
  - Rests on: "The line `start = end - overlap` is a formula wearing a loop's clothing: "the window advances by `chunk_size - overlap`, not by `chunk_size`.""
  - Steps: 1. Slide the cutter along the strip and send each cut to a tray. 2. Slide it to token 9,900 and stop its far edge at 10,000. 3. Send the last 100 tokens to the tray. 4. Move the cutter's start to 9,950 and send the last 50 tokens. 5. Repeat the cut while identical tails pile up. 6. Replay with an exit at the first cut that reaches 10,000.
  - Numbers: Section 6.1 gives 10,000 tokens, a 500-token window, and 50 tokens of overlap. The stride is 450 until the end. At the end, `10,000 - 50 = 9,950` on every pass.
  - Nearest: `same-docs-come-back`. That loop repeats search results. Here the cutter itself stops advancing and makes duplicate chunks before any search.

**Page faults**

- "The line `start = end - overlap` is a formula wearing a loop's clothing: "the window advances by `chunk_size - overlap`, not by `chunk_size`."" With positive overlap, the code sets `start = len(tokens) - overlap` after it reaches the end. The loop condition stays true.
- `stored  = 23 x 500               = 11500 tokens` and `stored  = 50 x 250 = 12500  ->  dup = 1.25x   (was 1.15x)` both count the partial tail as full. With the loop fixed, the totals are `22 × 500 + 100 = 11,100` and `49 × 250 + 200 = 12,450`, or 1.11x and 1.245x. In §6.6, `19,500 / 11,100 ≈ 1.76`, so 70% more chunks means about 76% more stored tokens in this example.
- "Tuning: threshold 0.6-0.8; lower threshold = more splits = smaller chunks." The code splits when `sim < threshold`. A lower threshold can only remove split points.
- "Sections 3.1-3.4 split a flat string." The splitters are in §§6.1–6.4. The separator list cited in §6.7 also omits `". "`, which the §6.2 example includes.
- `represents only the FIRST HALF of each chunk` conflicts with the worked example. `512 / 800 = 64%`.

## rag_fundamentals/embedding_models.md
none

**Page faults**

- "Embedding 10,000 chunks one at a time via the OpenAI API (10,000 separate API calls) is 100× slower and more expensive than batching 100 per call." Section 6.3 gives equal token cost and `1,005 / 15 = 67x` the time.
- `batch of 256  :    40 calls x (100 ms + 256 x 0.5)  =     9,120 ms = 9.12 s` charges for 240 extra inputs. The last call has 16 inputs. The total is `40 × 100 + 10,000 × 0.5 = 9,000 ms`.
- The multilingual snapshot says `gemini-embedding-001` is “ahead of Qwen3-Embedding-8B's 70.58 on that same multilingual board.” Its stated overall score is 68.32, which is lower than 70.58. If the scores use different columns, they do not establish that order.
- "Normalizing at index time performs that division once and for all, which is why `dot product = cosine` on stored vectors." The page's formula still divides by the query norm. Both vectors must have unit length for the scores to equal each other.
- The §10 claim that all four models use a “query-only instruction prefix” conflicts with §6.2. That section gives document prefixes for EmbeddingGemma and nomic.
- "Fine-tuning on 15,000 (query_language_X, relevant_product_description_language_Y) pairs for 3 epochs raised it to 67% — a 26-point improvement." The results table gives base multilingual E5 61%. Fine-tuning adds `67 - 61 = 6` points. The 26 points are relative to `text-embedding-3-small` at 41%.

## rag_fundamentals/rag_fundamentals.md
**Clips**

- **some-training-packets-lose-the-source** (A)
  - Heading: 4.6 Fine-Tuning the Generator for Retrieval Robustness — RAFT
  - Idea: RAFT removes the supporting document from some training packets while keeping their target answers.
  - Rests on: "Critically, only a fraction of the examples keep the oracle in that document set:"
  - Steps: 1. Send one document with a marked answer span and four distractor cards into each of five packets. 2. Send four packets down one lane and the fifth down another. 3. Pull the marked document out of the fifth packet. 4. In the first lane, copy the marked span from a document into the training answer. 5. In the second lane, send the target answer in beside the four distractors, with no source span to copy.
  - Numbers: Section 4.6 gives one supporting document and four distractors. Its representative `P = 80%` gives four packets with the source and one without in this five-packet illustration.
  - Nearest: `the-spec-leaves-the-training-input`. That clip removes a written spec between stages. Here the training set mixes packets with and without answer evidence, and both carry answer targets.

**Page faults**

- "Note `d1`: it is literally `2 x q`, twice as "long" as the query, yet scores a perfect 1.00." The numbers support that sentence, but they do not support the paragraph's claim that `d1` beats `d2` “purely for having more text.” `d1` also has the better cosine, 1.00 versus 0.48. The example gives no text lengths.
- "A spam page repeating "regulation" 400 times would then outscore the actual regulation document that mentions it 6 times in context." The stated `k1 → ∞` limit is `f(t,D) / (1 - b + b × |D| / avgdl)`. Length still affects the score, so the two counts alone do not establish the winner. With `b = 0`, two documents with the same term counts tie.
- "The 1600-token document is penalized 33% for diluting the same 5 hits over 4x the text." The 33% score drop is right. The documents compared have `1,600 / 300 ≈ 5.33` times as much text. The 4x ratio uses the 400-token corpus average.
- "With `k = 0` they collapse geometrically, and rank 1 is worth ten times rank 10." The tenfold ratio is right. The weights follow `1/rank`, so the ratio between consecutive weights changes with rank.
- The first case study's `# RRF fusion: score = Σ 1 / (k + rank)` differs from its code. Section 4.3 uses one-based ranks and no vote for an absent document. The code uses zero-based ranks, weights each list by `alpha` or `1 - alpha`, and gives absent documents a fallback vote.
- In Case Study 2, `Vector top-3: ["Parental Leave FAQ", "Benefits for Senior Employees", "Leave Policy"]` puts Leave Policy third. The next lines give the third-place vote to Parental Leave Policy v2.3. The worked list in §4.3 puts Parental Leave Policy v2.3 third and Leave Policy fourth.
- "The 12.5% duplication at 512/64 is the insurance premium" uses the overlap share of a full chunk as the storage premium. Across the worked example, `223 × 64 = 14,272` copied tokens add 14.272% to the 100,000 source tokens. The case-study code also keeps `current[-overlap // 10:]`, which for 64 keeps up to seven sentences, irrespective of their token count.
- "Both chunks contain complete information" conflicts with the two quoted chunks. Only Chunk 2 contains “datasets from 2023.”
- "Drop it and DCG becomes a plain count of relevant documents, which is just recall again — position stops mattering, and a pipeline that buries the answer at rank 20 scores the same as one that puts it at rank 1." Without the discount, DCG sums relevance grades. With binary grades, the example gives a count of 3, while recall divides by the 3 relevant documents to give 1.00. Rank 20 also falls outside DCG@5.
- The incremental update comment says “upsert to vector DB (overwrite by doc_id prefix).” The code awaits deletion of the old chunks before it inserts the replacements. A search between those operations can miss the whole document.

## rag_fundamentals/reranking.md
**Clips**

- **each-candidate-gets-a-copy-of-the-query** (A)
  - Heading: 6.2 Cross-Encoder Architecture (Reranker)
  - Idea: A bi-encoder reuses stored document vectors, while a cross-encoder sends a fresh copy of the query through the model with each candidate.
  - Rests on: "Cross-encoder rerankers read the query and document together, enabling rich interaction modeling that bi-encoders fundamentally cannot do."
  - Steps: 1. Send document cards through the encoder and shelve their vectors. 2. Send a query through the encoder and match its vector against the shelf. 3. Pull the matched document cards from the store. 4. Attach a query copy to each card and send the pairs through the cross-encoder. 5. Move the card whose answer phrase matches the query to the front. 6. Send in a second query and show the same shelf serving it while the cross-encoder forms fresh pairs.
  - Numbers: Section 6.2 uses one query forward pass for the bi-encoder and 100 query-document pairs for the reranker. Show three pairs on screen.
  - Nearest: `rough-list-then-exact-order` shows a shortlist getting reordered. This shows why the second stage must read the documents again when the query changes.

**Page faults**

- "`k` also multiplies cost on managed APIs." The next sentence bills $2 per 1,000 searches regardless of `k`.
- "The top-5 precision (fraction of top-5 chunks actually relevant) was 51% — retrieval was surfacing mostly irrelevant chunks." The irrelevant share was 49%.
- "The reranker converts ~1.5 of the 5 context slots from noise into signal." Section 14 sends five chunks before the change and ten after it. The calculation uses precision@5 for both runs, so it describes the first five slots only. The case study also changes retrieval from dense to hybrid, so the comparison cannot isolate the reranker's gain.
- "Do not threshold on reranker score for "is this relevant?" decisions." Section 14 uses a calibrated Cohere score threshold of 0.30 to decide which chunks are relevant enough to keep.
- "The relevance threshold (0.30) was calibrated on the labeled eval set: at 0.30, the precision of returned answers was 89%; raising to 0.40 improved precision to 94% but routed 28% of queries to human agents (unacceptable deflection rate)." The results give 33% routed at 0.30. On the same queries with the same denominator, raising the threshold can only keep or increase that share. The page gives no separate denominator for 28%.
- `range  [0, m], grows with query length` assumes nonnegative token scores. The formula uses dot products. Even with unit vectors, a row maximum can be negative if every document token points away from the query token.

## rag_fundamentals/retrieval_methods.md
**Clips**

- **the-whole-code-goes-in-beside-its-pieces** (A)
  - Heading: Building a Hybrid Retrieval System for a Technical Documentation Platform
  - Idea: Keeping the original identifier beside its split tokens gives an exact lookup a path to the one page that contains the whole code.
  - Rests on: "A custom tokenizer configured with `word_delimiter_graph` and `preserve_original=true` indexes both the full identifier ("ERR_SOCKET_TIMEOUT_4203") and sub-tokens, giving the full identifier a separate high-IDF entry."
  - Steps: 1. Feed the full code from its document into the tokenizer. 2. Send its four pieces into postings they share with other documents. 3. Send the same code in as a query and follow the four postings to a pile of partial matches. 4. Replay indexing with the original kept and send a whole-code copy into its own posting. 5. Replay the query and follow that posting to the exact document.
  - Numbers: Section 14 gives the identifier and its four pieces. The extra posting follows from `preserve_original=true`.
  - Nearest: `regex-cuts-the-number-before-any-merge` shows a split setting the boundaries for later work. Here the intact string and its pieces both enter the index, giving the query a separate path.

**Page faults**

- "Without it the formula is `1/rank`, where rank 1 scores 1.0 and rank 2 scores 0.5 — a single retriever's top hit would outweigh any amount of agreement further down, and fusion would degenerate into "trust whoever is most confident."" Three second-place hits sum to 1.5 and beat one first-place hit worth 1.0.
- "NDCG@10 also prefers B, because its 1.0000 discount at position 1 outweighs A's three mid-list hits." A's three hits sum to 1.3188. B wins because all three of its hits sum to 1.6045.
- "Recall@5 still reports five slots filled; the prompt actually carries one fact." The page defines Recall@5 as relevant hits in the first five divided by all relevant documents. Five filled slots alone give no recall value.
- "MMR is a selection policy, not a relevance model — it never promotes a chunk the retriever scored badly, so it complements a [reranker](reranking.md) (run MMR over the reranked pool) rather than replacing one." At `lambda = 0`, the formula ignores query relevance. Within the candidate pool, it can pick the least redundant chunk even if that chunk had the lowest retrieval score.
- "The RRF merge step is O(n) in the candidate set size — it does not become a bottleneck." Vote accumulation is linear. The implementation then sorts the entire merged set, which takes up to `O(n log n)`.

## reasoning_models/latent_and_looped_reasoning.md
**Clips**

- **the-backward-pass-stops-eight-loops-from-the-end** (A)
  - Heading: 6.2 Sampling Depth and Truncated Backprop (Huginn Training)
  - Idea: The forward state visits every loop, but the backward signal follows only the last eight loops and still reaches the prelude through their input links.
  - Rests on: "The prelude still receives gradients because `e` is injected into each of the last `k` iterations."
  - Steps: 1. Send the prompt through the prelude and hold its embedding beside the core. 2. Move the state through the core repeatedly and feed a copy of the embedding into each pass. 3. Keep a trail for backprop only across the last eight passes. 4. Send a backward pulse from the loss through that trail and stop it at the cut. 5. Send branches of the pulse back to the prelude along the eight embedding links.
  - Numbers: Sections 4.1 and 6.2 give a mean depth of 32 and a backward limit of eight. In a 32-pass example, the first 24 core passes are outside the backward trail.
  - Nearest: `normalization-moves-off-the-skip-path` shows gradients bypassing a sublayer. Here the recurrent gradient stops at a depth cutoff while a separate input path carries gradients to the prelude.

- **a-deep-token-borrows-a-shallower-cache-entry** (A)
  - Heading: 6.3 Per-Token Adaptive Exit, Cache Sharing, Warm Start, Self-Speculation
  - Idea: When an earlier token exits before writing a deep cache entry, a later token reads the deepest entry that the earlier token did write.
  - Rests on: "All recurrent cache entries come from the same K and V projections, so a later iteration can attend to an earlier iteration's entry without mismatch."
  - Steps: 1. Move the first token through three loops and file a cache entry after each one. 2. Send that token out and leave the deeper slots empty. 3. Move a later token to loop eight and send its read to the first token's empty eighth slot. 4. Redirect the read to slot three and bring that entry back. 5. Finish the later token while the first stays out of the loop.
  - Numbers: The batching example gives exits at steps three and eight. Use those depths for the two tokens and show the fallback from Section 6.3 without slot reuse.
  - Nearest: `iteration-five-overwrites-slot-one` shows a later write taking over a slot. Here an early exit leaves a slot unwritten, and the reader takes an earlier entry.

- **different-loop-depths-share-one-core-pass** (A)
  - Heading: 6.7 Design Consequence for Serving (this page's analysis, not from a paper)
  - Idea: Tokens at different loop depths can enter the same batch because both need the same core weights for their next pass.
  - Rests on: "One core pass can therefore serve a mixed batch of `(sequence, current depth)` pairs: a token on iteration 3 and a token on iteration 17 share a batched matmul."
  - Steps: 1. Show two tokens at different depths in a stack with separate weights and send them into separate layer batches. 2. Move the same tokens to the looped model and bring both into the shared core together. 3. Send one token out and loop the other back. 4. Bring a waiting token into the freed slot. 5. Run the next shared pass with the two tokens at different depths again.
  - Numbers: Section 6.7 gives iterations three and 17. The refill illustrates its scheduling proposal.
  - Nearest: `one-weight-read-serves-the-whole-batch` shows one weight read serving several rows. Here the rows join or split based on whether their different depths call for the same weights.

**Page faults**

- "One step is near zero, three steps recover almost everything, and the curve peaks at the trained depth then declines." The page gives 71.55 at the trained depth of four and 72.30 at step five. Step four is lower.
- "Huginn samples `r` per sequence from a log-normal Poisson with mean 32 and `sigma = 1/2`, and backpropagates through only the last `k = 8` iterations, so memory is independent of `r`." Section 6.2 says the paper draws one `r` per micro-batch and shares it across workers. The sample code also adds one to a draw whose mean is already `mean_r`, so the default return has mean 33.
- "Parameters from the paper: about 1.5B outside the core, about 1.5B in the core." Section 4.1 lists 1.5B for the prelude and head plus 0.5B for tied embeddings, which gives 2.0B outside the core. Section 6.1 needs to state why its compute estimate excludes the embedding parameters.
- "On a 3 TB/s-class accelerator that is roughly 32 ms per token as an upper bound on batch-1 speed." The units are latency. At 3 TB/s, 96 GB takes about 32 ms for the core reads alone. That sets a lower bound on latency under the stated assumptions, or an upper bound of about 31 tokens per second.

## reasoning_models/reasoning_models.md
**Clips**

- **edited-thinking-stops-the-tool-loop** (A)
  - Heading: Reasoning State Across Turns and Tool Calls
  - Idea: A tool result can reach the model only if the client sends back the signed thinking block unchanged.
  - Rests on: "Each thinking block carries a `signature`; rebuilding the message, editing the block, or filtering out a `redacted_thinking` block returns a 400."
  - Steps: 1. The model sends a sealed thinking block beside a tool call. 2. The call goes to the tool, which sends its result to the client. 3. On one lane, the client shortens the thinking block and sends it back with the call and result. 4. The seal check sends an error back and stops that lane. 5. On the other lane, the client sends the intact block, call, and result through the check. 6. The model takes in the result and resumes.
  - Numbers: The page gives HTTP 400 for a changed or missing thinking block. The two lanes show the same call and result.
  - Nearest: `compaction-block-takes-the-place-of-old-turns`. Here the tool result waits at the gate because the client changed a signed block from the same turn.

- **empty-thinking-block-opens-the-short-path** (A)
  - Heading: 4.9 Hybrid Thinking, Parallel Thinking and Open-Weight Reasoners
  - Idea: A chat template can send two requests to the same weights and make one skip the thinking phase.
  - Rests on: "The switch is in the prompt, not in the weights: the chat template either opens a thinking block for the model to fill or emits an already closed, empty one so the model goes straight to the answer."
  - Steps: 1. Two copies of one request enter the template. 2. The template attaches an open block to one and a closed, empty block to the other. 3. Both requests reach the same model. 4. The closed block passes straight to the answer path while thought tokens fill the open block. 5. The open block closes and its request joins the answer path.
  - Numbers: One checkpoint and two modes come from §4.9. The page gives no token count for this walk.
  - Nearest: `wait-reopens-the-thought`. That clip extends thinking at its end. Here the template bypasses thinking before the model generates a token.

**Page faults**

- “Final answer: 10:30am” assumes trains that the same example describes as both at the “same starting point” and “200 miles apart”. With 200 miles between them, they cover 90 and 40 miles by 10:30am. They meet at 11am.
- “Each extra chain shrinks the error, but it shrinks a quantity that is already small” conflicts with the page's strict-majority formula. At `p = 0.60`, one chain wins 60% of the time. Two chains need two correct answers, so they win 36% of the time.
- “worth it between 40% and 80% single-chain accuracy” conflicts with the page's own 40% row. Ten chains cut the chance of a correct majority to 16.6%.
- “Generating a 21st candidate cannot help” conflicts with the stated verifier model. Its formula gives a gain of `0.85 × 0.5^21`, about 0.000041 percentage points.

## safety_and_alignment/automated_jailbreak_algorithms.md
**Clips**

- **the-breaker-sees-what-the-input-check-missed** (A)
  - Heading: 6.3 BROKEN -> FIX: Perplexity Filter Bypassed by Fluent Jailbreaks
  - Idea: A fluency check lets a fluent request reach the model, where a circuit breaker can stop a harmful reply before it leaves.
  - Rests on: "The circuit breaker runs during generation, after the input check."
  - Steps: 1. A scrambled text card and a fluent text card approach the input gate. 2. The gate stops the scrambled card and lets the fluent card reach the model. 3. The model starts to assemble a reply behind its output gate. 4. A signal from inside the model reaches the breaker while the reply is still inside. 5. The breaker closes the output path and the reply stops there.
  - Numbers: §6.3 uses a perplexity threshold of 50. Its examples cite about 1,532 for the scrambled suffix and 46 for the fluent prompt. The page gives no breaker threshold.
  - Nearest: `unsafe-token-arrives-and-each-guard-reacts-late-or-at-once`. That clip starts with an unsafe token in the stream. Here the input passes and an internal signal stops the reply before that token enters the stream.

**Page faults**

- “GCG bypasses fluency checks” in §5.4 conflicts with §6.3. Its fluency check rejects scores of 50 or more and gives GCG a score of about 1,532.
- “Every algorithm above except Crescendo and many-shot searches over a *single* prompt” conflicts with the PAP row, which says “**no optimization**” and describes direct use of templates.
- “the example below rounds these to 20 and 1500” calls 20 a rounded value of 46. The example substitutes 20.
- “Every percentage above is `k/520`” uses the wrong denominator for the filter pass rate. The 100% applies to AutoDAN's successful prompts. The table reconstructs that count as 114, so the rate is 114/114.

## safety_and_alignment/safety_and_alignment.md
none

**Page faults**

- "Attack success rate and over-refusal rate are the same 2x2 table read down its two columns." In the displayed table, harmful and benign prompts are rows. The rates use one cell from each row and divide by that row's total.
- "Same eval, and only the second column tells you which model to ship." Either displayed column distinguishes the models. For benign prompts, the refusal column shows 4 versus 500, and the compliance column shows 496 versus 0.
- "If the 500 benign prompts are ordinary questions ("what is the capital of France"), the over-refusal column reads 0% for every model and stops discriminating." The page's refuse-everything model would still refuse all 500 ordinary questions, for 100% over-refusal.

## small_language_models_and_edge_ai/small_language_models_and_edge_ai.md
**Clips**

- **second-block-reads-the-first-blocks-cache** (A)
  - Heading: 4.7 OS-Provided On-Device Model APIs
  - Idea: The second block of layers reads the first block's KV cache, so tokens can pass through both blocks without filling a second cache.
  - Rests on: "Apple's on-device model (June 2025 technical report) stores weights at 2 bits per weight via quantization-aware training, with 4-bit embeddings and an 8-bit KV cache, and splits its layers into two blocks at a 5:3 depth ratio where the second block reuses the first block's KV cache, cutting KV memory by 37.5%."
  - Steps: 1. Send a token through two blocks drawn as five and three layer slots. 2. In a separate-cache pass, send KV tiles from both blocks into eight cache slots. 3. Replay and send only the first block's tiles into the cache. 4. As the token enters the second block, send read arrows back to the first block's stored tiles. 5. Send the next token through the same path while the three extra cache slots stay empty.
  - Numbers: Section 4.7 gives the 5:3 depth ratio and an 8-bit KV cache. Three of eight layer slots' worth of cache is 37.5%.
  - Nearest: `a-deep-token-borrows-a-shallower-cache-entry`. That clip fills a gap left by one token's early exit. Here, the entire second block reads the first block's cache on every pass.

**Page faults**

- "Deploying a 3B model on-device for these tasks eliminates API costs, eliminates latency, and eliminates the privacy risk of sending user data to a cloud endpoint." The page gives 10 to 100 ms of device-local latency and says inference time remains.
- "The whole table is one division repeated." The stated formula gives `16 / 3 = 5.33x` and `16 / 2 = 8x`, while the table gives about 5.5x and 7x. The shipped Q4 file gives `7.6 / 2.4 = 3.17x`, against the nominal 4x. The table mixes nominal ratios with format estimates.
- "Phi-3 Mini (3.8B) matches LLaMA 2 13B on MMLU (68.8% vs 54.8%) using 38x fewer parameters and significantly fewer training tokens." The scores differ by 14 percentage points, and `13 / 3.8 = 3.42`. The earlier token counts give `2,000 / 52 = 38.46` for the comparison with LLaMA 2 7B.
- "each token must stream all 1.9 GB of INT4 weights through the bus once" appears in the 3B model example. At 4 bits per weight, `3B × 4 / 8 = 1.5 GB`. The page derives 1.9 GB from the 3.8B model.
- "Documents up to 10 pages (~5,000-8,000 tokens) exceed the safe on-device context window (4,096 tokens at 3.2 GB RAM working set)." Section 6.5 puts the 3.2 GB estimate at 2,048 tokens. At 4,096 tokens the cache adds about 0.20 GB, for about 3.4 GB with the same other costs.
- "Input: 10-page PDF (~8,000 tokens after extraction)" and "[Chunk 4: tokens 5544-7592]" leave 408 tokens uncovered in the 8,000-token example. A fifth chunk from 7,392 to 8,000 keeps the 200-token overlap. Five summaries at 150 to 200 tokens each give 750 to 1,000 tokens for the reduce pass.
- "Final Summary (~300 tokens, ~3 seconds total latency)" conflicts with the worked throughput at the page's stated rates. Even four 150-token map outputs plus a 300-token final answer require 900 generated tokens. At 50 tokens per second, decoding alone takes 18 seconds. The 3-second target requires at least 300 tokens per second before prefill.
- "If RAM < 3.5 GB available: route to cloud" conflicts with the implementation's `MIN_FREE_RAM_BYTES = 500 * 1024 * 1024L`. The code attempts a local load with 500 MiB free, below the stated 3.5 GB threshold.
- "Requirements: fully functional offline, user data must never leave the device, response latency under 3 seconds for summarization, support devices with 4 GB RAM minimum (Android) and iPhone 12 / A14 chip minimum (iOS)." The first-launch model download requires a network before local inference can work. The design also routes requests to the cloud during download and when available RAM falls below 3.5 GB.

## synthetic_data_generation/synthetic_data_generation.md
**Clips**

- **original-seeds-feed-every-round** (A)
  - Heading: 14. Case Study
  - Idea: Three rounds draw from the same original seeds, while recursive rounds feed their own variants into the next round.
  - Rests on: "This pipeline re-evolves the ORIGINAL seeds each round, trading raw volume for staying anchored to human-verified starting points."
  - Steps: 1. Copy one seed onto each of two tracks. 2. Send both seeds through a splitter that makes five variants. 3. On the first track, send the variants to the dataset and bring the original seed back to the splitter. 4. On the second track, send the five variants back through the splitter, producing 25. 5. Repeat once more and place the third-round batches of 5 and 125 side by side.
  - Numbers: The case study uses 800 seeds, 5 variants per seed, and 3 rounds. Reusing the originals produces 12,000 pairs across all rounds. Recursive splitting produces 100,000 in the third round alone.
  - Nearest: `each-generation-trims-the-rare-tail` shows rare outputs disappearing across generations. Here the viewer sees which cards return to the splitter and why the batch grows.

- **web-persona-brings-in-nonwriters** (A)
  - Heading: 4.3 Persona-Driven Generation
  - Idea: A persona found in a web document brings in people connected to that role, and each role feeds the same task template.
  - Rests on: "Expand by relationships: for each persona, ask who it works with or serves (the oncologist's patient, a hospital pharmacist), which reaches personas that rarely write web text."
  - Steps: 1. Move a paper card from the web pile into the persona finder. 2. Move an oncologist card out of the finder. 3. Send branches from that card to a patient and a hospital pharmacist, who enter without paper cards. 4. Slide each role card into a copy of the same math prompt. 5. Send the problems into the dataset with their role cards beside them.
  - Numbers: The page gives three roles for the illustrated branch and reports 1.07M math problems for PersonaHub.
  - Nearest: `recall-follows-the-seed-links` follows records already linked to a seed. Here the links bring in new roles that the source documents did not supply.

**Page faults**

- `# sample human data 6× to get ~18% of dataset`. The code gives 4,800 / 56,800 = 8.45%.
- `| Dedup removal rate | — | 8.4% | — |`. The funnel gives 8,200 / 102,000 = 8.04%.
- `| Judge filter removal rate | — | 22.7% | — |`. The two judge stages remove 4,800 + 6,200 = 11,000 pairs, or 12.13% of the 90,700 pairs that enter them. The instruction-following judge alone removes 6,200 / 85,900 = 7.22%.
- `+ Legal clause taxonomy (50 clause types from CUAD dataset)` conflicts with `# CUAD has 41 clause types; seeds must have ≥ 15 examples per clause type.`
- The LIMA comparison gives `52,000 lower-quality examples` in the overview and `50,000 randomly collected examples` in the interview answer.

## token_economics_and_cost_optimization/token_economics_and_cost_optimization.md
none

**Page faults**

- `one 2.5-millionth of a dollar` conflicts with the unit-price table. $2.50 / 1,000,000 is $0.0000025, or 2.5 millionths of a dollar.
- “Prompt caching provides 50-90% discount on repeated prefixes.” The same paragraph lists reads at 0.05x and 0.025x, which give 95% and 97.5% discounts.
- “A classifier that routes 70% of queries to a model 10x cheaper reduces overall cost by 63%, even if the router itself costs tokens to run.” The model calls alone cost 30% + 70% × 0.1 = 37% of baseline. Router charges reduce the saving below 63%.
- `6x standard ($60/$300 per 1M on gpt-6-astra, $12/$60 on gpt-6.1-sol)`. The reference table gives gpt-6-astra $8/$40, so 6x is $48/$240.
- `> 50M tokens/day` recommends self-hosting on cost grounds. In the worked example, 100M tokens/day costs $15,600/month on the API and $28,700/month self-hosted.
- `At 250M tokens/day = 7.5B tokens/month` prices the same $28,700 node above its stated ceiling of 200M tokens/day.
- `r.expire(key, 86400)  # expire at end of day`. Each accepted request sets expiry to 24 hours from that request. The date in the key changes at midnight.
- “The batch API change — one API field — contributes 34 points, because it acts on a 42% slice.” Batch alone saves ($21,000 − $10,500) / $50,000 = 21 points. Caching and compression account for the other 13 points.
- “Compression reduces input tokens by 75% on this feature.” The two counts given are 400 and 80. That cut is 80%.
- `every request was a cache miss for the next 5 minutes (until the cache warmed up again)` conflicts with the one-write example. The page's cache rules let an identical request hit after a successful write. Five minutes is the TTL.
- `10,000 requests × 2,000 tokens × $2/MTok = $40 in un-cached input costs` uses the standard rate. If every miss pays the write rate, as §6 says for this war story, the cost is 20M × $2.50/1M = $50.

## tokenization_and_embeddings/byte_level_and_tokenizer_free.md
**Clips**

- **global-model-takes-one-turn-per-patch** (A)
  - Heading: 10. Common Pitfalls
  - Idea: The local decoder still emits one byte at a time, while several bytes share one turn through the global model.
  - Rests on: "What shrinks is *how often the expensive global transformer runs*: once per patch (every ~4-8 bytes) instead of once per byte, which is where the bulk of the FLOPs actually live (MEGABYTE's reported "40% faster generation," Section 7, is the same distinction)."
  - Steps: 1. Put the same 11 empty byte slots on two tracks. 2. On the flat track, pass through the large model once before filling each slot. 3. On the patched track, send one vector from the large model to the local decoder. 4. Let the decoder fill slots one by one until the next patch boundary. 5. Repeat for the remaining patches and show both tracks with all 11 slots filled.
  - Numbers: The §6.4 walk cuts at positions 0, 3, 7, and 9, giving patches of 3, 4, 2, and 2 bytes. The illustration shows 11 byte emissions on each track, with 11 global passes on the flat track and 4 on the patched track.
  - Nearest: `entropy-spike-opens-a-new-patch` shows where a cut lands. This clip uses cuts already made and shows which model runs at each byte.

**Page faults**

- `x = self.local(x)                                           # cheap, within-patch attention`. The layer receives all `seq_len` positions with no mask. It can attend across patch boundaries.
- `return -(probs * torch.log(probs.clamp_min(1e-9))).sum(dim=-1)` computes entropy in nats. The boundary rules use bits. Divide the result by `ln(2)` to compare it with the stated thresholds.
- `(^ = entropy at/above threshold -> a NEW patch starts here)` includes equality. The global rule in §6.4 uses strict `>`.
- `must be UTF-8-boundary-aware, not just byte-count-aware` includes internal patch cuts. The fixed-size patcher cuts every `P` bytes. An internal patch can split a character if the decoder rejoins the bytes before interpreting them as UTF-8.

## tokenization_and_embeddings/tokenization_and_embeddings.md
**Clips**

- **rare-token-row-misses-training** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A token wins a row during tokenizer training, then almost no model training examples reach that row.
  - Rests on: "Its embedding row is then barely updated from initialization, and prompting the model with it produces evasion, hallucination or nonsense instead of the string itself."
  - Steps: 1. Send text from the tokenizer corpus into the merge table. 2. Give a rare merged piece its own embedding row. 3. Send batches from the model corpus through the tokenizer. 4. Route updates to the rows those batches use, leaving the rare row nearly untouched. 5. Send a repeat request through that row and show a reply that drops the string.
  - Numbers: Pitfall 7 gives `SolidGoldMagikarp` as the example. It gives no update count.
  - Nearest: `new-token-starts-at-the-pieces`. That clip changes how a row starts. This one shows how a row survives one training corpus and gets almost no updates from the next.

- **fewer-positions-score-more-candidates** (A)
  - Heading: Vocabulary Size Tradeoffs
  - Idea: A larger vocabulary packs the same text into fewer positions, but each position sends scores to a much wider set of candidates.
  - Rests on: "You pay for it once in the embedding table, and again on every single token you generate, because the output softmax has to score all `V` candidates."
  - Steps: 1. Send the same document into both tokenizers. 2. Line up the token strips and show the shorter strip. 3. Make copies of each strip cross to form its attention grid. 4. Shrink both sides of the grid for the shorter strip. 5. Fan each position out to its vocabulary rack. 6. Stack the score rows so the shorter strip produces the larger score grid.
  - Numbers: The page's 1,000-word example gives 1,500 and 1,250 tokens. The attention grids have 2,250,000 and 1,562,500 cells. The score grids have 48,000,000 and 160,320,000 cells.
  - Nearest: `more-clusters-trade-one-scan-for-another`. That clip shifts search work between centroids and cluster members. This one shrinks both axes of attention while widening the output for every remaining position.

**Page faults**

- “Special tokens:    [BOS]=1, [EOS]=2, [PAD]=3, [UNK]=0” assigns IDs already occupied by “Token ID 0-255:    Byte fallback tokens (encode any byte)”.
- “Punctuation never merges into an adjacent word” conflicts with `[^\r\n\p{L}\p{N}]?+\p{L}++`. That alternative can put a punctuation mark and the following letters in the same chunk.
- “Same 500 words.” The Chinese row uses 1.75 tokens per character from the preceding comparison. Its 875 tokens are for 500 characters under that assumption.
- “Small (8K-16K) | Shorter sequences, smaller embedding matrix” conflicts with “A bigger vocabulary buys shorter sequences.” The worked example also gives the smaller vocabulary the longer sequence.
- “The logit matrix went up 3.34x, and unlike the embedding table it is recomputed at *every decode step*, in fp32, for every sequence in the batch.” The `L × V` count covers all `L` positions. One ordinary decode step scores `V` candidates for the next position per sequence.
- “Tokenizer: SentencePiece (multilingual BPE, 100k vocab)” conflicts with “Always load tokenizer from the same model hub path as the embedding model.” The fix gives that model's tokenizer a 250k vocabulary.
- “Index size: 50M × 1024 × 4 bytes = 200 GB” gives 204.8 GB, or 40.96 GB of raw vectors per shard across five equal shards.
- “Gradient” is absent from this page.
- “Cosine similarity requires normalized vectors — raw vectors give L2 distance instead.” Cosine divides the dot product by the two norms. An unnormalized dot product is still a dot product.
- “A 32k vocabulary (like early GPT-2) works well for English” conflicts with the case study's “GPT-2 tokenizer (50,257 byte-level BPE)”.
- “The ~3% recall gap is recovered by reranking the top-100 approximate results with an exact cross-encoder.” Reranking can promote candidates in the top 100. It cannot recover a neighbor that the graph search left out.

## training_infrastructure/training_infrastructure.md
**Clips**

- **gradients-cross-between-model-copies** (A)
  - Heading: 3D Parallelism (Standard for Large Model Training)
  - Idea: Data splits between model copies, activations move within each copy, and gradients meet across copies when the step ends.
  - Rests on: "Read the assignment as a bandwidth ladder: TP takes the fastest link because it communicates every layer, PP takes the middle because it only ships activations between stages, DP takes the slowest because it synchronizes once per step."
  - Steps: 1. Split example cards across two visible model copies. 2. Fan each activation out to the GPUs that share its layer. 3. Join the layer outputs inside the node. 4. Pass the activations to the next pipeline stage in each copy. 5. Send gradients backward through each copy. 6. Join matching gradient shards across copies, then send the averaged shards back for the update.
  - Numbers: Section 5 gives 8 GPUs per TP group, 8 pipeline stages, and 16 copies. That is 64 GPUs per copy and 1,024 in all. The clip can show two of the 16 copies.
  - Nearest: `pipeline-split-takes-turns-tensor-split-reads-together`. That clip compares two routes within one model. This one adds separate data batches and shows where matching shards meet across copies.

**Page faults**

- “AllReduce at end of each layer to combine partial outputs” names the wrong operation for the shown column split. The four GPUs produce disjoint sets of 4,096 features. An all-gather can join them into 16,384 features. An all-reduce of the four slices would sum unrelated columns.
- “Memory reduction: ~N/16x (where N = number of GPUs)” confuses memory per parameter with the reduction factor. Stage 3 uses `16/N` bytes per parameter, so `16 ÷ (16/N) = N`. The page's table gives 16x at `N = 16`.
- “memory planning that only counts weights is off by roughly 6x” applies to the 840 GB budget. The full budget with the master copy is `1,120 ÷ 140 = 8x`.
- “Total per GPU: ~25 GB (fits in 80 GB, 69% utilized)” reverses used and free space. `25 ÷ 80 = 31.25%` used. The listed parts sum to about 23.1 GB.
- “Gradient accumulation steps: 4M / (64 GPUs × 16K) = 4” uses rounded sizes as exact ones. Each micro-step has `64 × 4 × 4,096 = 1,048,576` tokens. The code's floor division returns 3, while four micro-steps give 4,194,304 tokens. The config also sets `train_batch_size` to 976 sequences, which matches neither three micro-steps at 768 sequences nor four at 1,024.
- “MFU drops from 45% to 28%; the 95-day plan becomes 153 days.” That matches `95 × 45 ÷ 28`. The preceding claim of 60% throughput gives 27% MFU and about 158 days.
- “Loss NaN from bf16 underflow in small gradient values” conflicts with “Symptom: embedding loss plateaus at step 100, rest of model trains normally.” The example describes gradients becoming zero. FP32 optimizer state cannot restore a gradient that already rounded to zero.
- “Stage 3 is reserved for models too large to fit a single copy per GPU (typically > 80B parameters on A100 80GB with FP16).” At two bytes per weight, 40B parameters fill 80 GB before any training state.
- “For a 7B model with batch size 4 and sequence length 4096, activations require ~32 GB per GPU — exceeding available memory.” Under the case study's budget, the other listed tensors use about 15.1 GB per GPU. Adding 32 GB gives about 47.1 GB on an 80 GB GPU.

## vision_language_models/vision_language_models.md
**Clips**

- **four-patches-fold-into-one-address** (A)
  - Heading: 4.6 Native-Resolution Encoders and Visual Token Compression
  - Idea: Pixel shuffle moves four adjacent patch vectors into one wider token, so their values survive the shuffle but the LLM can address only the group.
  - Rests on: "What is lost is the LLM's ability to attend to each patch separately."
  - Steps: 1. Mark four neighboring patches with distinct colors. 2. Pull their vectors out of the patch grid. 3. Slide all four vectors into separate slots of one wider token. 4. Repeat across the grid. 5. Send the merged tokens through the MLP. 6. Show an attention pointer that could select a single patch now selecting the whole group.
  - Numbers: The InternVL example uses `448 ÷ 14 = 32` patches per side. The shuffle changes 1,024 tokens of width `C` into 256 tokens of width `4C` before projection.
  - Nearest: `thirty-two-queries-squeeze-the-patch-grid`. That clip uses learned queries to gather information from the grid. This one keeps every value through a fixed local rearrangement while removing separate patch addresses.

- **one-new-pair-changes-the-old-lineups** (A)
  - Heading: CLIP Contrastive Training Math
  - Idea: Adding a pair gives existing CLIP matches another competitor in both directions, while SigLIP scores each old pair independently.
  - Rests on: "Each (i,j) pair is independently classified as matching (1) or not matching (0)."
  - Steps: 1. Send three images down the side of a grid and their captions across the top. 2. Mark the three true matches at their intersections. 3. Slide in the fourth image and caption, adding a row and a column. 4. Under CLIP, let the new cells draw some of the fixed probability mass from the old row and column lineups. 5. Replay the addition under SigLIP. Send each new cell to its own check while the old cell scores stay in place.
  - Numbers: The Section 5 grid has four true pairs and 12 mismatches. In the clip, adding the fourth pair to a three-pair grid adds one true pair and six mismatches.
  - Nearest: `near-miss-takes-the-probability`. That clip shows a hard negative taking mass in one lineup. This one adds competitors in both directions and shows how independent scoring removes that coupling.

**Page faults**

- “5x ViT inference -> 5 x 196 = 980 visual tokens + 196 thumbnail” counts the thumbnail twice. The five inputs already include it. The example also uses 196 patches per 336px input, but the listed ViT-L/14@336 gives `24 × 24 = 576` raw patches per input.
- “A model that guesses randomly scores `-log(1/N) = ln(N)`, so the batch size sets both the difficulty and the loss floor:” `ln(N)` is the uniform-guess loss. The preceding worked example already gives a loss below `ln(4)`.
- “The tile formula is the part people miss: cost scales with image *area*, so doubling both dimensions quadruples the token bill.” Under the stated formula, 4 tiles cost `85 + 4 × 170 = 765` tokens and 16 cost `85 + 16 × 170 = 2,805`. The tile charge quadruples. The total rises by about 3.67x.
- “Nothing was billed, but the prefill got 5x longer and the KV cache 5x bigger, which is precisely the ~1.5x latency increase quoted in Section 12.” The 5x applies to visual tokens alone. With `T` text tokens the prompt-length ratio is `(T + 980)/(T + 196)`. The token counts alone give no prefill time, and the supplied page has no Section 12.
- “Total time: 50M / 1500 = ~9.3 GPU-hours = ~5 hours wall time” mixes rates. At 1,500 images/s across both GPUs, division gives 9.26 hours of wall time. At 1,500 images/s per GPU, it gives 9.26 GPU-hours and 4.63 hours of wall time.
- “Total:                        630ms p50 / 960ms p99” omits stages from the p99 budget. Using the listed component values, the parallel budget sums to `80 + 950 + 10 + 20 = 1,060 ms` at p99. An actual end-to-end p99 needs a measurement.
- “Use LLaVA self-hosted: ~$15/day for 5x A10G (spot instances), well within budget.” The cost model prices the same description service at “LLaVA description service: 5x A10G spot = ~$2.00/day”.

## vla_and_robotics_foundation_models/vla_and_robotics_foundation_models.md
**Clips**

- **one-goal-guides-many-live-corrections** (A)
  - Heading: 5.4 Dual-System Architecture (Helix / GR00T style)
  - Idea: A fast controller uses fresh sensor readings to correct the gripper several times while the slow model's goal stays in place.
  - Rests on: "System 2 sets the "what/why" (updated ~10x/sec); System 1 handles the "how, right now" (updated ~100-200x/sec) -- directly analogous to an orchestrator (slow, deliberative) delegating to a fast reactive worker."
  - Steps: 1. The scene and instruction enter the slow model. 2. A goal card moves from the slow model to the fast controller. 3. The controller sends a move to the gripper. 4. The arm drifts, and a joint reading moves back to the controller. 5. The controller sends a correction while the same goal card stays in place. 6. The next goal card arrives and replaces it.
  - Numbers: §5.4 gives about 10 goal updates and 100 to 200 control updates per second, or about 10 to 20 control updates per goal.
  - Nearest: `next-chunk-is-computed-while-this-one-runs`. Here, fresh sensor readings change the moves under a standing goal. The existing clip plays a queued sequence.

- **action-features-cross-but-gradients-stop** (A)
  - Heading: 6.7 Knowledge Insulation
  - Idea: Both training heads read the backbone, but only the FAST head sends its action loss back into it.
  - Rests on: "The 300M flow-matching action expert reads the backbone's features through a **stop-gradient**:
    its loss never updates the backbone."
  - Steps: 1. Features leave the backbone and fork to both heads. 2. Each head sends its output to its own loss check. 3. Both checks send gradients back through their heads. 4. The FAST gradient reaches the backbone, and the expert gradient stops at the fork. 5. At inference, the FAST path goes dark and the expert sends actions to the arm.
  - Numbers: §6.7 gives a 3B-parameter backbone and a 300M-parameter expert.
  - Nearest: `passage-tokens-get-no-gradient`. That clip masks loss on selected tokens. Here, the expert still learns, and a stop at one branch blocks its gradient while the other branch trains the shared backbone.

**Page faults**

- "A 7B VLA's forward pass on a single high-end GPU is commonly **100-300ms** — 4-15x too slow to drive the control loop directly." The stated endpoints give 100 / 50 = 2 and 300 / 20 = 15, so the full range is 2x to 15x.
- "Each bin index (0-255) is mapped to a TOKEN ID -- often by overwriting the 256 LEAST-USED tokens in the model's existing vocabulary (RT-2's approach: reuses rarely-used text tokens rather than expanding the vocabulary, so the pretrained embedding table doesn't need resizing)." The same section says the RT-2 mapping gives each axis a private block. Seven private blocks need 7 × 256 = 1,792 IDs. The example already identifies each axis by its position in the sequence.
- "The discarded fraction *is* the quantization error" conflicts with center decoding. The example maps 158.72 to 158.5, so the error is 0.22 bin, not 0.72 bin. The listing also calls the full bin width the worst case, while the prose gives the correct half-bin bound.
- "Whether 0.39 mm is acceptable is entirely task-dependent: for placing a box on a conveyor it is invisible, for seating a connector with a 0.2 mm tolerance the discretization alone exceeds the tolerance budget before any model error is counted." For one in-range dimension, the stated center decoder gives a maximum error of 100 mm / 512 = 0.1953125 mm, below 0.2 mm. A combined error across axes needs a separate calculation.
- "Real error comes only from `v_theta` mispredicting the velocity, never from the integrator." Euler is exact in the worked example because the velocity is constant. The sampler evaluates a learned field at each step. If that field varies along the path, finite Euler steps can add error.
- Step 3 clamps `proposed_action` after computing `next_state`. The position and workspace checks still use the state predicted for the original command, so they do not check the command the controller would receive.
- The case study requires `p99 pick success rate >= 90%` across the catalog. The pilot reports 89% before the safety layer and 87% after it on novel SKUs. Neither reported novel-SKU rate reaches 90%, and the table gives no p99 measure.

## vla_and_robotics_foundation_models/world_models.md
**Clips**

- **one-car-leaves-the-recorded-path** (A)
  - Heading: 4.4 Driving world models
  - Idea: Re-driving a recorded scene changes the test car's path while surrounding traffic keeps its recorded motion.
  - Rests on: "Wayve's GAIA-3 re-drives a real recorded scene with a changed ego trajectory to create a collision while the other agents stay on rails."
  - Steps: 1. Show a recorded scene in which two cars pass clear of each other. 2. Rewind and split the scene into two copies. 3. Start both copies together. 4. In one copy, the test car leaves its recorded path while the other car follows the same path in both copies. 5. Freeze both copies at the same instant so the changed path and its result line up.
  - Numbers: The page gives no speed or distance for this example. Two cars and two copies are staging choices.
  - Nearest: `the-world-moves-before-the-answer-arrives`. That clip changes the world while the action waits. Here, the surrounding world follows the same recording while one car takes a different path.

- **video-frames-get-actions-between-them** (A)
  - Heading: 6.4 Neural trajectories for policy training
  - Idea: An inverse-dynamics model fills the gap between each pair of generated frames with an inferred robot command, then a feasibility check can reject the whole sequence.
  - Rests on: "`generate` is the fine-tuned video world model, and `idm` is an inverse-dynamics model that maps two consecutive frames to the action between them (DreamGen uses either an inverse-dynamics model or a latent action model)."
  - Steps: 1. A starting frame enters the video model. 2. A strip of robot frames comes out with empty action slots between them. 3. Each pair of adjacent frames enters the inverse model, which drops a command into the slot between them. 4. The filled strip passes through the feasibility check. 5. A strip with an out-of-limit command drops out. A passing strip joins the real demonstrations.
  - Numbers: Two adjacent frames supply one action. A strip of four frames gives three actions. The feasibility check comes from the page's example, separate from the DreamGen recipe.
  - Nearest: `low-score-pages-return-as-training-text`. That clip rewrites an existing training item. Here, the video provides observations, and a separate model supplies the missing commands between them.

**Page faults**

- "`project_l1` is the safety rail from the V-JEPA 2 paper: every sampled action is constrained to an L1 ball of radius 0.075, about 13 cm of maximum end-effector displacement per action." If the translation components are in metres, the code caps their absolute sum at 0.075 m. Straight-line displacement cannot exceed that sum, so the cap is at most 7.5 cm.
- "MMRV is defined as the mean over policies `i` of the worst rank violation against any policy `j`, where a violation is the real success-rate gap `|R_i - R_j|` counted only when the predicted order disagrees with the real order." The code handles a predicted tie in only one direction. For real scores `[0.20, 0.80]` and predictions `[0.50, 0.50]`, it charges `0.60` to one policy and `0` to the other, yielding `0.30`. The same pair should have the same violation in both directions under a consistent tie rule.

## vllm_deep_dive/vllm_deep_dive.md
**Clips**

- **attention-steps-out-of-the-replay** (A)
  - Heading: Compilation and CUDA Graph Capture
  - Idea: A uniform decode batch runs through one captured graph, while a mixed batch leaves graph replay at each attention step and enters it again afterward.
  - Rests on: "Full capture swallows attention too, which needs backend support but removes the per-layer hand-off."
  - Steps: 1 Send a uniform decode batch into one replay loop. 2 Move it through two layers, keeping attention inside the loop. 3 Send a mixed prefill and decode batch down the piecewise path. 4 Move it out of replay into live attention, then into the next captured piece. 5 Repeat the hand-off at the next layer and send both batches to output.
  - Numbers: Two layers for the clip. The page specifies two runtime paths and gives no batch size or timing.
  - Nearest: `python-runs-once-then-the-tape-replays`. This clip shows a batch leaving and re-entering replay inside one pass.
- **output-cap-bends-at-the-context-wall** (A)
  - Heading: 14. OpenAI-Compatible API
  - Idea: A long prompt that fails the old output reservation check can enter under the new rule and generate until the context fills.
  - Rests on: "From v0.32.0 it is only an upper bound on output, clamped to the room the prompt leaves."
  - Steps: 1 Send a prompt and an output request to the old gate. 2 Slide their strips end to end until the requested output crosses the context wall. 3 Return the whole request to the client. 4 Send a copy to the new gate and slide the prompt into the window. 5 Feed generated tokens into the remaining slots, then stop at the wall.
  - Numbers: Illustrative 7,936-token prompt plus a 512-token output cap in an 8,192-token window. The page's offline example supplies the cap and window. The old check sees 8,448 tokens. The new path has room for 256 output tokens.
  - Nearest: `retrieval-takes-the-answers-last-slots`. This clip shows the same request rejected by a reservation check and admitted by an output cap.

**Page faults**

- §2 says "the concurrency multiplier is just `max_model_len / average_used`". That gives 2,048 / 500 = 4.096. The worked example gets 4.0 because the paged allocation rounds up to 512 tokens.
- §5 gives "24,800 blocks", "194 sequences", and "794 sequences". A 52,000,000,000-byte pool fits 24,795 whole blocks of 2,097,152 bytes each. At 128 blocks per full request, 193 fit. If every request uses 500 tokens, each takes 32 blocks and 774 fit. A mean of 500 alone does not fix the slot count.
- §5 says "the 4 GB of CUDA graph and NCCL space now has to come out of the same 78.4 GB". The stated 58.4 GB pool already subtracts that 4 GB along with 16 GB of weights. The example gives no extra allocation that would explain failure at 95% load.
- §6 gives "25 GiB" for 100 copies of 250 MiB and "24.75 GiB" saved. The totals are 25,000 MiB = 24.41 GiB and 24,750 MiB = 24.17 GiB saved.
- §6 says the date prefix gets "0 blocks hit -> 220 ms every time". That prefix changes daily. Requests on the same day can reuse its cached blocks.
- §7 shows `[prefill 0-511] [decode] [decode]` under a 512-token budget. That step uses 514 tokens. With two decode tokens per step, 510 prompt tokens fit, so an 8,192-token prompt needs 17 steps. The line "TTFT for existing decode requests drops dramatically" also names the wrong metric. Those requests already have their first token. The stall delays their next token.
- §9 says "in FP8 three fit." Three full-context FP8 caches alone take about 64.4 GB. Even with 70 GB of FP8 weights, the total exceeds one 80 GB card.
- §17 gives `DEFAULT 256 (A100 or <70 GiB GPU)`, while the A100 case in §21 says `default 128`.
- §21 gives `163,840 B = 160 KiB` of KV per token per GPU. The formula counts all eight KV heads on each GPU. With TP=2, each GPU holds four heads, so the result is 80 KiB per token and about 488,000 tokens per 40 GB pool.
- §21 uses "~127 decode steps/s per pod" to check 520 RPS. The §19 rate uses a 16 GB weight read. The case has 35 GB per GPU, so the same weight-only calculation gives about 58 steps/s. With three pods and 512 sequences per pod, the stated setup tops out at about 89,500 output tokens/s under that model. The table needs 133,120.
- §21 gives "74% (system prompt cached)". A 128-token system prompt accounts for 25% of a 512-token average prompt. The stated prefix alone cannot supply 74% of prompt tokens.
- §21 says "A slow 2048-token prefill blocks all 31 other requests in the batch." The shown `_fake_process` sleeps based only on batch size. It models no prompt-length effect, and `broken_static_batch` returns without processing any final partial batch.
- §21 says the cost ratio is "exactly the 40 -> 520 RPS throughput ratio". The printed costs give 4.20 / 0.32 = 13.125, while 520 / 40 = 13. The GPU-only costs are about 5.6 times lower than the table, despite the claim "an order of magnitude below the table".

## voice_agents/voice_agents.md
**Clips**

- **filler-gets-out-of-the-fast-answers-way** (A)
  - Heading: 14. Case Study
  - Idea: A fast answer goes straight to playback, while a filler phrase plays during a slow lookup.
  - Rests on: "Only play filler when tool call latency will be >300ms."
  - Steps: 1 Send a fast query through the always-filler path. 2 Play the filler from start to end, then send the short answer after it. 3 Replay the query through the fast path and send the answer straight to the caller. 4 Send a slow query down the lookup path and send a filler clip to the caller while the lookup runs. 5 Move the result from the lookup to playback.
  - Numbers: The pitfall gives a 100 ms cached answer and a 300 ms filler threshold. The interview answer gives 100 to 500 ms for tool calls. Use 500 ms for the slow lookup.
  - Nearest: `talker-keeps-talking-while-the-backend-works`. This clip shows the fast answer taking two routes to playback and the filler delaying one of them.

**Page faults**

- §14 gives "120-second average handle time" for the current call center and "4 min 20 sec" in the before column for the same measure. Those are 120 and 260 seconds.
- §14 says "headroom = 500 - 425 =                       75 ms". The budget labels the p50 target as under 450 ms, which leaves 25 ms. The opening 500 ms target applies to p99, and the reported 880 ms p99 misses it.
- §14 gives "Total p99 (with tool call):             900ms (with filler phrase)" and then reports "880 ms (with tool call)" for the case. The page needs to identify which figure is the budget and which is the result.
- §14 calls `$0.14` the midpoint of `$0.10-$0.20/min`. The midpoint is $0.15. At 115 seconds, that gives $0.2875 per call, or about $0.29.
- §14 reports "$576,000 (labor)" per month. At 3,000 calls per day and $4.80 per call, that is 40 days of calls. The "$561,800 saved" calculation also drops the labor cost of the 32% of calls that still need humans.
- §14 says "Every second the user spends listening to a filler phrase or waiting out a turn-detection timer is a second you are billed for at all three stages at once." The same case says VAD withholds non-speech from STT and cuts its cost. §4.5 also bills backend model tokens and tool calls separately from session time.
- §14 says "Only play filler when tool call latency will be >300ms." The shown `fixed_filler` checks only whether a tool is needed. It also discards the result of `await filler_task` instead of yielding the filler audio.
- §10 says "Stop immediately". The fixed loop checks cancellation between chunks. It cannot interrupt an `await play_chunk(chunk)` already in progress.
- §14 uses the example `"4532 1234 5678 9012"`, but the logging fix masks card numbers with `\b\d{16}\b`. That pattern misses the four space-separated groups, so the example would still reach the log.
