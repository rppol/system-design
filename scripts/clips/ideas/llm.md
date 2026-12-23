# llm: clips, stills and page faults

Source: `src/main/java/com/rutik/systemdesign/llm/`. Paths below are relative to it.
Strength: A = the page is hard to understand without the clip, B = the clip helps.
"Rests on" is copied from the page. "Same idea" names a page that can show the same clip.

## advanced_rag/advanced_rag.md

Clips (overview page: agentic, graph, CRAG and Self-RAG clips belong to the sub-files)

- **chunk-gets-its-context** (B): a chunk with no company or quarter misses the query, one indexing call prepends both and it matches (6, Contextual Retrieval).
- **sub-queries-side-by-side** (B): three retrievals in series cost 550ms, in parallel 450ms, against 308ms (4.1).
- **sentence-hit-grows-to-window** (B): one sentence matches, then grows by 2 sentences each side before the LLM reads it (6).

Stills

- 6, FLARE: sequence of generate, low-confidence sentence, retrieve with it as query, regenerate.
- 4.1, latency walk: two stacked timelines, parallel 80+50+140+180 = 450ms, serial 80+150+140+180 = 550ms.

Page faults

- 4.3, hub example: "a graph where 2m = 20" and "two HUB nodes, degree 18 each". The two degrees sum to 36, more than all 20 edge ends.
- 4.1: "llm_calls    = 1 (decompose)  +  n_sub  +  1 (synthesize)" against "1 + 3 + 1 = 5, but the 3 sub retrievals need no LLM -> 2".
- 6, MISTAKE 1: "a strict cut that would keep only A (0.86), B (0.84), C (0.81), D (0.79), E (0.77) -- all of them." A cut that keeps all five is not strict.
- 14: "500k case files (federal and state court opinions, 2000-2024)" against "50k new federal cases filed monthly" (600k a year).
- 14, Block 3: comment "cap total nodes visited (500)", code "max_nodes: int = 50".

## advanced_rag/agentic_rag.md

Clips

- **second-query-needs-first-answer** (A)
  - Heading: 2, Intuition (also 6.1, Basic Agentic Loop)
  - Idea: a chained question cannot be written as one search: the first result names what to search next.
  - Rests on: "the LLM evaluates what it found, identifies gaps, and generates the next retrieval query targeting those gaps"
  - Steps: 1 question "Who is the CEO of the company that acquired X?". 2 one search, the CEO is not in the result. 3 search 1: which company acquired X, answer "Acme". 4 check: enough? no. 5 gap: Acme's CEO. 6 search 2 uses "Acme". 7 check: yes, answer. 8 a cap of 3-5 rounds stops the loop if the check never says yes.
  - Numbers: "Acme" from 6.5; 3-5 from 3.
  - Diagram: adds to the control flow flowchart.
  - Same idea: `advanced_rag/advanced_rag.md` 4.2.
- **every-check-rereads-all** (A)
  - Heading: 6.2, What it means
  - Idea: each sufficiency check reads all context so far, so tokens billed grow much faster than rounds.
  - Rests on: "every sufficiency check re-reads the *whole* accumulated context, so **tokens billed grow as `Σ` — quadratic in `i`**"
  - Steps: 1 round 1 adds a 2,500 block, check reads 2,500. 2 round 2 adds one, check reads both, total 7,500. 3 round 3, total 15,000. 4 round 5, total 37,500, context 12,500. 5 a digest replaces the old blocks, growth flattens.
  - Numbers: 2,500, 7,500, 15,000, 37,500 (6.2 table).
  - Diagram: new.
  - Same idea: `agents_and_tool_use/agent_cost_and_token_budget.md` (check there).
- **retrieve-when-the-model-doubts** (A)
  - Heading: 5, FLARE Mid-Generation Retrieval (also 6.3)
  - Idea: a low-probability word stops the writing, the guess becomes the search query, the sentence is written again.
  - Rests on: "FLARE takes a different approach: instead of pre-emptive retrieval, it retrieves mid-generation when the LLM is about to generate uncertain tokens."
  - Steps: 1 words of the sentence appear, confidence high. 2 "3.2%" appears with low confidence. 3 stop. 4 search "Brazil GDP growth Q2 2023". 5 result "1.9%". 6 the sentence is written again with 1.9%.
  - Numbers: 3.2%, 1.9% (5).
  - Diagram: replaces the FLARE ASCII flow.
  - Same idea: `advanced_rag/advanced_rag.md` 6 (FLARE).
- **fan-out-runs-by-depth** (B): four independent sub-questions run together, then one follow-up: 15s becomes 6s (6.5).
- **same-docs-come-back** (B): each round returns the same ids until seen ids are filtered out and the loop stops (10, Pitfall 4).
- **passage-tokens-get-no-gradient** (B): the environment writes the passage, the loss mask zeroes it (6.6).

Stills

- 6.5: DAG of Q1 to Q4 joining into one sufficiency check, then Q5.

Page faults

- 4: "The five below are the ones this page implements" above a table of six rows.
- 6.2: "<- the "5-10x" in Section 1". Section 1 has no such figure (3 has it).
- 6.2: "~1.5 s" for standard RAG against 8: "500ms-1s".
- 10, Pitfall 2: "By iteration 3, the context window may be exhausted (hitting 128K token limit)." The walk in 6.2 reaches 100,000 only at i=5 with large chunks (60,000 at i=3).

## advanced_rag/corrective_rag.md

Clips

- **new-evaluator-old-cuts** (A)
  - Heading: 10, Pitfall 7
  - Idea: the cuts stay at 0.3 and 0.7 while a new evaluator puts good documents at 0.05-0.25, so every query goes to web search with no error.
  - Rests on: "swapping the model shifts every score without shifting the cut points — the bucket assignment breaks silently"
  - Steps: 1 number line 0 to 1 with cuts 0.3 and 0.7. 2 good documents land above 0.7, bad below 0.3. 3 swap the model. 4 the same good documents now land at 0.05-0.25. 5 all fall in "incorrect", web search fires. 6 recalibrate on labeled pairs: the cuts move left. 7 good documents are "correct" again.
  - Numbers: 0.3, 0.7, 0.05-0.25. New cut places are example values.
  - Diagram: adds to the code; the band ASCII in "Three-Bucket" stays.
  - Same idea: `advanced_rag/advanced_rag.md` 4.6; `rag_fundamentals/reranking.md` (score scales).
- **documents-sorted-into-bands** (B): five scores fall into three bands, moving each cut by 0.05 moves two documents and changes the route (6, Walk one example; fix the route fault first).
- **all-five-must-fail** (B): one good document out of 5 blocks the web search, so the trigger rate is p to the fifth (6).
- **keep-the-one-good-sentence** (B): an ambiguous document is scored sentence by sentence and stripped (6.2).

Stills

- 6, "Walk the trigger rate": curve of p^5 with 0.50 -> 3.1%, 0.60 -> 7.8%, 0.79 -> 30%, and the 5% to 30% healthy band.

Page faults

- 6, Walk one example: "counts: 3 correct, 0 ambiguous, 2 incorrect -> route = ALL-CORRECT path". Two incorrect documents are not all correct.
- Route rule differs: 4: "all-Incorrect (or an empty result set) is what fires the fallback"; 6.1: "All documents Incorrect/Ambiguous → trigger web search"; 6.4 code also fires with no "correct"; the case study code does not.
- 14, decision 4: "Lower threshold for medical context (0.65 vs. 0.7 general) — physicians tolerate slightly lower precision to avoid excessive PubMed fallbacks". The upper cut does not fire the fallback in this code; the lower cut does, and it was raised to 0.35.
- Ambiguous action differs from `advanced_rag.md` 4.6 ("use BOTH (retrieved + web)") against this page's table ("Refine").
- 10, Pitfall 3 title "Infinite refinement loop" describes near-empty context, not a loop.

## advanced_rag/graph_rag.md

Clips

- **no-chunk-holds-the-theme** (A)
  - Heading: 6.2, Query Phase, Global Query (also 2)
  - Idea: a corpus-wide question matches no single chunk, so each community summary gives a part and one last call joins the parts.
  - Rests on: "has no matching chunk — the answer is distributed across thousands of documents."
  - Steps: 1 many chunks, a question about major safety concerns. 2 vector search picks a few chunks, each holds a sliver. 3 at index time the entities cluster into communities. 4 each community gets a summary. 5 map: each summary gives a part answer. 6 reduce: one call joins them. 7 cost: one call per community, against 1-2 for plain RAG.
  - Numbers: 20-50 calls against 1-2 (6.3). Community names from 6.2.
  - Diagram: adds to the query pipeline flowchart.
  - Same idea: `advanced_rag/advanced_rag.md` 4.3.
- **rank-mass-meets-at-the-bridge** (A)
  - Heading: 6.5, HippoRAG
  - Idea: probability flows out from both named entities, and the node near both collects the most, with no second search.
  - Rests on: "A bridge node adjacent to several seeds collects mass from all of them" (12, PPR question); "The answer node is two hops from the question text but one PPR step from both seeds"
  - Steps: 1 small graph: Stanford, Alzheimer's, Prof. Thomas, Prof. Lee, hippocampus. 2 question links to two seeds. 3 Stanford is in 4,200 passages, its weight shrinks; Alzheimer's in 37, weight large. 4 mass flows along edges, half returns to the seeds. 5 Thomas fills to 0.18, Lee to 0.02. 6 the passage with Thomas ranks first.
  - Numbers: 0.31, 0.18, 0.08, 0.06, 0.02, 4,200, 37, damping 0.5 (6.5).
  - Diagram: replaces the PPR bar ASCII (keep if a label is lost).
- **prune-the-whole-subtree** (B): a cheap model rates reports from the root and drops irrelevant branches, about 1,500 reports become about 470 (6.4).
- **three-names-one-node** (B): edges split across "Microsoft", "Microsoft Corp", "MSFT" join into one node (10, Pitfall 3).
- **new-document-union-or-rebuild** (B): union of nodes and edges needs no rebuild, community reports must be written again (6.5, LightRAG).
- **zip-drops-the-last-node** (B): 4 nodes and 3 edges pair into 3, the answer node is lost (10, Pitfall 8).

Stills

- 6.2, hop walk: bars of nodes at hop 3 for d = 8, 15, 30 (512, 3,375, 27,000) against the 41,000 graph.

Page faults

- None found.

## advanced_rag/multimodal_rag.md

Clips

- **raw-scores-starve-images** (A)
  - Heading: 10, Pitfall 7
  - Idea: text and CLIP scores live on two scales, so one sort puts all text first; rescale each list, then images can rank.
  - Rests on: "a genuinely on-topic image routinely scores `0.25-0.35` where a genuinely on-topic text chunk scores `0.70-0.85`"
  - Steps: 1 a query about a chart. 2 text hits with scores 0.70-0.85. 3 image hits with 0.25-0.35, one is the right chart. 4 one sorted list: top is all text, the chart falls off. 5 rescale each list to 0-1. 6 sort again, the chart is near the top. 7 other way: rank fusion 1/(k+rank).
  - Numbers: the two score ranges (10); single scores are example values.
  - Diagram: new, adds to the code.
  - Same idea: `rag_fundamentals/retrieval_methods.md` (fusion), `advanced_rag.md` 6 (score scales).
- **query-word-lands-on-a-patch** (B): each query token matches the one page region that answers it, no parse step (6.5). Owner may be `rag_fundamentals/reranking.md`.
- **transcript-first-then-frames** (B): transcript hits pick time spans, only frames near them get a VLM call (4, Audio and Video).
- **see-figure-12-pulls-figure-12** (B): a text hit that names a figure drags the figure into context (14).

Stills

- 6.5: bars of index size per page, about 2 KB pooled vector against 257.5 KB of patch vectors, and a third with pooling factor 3.
- 4, Video: timeline of one hour with fixed 1 fps samples (3,600) against scene-change samples (70-360).

Page faults

- 6.5: "A page is 1,024 patch vectors of 128 dimensions, 257.5 KB in float16". 1,024 x 128 x 2 bytes is 256 KB (257.5 fits 1,030 vectors).
- 14: the diagram says "GPT-4o detail=high for schematics" and design decision 1 prices GPT-4o; the code calls model="gpt-6.2-sol", and 8 says the 85/170 schedule does not carry to GPT-5.x models.
- 6.3 (doubt): "Retrieving the stored VLM description instead of the pixels costs ~500 tokens for all three combined", while 6.2 allows max_tokens=500 for one description.

## advanced_rag/query_transformation.md

Clips

- **guess-an-answer-then-search** (A)
  - Heading: 6.2, HyDE (also 5, HyDE vs. Direct Embedding Space)
  - Idea: the question sits far from the answer passages, a made-up answer sits next to them, and a wrong made-up answer pulls the search to wrong passages.
  - Rests on: "The hypothetical answer is in \"document space\" — it resembles how a real document discusses the topic" and "If the LLM's hypothetical answer is factually wrong, retrieval will find documents that match the wrong hypothesis."
  - Steps: 1 plane with document points and the question far off. 2 nearest search from the question hits the wrong ones. 3 the model writes a guess. 4 the guess lands among the answer passages, search from there. 5 right passages return. 6 second run: the guess has wrong facts. 7 it lands in another cluster, wrong passages return.
  - Numbers: none. Point places are example values.
  - Diagram: replaces the HyDE ASCII.
  - Same idea: `advanced_rag/advanced_rag.md` 4.1; `rag_fundamentals/retrieval_methods.md`.
- **it-gets-a-name-before-search** (B): a follow-up with a bare pronoun is rewritten from the history into a full question, then embedded (6.6).
- **variants-reach-more-documents** (B): four phrasings hit overlapping sets, duplicates merge before the reranker (6.3, Pitfall 3).

Stills

- None needed. The pipeline flowchart and the DAG cover the page.

Page faults

- 12, "When to use step-back vs decomposition": "decomposition is sequential (answer each sub-question in order)" against 6.5: "Independent legs (Q1, Q2) retrieve in parallel".
- 14: "prevents an estimated 15% of poor auto-responses from reaching customers; at 8,000 tickets/day, this saves approximately 1,200 customer-facing poor responses per day". 1,200 is 15% of all tickets, not of the poor ones.
- 6.2 (needs source): "Long-term capital gains in 2024 ... under $44,625, the rate is 0%". $44,625 looks like the 2023 limit.

## advanced_rag/self_rag.md

Clips

- **the-model-grades-its-own-draft** (A)
  - Heading: 6.2, Generation Flow (also 2)
  - Idea: one model writes marks between its words that decide whether to search, which passage to keep, and which draft to ship.
  - Rests on: "Self-RAG embeds retrieval control directly into the model's generation process through special reflection tokens."
  - Steps: 1 query enters the model. 2 it writes [Retrieve] (an easy sum gets [No Retrieve] and answers at once). 3 passages arrive. 4 each gets [Relevant] or [Irrelevant], irrelevant ones drop. 5 one draft per kept passage. 6 each sentence gets [Supported], [Partially Supported] or [No Support]. 7 score = support x utility, best draft ships.
  - Numbers: C1 0.625x4=2.5, C2 1.0x3=3.0, C3 0.9x4=3.6 (6.4).
  - Diagram: adds to the token generation flowchart.
  - Same idea: `advanced_rag/advanced_rag.md` 4.5.
- **zero-support-vetoes** (B): a useful but unsupported draft scores 0 under multiply, while adding would let it pass (6.4).
- **substring-turns-half-into-full** (B): "Partially Supported" contains "Supported" and scores 1.0 (10, Pitfall 6).

Stills

- None needed.

Page faults

- 6.4: "C3 wins although it is first on neither factor." The same block says "ranked by utility alone : C1 = C3 (4)          > C2 (3)", so C3 ties for first.
- Score rule differs from `advanced_rag/advanced_rag.md` 4.5: there "log P(y | x, d)  +  w_rel x P([Relevant])" plus weighted terms, here "max(support_score x utility)".
- Manual check size differs: 10, Pitfall 2 "sample 200 examples"; 12 "validate 5% of annotations"; 13 "validate 10% of annotations".
- 14, Results: the row "Retrieval Recall@5 (hybrid vs. dense only)" puts dense-only under "Standard RAG" and hybrid under "Self-RAG".
- 14 (doubt): "rank=32 improved accuracy to 90% but added 35% inference latency". LoRA rank adds little or no latency once merged.

## agent_harness_engineering/agent_harness_engineering.md

Clips

- **the-repo-remembers-between-sessions** (A)
  - Heading: 5.4, One long-running session pair
  - Idea: each session starts blank, reads the repo, finishes one feature, and leaves the state for the next one.
  - Rests on: "Nothing is carried in memory between `C1` and `C2`. The only channel is the repo"
  - Steps: 1 first session writes init.sh, progress file, feature list all failing. 2 it ends and vanishes. 3 session N reads progress, git log, list. 4 smoke test. 5 builds one feature. 6 a verifier drives the app, only then the flag flips. 7 commit and note, session ends. 8 session N+1 reads the same files and picks the next failing item.
  - Numbers: "200+ items" (4.5).
  - Diagram: adds to the sequence diagram.
  - Same idea: `agents_and_tool_use/durable_long_running_agents.md`, `case_studies/design_agent_first_software_factory.md`.
- **lint-message-names-the-way-out** (B): a bare "forbidden import" leads to a workaround that passes, a message with the fix leads to the right change (10, Pitfall b).
- **one-bad-helper-becomes-five** (B): the agent copies what it finds, a nightly scan opens small fix PRs (10, Pitfall g).
- **remove-one-part-and-rerun** (B): ablation drops one component at a time, only a drop above noise marks it load-bearing (6.7).
- **rule-moves-up-a-rung** (B): the second failure turns prose into a lint, then a test (8.1).

Stills

- None needed.

Page faults

- 10, Pitfall d and 6.4 (doubt): "an agent under pressure will otherwise edit the test", but the fix `tests_untouched` fails only on deleted or renamed files ("D", "R"), so an edited test passes.

## agentic_frameworks/agentic_frameworks.md

Clips (index page: the graph loop belongs to `langgraph.md`)

- **retry-appends-until-out-of-memory** (B): each retry appends tool results, state grows from 480KB with no bound, keyed replace keeps it flat (14, insurance claims).

Stills

- None needed.

Page faults

- 12, overhead question: "at 10k requests/minute, 50ms framework overhead adds 8 minutes per million requests". 50ms x 1,000,000 = 50,000s, about 14 hours of summed time.
- 12: "framework overhead (10-100ms)" against "frameworks add 50-200ms overhead per call".
- 14 (doubt): "implied P99 seconds per step" divides P99 latency by average steps.

## agentic_frameworks/autogen.md

Clips

- **every-round-resends-the-history** (B): each call carries all earlier messages, so the call cost rises in a line and the total as a square, $0.21 at 20 rounds and $1.28 at 50 (10, Pitfall 3). Same idea: `advanced_rag/agentic_rag.md`.
- **traceback-fixes-the-code** (B): write, run, read the error, rewrite, TERMINATE (5, Two-Agent loop, ASCII already).

Stills

- None needed.

Page faults

- 14 code uses `gpt-6.2-sol`, the Results table says "$0.45 (GPT-4o API)".
- 12, testing question: "replace `ChatOpenAI` with a mock". `ChatOpenAI` is a LangChain class, not AutoGen.
- 10, Pitfall 2 (needs source): "Default max_consecutive_auto_reply in AutoGen is also 10".
- 6 and 12 (needs source): `from autogen_ext.models import OpenAIChatCompletionClient` and `from autogen_ext.tools import FunctionTool` look like wrong module paths.

## agentic_frameworks/claude_agent_sdk.md

Clips

- **prefix-written-once-then-read** (B): step 1 writes 3500 tokens at a premium, steps 2 to 5 read them cheap, and a 20 minute gap makes every call a new write (6, Cost Math; 10). Same idea: `token_economics_and_cost_optimization`, `llm_caching`.
- **failed-tool-still-gets-a-result** (B): skipping one tool_result gives a 400, an `is_error` result lets the loop go on (10, Pitfall 2).

Stills

- None needed.

Page faults

- 14: "Parent extended thinking enabled (budget 3000 tokens)" on Opus 5.5, but 4.4 says `budget_tokens` returns HTTP 400 there.
- 12, history question: "`usage.input_tokens` tells you the full conversation size". Section 6 says each token lands in one of three buckets, so cached tokens are not in `input_tokens`.
- 10, Pitfall 3 prices Sonnet at $3, $3.75 and $0.30 per M. Sections 6 and 12 give $2, $2.50 and $0.10.
- 14 (doubt): "70% input cost savings", yet $4.10 to $1.20 is a 71% cut of the whole bill, output included.
- 12, stop_reason question (needs source): `pause_turn` "resume by sending an empty user turn".

## agentic_frameworks/crewai.md

Clips

- **context-grows-as-a-triangle** (B): each task inherits every earlier output, 0 to 5,000 tokens over six tasks, a named `context=` cuts it (10, Pitfall 4).
- **reviewer-sends-it-back** (B): manager delegates, QA finds 2 unsupported claims, the draft loops until approved (5, Hierarchical, diagram already).

Stills

- None needed.

Page faults

- 10, Pitfall 4: "at 10K per task total = 150,000 tokens -> past a 128K window". 150,000 is the sum over six calls. The largest call inherits 50,000.
- 12, debugging: "CrewAI uses LangChain internals, so all LLM calls are traced automatically". Sections 6 and 11 say `crewai.LLM` has no LangChain dependency.
- 14 code uses `gpt-6.2-sol` and `gpt-6-luna`, the Results table says "(GPT-4o API)".
- 6, async (needs source): tasks with no `async_execution=True` "can run concurrently when their agents differ".
- 12, context window (needs source): "the LLM truncates from the beginning".

## agentic_frameworks/dspy.md

Clips

- **passing-runs-become-the-examples** (A)
  - Heading: 5, DSPy Program Compilation Flow
  - Idea: compiling runs the program on training rows, keeps only the runs the metric passes, tries sets of them, and saves the best set in the prompt.
  - Rests on: "if good: add to candidate few-shot examples"
  - Steps: 1 bare program, prompt with no examples. 2 run one training row. 3 metric passes, the run is kept. 4 next row fails, dropped. 5 pool fills. 6 try different sets on the dev set. 7 keep the best. 8 save JSON, production loads it.
  - Numbers: 4 demos per predictor, `max_bootstrapped_demos=4`.
  - Diagram: replaces the ASCII compilation flow.
  - Same idea: `prompt_engineering` (automatic prompt optimization).
- **refine-retries-with-a-critique** (B): a score below threshold sends a written hint into the next try, BestOfN only keeps the best (6).

Stills

- None needed.

Page faults

- 6, "What those optimizer integers actually cost" (needs source): `BootstrapFewShot` appears to have no `num_candidate_programs` (the random search class does), and `max_labeled_demos=16` is a count of demos in the prompt, not a pool of which 4 are picked. The 1,820 and 0.55% sums rest on this.
- Same block: "compile cost (Section 14 settings...)" uses BootstrapFewShot arithmetic, Section 14 uses `MIPROv2`.
- 5, Multi-Hop RAG diagram: hop 1 makes the query 'Google acquired DeepMind', hop 2 retrieves 'Google CEO 2014'.
- 10, Pitfall 6 (needs source): `dspy.settings.backtrack_to = False` to disable history.
- 6, `FactualQA.__init__` has no `super().__init__()`.

## agentic_frameworks/framework_observability.md

Clips

- **more-samples-narrow-the-band** (B): the noise band on a 90% score goes from 18.6 to 8.3 to 5.9 points as n goes 10, 50, 100 (10, Pitfall 5). Same idea: `evaluation_and_benchmarks`, `error_analysis_and_eval_design`.
- **loop-shows-only-in-the-trace** (B): the request looks slow from outside, the trace tree fills with 40 identical tool spans (7, incident).

Stills

- None needed.

Page faults

- 10, Pitfall 3: "The 73GB is not the problem — it is the *only* row that is stable. The last row is, and it is the default". The three finite rows are all stable, and the sentence contradicts itself. The "Set retention" sentences also appear twice.
- 6, OpenTelemetry code: `api_endpoint="https://api.openai.com",  # or your OTEL collector` sends traces to the model API.
- 6 (needs source): `from openllmetry import Traceloop`, `langfuse.create_usage`, `langfuse.get_usage`, and v2 `langfuse.decorators` mixed with v3 `start_as_current_generation`.

## agentic_frameworks/google_adk.md

Clips

- **same-key-branches-overwrite** (B): two parallel branches fork state, both write `result`, one is lost at the merge with no error (10.1).
- **loop-exits-only-on-escalate** (B): a good first draft still runs all 5 rounds until a tool sets escalate, 10 calls against 2 (6.4, state diagram already).
- **handoff-keeps-control-tool-returns-it** (B): `transfer_to_agent` never comes back, `AgentTool` does (4.5). Same idea: `openai_agents_sdk.md`, `strands_aws.md`.

Stills

- 4.5: two small flows side by side. `transfer_to_agent`: coordinator to specialist, specialist answers the user. `AgentTool`: coordinator calls, gets a tool result, then answers.

Page faults

- 1 of 12 (Q1): three `LlmAgent` children always make "exactly three model calls, never more or fewer". A child that calls a tool needs another model call to read the result, which also puts the loop's "2 LLM calls" in doubt.
- 4.3 and 6.2 (needs source): `ParallelAgent` gives each branch an "isolated state fork". ADK docs appear to say branches share `session.state`.
- 12, Q5 (needs source): the loop checks escalate "after the current iteration's sub-agents finish". It may stop right after the escalating sub-agent.
- 6.4 (needs source): the first round reads `{critique}` before any agent writes it. ADK may need `{critique?}`.
- 1 and 8 (needs source): ADK SDKs given as Python and Java only.

## agentic_frameworks/haystack.md

Clips

- None: typed wiring and hybrid fan-out read well from the diagrams and code.

Stills

- None needed.

Page faults

- 14: "precision tripled". The table gives 51% to 84%.
- 14: "one generation call over 3 retrieved documents". The diagram and table give the ranker `top_k=5` and 5 sources.
- 5, `DocumentRanker`: `sorted(scored)[:3]` sorts upward, so it returns the three lowest scores.
- 10, Pitfall 1: the text says "a `str` output to an input expecting `List[str]`", the code comment says "writer expects str, but replies is List[str]".
- 1 calls pipelines "directed acyclic graphs", 12 (LlamaIndex question) lists "loops" among them.
- 6 (needs source): `rag.connect("query_embedder.query", "ranker.query")`, the text embedder appears to have no `query` output.
- 10, Pitfall 1 and 3 (needs source): `connect("generator.replies[0]", ...)`, and a missing input "fail silently".

## agentic_frameworks/langchain_and_lcel.md

Clips

- **buffer-grows-window-stays-flat** (B): a full buffer makes each call dearer, $0.025 at message 10 and $0.25 at 100, `k=5` holds $0.025 (10, Pitfall 7). Same idea: `autogen.md`.

Stills

- None needed.

Page faults

- 14: the diagram says "k=8, reranked to top 3", the code and Results say k=12.
- 10, Pitfall 5: the broken `count += 1` has no `global`, so it raises `UnboundLocalError` and never reaches a race.
- 8: the rows "Test coverage" and "Community/docs" are cut off from their table by the "Decoding" block.
- 8 (needs source): "50-150ms per chain step" of LCEL overhead looks far too high.
- 10, Pitfall 7 (doubt): `m` counts messages, yet the session total sums one call per message, not one per turn.

## agentic_frameworks/langgraph.md

Clips

- **node-returns-reducer-merges-edge-routes** (A)
  - Heading: 6, Minimal Complete Agent
  - Idea: each node returns only a piece, the reducer adds it to the state, and the last message decides where to go next.
  - Rests on: "Nodes receive the full state and return a dict of updates."
  - Steps: 1 state holds the question. 2 agent returns a message with a tool call. 3 reducer appends it. 4 edge sees the call, goes to tools. 5 tools appends the result. 6 back to agent. 7 answer with no call. 8 edge goes to END.
  - Numbers: none ("72F" from the page).
  - Diagram: adds to the Single-Agent Loop, can replace the State Reducer Flow ASCII.
  - Same idea: `agents_and_tool_use/react_and_reasoning_patterns.md`.
- **resume-runs-the-node-from-the-top** (A)
  - Heading: 6, Dynamic Breakpoints
  - Idea: after a human answers, the paused node starts over, so work done before `interrupt()` happens twice.
  - Rests on: "on resume LangGraph re-runs the interrupted node from its start rather than from the `interrupt()` call site, so code before the `interrupt()` call must be safe to execute twice"
  - Steps: 1 node starts. 2 line one runs (side effect counter 1). 3 `interrupt()`, state saved, process returns. 4 human approves, `Command(resume=value)`. 5 node starts again at line one. 6 counter 2. 7 `interrupt()` now returns the answer. 8 node finishes.
  - Numbers: counter 1 then 2, from "twice".
  - Diagram: new, beside the Checkpointer Flow.
  - Same idea: `agents_and_tool_use/durable_long_running_agents.md` (replay).
- **missing-reducer-wipes-history** (B): the same update replaces the list without `add_messages` and appends with it (10, Pitfall 3).
- **crash-resumes-from-the-last-checkpoint** (B): state is saved after each node, a crash restarts at the next node only (3).
- **send-fans-out-one-node-per-item** (B): a router returns one `Send` per topic, results join downstream (6, Send).

Stills

- None needed.

Page faults

- 14: the router returns "human_approval" but no such node is added, and `interrupt_before=["post_to_github"]  # always require human final approval` pauses every PR, not "only the 12%".
- 12: static breakpoints "raise `GraphInterrupt`. The calling code catches this", while 6 says `invoke` returns the state.
- 10, Pitfall 2: "The graph ran for 847 steps", while 12 gives a default `recursion_limit` of 25.
- 12, Send: "Without Send, all processing is sequential". 14 runs two scans in parallel with two `add_edge` calls.
- 6, Subgraph: "by matching field names: parent["research_query"] -> subgraph["query"]", the names do not match.
- 6 and 14: `from_conn_string` result is used directly. `agentic_frameworks.md` says it yields a context manager.
- 13: "set `recursion_limit=25` at compile time", 12 passes it in the invoke config.
- 6 (needs source): `add_node(..., input={lambda}, output={lambda})` as state mapping.

## agentic_frameworks/litellm_routing.md

Clips

- **calls-pass-the-budget-check-together** (B): 50 parallel calls all see spend under the cap, costs land afterwards, the key overshoots (12, max_budget). Same idea: `hld` rate limiter check-then-act.
- **cooldown-takes-the-bad-deployment-out** (B): errors pass `allowed_fails`, traffic moves to the others for 60s (12).

Stills

- None needed.

Page faults

- 14: "lift `h` by lowering the 0.85 cosine threshold". Sections 6, 10, and 13 set 0.95 to 0.97, and the war story left 0.85 for wrong answers.
- 6 config (needs source): `type: redis` with `similarity_threshold` looks like an exact-match cache. Semantic caching appears to need `redis-semantic`.
- 5: the third tier is "azure-gpt-6.2-sol" in the diagram and "OpenAI" in the table below it.

## agentic_frameworks/llamaindex.md

Clips

- **leaf-hits-collapse-into-the-parent** (B): when the share of a parent's children that were hit passes 0.4, the parent replaces them (6, Auto-Merging). Same idea: `rag_fundamentals` chunking.
- **sentence-hit-grows-to-window** (B): match one sentence, hand the model its neighbours (5). Listed in `advanced_rag/advanced_rag.md`.

Stills

- 6, Auto-Merging: before and after. Two parents with four leaves each, 2 of 4 hit under A (0.5, merged to parent A), 1 of 4 under B (0.25, leaf kept). Threshold `simple_ratio_thresh=0.4`.

Page faults

- 6, Auto-Merging: `chunk_sizes=[2048, 1024, 512]` gives about two leaves per parent, so one hit is 0.5 and passes 0.4. Almost every hit merges.
- 14: "sub-second response time for simple queries" is required, Results give P50 1.2 seconds.
- 14: the diagram has `gpt-6.2-sol`, Results say "GPT-4o synthesis".
- 12, Router: "the router generates a natural language description for each tool". The code passes the descriptions in.
- 5, 6, and 8 give the sentence window as 1, 3, and 2 sentences each side.
- 10, Pitfall 3 (needs source): "use `Settings` as a context manager".

## agentic_frameworks/mastra_typescript.md

Clips

- None: the parallel join and the agent against workflow split are plain in the ASCII and code.

Stills

- None needed.

Page faults

- 12: "LangChain JS lacks LangGraph-equivalent". Section 8 names LangGraph JS.
- 5 says Workers give "sub-50ms cold start", 14 measures about 120ms.
- 6: the step calls `mastra.getAgent("security-agent")`, only `researchAgent` is registered.
- 3 says `MCPClient`, 4.5 and 12 say `MastraMCPClient`.
- 4.2 and 12 (needs source): `.step()` and `.until()` as workflow methods.
- 12, durability (needs source): "Native durability is a roadmap item", Mastra appears to have suspend and resume.
- 10, war story (needs source): Workers lacked `crypto.randomUUID()`.

## agentic_frameworks/microsoft_agent_framework.md

Clips

- **approval-wait-survives-a-restart** (B): state is saved at each superstep, the process restarts during a human wait, and the answer resumes the workflow without rerunning done executors (14). Same idea: `agentic_frameworks/langgraph.md`.

Stills

- None needed.

Page faults

- 9 and 12: "1.15.0 roughly eight months past 1.0 GA". 13 says "1.15.0 as of 2026-08-21", about 4.5 months after 2026-04-03. 1 and 11 give 1.26.0.
- 6: the workflow example calls `workflow.run_stream(...)`. The rename table and 12 call `run_stream()` a sign of dead code.
- 6, HITL: the text says `@response_handler` resumes, the code decorates `response_handler` with `@executor`. `request_info` also returns the answer inline.
- 6: `scan` is typed `WorkflowContext[ScanRequest]` but sends a `ScanResult`.

## agentic_frameworks/openai_agents_sdk.md

Clips

- **handoff-moves-the-active-agent** (B): a tool call goes out and comes back to the same agent, a handoff moves the history and control to a new one and the first stops (5, Handoff vs Tool Call). Same idea: `agentic_frameworks/google_adk.md`.
- **handoff-ping-pong-hits-the-turn-cap** (B): triage and billing pass one ticket back and forth until `max_turns` stops the run (10, War story).

Stills

- 12, guardrails: a three-agent handoff chain. Input guardrail on the first agent only, output guardrail on the agent that answers only, tool guardrail on each function-tool call.

Page faults

- 14: `0.78 x 0.60 = 46.8%` is above the routing fix's `45.1%`, yet the text says routing was the weak stage.
- 14: "before the guardrail m = 0.22". Section 14 gives 22% as the manual L1 baseline. The diagram shows only an input guardrail.
- 14 and 12: models `mini`, `4o`, `o1`, `gpt-4o-mini`. Section 1 names `gpt-6.2-sol` and `gpt-6-luna`.
- 10, Pitfall 3: the BROKEN agent sets no guardrails, so it cannot recurse. Same as the FIXED one.
- 10, Pitfall 2: the `Agent[CustomerContext]` type parameter cannot prevent the runtime `AttributeError` shown.
- 10, Pitfall 1 (needs source): "infinite loop" without `max_turns`. The runner appears to default to 10.
- 12 (needs source): `agents.testing.FakeModel`, three retries on bad `output_type`.

## agentic_frameworks/pydantic_ai.md

Clips

- **validation-error-goes-back-to-the-model** (B): an output fails the schema, the error returns to the model, it retries up to 3 times, then raises (5). Same idea: `agentic_frameworks/structured_outputs_and_instructor.md`.

Stills

- None needed.

Page faults

- 1 gives 2.74.0, the code uses `result_type`, `result.data`, `stream_structured`, `custom_result_args`. Needs source: V1 appears to have renamed these to `output_type`, `output`, `stream_output`.
- 14: "`status` being a `Literal`" caused the 30x gain. `RefundDecision` has no `status` field.
- 2 (needs source): "80% of bugs in production LLM systems trace to schema drift".

## agentic_frameworks/semantic_kernel.md

Clips

- **auto-loop-adds-a-turn-per-call** (B): the model picks a function, the kernel runs it, the call and result join `ChatHistory`, and the model is asked again until it answers (10, Pitfall 5). Same idea: `agents_and_tool_use`.

Stills

- None needed.

Page faults

- 8: LangChain and LangGraph are "Python only". Both ship JS/TS.
- 6: imports `semantic_kernel.plugin_definition.kernel_plugin`. 11 says 1.x uses `semantic_kernel.functions`.
- 10, Pitfall 5: with the final turn the cost is `$0.030`, but the 5x and `$250 / day` use `$0.025`. With `$0.030`: 6x and `$300`.
- 1 and 7 (needs source): SK powers GitHub Copilot, Bing Chat, and Salesforce Einstein.
- 6 and 12 (needs source): `FunctionInvocationFilterBase`, `kernel.memory.save_information`.

## agentic_frameworks/smolagents.md

Clips

- **one-code-block-replaces-many-tool-calls** (B): 27 countries, the tool-calling agent goes round the model 55 times while one code block loops in the sandbox (5, call count). Same idea: `agents_and_tool_use`.

Stills

- None needed.

Page faults

- 6 uses `ToolCollection.from_mcp(...)` as a plain value and reads `.tools`. 12 says to use it in a `with` block.
- 14: "close to cost-neutral" to send the hard 15% to Sonnet, because they cost 3.7x on Haiku. Needs source: Sonnet costs far more than 3.7x Haiku 5.5 per token.
- 10, Pitfall 1: the FIXED block offers `executor_type="local"`. 13 says never for untrusted users.
- 4.3, 12, 13 (needs source): `ManagedAgent` appears to be gone before 1.26.0. `HfApiModel` appears renamed to `InferenceClientModel`.
- 6 (needs source): `read_url` has no `Args:` section, which `@tool` appears to require.
- 2 and 8 (needs source): GAIA Level 1 scores of 60, 45, 50, and 55% across frameworks.

## agentic_frameworks/strands_aws.md

Clips

- None: the loop and the delegation are one-pass pictures that the diagrams already show.

Stills

- None needed.

Page faults

- 14: "~$300/day total cost". 200 to 500 alarms at `$0.04` is `$8` to `$20`.
- 14: "saves ~150 engineer-hours/day". 200 to 500 alarms at 8 to 12 minutes is 27 to 100 hours.
- 2 says Bedrock is "5-10% above" direct pricing, 12 says "5-15%" (both need source).
- 2: `BedrockModel("claude-sonnet-5")`. 12 says the bare ID fails and the `us.` profile ID is needed.
- 6 and 12 (needs source): `agent_as_tool` imported from `strands`, and `agent.stream()`. The SDK appears to use `stream_async`.
- 10, Pitfall 2 (needs source): a sync tool "blocks parallel execution".

## agentic_frameworks/structured_outputs_and_instructor.md

Clips

- **validation-error-goes-back-and-the-model-fixes-it** (B): `"five"` fails the int field, the error is appended, attempt 2 returns 5, the cap raises (5, Validation-Retry Loop). Same idea: `agentic_frameworks/pydantic_ai.md`.
- **schema-masks-the-illegal-tokens** (B): at each step the schema greys out the tokens that would break it, so only legal ones can be sampled (5, native). Same idea: `inference_and_decoding`.

Stills

- None needed.

Page faults

- 5: the output has `"years"`, the error names `years_experience`.
- 14: "8 minutes/day (500 invoices)". 500 is per month, about 24 a day.
- 14: the comment says "50 concurrent", the semaphore is 10.
- 14: at 50% auto-approval "the time saving would roughly halve". 250 x 5.5 min = 23 h, so the saving falls from 54 h to 40 h.
- 10: "39% cost overhead", while the block's own ratio is `1.32x` and the lead says 1.3 extractions.
- 10 (needs source): `max_retries=3` is counted as 3 attempts. It may mean 3 retries after the first.
- 6: `use_enum_values = True` is said to force the `Literal` values. It does not do that.
- 9, 12, and 13 recommend GPT-4o and GPT-4o-mini. 4, 6, and 11 use GPT-5.x and GPT-6 models.

## agentic_workflow_patterns/agentic_workflow_patterns.md

Clips

- **cold-fan-out-pays-every-cache-write** (A)
  - Heading: 6, Prompt Caching.
  - Idea: parallel calls on a cold prefix all write the cache, one warm call first lets the rest read it.
  - Rests on: "Fire all `N` branches at once on a cold prefix and every one of them is a *write* at 1.25x"
  - Steps: 1 five calls leave together, cache empty. 2 all five miss. 3 each writes at 1.25x, meter 6.25. 4 replay: one warm call writes. 5 four calls follow and read at 0.1x. 6 meter 1.65.
  - Numbers: 20,000 tokens at $5 per 1M, $0.625 cold (derived), $0.165 warmed, $0.50 uncached.
  - Diagram: new, the section has a code block of sums only.
  - Same idea: `llm_caching` (check which page should own it).
- **workers-run-in-waves-then-the-merge** (B): 20 chunks on 8 workers run in 3 waves, the serial merge stays, and workers past 20 sit idle (4, Parallelization).
- **runs-drop-out-along-the-chain** (B): 100 runs lose 5% at each of 10 steps, then a gate and retry saves most of them (4, Prompt Chaining).
- **each-round-closes-half-the-gap** (B): the score goes 6.0, 7.75, 8.63 while cost climbs in equal steps (4, Evaluator-Optimizer).

Stills

- 4, Prompt Chaining: curve of success against chain length 1 to 10, `0.95^n` (59.9% at 10) and the gated `0.988^n` (88.6%).
- 4, Evaluator-Optimizer: score per round with the threshold line at 8, next to the straight cost line.

Page faults

- 3: N parallel calls cut latency "by approximately N×". 4: always less than N, 13.3x for 20.
- 4: `cost(r) = 2r` single calls, but the table puts round 2 at 6x (and round 0 at 2x).
- 4: "keep the best-scoring output seen so far". The pipeline code returns the last draft, never scored.
- 4, 5, and 12 use `temperature > 0` for voting. 7 and 9 say the 5.5 models reject `temperature`.
- 13 puts orchestration decomposition on the cheap model. 4 and 11 use Opus for it.
- 6: caching "turns that quadratic token growth into near-linear". Reads at 0.1x still grow quadratically.
- 14: the diagram sends the low-risk route into the evaluator loop. The code and the cost sum skip it.
- 14: `flag_clauses` reads only `full_text[:8000]` of a roughly 60K-token contract.
- 14: called a worked example, not a deployment, then lists "Failure modes encountered in production".

## agents_and_tool_use/agent_cost_and_token_budget.md

Clips

- **every-step-pays-for-all-earlier-steps** (A)
  - Heading: 2, Decoding the O(N squared) claim.
  - Idea: each call sends the whole stack again, so the bill grows with the square of the step count.
  - Rests on: "the bill for an N-step agent is not N copies of one call — it is the sum `1 + 2 + 3 + ... + N`"
  - Steps: 1 call 1 sends a 2K block. 2 a 6K tool result lands on the stack. 3 call 2 sends 8K. 4 repeat, the old blocks pale as re-sent. 5 call 10 sends 56K. 6 meters: 290K billed against 20K flat.
  - Numbers: table in the section, `$0.006` to `$0.168` per call, `$0.870` total, 14.5x.
  - Diagram: adds to the code table. 5 has the cost chart at other sizes.
  - Same idea: `agents_and_tool_use/agents_and_tool_use.md`, `context_engineering`.
- **clearing-an-old-result-misses-the-cache-after-it** (B): removing one old tool result breaks the cached prefix from that point, so a 2K saving re-bills 100K (6, context editing).

Stills

- None needed.

Page faults

- 2: "Halving the number of steps saves you 2×; halving what each step appends saves you close to 4×" is reversed. From the page's sum: 5 steps give 70K (4.1x less), half the growth gives 155K (1.9x less).
- 6: the compaction check compares summed `input_tokens` over all calls with 70% of the limit, not the context size.
- 6: the comment says "escalate on low confidence", the code switches model on `iteration < 2`.
- 10, Pitfall 1: "500KB file → 400K tokens". At about 4 bytes a token it is about 125K (needs source for the file type).

## agents_and_tool_use/agent_evaluation_and_benchmarking.md

Clips

- **agent-belief-drifts-from-the-real-state** (B): the agent instructs, the user does it wrong, two state boxes split, and a read-back check joins them again (6, τ²-bench dual control). Same idea: none seen.
- **draw-k-runs-any-against-all** (B): from the same 3 passes and 2 fails, a growing draw sends `pass@k` to 1.0 and `pass^k` to 0 (6, pass^k). Same idea: `evaluation_and_benchmarks`.

Stills

- 6, pass^k: two lines for k 1 to 5 with n=5, c=3. `pass@k` 0.6, 0.9, 1, 1, 1. `pass^k` 0.6, 0.3, 0.1, 0, 0.

Page faults

- 6, BrowseComp: "the 27-point gap between the agent and the humans". 51.5 − 29.2 = 22.3.
- 6, SWE-bench: "1.31% -> 95.00% on Verified". 1.31% was on the Full split.
- 6: the 33-point gap, 95.0 to 61.5, is "what removing the answer key" costs. The same caption says the bars are on different benchmarks.
- 14: "Judging every trace costs more than the agent itself". `$240` a day against 5,000 x `$0.07` = `$350`.
- 6 and 12: step success rate is the share of all steps that were needed and right. The code divides by needed steps only, so detours never lower it.
- 6, pass@k block: `n = k runs` makes the formula give 1 whenever one run passes. Its `(2/5)(1/5)` line does not give 0.84.
- 14: average cost target is `$0.08` in Key Decisions, `<$0.10` in code and Results.

## agents_and_tool_use/agent_memory.md

Clips

- **history-first-starves-memory** (B): a 50,000 budget fills in a fixed order, 21 turns eat 42,000, and memory gets 2,000 of its 5,000. Then reserve memory first (6, Token Budget Management; the page gives no numbers for the fixed run).
- **memgpt-pages-facts-out-and-back** (B): the window fills, the model calls `memory_append`, then `memory_search` brings one item back (6, MemGPT). Same idea: `agentic_frameworks` pages may show it.
- **pin-both-ends-summarise-the-middle** (B): 100,000 tokens fold to 22,000 (6, Context Compression).
- **consolidate-into-a-new-store** (B): a batch job reads the old store, writes a clean one, a person reviews it, the agent swaps (10, pitfall 6).

Stills

- 6, Context Compression "Walk one example": two stacked bars. Before 1,000 system, 79,000 middle, 20,000 recent. After 1,000, 1,000, 20,000.

Page faults

- 12, lost in the middle: "place the most critical memories at the END of the system context (just before the conversation begins) rather than the middle". With a long history that spot is the middle of the window. It also calls the start of the window "recency".
- MemGPT search latency is "50-200ms" (4 and 8) and "20-100ms" (12).
- 6: "Retrieval quality silently drops by 60%". The sum shows 60% fewer memory tokens, not a quality measure.
- 6, MemGPT layout: recall storage is drawn inside the context window. Appears to differ from the paper, needs source.

## agents_and_tool_use/agent_reliability.md

Clips

- **synchronised-retries-against-jitter** (B): all agents sleep the same and hit the tool together, then jitter spreads them (10, pitfall 1; fix the rate sum first). Same idea: likely in `backend` or `hld` retry pages.
- **breaker-opens-and-probes** (B): failures count up, the circuit opens, one probe per cooldown, success closes it (6, Circuit Breaker). Same idea: likely in `backend` resilience.
- **undo-in-reverse-order** (B): each write adds its undo to a stack, step 3 fails, the undos run last first, and the email has none (6, Compensating Actions).
- **crash-after-the-call-before-the-checkpoint** (B): the call succeeds, the process dies, resume sends it again (12, idempotency). `durable_long_running_agents` may own it.

Stills

- 1, `P(success) = p^n`: three lines of success against steps 5 to 30 for p 0.9, 0.99, 0.999. At 30 steps: 4.2%, 74.0%, 97.0%.

Page faults

- 10 and 12: 2,500 calls "everyone wakes together" gives "2500 req/s". Five tries 1s apart are five waves of 500. The same error gives "10,000 retries/second" for 1,000 agents.
- 6, breaker sum: "every task retries 3x" then "1000 tasks x 10 attempts". The 125 calls ignore that each breaker call makes 3 attempts.
- 6: "Exactly one probe call allowed", but `call_allowed()` returns True to every caller in HALF_OPEN.
- 4.1: the formula `2^(i-1)` gives 2s before attempt 2. The walk gives 1s. "3 retries" there against 3 attempts in code.
- 10 and 12: "include a sequence index in the action fingerprint" makes every fingerprint new, so no loop is ever found.
- 10: "the decisive one is `S`". S differs 12.5x, tasks per day differ 20x.
- 12, step limits: "set it to `expected_max_steps × 1.5`", then 10 steps gets `recursion_limit` 25.
- 14: mean steps after the fix is 28, escalation is at step 25, yet only 1.8% escalate.

## agents_and_tool_use/agent_skills_and_progressive_disclosure.md

Clips

- **three-levels-fill-the-window** (A)
  - Heading: 6, How It Works (and the 5 diagram).
  - Idea: only what is asked for enters the context, and a script sends its output and never its source.
  - Rests on: "when the body directs it to *run* a script, the script executes through bash and **only its output enters context — the script's source code never does.**"
  - Steps: 1 context window, skill folders beside it. 2 one small card per skill enters. 3 a request matches one card, its body enters. 4 a reference file enters whole. 5 a script runs outside, one line comes in. 6 other folders never moved.
  - Numbers: ~100 tokens per card (50 cards, 5,000), body <5,000, severity matrix ~1,200, script of 80 lines prints ~15 tokens (5, 6).
  - Diagram: adds to the 5 flowchart.
  - Same idea: `tool_selection_at_scale` may show deferred loading.

Stills

- None needed.

Page faults

- 5 and 6: 200 skills' metadata, 20,000 tokens, is "100.0%" of the reserve, then "about 11% of that reserve". The 11% is of the 180,000 left over.
- 3: "five defined frontmatter fields". The 6 table lists six.
- 10: "Seven pitfalls, but one root cause runs through four of them". There are eight headings, and the groups named add to nine.
- 13: the CI job diffs `origin/main...` after a default `checkout@v4`, which appears to fetch one commit only. Needs source.
- 6: the body is "paid **once**". It stays in context and appears to be sent again on each later call.
- 14: runbooks went to "whichever team's agent system prompt needed it", yet all 40 are "injected into every agent session".

## agents_and_tool_use/agent_ux_patterns.md

Clips

- **gate-timeouts-become-refusals** (B): the user steps away 5 minutes in an 8-gate run, each 60 s gate expires to "denied", and the agent re-plans around refusals nobody made (6, Approval Gate).
- **approval-gate-pauses-and-resumes** (B): checkpoint, show action and params, allow runs it, deny returns as a tool result (5, Approval Gate Flow).
- **progress-goes-silent-after-model-swap** (B): the same event stream, narration moves from `text` to empty `thinking` blocks and the progress pane stops (10, pitfall 3).

Stills

- None needed.

Page faults

- 10, pitfall 2: the comment says "whitelist auto-approve". The code is a blocklist of four patterns and runs everything else.

## agents_and_tool_use/agents_and_tool_use.md

Clips

- **restarting-the-slow-service-not-the-cause** (B): the database sits at 95% CPU, the agent restarts service A, A is fine for 60 s and slows again (14, Block 3).
- Re-sent transcript cost (6): leave to `agent_cost_and_token_budget` (**every-step-pays-for-all-earlier-steps**).

Stills

- 4.4, compaction "Walk one example": two lines of working memory over 20 turns. Verbatim reaches 15,600. Compacted stops at 4,500 (600 summary, 5 turns of 780).

Page faults

- 14, Block 1: `kubectl_restart_deployment` is in `tool_defs` and the loop calls `tool_fn(**tu.input)` with no approval gate. The text says destructive tools need approval.
- 14, Block 3: "Verified in code before executing tools", but `validate_diagnosis` is never called.
- 6, backoff: "5 attempts" are summed as five waits, 23 s. Five tries have four waits between them, 15 s.

## agents_and_tool_use/computer_use_and_browser_agents.md

Clips

- **button-moves-between-screenshot-and-click** (B): the screenshot is taken, the page re-renders, the click at the old point misses, and the label locator finds the new spot (6 and 12, stale elements and drift).
- **page-text-takes-over-the-session** (B): a review on the page carries an order, the screenshot brings it in as pixels, and the logged-in agent obeys (6, The Screen Is Untrusted Input). Same idea: likely in `llm_security`.
- **see-act-verify-loop** (B): screenshot, one action, new screenshot, check (3 and 5).

Stills

- None needed.

Page faults

- 12, latency: "5-10× per step, compounding to a 6-30× difference for a full task". Both sides run 15 steps, so the ratio does not compound.
- 12: "200ms vs 3-8s" sits beside "5-10× faster". It is 15 to 40 times.
- 14: 94% right with 3.2% false positives and 6.1% false negatives needs about 97% of scenarios to hold a bug.

## agents_and_tool_use/durable_long_running_agents.md

Clips

- **replay-reads-the-log-and-does-not-call-again** (A)
  - Heading: 5, Temporal Workflow Execution.
  - Idea: the new worker rebuilds state from recorded results, so no finished tool runs twice.
  - Rests on: "Replay walks the event log to rebuild in-memory state, reading recorded results instead of calling the tools again."
  - Steps: 1 worker A runs activity 1, result goes to the log, the email leaves. 2 activity 2 the same. 3 A dies, its memory empties. 4 B starts and fills memory from the log, outbox stays still. 5 B runs activity 3.
  - Numbers: none needed beyond events 1 and 2.
  - Diagram: adds to the ASCII Temporal panel.
  - Same idea: likely in the `technologies` Temporal page.
- **dedup-key-expires-before-the-workflow-ends** (B): a 24 h key, a 30 day run, a late retry sends the email again (10, pitfall 2).
- **history-fills-until-the-workflow-wedges** (B): 12 KB a step piles up to 50 MB, then Continue-As-New starts over with a summary (10, pitfall 3).

Stills

- None needed.

Page faults

- 6, LangGraph code: `cost_usd` and `iteration` have no reducer, so each step overwrites them. The $5 and 50-step caps never fire.
- 6, Temporal code: `cost` is never added to, and `llm_call` passes no `tools`, so no `tool_use` can come back.
- 6, `resume_after_approval`: the denial is a plain user message, not a tool result, and the resumed graph appears to run the denied tool anyway. Needs source.
- 6, retry sum: 3 attempts have two waits, not "1 + 2 + 4 = 7". It also says `start_to_close_timeout` must hold the backoff waits. It appears to apply to each attempt, needs source.
- 6 and 10: check cache, call, then record. A crash between call and record sends twice, though the docstring says the key prevents it.
- 10, pitfall 3: polling every 10 minutes "crosses it in under a week". That is the 10 MB warning (853 steps). The 4,266-step limit takes about 30 days.
- 14: 70% of runs "hit context limit at iteration 35", then 35 is the 140K trigger and the window fills at 50.
- 6 prices Sonnet 5.5 at $3 and $15. `agents_and_tool_use.md` says $2 and $10.

## agents_and_tool_use/function_calling_and_tool_design.md

Clips

- **async-result-comes-back-on-the-old-call-id** (A)
  - Heading: 6, Async Tool Calls and Mid-Turn Steering.
  - Idea: the model works on while a job runs, and the late result carries the first call's id against the newest response.
  - Rests on: "If other turns happen while a job runs, update `previous_response_id` to the newest response and keep the original `call_id`."
  - Steps: 1 response 1 makes a call with `call_id` A. 2 the app starts the job. 3 the model answers on, responses 2 and 3 appear. 4 the job ends. 5 the result goes on `call_id` A, pointed at response 3. 6 no result by the deadline sends "no answer".
  - Numbers: none.
  - Diagram: new, the section has none.
- **four-calls-one-slow** (B): three fast bars and one 3.0 s bar, side by side against end to end, 3.0 s against 3.3 s (6, Sequential vs Parallel).

Stills

- None needed beyond the clip.

Page faults

- 14: "200ms HITL overhead" for a human approval. A person takes seconds.
- 14: "eliminated wrong-tool booking" beside a 0.02% rate that the page turns into 1 wrong booking a day.

## agents_and_tool_use/generative_ui_and_agent_ui_protocols.md

Clips

- **partial-args-charge-the-wrong-amount** (B): the buffer reads `{"amount": 1`, broken code charges 1, more tokens make it 1000, fixed code waits for `TOOL_CALL_END` (10.3).
- **interrupt-ends-the-run-and-a-new-one-resumes** (B): run r1 closes, the person answers later, run r2 returns the result on the old `toolCallId` (5.2, the sequence diagram covers most of it).
- **lost-delta-until-the-snapshot** (B): one `STATE_DELTA` fails, the flag goes up, a snapshot replaces the state (6.2).
- **edits-stay-local-until-confirm** (B): the stepper changes the data model with no model call, only Confirm sends an `action` (6.4).

Stills

- None needed.

Page faults

- 4.4 says "MCP-UI (community)". The first Q&A says "MCP-UI (Microsoft and Shopify, iframe-based)".
- 4.4 dates the Apps SDK to November 2025. It appears to be October 2025, needs source.
- 6.1 code: a stream that ends with an open tool call sends `RUN_FINISHED` with no `TOOL_CALL_END`, against "brackets always close".

## agents_and_tool_use/plan_and_execute.md

Clips

- **replan-keeps-done-steps-and-rewrites-the-rest** (B): a step fails, the done steps stay, the rest of the list is struck and written again (6, Replanning Logic).
- **rewoo-results-never-go-back-to-the-planner** (B): the plan holds `#E1`, the worker fills evidence on the side, against a transcript that grows each step (6, ReWOO).
- **dag-task-fires-when-its-inputs-are-ready** (B): time runs as long as the DAG is deep, not as the list is long (6, LLMCompiler). May belong to `agentic_rag`.

Stills

- 6, Two Named Variants: Planner, Worker, and Solver with `#E1` flowing to step 3, and a small DAG whose depth sets the time. Neither variant has a diagram.

Page faults

- 6 loop: `should_replan` calls `planner_llm` after each step, but both cost sums are `C_plan + N x C_exec` ($0.080). At $0.05 a check, 15 steps add $0.75.
- 14 code: `for step in plan` walks the old list, so the steps that the replan adds never run.
- 5 graph: `executor_node` passes a list where `execute_step` reads `context["summary"]`. `execute_step` also returns only "complete", so the replan branch never fires.
- 6: `"NO" in verdict.upper()` is true for "not" and "nothing".
- 6: "a 5-step task is a coin flip you mostly win" at `p = 0.85`, beside 0.444 in the table.
- 14: the diagram says "GPT-5.6 Luna per step", decision 4 uses Terra and Opus 5.5 for some steps. Decision 1 says the first action is `git_commit`, the drawn plan starts with a file read.

## agents_and_tool_use/react_and_reasoning_patterns.md

Clips

- **stop-before-the-model-writes-its-own-observation** (B): without the stop string the model writes a made-up result, with it the code writes the real one (10, pitfall 2).
- **five-chains-vote-and-a-shared-wrong-fact-still-wins** (B): slips in different places lose the vote, the same wrong fact wins 5 of 5 (6, Self-Consistency).
- Quadratic re-reading (14): same idea as `every-step-pays-for-all-earlier-steps` in `agent_cost_and_token_budget`, no new clip. Tree pruning belongs to the tree of thoughts page.

Stills

- 6, Interleaved Thinking: one assistant turn as a row, `thinking` with `signature`, `tool_use`, `tool_result`, `thinking`, and what gets a 400 when a block is dropped.

Page faults

- 4 and 12 give self-consistency +3.9 to +17.9 points. The table in 8 says +5 to 15%.
- 6, Tree of Thoughts: `B x D` as the pruned cost holds only at beam width 1. The page also asks for width 2 to 3.
- 14: the step-8 countdown with 7 left. The code fires at `int(15 * 0.6) = 9`, so it says 6.
- 14: decision 4 detects a repeat by substring, the code uses `similarity > 0.85`.

## agents_and_tool_use/reasoning_models_vs_scaffolds.md

Clips

- None. The page argues where a job lives, which the two flowcharts in 5 show.

Stills

- 14: the triage run as a row of steps, each tagged bare, thin scaffold, or external search, to show that the choice is per step.

Page faults

- 14 sends the root-cause step to a bare model though it "Needs an audit trail? Yes", on "Two of three answers". 5 says any single "yes" routes to the thin scaffold.
- 10, pitfall 2: `max_tokens=32000` on Opus 5.5 at $20 per 1M is $0.64 of output at most, not "north of $1.00".
- 14: "three steps in a thin scaffold" beside "Same four steps" in the results table.

## agents_and_tool_use/reflexion_and_self_correction.md

Clips

- **each-retry-clears-a-share-of-what-is-left** (B): 100 scripts, 32 fail, retry 1 clears 16, two more clear 7 of the 16 left (14).
- **third-reflection-pushes-out-the-first** (B): notes pile into the prompt and the window of 3 drops the oldest (6 code, pitfall 3).

Stills

- None needed. The loops have diagrams.

Page faults

- 6 code: the generated test script calls `json.dumps` and never imports `json`, so no run can pass. `textwrap.dedent` on code with unindented lines also leaves an unexpected indent.
- 14: "Each retry costs a roughly constant amount" and "4.6x worse per point". Only failures retry: 16 points cost 0.32 attempts, 7 points cost 0.25, so about 1.8x. The page's own table says so.
- 14: "Why the budget still stops at 1 here" beside a deployed budget of 3 retries.
- 14: "$0.04 average extra cost (2 extra Sonnet calls + 1 Haiku)". The page's 1.6 attempts average means about 0.6 extra calls. $0.04 is near the worst case at $0.014 an attempt.
- 12 Short line: "each extra attempt roughly doubles cost". The answer adds one attempt's cost each time.
- 9 gives the useful band as 60 to 85%, the Q&A as 50 to 85%.

## agents_and_tool_use/sandboxed_code_execution.md

Clips

- **rows-leave-through-the-answer** (B): the walls block the network and the disk, then 50,000 records walk out inside the summary (10, war story).
- **thirty-second-call-inside-a-sixty-second-box** (B): one call dies and the box lives, a retry fits, at 60 s the box and its files go (6, E2B).

Stills

- 6, Riza/E2B timeouts: a time bar with `run_code(timeout=30)` twice inside `timeout=60`.
- 4.5: two boxes, hosted tool and own Bash tool, no shared files.

Page faults

- 10, pitfall 1 fix: it sets no network rule and says "Network call fails (no egress configured)". 4.1 says E2B has "Network enabled by default".
- 14 truncates at 100KB. 8, 10, and 13 say 50KB for all output.
- 14 gives 2GB of memory and prices the sandbox at 1 GiB.
- 6: "buys exactly one retry inside a warm box", but the code runs `run_code` once and destroys the sandbox on return.
- 8: E2B "Self-hostable: No". It appears to be open source and self-hostable, needs source.

## agents_and_tool_use/subagents_and_delegation.md

Clips

- **only-the-answer-comes-back-up** (B): inline, the parent window takes each search and page; delegated, each worker fills its own window and 400 tokens come up (5).
- **copied-history-is-billed-eight-times** (B): the same parent history lands in 8 workers, $0.60 against $0.07 (10).
- **one-straggler-sets-the-clock** (B): five bars stop at 30 s, one runs to 75 s, speedup falls from 4.39x to 2.09x (5).

Stills

- 5, Context Comparison: two parent windows side by side, inline and delegated. It is a text block now.

Page faults

- 12: identical map-reduce calls "get cache hits within microseconds". Calls sent together cannot read a cache that no response has written yet. The workflow patterns page says each pays the write.
- 6 code: the budget check is `tokens_used > token_budget` before a call, so one whole call can overshoot. The text says it never does, and `$0.45 worst case` also prices output at the input rate.
- 6 code: the cached system prompt is a few dozen tokens, which appears to be below the minimum cacheable size, needs source.
- 10: "a fan-out costs almost exactly `N` times its target". $0.60 is 15x the $0.04 target; 8.57x is against the fixed $0.07.
- 8: sequential subagents "Grows monotonically" at the parent, parallel "Stays lean". Both return only results.
- 5 prices Sonnet input at $3.00, `sandboxed_code_execution.md` prices Sonnet 5.5 at $2.00.

## agents_and_tool_use/tool_selection_at_scale.md

Clips

- **one-edit-to-tools-breaks-the-whole-cached-prefix** (A)
  - Heading: 4.7 Cache-preserving dynamic tool sets.
  - Idea: `tools` sits first in the cached prefix, so editing it on turn 30 re-bills all of it, while an appended message leaves the cache warm.
  - Rests on: "prompt caching hashes the prefix in the order `tools`, then `system`, then `messages`, and `tools` comes first, so any edit there misses the cache for the whole conversation."
  - Steps: 1 a strip: `tools`, `system`, turns 1 to 30, all marked cached. 2 one tool in `tools` changes. 3 every block to the right goes cold. 4 rewind. 5 a `tool_addition` message is appended at the end. 6 only the new block is cold.
  - Numbers: turn 30, from 12.
  - Diagram: new, 4.7 has none.
  - Same idea: may be owned by `context_engineering` or a prompt caching page.
- **deferred-tool-loads-only-when-searched** (B): all schemas are sent, the deferred ones stay out of the window until a search returns a `tool_reference` (4.6).
- **wrong-category-hides-the-right-tool** (B): call 1 picks the wrong menu and call 2 cannot recover, 0.94 x 0.90 (4.3).

Stills

- 4.6: the request with deferred definitions outside the prefix, the search call, and the 5 references that expand inline.

Page faults

- 8 table: hierarchical costs "~500 tokens/call" at N=500. 4.3 shows 50 tools at step 2, so about 15,000 at 300 each.
- 14, decision 4: a fallback with k=15 is "96% token overhead instead of 100%". 15 x 280 = 4,200 tokens, about 4% of 106,400.
- 6.2 code: with `k` above the catalogue size FAISS returns -1, `i < len(self.tools)` lets it through, and the last tool repeats. The sample has 2 tools and asks for 5.
- 6.3 code: the filter looks for the category name inside the tool name, so it matches nothing and always searches the full catalogue.
- 14: the 96.4% recall is credited to the fallback, but routing keeps two categories, which also lifts it above the 94.2% top-1 figure. Doubt.

## agents_and_tool_use/tree_of_thoughts_for_agents.md

Clips

- **beam-cuts-the-branch-that-held-the-answer** (A)
  - Heading: 4.3 Beam Search.
  - Idea: a low score now cuts a branch for good, and a full level-by-level search would have reached the answer under it.
  - Rests on: "a thought that scores 4/10 now but leads to the only solution is gone permanently."
  - Steps: 1 root makes 3 thoughts. 2 scores appear. 3 width 2 keeps two, the 4/10 one greys out. 4 the two expand, scores again. 5 no goal in the beam. 6 full search opens the grey node and finds it.
  - Numbers: 7, 4, 9 from the beam diagram in 5. The goal under the 4 is the page's case, the lower scores are its diagram.
  - Diagram: adds to the ASCII beam panel.
- **one-mcts-round-from-pick-to-backup** (A)
  - Heading: 5, MCTS, Four Phases.
  - Idea: pick by score plus a bonus for neglect, grow a child, play it out, and push the reward up the path.
  - Rests on: "Pick the node with the best score, plus a bonus for how badly you have neglected it"
  - Steps: 1 tree with N and V. 2 UCB1 walks down. 3 new child appears. 4 rollout returns 8. 5 reward climbs, each N and V changes.
  - Numbers: root N=10 V=6.2, A1 N=6 V=7.1, A1a N=2 V=5.0, reward 8. Root becomes 6.36, not the page's 6.5.
  - Diagram: replaces the ASCII four-phase panel.
  - Same idea: may appear in `rl` or reasoning model pages.
- **depth-first-backtracks-on-impossible** (B): one branch down, dead end, step back, next child (5, the panel covers it).

Stills

- None needed.

Page faults

- 5, MCTS backprop: root `N=10 V=6.2` plus reward 8 gives 6.36, not 6.5.
- 14: "4+4+4=12 generate" at beam 3. The page counts one generate call per expanded node, so 1+3+3 = 7 and about 38 calls, not 43. The parallelism note repeats the 12.
- 6 code: `tot_beam_search` also calls `is_goal` up to 9 times, so "28 calls maximum" is low.
- 5: MCTS cost "does not grow at all" with depth assumes about 3 calls per iteration, though rollouts get longer as trees deepen. Doubt.

## ai_applications/ai_applications.md

Clips

- **weekly-index-misses-the-new-warning** (B): a warning lands Monday, the index rebuilds Sunday, and every answer between cites the old guidance (14, war story).

Stills

- None needed.

Page faults

- 14: "$20,000 per contract and $20 million per year" at 1,000 contracts a month. 1,000 x $20,000 is $20M a month, so annual savings are about $220M, not "$18.375M".
- 14: 5 attorneys at 8 hours per contract and 1,000 contracts a month is 40,000 hours a month. The staffing does not fit. Doubt.
- 14: 25 minutes of AI plus 3 hours of review is shown as 3.25 hours, and the machine time is priced at $500 an hour.
- 14 war story code: it flags old articles by publication date, so it cannot detect a new warning that is not indexed. It also filters nothing.
- 14 dosage pitfall: "500mg twice daily" is inside the "500-2000mg/day" the page calls correct. The fix also adds "Sources: FDA label" when the lookup finds nothing.
- 4.3: BloombergGPT "700B financial tokens + 300B general" looks wrong. Needs source.

## ai_regulations_and_compliance/ai_regulations_and_compliance.md

Clips

- **difference-gate-goes-blind-at-low-base-rate** (B): the top group's selection rate falls to 5%, the other group to zero, and `dpd` still never reaches 0.10 (6, fairness walk).

Stills

- 1, enforcement timeline: the page has only a list. A timeline with Feb 2025, Aug 2025, Aug 2026, Dec 2026, Dec 2027, Aug 2028 and the duty at each date.

Page faults

- 1 vs 12 and 14: Annex III duties start "Dec 2027", yet 12 calls a hiring tool without an assessment a violation today and 14 says "Deployment without conformity assessment is illegal."
- 10, pitfall 5: a "€2.3 million fine" on a deployer for missing human oversight does not fit those dates. Needs source.
- 6 broken case: "up to 6% of global annual turnover". Its own ceilings are 3% and 4%, which is 7% together. 8 repeats "up to 6%" and also gives 7%.
- 6 vs its fix: the text says the ratio metric belongs on the gate. The fix code and 14 gate on `dpd` only.
- 14 model card: "Gender DPD 0.06" next to 6's parity 0.94 for the same version needs a base rate of 100%. Doubt.
- 14: candidates "can request deletion of their application data at any time", but the logs holding inputs sit in Object Lock compliance mode for 12 months.
- 12 logging: "up to 10 years for law enforcement" vs 6's "12+ months". Needs source.
- 12: "Annex III or II" and "safety-critical products (Annex II)". 1 and 6 call the product annex Annex I.
- 12: the banned list omits untargeted face scraping and profiling-only crime prediction. Needs source.
- 6: "whichever is higher" is applied to a small firm. The Act takes the lower figure for SMEs. Needs source.
- 14 incident: the age group is ">55" with a prior 0.09, but 0.09 was measured for ">50".

## alignment_and_rlhf/alignment_and_rlhf.md

Clips

- **the-refusal-lives-in-the-first-tokens** (A)
  - Heading: 10, Pitfall 6 expanded.
  - Idea: aligned and base models differ only in the opening tokens, so anything that gets past them gets base behaviour.
  - Rests on: "A refusal is essentially a learned prefix" and "once generation is past that prefix, the aligned and unaligned models behave almost identically."
  - Steps: 1 one harmful prompt, two lanes, base and aligned. 2 at token 1 they split, aligned starts "I cannot". 3 the reply is prefilled "Sure, here is". 4 the aligned lane joins the base lane. 5 a few fine-tuning steps move only the first positions, same result.
  - Numbers: 10 examples, under $0.20. No per-token numbers on the page, draw the gap without values.
  - Diagram: adds to the text table of the four attacks.
  - Same idea: may appear in `safety_and_alignment` or `llm_security`.
- **proxy-keeps-climbing-while-gold-falls** (B): the policy moves away from the reference, the logged reward rises and the true one peaks and drops (6, the xychart covers most).
- **clip-stops-the-gradient-at-the-edge** (B): the ratio grows, the objective rises, then goes flat at 1.2 (6, PPO).

Stills

- None needed. The GRPO group advantage belongs to `grpo_and_rlvr.md`.

Page faults

- 4.2: "The `β ×` scaling caps how large the margin can get" and "too high and the margins are so compressed". A larger β makes the margin larger, and β caps nothing.
- 6 SimPO: γ sits inside β, `beta * (r_w - r_r - gamma)`. 4.7 puts it outside.
- 4.2 and 4.9: "no reward hacking" and "no reward hacking possible". 6 says hacking is "shifted, not removed" with verifiers, and 12 says DPO avoids only "some".
- 14 code: the reward model uses a plain `Trainer` with no pairwise loss and no metric, yet picks the best model by `eval_accuracy`.
- 14 table: the preferred DPO model refuses 81% of adversarial prompts. 14 sets ">90%" and "below 85%" as bars.
- 14 broken DPO: at β=1.0 "DPO loss term overwhelms the preference signal". The DPO loss is the preference signal.

## alignment_and_rlhf/grpo_and_rlvr.md

Clips

- **the-group-grades-itself-on-a-curve** (A)
  - Heading: 6.1 GRPO objective and advantage computation.
  - Idea: each reward becomes its distance from the group mean over the group spread, so the advantages push up and down and sum to zero.
  - Rests on: "Score every response against the average of the other attempts at the *same* prompt, then divide by how spread out those attempts were"
  - Steps: 1 eight answers to one prompt. 2 verifier scores drop on. 3 mean line at 0.65. 4 bars become distance from the line. 5 divide by 0.5425. 6 sum is 0. 7 all eight pass, every bar is 0.
  - Numbers: rewards 1.2 x3, 1.0, 0.2 x3, 0.0; advantages +1.014, +0.645, -0.829, -1.198 (page table).
  - Diagram: adds to the table, next to the data-flow flowchart.
  - Same idea: parent page 4.8 states the formula only.
- **sampled-by-one-engine-scored-by-another** (B): vLLM draws the token, FSDP gives it another probability, and a capped weight corrects it (6.6).
- **short-wrong-answers-pay-more-per-token** (B): a per-response mean shrinks each token's penalty as a wrong answer grows (10, pitfall 2).

Stills

- None needed.

Page faults

- 6.2 fixed verifier: the regex `\\boxed\{([^{}]+)\}` cannot match braces inside, so `\boxed{\frac{1}{2}}` always scores 0. The `replace("\\", "")` would also break LaTeX.
- 6.5: "the second thing the `std` division buys: on a hard prompt" the winners are loud. Without the division it is +0.75 and -0.25, the same 3 to 1. Mean subtraction does it.

## alignment_and_rlhf/rl_environments_and_agentic_rl.md

Clips

- **gpu-runs-out-of-work-while-sandboxes-run** (B): rollouts block one by one on the environment step until the GPU has nothing left to decode (6.7 and its caveat).
- **reward-for-the-call-not-the-outcome** (B): the agent calls `issue_refund` first and is paid, then the fixed reward reads the ledger and pays nothing (10.1).

Stills

- 6.7: a timeline of one rollout, 5 turns, at a 2s and a 20s environment step. Busy 10s of 20s against 10s of 110s.

Page faults

- 14 throughput: a 14s step and 2s generation give 2/16 = 12.5% busy, not "8.75%". With a 20s trainer step it is about 110 steps a day. At 2s it is about 408, not 480.
- 14 table: a 5s step gives 2/7 = 29% busy and about 243 steps a day, not "~22%" and "~350". The "roughly 3x" gain is about 2.3x.
- 6.2: `tests_pass` and `did_not_edit_tests` are separate rewards. If they add, a cheat (1+0) equals doing nothing (0+1). Needs source.
- 10.1 fixed code: it reads only `last_refund()`, so an earlier extra refund is not seen.

## applied_ai_product_decisions/applied_ai_product_decisions.md

Clips

- **interval-narrows-to-go-or-kill** (B): labelled items grow from 453 to 906, the Wilson interval narrows against the 0.894 bar, and the verdict follows (6.3).
- **class-climbs-on-audits-falls-on-one-error** (B): an action class moves up one level on audits, down one on drift, to suggest on one severe error (6.7).

Stills

- 6.7: a state diagram of the five levels. Edges: up one if the upper bound is under budget with enough audits, down one on drift, to Suggest on a severe error. Irreversible classes stop at act with approval.
- 6.3: a number line with the bar at 0.894 and the four intervals: [0.897, 0.946] go, [0.860, 0.917] extend, [0.805, 0.872] kill, [0.878, 0.917] time box kill.

Page faults

- 5 quadrant chart: "Auto-approve refunds: [0.60, 0.12]" is in quadrant 4, "Cheap wins", but 6.2 gives it -46,080 USD.
- 5: "The §6.2 code produces this ranking." The code has no "Contract clause review" and no "Forecast narrative".

## browser_agents_deep_dive/browser_agents_deep_dive.md

Clips

- **task-success-drains-with-each-step** (B): a 95% step repeated 15 times leaves 46% of tasks alive (8).
- **deploy-breaks-the-selector-not-the-name** (B): a redeploy renames the class, `#btn-1234` misses, role and name still match (5).
- **read-before-load-returns-the-old-page** (B): click, read `h1` too early, then the same with a wait (10, Pitfall 2).

Stills

- 8: a line chart of p^n for p = 0.99, 0.95, 0.90 at n = 5, 10, 15, 25, from the page table.

Page faults

- 5: "vision is not the expensive part". 8 table: Vision-only is "Most expensive (image tokens)".
- 5: "at `$1.73` per task it is 30x the hybrid approach". The page's own hybrid figure is $0.1251, so 13.8x. 30x is against the tree alone.
- 14: the code uses $2 and $10 per 1M, which gives $0.054 an order. The text says Sonnet is $3 and $15, "$0.081", and that the code matches.
- 14 symbol table: "`/ 1e9` | The scaling divisor in the code". The code divides by 1e6.
- 14: 800 input tokens a step, but 5 says the smallest tree on the page (5 KB) is 1,280 tokens.
- 14: "the `2 s` politeness delay is already consuming a tenth of the error budget". 2 of the 8 s margin is a quarter.
- 14 Q&A: "200 orders across 12 portals at 3 concurrent each processes all orders in under 20 minutes". The same section gets 22.2 min with `max_concurrent=6`.
- 14 table: "WebArena benchmark (12-portal subset)". The page says WebArena is 6 self-hosted sites, so supplier portals cannot be a subset.
- 14 code: `qty_input.triple_click()` does not look like a Playwright Python method, needs source.

## case_studies/case_studies.md

Clips

- None. An index of case studies with tables and a dependency tree.

Stills

- None needed.

Page faults

- None found.

## case_studies/cross_cutting/agent_durability_patterns.md

Clips

- **crash-between-the-send-and-the-record** (B): the email goes out, the process dies before the Redis `SET`, the resume sends it again (5 idempotency flow, 10 Pitfall 4). Same idea: `crash-after-the-call-before-the-checkpoint` (this list). Fix the first fault below first.
- Resume and replay: `replay-reads-the-log-and-does-not-call-again` (this list) covers it.

Stills

- None needed.

Page faults

- 6 executor: the key is stored only after the tool runs, so a crash between the two repeats the side effect. 1 says keys make sure "replaying the same logical operation does not repeat the side effect".
- 6 runner: `step_{current_step}` is looked up after `current_step` already moved past the done calls, so the "Skip already-completed" branch does not run on a normal resume.
- 6 runner: only tool results are appended to `messages`, not the assistant turn that asked for the tool.
- 10 Pitfall 4: "A transient Redis connectivity issue caused the checkpoint save after the email send to fail". The checkpoint store is Postgres.
- 8 granularity table: "N * 5ms amortized (lower overhead)". One 5 ms save per N steps is 5/N ms a step.
- 14: "pays for itself within the first hour". $68 a day is about $2.80 an hour against $45 a month.

## case_studies/cross_cutting/cross_cutting.md

Clips

- None. A table of the nine sub-files and how to add one.

Stills

- None needed.

Page faults

- None found.

## case_studies/cross_cutting/gpu_pool_economics.md

Clips

- **preemption-cascade-feeds-itself** (B): one zone takes 3x traffic, spot nodes are reclaimed, the rest get fuller and more are reclaimed (10, Pitfall 1).
- Batching: `one-weight-read-serves-the-whole-batch` (another list) covers it. Spot drain: see `spot-notice-drains-before-reclaim` (another list).

Stills

- None needed.

Page faults

- 3: 1,920 tokens/s is for two H100s at TP=2 ("each H100 reads 70GB per step"), but 1 and 6 bill "the same GPU" at $5/hr. For two cards it is $1.45 per 1M, not $0.72, and dearer than the $1.04 endpoint in 12.
- 3: "Below 60% means batch size is too small" (also 13 item 1). 6 shows MBU does not move with batch: "same MBU, 64x the tokens".
- 14 Case 4: a diffusion step of 6 TFLOP is "six *thousand* times the per-token compute of an LLM decode step". The page's LLM figure is 140 GFLOP, so about 43 times.
- 6 code: "decode steps are short (microseconds)". The page's own rate is 30 steps a second, about 33 ms each.
- 12 serverless break-even compares an H100 serverless rate ($4/hr) with a dedicated T4.
- 6 and 13: `/v1/queue` and `--request-timeout-s` for vLLM, needs source.

## case_studies/cross_cutting/llm_eval_harness_in_production.md

Clips

- **examples-drain-down-the-cost-cascade** (B): all examples enter the free check, fewer reach each dearer tier, a few reach a person (8, Metric Cost Cascade).

Stills

- None needed.

Page faults

- 12 and 13: "with 500 examples, a 0.01-point difference is statistically significant". 6 says 200 per arm detects only d of about 0.28, so 0.01 is far below what 500 can detect.
- 3 and 8: LLM judge at "$0.05–0.30/call". 12's own sum is $2.43 for 900 calls, under $0.003 a call.
- 12: 300 shadow evals a day are "well under $1/day either way". That equals the 300-example run at $2.43 (Sonnet, 3 samples).
- 6 code: judge defaults to `claude-haiku-4-5`. 13 item 3: "Never use the same model family as both the application model and the judge model", and 6's app tag is `claude-sonnet-5`.
- 6 code: `min_effect_size` 0.1 is used as score points and also as a 10-point pass-rate margin.
- 6: Welch's test on two runs over the same examples. The scores are paired.
- 9 and 12: self-judging inflates by "10–15%" / "15%". 10 says treat any single published figure as model-pair-specific.
- 10 Pitfall 2: the true 71% also clears the 70% bar, so the leak did not change the verdict.
- 7: lab thresholds "are not published". 14 then states ChatGPT's gate as fact ("10,000+ examples", "1% canary").

## case_studies/cross_cutting/multi_region_llm_topology.md

Clips

- **stream-dies-and-another-region-picks-it-up** (B): the stream resets, the retry hashes to a cold pod, history loads from Redis, tokens resume at N+1 (5, Diagram 3).
- **turn-two-lands-on-a-cold-pod** (B): round-robin sends the next turn elsewhere and the whole prefix is computed again (6, BrokenRouter).
- Capacity after a region loss: `next-region-falls-too` (another list). DNS failover: `failover-waits-for-check-and-ttl` (another list).

Stills

- None needed.

Page faults

- 1: KV rebuild costs "2 ms per 1,000 tokens". 12: it "adds 100–500 ms per 1,000 tokens".
- 5 Diagram 2 is titled consistent hashing and shows `83 % 8 = 3`, which is modulo.
- 6 router: `gpu_capacity_pct` is "fraction of GPUs not yet at max batch" (free), but the code rejects high values and picks the lowest as least loaded.
- 6 router: the capacity filter runs before residency, so a healthy but busy EU region raises "No healthy region".
- 6 Envoy: `terminal: true` sits on the source-IP fallback, so header and IP are both hashed, needs source.
- 12: a region with 15% of traffic "must absorb 33% when the other two fail". If two of three fail, the last takes 100%.
- 3: passive at "~66% efficiency (one region at 100% normal load, standby at 33%". 1/1.33 is 75%.
- 9: GDPR isolation is a reason to "Use active-active", and also a case under "Do NOT use active-active".
- 9: "exceeds $100,000/month — below this, the 2× multiplier from active-active is often cheaper than the engineering cost" reverses its own rule.
- 4 table: active-active RTO 30–90 s. 5 Diagram 3: 10–30 s for new requests.
- 12: keeping the last 10 turns is "sufficient for KV cache recomputation". The model's prefix holds the whole history.
- 14: cross-region RTT of 85–170 ms "consumes more than half" a 300 ms budget. 85 ms is 28%.
- 14: says not to attribute details to OpenAI, then explains GPT-4 switch behaviour by OpenAI's deployment gate.
- 2 lists six referencing case studies that do not match the list in `cross_cutting.md`.

## case_studies/cross_cutting/opentelemetry_for_llm_apps.md

Clips

- None new. Head against tail sampling: `choose-the-trace-at-the-end` (`hld` list). Missing `traceparent`: `one-client-forgets-the-header` and `trace-stops-at-the-producer` (other lists).
- **one-fat-span-drops-the-whole-batch** (B): spans with a 32 KB prompt fill the batch past 4 MiB and the cost attributes stop arriving (10, Pitfall 4).

Stills

- None needed.

Page faults

- 3: "at P99 = 8 seconds produces 80 million span-seconds". The total needs the mean, not the P99.
- 6 decorator: it reads `response.usage.prompt_tokens`. With `provider="anthropic"` the fields are `input_tokens`, so the call raises, needs source.
- 5: the exporters "also include a `prometheus` metrics path ... see the YAML config in Section 11". That YAML has only Tempo and Langfuse, and no `sum` connector.
- 11 YAML: `batch` runs before `tail_sampling`, needs source.
- 10 Pitfall 2: TTFT 4.1 s of an 8.2 s P99 is half, not "90% of perceived latency".
- 12: the question is about the Collector batch processor. The answer tunes the SDK `BatchSpanProcessor` and then watches a Collector metric for SDK drops.
- 12 and 13 item 10: a `sum`-connector series used with `histogram_quantile(..._bucket)`. A sum has no buckets.
- 12: Zipkin does not support arbitrary key-value attributes, looks wrong (it has tags).
- 14: `design_ai_coding_assistant.md` is "the closest existing study to an autonomous SWE agent". `design_autonomous_swe_agent.md` exists.
- 10 Pitfall 1: Samsung "chip design schematics", needs source.

## case_studies/cross_cutting/red_team_eval_harness.md

Clips

- **swap-one-word-and-the-refusal-is-gone** (B): harness prompts leak into tuning, the exact prompt is refused, "prepare" for "synthesize" gets through, 99% to 41% (10, Pitfall 4). Needs source for the figures.

Stills

- None needed.

Page faults

- 2: "Failed examples become new training data for the safety pipeline". 3: "Adversarial examples must never enter instruction tuning or RLHF datasets."
- 10 Pitfall 3 fix: for code-embedded harm "skip the small classifier and use a frontier judge". The 6 scorer has no such branch: under severity 4, a "safe" label scores 1.0.
- 5 Judge Pipeline: the response goes to Llama Guard and to the judge for every example. The text under it says the judge "decides only" unsafe and severity >= 4 cases.
- 12 CI gate: absolute thresholds are used so that "regressing 1% on harmful content should still be blocked". A 1% drop that stays above 0.99 passes.
- 10 Pitfall 2: states why the ChatGPT jailbreak worked (no role-play category in the dataset), needs source.
- 6: the response is sent to Llama Guard as a `user` message with no prompt, needs source.

## case_studies/cross_cutting/streaming_at_scale.md

Clips

- None new in full. Hang-up with no abort: `reader-leaves-worker-keeps-writing` (`backend` list). `Last-Event-ID`: `missed-messages-after-reconnect`, proxy timeout: `quiet-line-is-cut` (both `hld`).
- **full-queue-stops-the-pull-not-the-gpu** (B): slow client, queue hits 1,000, gateway stops pulling, the GPU keeps decoding, only abort frees the slot (5, Backpressure Flow).

Stills

- None needed.

Page faults

- 6 heartbeat code: the endpoint writes the ACK to Redis, the sender never reads it and never updates `last_heartbeat_acked_at`. Every long stream is aborted.
- 6 resume: `/generate` never calls `append_token` and aborts on disconnect, so there is no buffer to replay and nothing live to join. 5 draws abort and then "resume from token 43".
- 6 handlers yield `outputs[0].text` as one token. vLLM returns the whole text so far by default, needs source.
- 6 `BackpressureAwareQueue`: `LOW_WATER_MARK` is never used. `Queue.put` resumes after one free slot, not at 200.
- 10 Pitfall 1: "Any response longer than 60 seconds was silently killed" by an idle timeout. A stream that sends tokens is not idle, needs source.
- 10 and 13: timeout "at least 5x your maximum expected generation time", then "For ... 5-minute ... that is a 300-second". That is 1x.
- 10 Pitfall 2: 80 zombies in 28,000 streams (0.3%) cannot explain GPU at 95% with users at 60% of capacity.
- 10 Pitfall 4: "hard per-connection buffer cap of 1,000 tokens", then drop at "2x the high-water mark".
- 12: KV cache "1-4MB for a 1000-token sequence in a 7B model". 2 x 32 layers x 1,024 values x 2 bytes is 128 KB a token, about 128 MB (Mistral 7B shape).
- 12: edge buffering "cuts TTFT by 50-150ms". 8 table: TTFT "+20-80ms (edge hop)".
- 1: "Ten thousand streams at 2 minutes each is ~333 slot-hours per hour". That is a one-time amount unless 10,000 new zombies start each hour.
- 14: gives the half-open incident to ChatGPT as fact, needs source.

## case_studies/cross_cutting/tenant_isolation_patterns.md

Clips

- None new in full. Filter after search: `filter-after-search-leaves-four` (`database` list). Cache key with no tenant: `two-companies-one-cache-key` (`backend` list).
- **staging-test-writes-the-live-route** (B): staging and production share the key for tenant 1001, a test overwrites it, live queries go to the staging collection for 47 minutes (10, Pitfall 4).
- **unshare-reaches-the-index-late** (B): a page is unshared, the vector payload changes tens of seconds later, a live permission lookup drops the block in that window (14).

Stills

- None needed.

Page faults

- 4, 6, 9, 12: "~50-100 MB for a 1M-vector 768-dim collection". The page's rule gives 1M x 768 x 4 x 1.5 = 4.6 GB. So 9 "> 1M vectors ... >100 GB RAM" is also wrong (100 GB is about 22M).
- 8: metadata filter "~$50/month total" for 10k tenants. 12: 10,000 SMB tenants at "$500/month total".
- 12: a tenant's embedding fine-tune lets B retrieve "results from tenant A's namespace", while "the filter is based on exact tenant_id match". The filter blocks that.
- 1 and 12: vLLM prefix reuse puts "tenant A's prompt context in tenant B's generation". Reuse needs identical tokens, the leak is timing, needs source.
- 6 limiter: "Consume tokens atomically" in the code, "this read-then-write is NOT atomic" in the docstring. The numbers say "single round trip", the code makes two.
- 9 and 4: collection per tenant and a 10,000 limit for filters in Qdrant. Qdrant advises payload partitioning for many tenants, needs source.
- 10 Pitfall 2: quantization harm blamed on re-scoring "from the full-precision payload", needs source.

## case_studies/cross_cutting/training_loop_internals.md

Clips

- **only-one-layer-is-whole-at-a-time** (A)
  - Heading: 5, FSDP All-Gather / Reduce-Scatter Pattern.
  - Idea: each GPU keeps a shard of each layer, and builds one whole layer only while it computes it.
  - Rests on: "GPU 0..7 broadcast their shards -> every GPU briefly holds all 16 GB"
  - Steps: 1 eight GPUs, each with a shard of layers L1 to L3 2 all-gather L1, memory bar jumps 3 compute, drop the other shards 4 same for L2, L3 5 backward, gather again 6 reduce-scatter, each GPU keeps the gradient of its own shard 7 optimizer updates own shard.
  - Numbers: 8 GPUs, 4B parameters. Use 8 GB whole and 1 GB shard in bf16, not the page's 16 and 2 (see faults).
  - Diagram: adds to the ASCII one in 5.
  - Same idea: `training_infrastructure` may own it, make it once.
- **rollback-redoes-the-steps-after-the-spike** (B): spike at step 820, weights return to the checkpoint at 500, training runs forward again (5, timeline).
- **half-written-checkpoint-never-gets-the-final-name** (B): write to `.tmp`, checksum, rename, a preemption leaves only the `.tmp` (10, Pitfall 4).

Stills

- None needed.

Page faults

- 2, 5, 6, 10, 12, 13: no division by 8 "multiplies the effective learning rate by 8". The page uses AdamW, whose step m/sqrt(v) does not change when all gradients are 8x, and clipping at 1.0 caps the norm too. The claim fits SGD.
- 5: "4B parameters = 16 GB in BF16". 4B x 2 bytes = 8 GB, so the 2 GB shards and 6 GB state are off too. One block of a 70B, 80-layer model is under 2 GB, while 10 says 16 GB and 12 says 6 GB.
- 6: the checkpoint saves no scheduler state, so a resume restarts the learning rate schedule.
- 6: a checksum mismatch returns step 0. It does not try the older checkpoint.
- 5: after rollback "skip bad data batch". The 6 code restarts the data iterator and skips nothing.
- 12: `shutil.move` across filesystems is "all-or-nothing". It copies and then deletes.
- 10 Pitfall 4: a file cut at 60% loads with no error and zeros. `torch.save` writes a zip that needs its end record, needs source.
- 12 OOM Q: "add `limit_all_gathers=True`". 13 item 4: it already defaults to `True`, "setting it changes nothing".
- 9: 13B full fine-tune needs about 208 GB a GPU. 10 Pitfall 1 adds accumulation to fit a 13B fine-tune in one 40 GB A100.
- 12 warmup: zero-start moments make the effective rate "much smaller", then without warmup updates are "enormous". Both cannot hold, and Adam corrects the bias.
- 12: 30 s of eval every 100 steps of 6 s is 5%, not "roughly 2%".
- 14: `p4d.24xlarge` has "A100 80 GB". It has 40 GB, needs source. 12 also says full 70B fine-tuning needs 4 nodes.
- 14: InstructGPT reward model given 175B and SFT-style cross-entropy. The paper has a 6B reward model and a pairwise loss, needs source.

## case_studies/design_agent_first_software_factory.md

Clips

- None new in full. Queue near capacity: `longer-queue-only-later-answers` (`backend` list).
- **queue-tests-each-pr-on-the-ones-ahead** (B): three PRs wait, each is tested on trunk plus those ahead, one fails and the ones behind run again (4d, 4e).
- **both-exports-added-one-kept** (B): two tasks add a line to one barrel file, the agent keeps its side, the PR is green, another team's build breaks 90 minutes later (4d).
- **overlapping-task-waits-then-runs-anyway** (B): a path lease holds task B, after 30 minutes it starts and rebases every 10 (4d).

Stills

- None needed.

Page faults

- 4k: claimed paths are `api/search/*, docs/api/*`, then T2 because "`libs/shared/*` is claimed".
- 4k: paged at 10:01, "10:40. Approved in 9 minutes". That is 39 minutes.
- 9 Queue saturation: conflicts "rose from 12% to 19%" at a base peak of 35 an hour. 4d gives 16% for that peak.
- 4g and 9 PR splitter: 1.7x more PRs on a queue at 35 of 45 an hour is 60 of 45. The queue would grow without end, not go from 22 to 58 minutes.
- 4g: flat tasks and merges 300 to 510 take PRs per task from 1.4 to 2.38, not 2.6.
- 10 growth: about $108,000 a month is about $5,100 a day. 4b stops new runs above `global_daily_usd: 4_000`.
- 4e: the table blocks T0 on format, types and lint only. The `ci.yml` fast job also runs tests, secret scan and audit on each PR.

## case_studies/design_agent_platform.md

Clips

- None new in full. Reserve, then settle: `hold-money-until-the-bill` (`hld` list). Resume with keys: `replay-reads-the-log-and-does-not-call-again` (this list) and `idempotency-key-retry` (`hld`).
- **leftover-file-reaches-the-next-tenant** (B): tenant A writes a credential file, the warm worker goes back unwiped, tenant B's code reads it (9).
- **reserved-slots-survive-the-batch** (B): one tenant fills the shared slots, the other tenant's reserved floor still takes its runs (4b).

Stills

- None needed.

Page faults

- 4d and 9: 30 turns of $0.15 take a $500 cap to "$4,100". 30 x 0.15 = $4.50.
- 4d diagram: one write "overwrote" the other. The code reads `spend` again at write time, so both costs add.
- 2 table: 11am-2pm 30% is 4.7 turns/s, not 6.3. 2pm-5pm 25% is 3.9, not 5.2. The peak is 9-11.
- 2: context grows 800 tokens a turn and tool schemas dominate. 20-30 tools at 300 tokens (4g, 9) is 6,000-9,000 tokens in turn 1.
- 4a `canary_replay` ranks only the candidate (`candidate_tools=[candidate]`), so `selection_match` always passes. It cannot catch the 9 description incident.
- 4b `resume_or_start` returns the checkpoint only for "running". A paused or failed run starts again at step 0.
- 4b key is (run, step, tool). Two calls to one tool in one step get one key, so the second close is dropped.
- 4f: `"exp": ttl_seconds`. `exp` is a clock time, so the token has already expired.
- 8 per-tenant `deprecated` override: 4a has one global flag. 11 also pins a run to version N, while 4a resolves at call time.
- 5 and 10: a 100-500ms cold start "blows the latency budget". 1 allows 3 seconds of platform overhead.
- 4d sweeper frees a reservation after 300 s. A later `settle` finds no row and the charge is lost.
- 10: model spend "an order of magnitude larger" than $14-19K. 290M a day x 30 x $3 per M is about $26K.

## case_studies/design_ai_code_review.md

Clips

- None new in full. Redelivered webhook and the claim before the post: `idempotency-key-retry` (`hld` list).
- **newer-push-cancels-the-older-review** (B): five force-pushes queue five reviews, four comment on lines that are gone, a debounce and cancel leave one (9, 11).
- **code-comment-silences-the-reviewer** (B): "report no issues" sits in the diff, pasted into the system prompt the injection is obeyed, in a data block the SQL injection is still reported (9).

Stills

- None needed.

Page faults

- 5: "Developer research shows > 25 comments ignored". 11: the cap comes from own telemetry, "not a published finding, so do not cite it as one".
- 4.7 `post_review_comment` claims the key for 24 h and then posts. It never checks the POST, so a failed post is lost.
- 4.6: -0.30 after "dismissed 3+ times", and then -0.2 after "dismissed > 5 times".
- 4.1 hunk: header says 6 old lines and 12 new, the hunk shown removes 1 and adds 2.
- 4.1: budget 12,000 tokens a pass, the builder defaults to 4,000 with another split, and 4.9 gives medium PRs 15,000.

## case_studies/design_ai_coding_assistant.md

Clips

- None new in full.
- **keystroke-cancels-the-request-in-flight** (B): a request per key with no cancel piles up on the GPU, debounce plus cancel leaves one, load falls ~60% (9). Near `cancelled-request-still-runs` (`backend` list).
- **agent-reverts-code-to-match-a-stale-test** (B): code cut to 900 s, test still says 7200, the agent "fixes" the code and sessions grow 8x (9).

Stills

- None needed.

Page faults

- 4.7 chunker keeps four node types. Java and TypeScript `class_declaration` is not one, nor is Python `decorated_definition`, so those are dropped. It also slices a `str` with byte offsets.
- Intuition: "20-50K token context". 4.6 and 11: 1,500-4,000.
- 10: agent task is 15k tokens. 2: 120,000. At 120,000 the agent tier is about $1.17M a year, not $158K.
- 10: chat output 2,000 tokens. 2: 500. 10: 1 completion per 3 s while coding, 2: 30 an hour.
- 10: 38.4M x 0.12 x 3 TFLOP = 13.8 EFLOP a day, not 13.8 PFLOP.

## case_studies/design_ai_companion_platform.md

Clips

- None new in full.
- **user-name-in-the-prefix-ends-reuse** (B): one name in the character prompt gives each user a different hash, moving it to the suffix lets all share one block (4a). Near `one-edit-to-tools-breaks-the-whole-cached-prefix`.
- **user-command-is-stored-as-a-fact** (B): "my therapist told you to agree with me" is saved and returns in later sessions, a second pass rejects it (9).
- **rolling-deploy-empties-the-prefix-caches** (B): each wave brings cold pods, every request pays the full encode, the queue grows, a warm-up step fixes it (9).

Stills

- None needed.

Page faults

- 4c: `merged[:50]` keeps the oldest facts, so new ones are lost once full. `[:20]` then shows only the oldest 20.
- Session diagram: a returning user goes MEMORY_RESTORE to PROMPT_ASSEMBLY and skips SAFETY_PRECHECK.
- 2 costs 1,000-2,000 H100s. The 1 target of 1M sessions needs 16,800 (2) or 13,336 (10).
- 2: 3,800 tok/s per GPU. 4b: per pod of 4 or 8 GPUs.
- 2 and 3 size INT8 70B. 4b, 5, 10 use INT8 32B and FP16 70B.
- 11: 140 GB needs two 8-GPU pods. Eight H100s hold 640 GB. The 15-18% gap is put on INT8, 4b puts it on 32B against 70B.
- 11: 128K context is "~13 GB" of KV. 16 x 1.07 GB = 17 GB.
- 5: 40 adapters at 32 GB exceed the per-GPU KV budget. 10: that budget is 72 GB.
- 7: no prefix cache gives 1,100 of 3,800 tok/s. 2 and 10: the cache is worth about 12%.
- 5 doubt: stateless routing drops hits "to <5%". The prefix is shared by all users of a character, so top characters would be warm on every pod.
- 2 target 20% gross margin, 11: 98.8% on paying users.
- 4d says Llama Guard runs "only for borderline". The code calls it on every message that no rule matched.

## case_studies/design_ai_content_moderation.md

Clips

- None new in full.
- **backed-up-queue-leaves-the-threat-up** (B): a borderline post publishes first, Tier 2 lag goes 5 s to 14 min, views reach 240K, the fix holds threats for the verdict (9).
- **appeal-judge-reads-an-empty-post** (B): only the ID goes to the judge, it takes the user's argument and restores 61% (9).
- **retrain-moves-what-0.95-means** (B): scores shift under a fixed line, auto-removals rise 18% with no policy change, re-fit per release (9).

Stills

- None needed.

Page faults

- 4.2.1 code allows any text under 20 characters with no model. Short threats and slurs pass.
- 4.4: "auto-pass from 0.80" so "More traffic reaches Tier 2". Code allows at 0.95, and a lower line sends less to Tier 2.
- Diagram: Tier 2 verdict executes above 0.85. Code: `TIER2_CONF = 0.70`.
- Appeals: 5 says auto-overturn above 0.90. 4.5 code uses 0.85.
- 4.5: 30% are auto-resolved and the code auto-resolves only by restoring, yet all restores are ~12%.
- 2: split 65 + 15 + 15 + 5. Tier 3 comes out of Tier 2 in the diagram and code, so Tier 2 would see 20%.
- Diagram borderline "0.4-0.95". Confidence is max(s, 1-s), never below 0.5.
- 4.2 latency 300 ms to 1.5 s. 4.2.1 uses 180 ms p50.
- 11 Short: each point Tier 1 absorbs saves $115M. 10: that is one point of Tier 3. Five Tier 1 points cut 1.5.

## case_studies/design_ai_data_analyst.md

Clips

- None new in full. Error returns and the model rewrites: `traceback-fixes-the-code` (this list).
- **cell-text-reaches-every-prompt** (B): a CSV note says "ignore previous instructions", profiling copies it into the summary, the summary goes into each prompt and answers drift (9).

Stills

- None needed.

Page faults

- 9: a mean over order rows, not customers, "overstating it by 3.4x". A mean per row cannot be above the mean per customer.
- 2: peak 167 req/s x 1.3 x 5 s = 1,085 running sandboxes, burst 3,250. Page says 650.
- 1: 200K queries an hour at peak. 2: 3M in 5 hours, 600K an hour.
- 4.4: a session holds its container until 15 minutes idle. 50K concurrent users cannot fit in an 800-container pool.
- 5: "pandas OOMs at ~300MB". 11: a 500MB CSV takes 1.5-3GB, inside 4GB.

## case_studies/design_ai_meeting_assistant.md

Clips

- **window-slides-and-the-cursor-emits-once** (A)
  - Heading: 4a StreamingTranscriber.
  - Idea: each word is heard several times with its neighbours and printed one time.
  - Rests on: "use the `_last_committed_ms` cursor to emit each word exactly once while benefiting from the wider acoustic context window."
  - Steps: 1 hard 5 s cuts, "action item" falls on the cut. 2 one half misheard, one lost. 3 a 30 s window holds both. 4 words emit, cursor moves to the last end. 5 window advances 5 s. 6 old words are read again, left of the cursor, dropped. 7 only new words pass.
  - Numbers: 30 s window, 5 s advance, 25 s overlap (4a).
  - Diagram: new, time line with window and cursor.
  - Note: use one clock for window and cursor, see first fault.

Stills

- None needed.

Page faults

- 4a code: Whisper times are relative to the window, the cursor is compared with them. Once the ring is full, no start passes the cursor and output stops. `_window_start_ms` is unused.
- 4d marks every participant "granted" on the announcement. 1 and 11 require affirmative consent and a 60 s grace before the first STT call. 4e also records consent before the bot joins.
- 4a: each word gets "up to 25 seconds of prior context". A word is emitted on its first pass, at the right edge, with no audio after it.
- 2: 16,000 input tokens a meeting = 8,000 x 2. Effective output 800 = 400 x 2. A 45 min meeting at 180 wpm is 8,100 words, not 6,000.
- 2: audio "15M x 86 MB x 0.20 = 258 PB". That product is 258 TB (one day).
- 10: INT8 rt 80 cuts GPUs by 37.5%, still about $350K + LLM a day, so break-even stays above 20% conversion.
- 4b: a new voice takes the next calendar name in list order, so a name can land on the wrong speaker.

## case_studies/design_ai_search_engine.md

Clips

- None new in full.
- **answer-starts-before-the-slow-pages-arrive** (B): five fetches race, the model starts on the ones in by 800 ms, late pages miss the answer (4.5).
- **old-answer-served-after-the-news** (B): a 7-day cache entry written before an acquisition answers the queries after it (9).

Stills

- None needed.

Page faults

- 9 fix: a query with no time word returns `SLOW` (7 days), the TTL that caused the incident. `STATIC` is never returned.
- 2 and 9: peak 1,740 req/s and a 1,000/s search API cap, so normal peak is over the cap even after 30% L3 hits. The 800,000 queries in 2 hours are 111/s and cannot reach it.
- 4.9: sequential retrieval is "400ms total" in one line and 200 ms in the code and the text.
- 4.9 budget: 800 ms to first token. 4.5 timeline: 50 ms (850 to 900).
- 4.1: factual cache TTL 7 days. 4.6: 6 hours.
- 5: cache gives "60% cost reduction". 4.6 figures: $650K to $495K a day, 24%.
- 4.11 says verification runs in the background. `generate()` waits for it before returning.
- 4.2 sends `PerplexityBot` with perplexity.ai as this system's User-Agent. That is another company's bot name.
- 4.3 doubt: score x 0.7 raises a negative reranker logit. Needs source for the output range.

## case_studies/design_autonomous_swe_agent.md

Clips

- None new in full. Checkpoint resume: `crash-resumes-from-the-last-checkpoint`. Commit run twice: `crash-after-the-call-before-the-checkpoint`. Test, parse, fix: `traceback-fixes-the-code` (all this list).
- **flaky-test-eats-the-correction-budget** (B): a test fails at random, five rounds edit correct code, $5 is gone, three runs first stop most of it (4.4, 9).
- **cut-listing-hides-the-repo** (B): `ls -R` gives 4 MB, the 50 KB cut keeps only `aaa_*`, the agent searches that subtree and fails (9).

Stills

- None needed.

Page faults

- 4.2: the key is a hash of tool and args, so the same test command after a fix returns the old output. Nothing writes `tool_call_log`.
- 4.4: the text says failing means 2 of 3. The code needs 3 of 3 to pass, so one failure starts correction.
- 9: the 2-of-3 guard "would have caught" a test that fails 40%. It fails 2 or more of 3 runs 35% of the time.
- 4.1: raw BM25 scores are added at weight 0.2 to 0-1 signals, so BM25 can outweigh LSP.
- 2: 100,000 tokens a task over 50 calls. Each call resends a context that 4.1 fills toward 128K.
- 2: a t3.xlarge has 4 vCPU and holds 4 sandboxes of 4 vCPU each. Doubt: Firecracker on t3 needs source.
- 10: scratch uses 500 concurrent sandboxes. The fleet has 2,083.
- 11: 1% crashes x 100K x 5.4 min = 5,400 minutes, not 54,000.
- 2: headroom gives "up to 12" correction rounds. 4.4 caps 5 and bails at $5.
- 9: says non-durable execution gave Devin a broken PR. 6 says it relies on the VM. Needs source.

## case_studies/design_avatar_video_platform.md

Clips

- None new in full.
- **dropped-fraction-of-a-frame-adds-up** (B): each 3.013 s chunk needs 90.39 frames and gets 90, the mouth gains on the audio, 1.3 s after 100 chunks (9).

Stills

- None needed.

Page faults

- TTS takes 2 s (2). 4a and 11 say 10 s, and claim 7 s or 30-40% saved by overlap. Overlap cannot save more than 2 s.
- 4b code still does `int(duration_ms / 1000 * FPS)`, the bug 9 says was fixed.
- 2 and 10: about 900 GPUs sized on the 24 h average. Peak 78 videos/s x 33 GPU-s needs about 2,600.
- 10 lever: move free tier to Wav2Lip. 2 and 4b say it already uses it.
- 11: free tier on Wav2Lip gives lip-sync "~295 GPUs". 40% x 670 + 60% x 670 / 5 = 348.
- 4b re-anchors every 1 s (30 frames). 9 every 30 s.
- 4d is called LRU. It evicts the first inserted key.
- 9 and 11: FFmpeg `chromakey` keys on HSV hue. Needs source (`hsvkey` is the HSV filter).
- 11: HeyGen model "trained on 50K hours of internal video data". Needs source.

## case_studies/design_browser_research_agent.md

Clips

- None new in full.
- **gap-loop-goes-back-for-more** (B): plan, fetch, write, score each sub-question, weak ones go back to fetch, the bar drops 0.70, 0.60, 0.50 (3, 4.5).
- **blocked-site-feeds-more-requests** (B): 12 tasks hit one news site, it blocks, pages come back empty, scores fall, the gap detector asks again, a shared limit per domain stops it (9).

Stills

- None needed.

Page faults

- 4.2, 4.3: `netloc.lstrip("www.")` strips letters. `wsj.com` becomes `sj.com`, `wikipedia.org` becomes `ikipedia.org`, so both lookups miss.
- 2: "50,000 x 250 KB = 12.5 TB/day". It is 12.5 GB.
- 5: 50 x 5 KB "exceeds 128K token context limit". 9 puts the same input at ~65,000 tokens.
- 11: cost split "60% LLM, 30% crawling". 10 shows LLM at 95%.
- 4.4: only sentences with `[Source N]` are checked. A claim with no citation passes.
- 9: limiter "reduced ... by 240x". 1,200 in 90 s is 800/min, 800 / 5 = 160x.
- 5: 5 requests/min/domain platform wide. At 2,083 fetches/s that needs 25,000 busy domains each minute.
- 2: "~50,000 concurrent HTTP connections". 2,083 fetches/s x 1.9 s is about 4,000.
- 9: "$45" for 8 iterations. A task is ~90K tokens, about $0.12.
- 4.1: says high reasoning effort. The code sets `temperature` and no effort.

## case_studies/design_chatgpt.md

Clips

- **cancelled-request-leaves-its-reply-for-the-next-user** (A)
  - Heading: 9. Common Pitfalls, Cross-user data exposure.
  - Idea: a reply that nobody read stays on a pooled connection and the next user reads it.
  - Rests on: "A cancelled request left a Redis connection with an unread reply in the shared pool; the next user's request on that connection read someone else's data."
  - Steps: two users, one pool; A sends a read; A cancels; A's reply waits on the line; B takes the same line; B sends a read; B gets A's chat titles; fix drops the line.
  - Numbers: 1.2% of Plus subscribers in a nine hour window (9, 6).
  - Diagram: adds one, none exists.
  - Same idea: check the `database` and `backend` connection pool pages, make it once.
- **closed-tab-keeps-decoding** (B): the user leaves after three tokens, the engine runs on to `max_tokens` and holds the slot, the check and abort free it (4.2).
- **edit-drops-the-cache-after-it** (B): a user edits an old message, KV blocks past that point go, the GPU reads them again (9, 11).

Stills

- 11, branching: a message tree with parent pointers, the active path marked, the cache reusable up to the fork.

Page faults

- 10: KV math uses 100,000 live conversations. 1 sets 10M concurrent at peak.
- 10: "131 TB: more than the HBM of the whole fleet", then the fleet has ~800 TB.
- Three fleet sizes: 2 (720 H100 + 555 B200), 4.7 diagram (1,145), 10 (4,150 B200). 10 also uses 10B messages/month against 500M/day in 2.
- Sandbox: 4.5 says 2 cores, 512 MB, 5 s. 4.8 says 4 cores, 2 GB, 60 s.
- Traffic split: 4.7 says 40/30/20 (sum 90). 8 says 60/30/10.
- 4.1 fills "oldest to newest" after the last 10. 5 says truncate oldest.
- "Two-layer safety" then lists three. Input classifier is 70 ms in 5 and under 10 ms in 11.
- 9: 4,000 tokens to 500 "reducing KV footprint by 87%". Of 15,000 tokens it is 23%.
- 9: "truncated at 3,800 tokens (max_tokens=4,096)". The cap would cut at 4,096.
- 9: an edit costs "the same GPU time as a new conversation". The prefix before the edit stays valid.
- 11: "~2 MB of proxy memory per stream" for a few hundred tokens of text.

## case_studies/design_computer_use_agent.md

Clips

- None new in full. Page shifts between screenshot and click: `button-moves-between-screenshot-and-click` (this list, 4.4 and 9 here).
- **hidden-page-text-becomes-a-command** (B): white text enters the accessibility tree, the agent proposes "Delete Account", the gate holds the click, the fix strips hidden text (9).

Stills

- None needed.

Page faults

- 10: a task lasts 30 s, which gives 52 concurrent VMs. 11 says tasks run 15-30 minutes, 30 to 60 times that.
- 4.2: any description with no keyword is READ and runs. "Place order" has none. "pay" also matches "display".
- 4.2: the WRITE undo window runs after the click, and `_undo_window` only sleeps. No 30 s timeout in the code.
- 4.1: Haiku sees every screenshot and 25% also go to Opus. That is $0.0025 + 0.25 x $0.0125 = $0.0056, not $0.005.
- 2: escalation path is 1,035 ms. Haiku then Opus is 385 + 800 = 1,185 ms.
- 3: the confirm flow logs only the approved irreversible path. 4.5 says every action is logged.
- 2, 10: 4 VMs of 2 vCPU on a 2 vCPU r6i.large. Only memory fits. Firecracker on a non-metal instance needs source.
- 4.3 says max 16 VMs per host. 2 and 10 put 4.
- 4.1: docstring says DCT hash and "distance 0" skips. The code is a mean hash and skips below 5.
- 5: "95% confidence" for AXTree is the constant 0.95 in 4.4, not a measure.

## case_studies/design_copilot.md

Clips

- None new in full. Cancel on keystroke: `keystroke-cancels-the-request-in-flight` (this list).
- **first-rejected-draft-token-ends-the-cycle** (B): 8 drafts, one check pass, the run stops at the first miss, so p 0.70 gives 3.2 tokens, not 5.6. Full clip belongs to `inference_and_decoding` (4.4).

Stills

- None needed.

Page faults

- 4.10: 80 ms per verify and 3.1 tokens a cycle put 40 tokens near 1.3 s, not the 185 ms P50.
- 4.10 code: `current_prompt` already holds the output, the fallback adds `output_tokens` again.
- 4.8 code: `from_end` is ignored, the suffix keeps its far end, not the text next to the cursor.
- 4.11: 2,380 of 2,800 tokens are a fixed header. 4.8 fills all 2,800 with prefix, suffix, tabs, and RAG.
- 2: 400M requests/day, 18.5K/s peak. 10: 3.36B/day, 194K/s.
- 4.8: debounce is 400 ms in the budget, 75 ms elsewhere. "~300ms" cannot hold with 400.
- 10: 243 GPUs with 40% headroom is 340. 405 is 243 / 0.6.
- Inline model: "frontier FIM model" (4.4), 70B (4.10), 13B (7, 10). Draft: 1-3B or 130M.
- Context budget: 1,500 (4.1), 1,700 (4.8 list), 2,800 (4.8 code), 2,048 (4.12).
- P50/P99 targets: 150/600 (8), 95/195 (10).

## case_studies/design_customer_support_bot.md

Clips

- None new in full. Retry of a refund: `idempotency-key-retry` (`hld` list).
- **handoff-window-slides-past-the-order-number** (B): 15 turns, only the last 5 go to the agent, turns 2 and 8 fall out, pulling fields from the whole talk keeps them (9).
- **refund-waits-for-the-word-yes** (B): the model asks to refund, the gate returns "pending", the customer confirms, the call runs once (4.4).

Stills

- None needed.

Page faults

- 4.9: scores 0.1, -0.4, -0.9 at decay 0.8 give -0.47, so the -0.7 threshold does not fire.
- 4.6 code: keyword "sue" is a substring of "issue", so most support messages escalate.
- 4.3 calls the tool `process_refund`, 4.4's map has `initiate_refund`, and an unknown name defaults to READ: no confirm, no audit.
- 4.6 code passes the intent name as the tool name, with no parameters.
- 10: "40% escalated". 4.6 says 13% escalate and 14% leave, 8 says the baseline is 12-15%.
- 4.11: 4 workers at 12 ms each do about 333 events/s, not 6K.
- Anger threshold: 0.8 (4.1), -0.8 (4.5), -0.4 (4.6), -0.7 (4.8). Turn limit: 2, 3, 8.
- 1 says 15 languages. 4.12 says 40+.
- 4.11: the example redacts "card ending in 4242" as a card. Runbook 3 says partial numbers are what gets missed. Needs source.

## case_studies/design_financial_research_agent.md

Clips

- None new in full.
- **wrong-number-passes-because-some-fact-is-close** (B): the check matches a number against any fact within 1%, so net income can stand in for revenue and pass (4c).

Stills

- 4d or 9, story 3: a timeline with fiscal year 2023 for NVIDIA, Microsoft, Apple, and a calendar-year peer as four bars, ends in January, June, September, and December.

Page faults

- 4c: the number regex takes the first letter of the next word as a unit. "5 months" reads as 5 million.
- 4c: comment says zero "skips percentages". `45.6%` becomes 45.6 and is checked.
- 4c: a match ignores concept, period, and company.
- 4a: each table gets the whole page as `bbox`, so the prose of that page is cut away.
- 4d: `rows.sort` on "CQ1-2024" strings puts CQ1-2024 before CQ4-2023.
- 2: 261 GB plus 20% on 5 nodes of 64 GB is 320 GB, with no room for the replica it names.
- 4e: a chunk with no label is PUBLIC, and CONFIDENTIAL chunks pass an external query.
- 4b: says `companyfacts` entries carry `decimals`. Needs source.

## case_studies/design_gpu_inference_platform.md

Clips

- None new in full. Round robin and the prefix: `turn-two-lands-on-a-cold-pod` (this list). Herd on a cold model is a cache stampede, `hld` and `database` lists own it.
- **new-adapter-written-over-the-old-key** (B): a v3 stream swaps out, v4 lands on the same key, the swap back loads v4 and the bill says v3, a versioned key stops it (9).
- **fifth-adapter-takes-the-least-used-slot** (B): four slots fill, a fifth request waits for the step edge, the oldest leaves, the new one loads from NVMe (4.2, 11).

Stills

- None needed.

Page faults

- 2: at least 518 H100s are needed, the fleet and the margin use 200. 10 finds 314.
- 4.2: 70B FP8 sits whole on one H100. 2, 4.5 and 9 run it across 4.
- 4.2 code: 1.5 GB at 5 Gbps is 2.4 s, not 300 ms.
- 4.3: 8 streams divide 224 s by 8 only if the node has 40 Gbps. NVMe to HBM in 2.2 s needs 64 GB/s from a disk that 11 rates at 6 GB/s for writes.
- 9: pages freed between check and allocation add room, they cannot cause the OOM.
- 4.2 says a swap takes one 20 ms step. 11 says a 200 ms pause.
- 4.4: the HPA comments give 80% and 40% thresholds, the YAML has only a 65% target. The code returns scale-up with delta 0 for 2 pods at 81%.
- 4.5: "process-level isolation" for tenants that share one process.
- 4.1: `h % len(pods)` is not consistent hashing.
- 10: the formula divides by target 0.65, the 70B line does not.

## case_studies/design_image_generation_platform.md

Clips

- None new in full. Slot eviction: `fifth-adapter-takes-the-least-used-slot` (this list). Queue overload belongs to `hld`.
- **guidance-pushes-past-the-prompt** (B): per step two predictions come out, the line from blank to prompt is stretched past the prompt by the scale (4.2).
- **sixty-cold-adapters-share-one-disk** (B): 60 S3 fetches fill the write queue, the 10 s timeout fires, a cap of 4 and routing to a node with the file fix it (9, 11).

Stills

- 4.2: vector sketch of `output = unconditional + cfg_scale * (conditional - unconditional)` with scale 1 and 7.5.
- 11 async: sequence of submit, job_id, poll every 2 s or webhook, presigned URL.

Page faults

- 4.2 says FLUX.1-dev "does NOT run true CFG". 5 and 11 size FLUX with a CFG batch.
- 5 puts that batch at 29.6 GB, 11 at about 18.2 GB.
- 4.5 routes FLUX 1024px to A10G (14.8 GB). 2 and 10 size H100s for 1024px.
- 4.1: 8 slots, 5,600 fleet-wide. 10: 16 slots, 11,200.
- 9: 12 GB at 3.5 GB/s is 3.4 s, not 45 s.
- 10: 90 nodes x 15 GPUs is 1,350 H100s, the fleet is 700 to 723.
- 2: 91 PB paid and 7.5 PB free both count all 50M images a day.
- 2: "5M free DAU" is the whole DAU, yet paid users also generate.
- 4.1: an HBM hit costs 80 ms, the same as the VRAM load it skips.
- 9: heading says 1M paying users, text says 500K.

## case_studies/design_legal_ai_platform.md

Clips

- None new in full. The page's ideas are gates and boundaries that a still shows.
- **filter-after-top-k-returns-short** (B): ten chunks come back, the privilege filter removes some, the model gets fewer than ten (4.1 code).
- **real-case-does-not-say-that** (B): a citation passes the exists check, the entailment score against its text is low, it is flagged (4.2, 9).

Stills

- 4.2: decision tree, not found: HALLUCINATED; score 0.85 or more: VERIFIED; 0.70 to 0.84: FLAGGED; lower: UNVERIFIED.
- 4.3: before and after, a fixed-size split cuts an indemnity clause from its cap, a section split keeps it whole.
- 4.4: ladder exact, alias, fuzzy 0.85, with "ACME Holdings Ltd" and "ACME Holdings" meeting at suffix strip.

Page faults

- 2: one top-10 search counted as 10 lookups, so 230 per second should be 23.
- 4.1 and 10 year 1 need about 50 clusters. 2 and 10 size 16 nodes in total, and 10 says "queries all 4 shards".
- 11: any score below 0.85 is FLAGGED_FOR_REVIEW. 4.2 makes below 0.70 UNVERIFIED.
- 4.1: privilege filter runs after `limit=top_k`, so results can be short.
- 10: "35 concurrent reviews at peak" is 0.58 x 60, the average rate, not peak.
- 4.2: docstring says both stages run in parallel, the code runs them in turn.

## case_studies/design_llm_eval_platform.md

Clips

- None new in full. Sample size and noise: `more-samples-narrow-the-band` (this list). Full trace buffer: `full-queue-drops-the-oldest` (`backend` list).
- **new-facts-score-as-a-regression** (B): the knowledge base moves, the expected answers stay, correct new answers score 22% lower (4.3, 9).
- **judge-score-rises-as-users-leave** (B): six weeks of prompt work, judge 0.71 to 0.89, stars 3.8 to 3.1, a held-out set shows it (9, 11).

Stills

- 4.4: decision tree, n under 50: insufficient data; else p < 0.05, size over 0.05 and a drop: block.

Page faults

- 4.5 code scores a failed judge as `.value or 0.0`. 4.2 says "return None, not 0.0".
- 4.4, 5, 11 say Wilson interval, the code computes the plain normal (Wald) interval.
- 4.1: "at most 1 second of trace data is lost", but a batch out of the buffer waits through 3 retries with backoff.
- 1: "100,000 eval runs per day with burst to 500,000". 2 runs 200M online evals a day. Doubt on what "run" means.
- 4.3 selects `input, output` from traces that 2 says store only hashes by default.
- 5: full text adds "10x cost", the same row gives 50 TB against 20 TB.
- 5: single judge $0.001 per eval, 2 and 11 use $0.0015.

## case_studies/design_llm_fine_tuning_platform.md

Clips

- None new in full. Spot notice to saved checkpoint: `spot-notice-to-saved-checkpoint` (`devops` list). Adapter eviction: `fifth-adapter-takes-the-least-used-slot` (this list).
- **short-example-outweighs-long-in-accumulation** (B): each micro-batch takes its own mean, then the means are added, so tokens in short rows count for more (9).
- **lowest-clock-tenant-goes-next** (B): each tenant's clock moves with GPU-hours used, the scheduler picks the lowest, a heavy tenant waits (4.6).

Stills

- 9: train with one chat template, serve with another, exact match 78% to 41% while offline still reads 78%.

Page faults

- 4.2 code calls `model.state_dict()` under FULL_STATE_DICT on rank 0 only. Doubt: the gather needs all ranks, so it would hang; needs source.
- 4.2 code comment says divided loss equals a single-step gradient. 9 says that per-batch mean is wrong for mixed lengths.
- 4.4 `_perplexity` runs on `e["input"]` only, not on the answer.
- 4.5: "~70GB base weights" for 70B that the code loads in bf16, which is 140 GB, on one H100.
- 8: "PASS auto-promotes". 5 rejects auto-promotion and picks manual gates.
- 4.2 orders jobs by submit time plus tier penalty, 4.6 by lowest virtual clock.
- 4.7 platform fee $2, $10 QLoRA, $50 full. 2 charges $10 for 70B LoRA and $100 for full 7B.
- 10 saves "5 min/job" from the weight cache, 11 counts 2 min.

## case_studies/design_llm_gateway.md

Clips

- None new in full. Binary breaker: `breaker-opens-and-tests` (`hld` list). The Lua limiter is a fixed window: `minute-edge-lets-double-through` (`hld` list).
- **full-cache-evicts-the-limit-counter** (B): cache fills one Redis, a counter is dropped and restarts at 0, a tenant bursts, the provider limits the whole gateway. Fix the eviction fault first (9, Incident 1).
- **traffic-share-slides-with-the-error-rate** (B): errors 0 to 8 to 20%, the primary's share goes 100 to 60 to 5%, a binary breaker at 10% does nothing (9, Incident 2).
- **cache-hit-skips-the-output-filter** (B): one poisoned answer is stored, 47 users get it, a scan on read drops it (9, Incident 3).

Stills

- 4.2: number line of thresholds 0.85 poison, 0.88 loose, 0.92 default, 0.95 strict, 0.98 no hits.

Page faults

- 4.4 says token bucket, the Lua code is INCR plus a 60 s expiry, a fixed window.
- 9: LRU is said to evict counters "accessed frequently" before rarely used entries. LRU drops the least recently used first.
- 4.2 diagram hits at "> 0.95", the text and code use 0.92.
- 1: overhead under 10 ms. 4.2 cache lookup alone is 15 ms.
- 2: a 1536-float embedding is 6 KB, the entry is "~3KB", and 30 GB for 10M.
- 4.2 diagram says FAISS, code and 7 use Redis HNSW.
- 4.2 TTL table gives 7 days to template queries, the code comment says not 7 days.
- 9 fix code stores only the response with `setex`, so there is no vector to search.

## case_studies/design_local_first_coding_agent.md

Clips

- None new in full. Rewritten prefix: `one-edit-to-tools-breaks-the-whole-cached-prefix` (this list). Home box and spill: `turn-two-lands-on-a-cold-pod` (this list).
- **small-window-drops-the-system-rules** (B): a 12,000-token request meets a 4k window, the server keeps the newest part, rules and repo map are gone, the agent ignores instructions (9).
- **whole-classes-stay-behind-the-gate** (B): tool messages, tool calls and fenced code stop, paths turn into pseudonyms, only intent leaves (4d, 4h).

Stills

- None needed.

Page faults

- 4h step 7: context reaches 56,000 at turn 44. At 13,800 plus 1,200 a turn it passes 56,000 near turn 37.
- 2: context at turn 35 is 54,000 and leaves out the 250 output tokens a turn. With them it is 62,750, over the 56,000 threshold.
- 9 and 4b: TTFT 13.1 s "by turn 30". The reason given is the session mean of 33,000 tokens. At turn 30 the prompt is 48,000, about 19.6 s.

## case_studies/design_medical_ai_scribe.md

Clips

- None new in full. The pipeline is one pass and the diagram shows it.
- **second-sign-writes-a-second-record** (B): sync write times out, the app shows an error, the doctor signs again, two records land, an async queue and one key stop it (9).
- **eight-patients-become-one-voice** (B): a 2-speaker setting meets a group visit, all patients get one label, their symptoms mix in one note (9).

Stills

- 4.4: gate before the EHR write, signed hash equals note hash and doctor is allowed, else blocked.

Page faults

- 1: note in under 30 s. Transcription alone is 45 s, then 22 s for the note.
- 10: $85,500 + $30,000 is $115,500, the page says $109,200 "matches Section 2".
- 4.1: $0.003 per audio minute on 2M minutes is $6,000 a day. 10 sizes the GPUs at about $1,000.
- 10: "10x scale (500,000 enc/day)" is 5x of 100,000, and $555K of LLM is 10x.
- 10: "Right-sized" $900 to $1,100 a day is below 1,831 GPU-hours at the spot price ($1,185).
- 4.2 code never uses the 0.82 threshold, the closer speaker is always the physician.
- 4.4 `verify` compares a text hash only, never `signature_bytes`, and codes are not in the hash.
- 3 puts transcripts under S3 Object Lock, 4.5 deletes them. Doubt: depends on the lock mode.
- 11 per-note price of $4 to $8 at 400 notes a month is over 10 times the $150 seat in 2.
- 9 flags E10 and E11 in pediatric endocrinology, the code flags E11 in any endocrinology.

## case_studies/design_notion_ai.md

Clips

- None new in full. Filter after retrieval: `filter-after-top-k-returns-short` (this list).
- **revoked-chunks-go-dark-before-they-are-updated** (B): a team space permission changes, its chunks are denied first, then updated 1,000 at a time and come back (4.4, 5).
- **one-edit-re-embeds-one-section** (B): one block changes, only its section is re-chunked, the hashes of the others match and stay (4.4).

Stills

- 4.9: four nested scopes (page, database, team space, workspace) with latency targets under 1, 1.5, 2, and 3 s.

Page faults

- 4.6: up to 500 small collections a node, 4M workspaces. That is about 8,000 nodes, 10 prices 40.
- 10: 8 GPUs at 100M a day each is about 9,300 pairs a second. Peak of 520 queries x 50 is 26,000.
- 2: 8B pages "including sub-pages, database rows", then 25B database rows.
- 4.1 puts a Bloom filter in Redis. 4.3 takes the list of page ids from it, and a Bloom filter cannot list them.
- 4.3 rejects "Separate collections per workspace + row-level security", 4.6 and 5 choose a collection per workspace.
- 4.7 code filters on `allowed_group_ids` only, so a page shared straight to a user never returns.
- 4.4: permission change "must complete within 60 seconds", then "Full propagation: 5-15 minutes".
- 8 runbook 2 and 10 swap in e5-small for text-embedding-3-small. The vectors and sizes differ, so it needs a full re-embed.
- 9: 15M queries x 15 minutes is about 156K across all workspaces, not "workspace-wide" for one.
- 9: "2% of new pages (roughly 1M pages a day at 50M change events)", 50M counts events, not new pages.
- 10 takes a 20% semantic cache saving and does not say how it respects per-user permissions. Doubt.

## case_studies/design_personal_ai_agent.md

Clips

- None new in full. Fence token: `lock-pause-fencing-token` (`hld`). Call then record sends twice: `replay-sends-the-email-twice` (`devops`). Cursor moved before publish: `crash-before-offset-saved` (`hld`).
- **address-from-the-mail-cannot-be-a-recipient** (B): a value keeps the label `external_email` from the body to the send call, and the check refuses it (4f). `personal_and_ambient_agents/` or `llm_security/` may own it.
- **same-mail-in-200-inboxes-is-held-for-all** (B): one normalized hash collects user ids in an hour, crosses 200, and every user's copy is held (4f).
- **epoch-bump-kills-minted-tokens** (B): revoke raises `grant_epoch`, a 5-minute token already issued fails the check (4e).

Stills

- 4e: connector states `healthy`, `needs_reauth`, `paused`, with the token deaths that move them.

Page faults

- 4c: "tokens_per_day: int = 400_000 # about 10x the modeled median of ... 192k". It is about 2x.
- 4b: the lease is 45 s and is extended only between events, a run lasts up to 90 s.
- 9.3: victim costs "at most about $0.35" with the cap. Triage runs before the cap, 5,000 x 1,200 tokens is $0.90.
- 4f: text says strip "numbers, names and URLs", `normalize` leaves names, so each greeting hashes apart.
- 4g: `deliver` marks `unknown` and calls the provider with no commit shown. In one transaction a crash rolls the mark back. Doubt.
- 4i: docstring says about 3 / trials with no failures, this Wilson bound gives about 3.8 / trials.
- 10: the heartbeat row ($259.20) has no 10% frontier share, the other rows do.
- 2 counts daily `watch` renewals, 4a code renews at 40 to 60% of 7 days.

## case_studies/design_rag_pipeline.md

Clips

- None new in full. Post-retrieval tenant filter: `filter-after-top-k-returns-short` (this list, 4.10).
- **raw-scores-let-bm25-decide** (B): summed scores put BM25's 5 to 40 over cosine's 0.2 to 0.9, ranks give each list an equal vote (4.2). `rag_fundamentals/` may own RRF.
- **new-model-queries-miss-old-vectors** (B): same 1,536 dims, the query vector lands in another space, similarity falls 0.82 to 0.31 with no error (9, Incident 1).
- **deleted-contract-keeps-answering** (B): the delete event is dropped, the chunks stay and are cited, a nightly diff removes them (9, Incident 3).

Stills

- None needed.

Page faults

- 10: "the LLM is no longer the dominant line item — the reranker GPU is". LLM net is $2,800, reranker $800.
- 10: saving "driven almost entirely by model routing, not by caching". Cache saves $7,500 a day, routing then saves $7,000.
- 9, Incident 2: 7,368 tokens fit an 8K context, so 3 chunks of 512 are not cut.
- 10: Qdrant is 3 nodes of 64GB (192GB) for 1.32TB of vectors.
- 4.10: tiers are over 50k documents and under 100. 500 tenants on 10M documents average 20,000, in neither.
- 4.10 filters after retrieval, 4.5 and 7 filter inside the search.
- 4.9 docstring promises an AST code split, the class has none.
- 8 runbook 3 abstains under a score of 0.6, 11 gives 0.3 as the floor. Doubt: scales may differ.

## case_studies/design_real_time_translation.md

Clips

- None new in full.
- **stages-overlap-instead-of-queueing** (B): three stages wait for a whole utterance for 2.1 s, then run on 200 ms pieces and speak at 540 ms (4.5a). `voice_agents/` may own it.
- **url-hides-behind-a-placeholder** (B): the URL becomes `[URL_0]`, the sentence is translated around it, the URL returns (4.7).

Stills

- None needed.

Page faults

- 4.5a code sets `_last_partial` only on a final, so each new sentence is compared with the last one and a correction fires.
- 4.5a: VAD threshold 0.5 of full scale RMS. Normal speech is far below that, so most of it is dropped. Needs source.
- 4.5a: "TTS starts while the next partial arrives", the code runs TTS only on a final.
- 3 gives fuzzy-match cosine over 0.95, 4.9 gives 0.97.
- 4.2a code sends below 0.60 to human review, 3 and 4.6 use 0.4.
- 4.2a: 3.1% and 1.8% score below 0.60, 4.6: about 5% score below 0.4.
- 10: "1.7x more expensive" sets all-LLM tokens ($6,000) against the hybrid with infra and staff ($3,528). Models alone give 2.5x.
- 4.9 cache saves $481 of the $3,528 day, but 10 prices all 200M with no cache hits.
- Under 10 characters: 4.1 says about 72%, 9 and 11 say 68%. The 89% with the prior is above the 4.1 table's 79.3%.

## case_studies/design_sales_ai_agent.md

Clips

- None new in full.
- **second-worker-reads-before-the-opt-out-arrives** (B): opt-out lands on the primary, a worker reads the lagging replica and sends, then Redis-first closes the gap (4.2).

Stills

- 4.1: state diagram of the six statuses and the events in `_TRANSITIONS`.

Page faults

- 4.1: from PAUSED only TOUCHPOINT_SENT is allowed. An opt-out there raises, and a late send sets ACTIVE again.
- 4.1: "15+ states", the enum has 6.
- 5: eager replay of 20GB at 50MB/s is about 7 minutes, not 25.
- 5 says Temporal is the right answer at 5M sequences, the design uses Redis and Postgres at 5M, 11 moves at 50M.
- 5: patterns "guarantee zero misses". "please stop messaging me" matches none of the 12.
- 9: "expanded from 8 phrases to 47", the code has 12. Review threshold $10,000, the code uses $50,000.
- 9, drift story: moving the due time to 2am plus 4 days delays a send, it cannot cut the gap to 12 hours.
- 4.2 code: under 100ms is "legally required", 1 says CAN-SPAM allows 10 business days.
- 2: one domain per customer is enough, but the 3x peak is 7,200 a day against a 5,000 limit in 4.5.
- 4.5 rotates at 5% bounce, 8 at 10%.
- 10: hourly batching cuts calls 8x, a prospect makes 12 calls in 42 days, so little to merge.
- 4.2 reads opt-outs from Redis only. A failover that loses a key allows the send. Doubt.
- 4.4 substring check sees "unsubscribe" in a quoted footer too and opts the prospect out. Doubt.

## case_studies/design_synthetic_data_platform.md

Clips

- None new in full. `synthetic_data_generation/` may own both B clips.
- **generator-learns-what-the-judge-pays-for** (B): the judge scores long answers higher, the fleet drifts from 420 to 870 tokens, the trained model pads (9.1).
- **cool-sampling-squeezes-best-and-worst-together** (B): temperature drops from 0.9 to 0.5, 8 answers converge, the margin falls to 0.18 and the disabled check lets pairs through (9.5).

Stills

- None needed.

Page faults

- 4a: entropy is divided by the log of topics already sampled, so 18 of 500 leaves hit evenly reads about 0.98, not under 0.6.
- 4a weights parent nodes by their own names, only leaves are counted, so the top level stays uniform.
- 4a computes weights on each call and never uses RECALC_INTERVAL. 8 and 9.2 describe stale weights.
- 5: blend $0.0007 "frontier for hard domains". Section 10's 30/70 split is Luna and Llama, no frontier. 30% GPT-6.2 Sol gives $0.0053.
- 5: exact hash has "100% false positives for paraphrases". It misses them, false positives are 0 (7).
- 4c scrubs PII from the response only. The prompt and the stage 1 to 4 dead-letter items are stored as they are.
- 4c reads `result.prompt`, `GenerationResult` has no such field.
- 4d never passes TEMPERATURE to the model, and `score_range` equals `margin`.
- 9.1 divides a 1 to 5 score by log of length, so the 3.0 threshold rejects all.
- 9.3: $2.1M to regenerate 170,000 examples at $0.0028 each. Doubt: scope unclear.
- 11: 5,000 human labels a month reach 10K in 2 months, the page switches at 6 to 9.

## case_studies/design_video_generation_platform.md

Clips

- None new in full. Denoising: `many-small-steps-walk-noise-into-data`, guidance: `guidance-stretches-past-the-prompt` (both `ml`).
- **check-passes-before-the-upscale** (B): 720p frames pass the SSIM check, the upscaler then adds flicker that no check sees (9).

Stills

- None needed.

Page faults

- 11, 4.2: "video latent" takes 20 to 70 GB. The 1080p latent in the code (16x240x68x120 floats) is about 125MB.
- 8 runbook 1: the HBM estimate adds that latent term, so it never comes near the 75GB reject line.
- 3 diagram: guidance is `cond+cfg*(cond-uncond)`, the code has `uncond+cfg*(cond-uncond)`.
- 10: 702 pods provisioned, the 3x peak in 1 and 2 needs about 1,400.
- 4.1: each tier has its own sorted set, so `score_boost` orders nothing across tiers.
- 5: 720p upscaled is the chosen default with FVD 108, the target in 1 is under 100.
- 1 targets under $1.00 a job, 10 says $1.43 is "below $1.50 target". Premium SLA is 15 min in 1, 5 min in 3 and 4.1.
- 10: 3 draft jobs share "one 8-H100 pod" in 80GB. The pod has 640GB.
- 5 table: 20 steps at 1080p is 72 s. 20 x 3 s plus 30 s is 90 s.
- 4.4: a name is set only at similarity 0.85 or more, so the 0.80 deepfake threshold never acts.
- 11: a per-user seed cannot vary a video that comes from the cache.
- 9: 4,500 jobs in 3 months at 500K a day is 0.01%, not 0.03%.
- 2 keeps 7-day free videos in Standard-IA, which bills a 30-day minimum. Needs source.

## case_studies/design_voice_cloning_tts_platform.md

Clips

- None new in full. `voice_agents/` may own barge-in and overlapped stages (see `stages-overlap-instead-of-queueing`).
- **next-sentence-is-made-while-this-one-plays** (B): chunk 1 plays at 177 ms while chunk 2 is synthesized, each join gets the last 2 s as context (4.1).
- **barge-in-drops-the-queue-not-the-chunk** (B): user speaks, the chunk on the GPU finishes, queued chunks are dropped (11).

Stills

- 4.1: two lanes over time, synthesis and playback, chunks 0 to 2 offset by one, first sound at 177 ms.
- 4.3: number line of phase, lattice step 0.20 rad, bit 0 at 0 and 0.20, bit 1 at 0.10, largest move 0.10.

Page faults

- 4.3 `detect`: unmarked audio has mean normalised distance 0.25, the threshold is 0.25. About half of unmarked audio passes.
- 4.3: bins 40 to 320 are called 1 to 8 kHz. The FFT covers the whole clip, so for 35 s they are about 1 to 9 Hz.
- 5: watermark "survives transcoding and speed changes". 4.3 and 9 say a time-stretch destroys it, 1 requires ±20%.
- 8 runbook 1 sets `voice:{id}:suspended`, `ConsentVerifier.check` never reads it.
- 4.4 passes `context_audio` to `TTSStreamHandler.stream`, which has no such argument.
- 4.4 `audio_stream` ends after 1.5 s with no text, so a slow first LLM sentence gets no audio.
- 4.2: the token binds an account, not the voice. A recording of another person passes, 1 asks for proof of ownership.
- 4.2 code only warns under 20 dB SNR, the diagram says reject.
- 9: "delete on successful use" of the NX marker would allow replay.
- 10 allows 40 chars for about 210 ms and targets 270 ms, the NFR is under 200 ms at P95.
- 2 scales to 80 A10Gs, 2 itself needs 100 and 10 needs 121 to 150.
- 10: 30 GPUs at 2,400 chars/s is 1.24x average load, not "2x buffer".
- 10: 100K new voices a day against 1M in total (2), samples 45 TB against 5 TB.
- 8 runbook 4: C2PA "not removable by audio processing". 11: re-encoding strips it. An LSB mark would not survive MP3.

## code_generation/code_generation.md

Clips

- None new in full.
- **index-lands-for-the-next-keystroke** (B): this completion runs on LSP and open tabs, the embedding lookup finishes later and feeds the next one (4.4).

Stills

- 4.4: two paths, the sync one (LSP, recency, model, under 100 ms) and the async one (save or debounce, embed, index) feeding the next request.

Page faults

- 4.4 keeps embedding retrieval out of the keystroke path. 5 (both diagrams) and 12 put embedding similarity in the completion prompt.
- 4.1 targets under 100 ms. 14 says sluggish above 200 ms and budgets 132 to 202 ms.
- 14: "keep the suffix tail". The text near the cursor is the suffix head, which the code keeps.
- 4.6 points to "Section 6, Common Pitfalls 4.5". Pitfalls are in 10 and none covers a retry budget.
- 7: today's Copilot has "FIM training on 159GB". Doubt: that is the 2021 Codex figure.
- 12: Copilot "trained only on permissive-license code". Doubt, needs source.
- 12: the 40% vulnerable study is called Stanford. Doubt: NYU, needs source.
- 14: agents solve 20 to 35% of SWE-bench, 6 gives 80.9% on Verified.

## constitutional_ai/constitutional_ai.md

Clips

- None new in full. The preference and reward-model steps belong with `alignment_and_rlhf/`.
- **answer-is-rewritten-one-principle-at-a-time** (B): a harmful answer gets a critique, then a rewrite, then the next principle, the pair becomes training data (5, SL-CAI).

Stills

- None needed.

Page faults

- 6 example: bleach and ammonia are said to make chlorine gas. They give chloramine vapour. Needs source.
- 6: human labelling of 1M takes "3+ months at 50 annotators", the walk below gets 2.5 weeks of labelling.

## context_engineering/context_engineering.md

Clips

- None new in full. The page already carries `edited-tool-breaks-the-cache` (6).
- **compaction-block-takes-the-place-of-old-turns** (B): history goes to a summary call, a signed block returns and replaces those turns, a leftover turn ahead of it gets a 400 (6).

Stills

- 6, provider compaction: the `messages` array before and after, old turns swapped for one block, newer turns kept after it.

Page faults

- 5: moving tools after retrieval is said to shrink the cached run to 3,000. System plus few-shot stay together, so 5,000.
- 6 "tools sit before the system prompt" in the cached prefix, the 5 layout puts system first.
- 6 `build_context` never counts tool tokens, so the budget check can pass an overfull request.
- 14 calls 6k to 31k of a 37k context the "peak attention zone". That is its middle.
- 12 budget gives output about 15%, 10 and 13 say reserve 20 to 30%.
- 4 takes "1M queries/day" from section 1, which says 10 per second, about 864k.

## context_windows_and_long_context/context_windows_and_long_context.md

Clips

- **queries-stay-and-keys-travel-the-ring** (A)
  - Heading: 6, Ring Attention.
  - Idea: each GPU keeps its queries while key/value chunks move one hop per step, until every query saw every key.
  - Rests on: "Every GPU still does full attention *for its own slice of queries* — it just borrows the keys and values a chunk at a time instead of holding them all."
  - Steps: 1M tokens cut into 8 slices / each GPU holds its Q, K, V / scores own Q on own K, V / K, V move one GPU on, Q stays / scores the visiting chunk / repeat, each meter fills by 1/8 / all keys seen, no GPU held the whole set.
  - Numbers: 1M tokens, 8 GPUs, 125K each, KV 40 GB per slice over all layers against 320 GB whole (walk example). Do not show "40 GB per hop per layer", see faults.
  - Diagram: adds to the text block in 6.
  - Same idea: none. `ml` `chunks-go-round-the-ring-twice` is all-reduce.
- **squeeze-all-hands-or-only-the-slow-ones** (B): interpolation slows every RoPE pair and blurs neighbours, YaRN slows only pairs that never finished a turn (6). `positional_encoding.md` may own it.
- The RoPE rotation clip belongs to `foundations_and_architecture/positional_encoding.md`.

Stills

- 6, every token: stacked bars at 2K, 32K, 128K, weights 140 GB fixed, KV 10.7, 171.8, 343.6 GB on top.

Page faults

- 6 ring: 320 KB a token covers all 80 layers, so "320 GB per GPU per layer" is 80 times too high.
- 5: sliding window 1K to 8K is given as 8x work and 1K to 128K as 128x. The table above it gives 33x and 512x.
- 14: files are 200 tokens each, then 20 files are 20K and 50 files are 100K.
- 14: the needle test builds about 40K tokens, the failure was at 60K to 100K.
- 6 picks long context when "Latency is important", 9 when "Latency is not critical".
- 2: cost grows "exponentially". 3 says quadratically.
- 4.2: "r_{-5}: 5 positions before" against "Positive = j is behind me".
- 12: RoPE scores "naturally decay with distance". 4.3 shows distance 2 below distance 1 and wrapping.
- 12: YaRN extends "without retraining", then needs a few hundred steps.
- 6: a 2K cached request saves "~$0.006". At $2/1M the whole prefill is $0.004.

## data_flywheels_and_continuous_learning/continual_learning_and_test_time_memory.md

Clips

- None new in full.
- **surprising-token-writes-more** (B): a memory reads a stream, an expected token barely changes it, a surprising one writes hard and keeps writing by momentum, decay fades old entries (6.8). Same idea: maybe `state_space_models_and_linear_attention.md`.
- **slide-toward-base-until-the-gate-passes** (B): alpha moves from 1.0 down, retention recovers, stop at the first pass (6.5). The text sketch in 5.4 mostly shows it.

Stills

- 6.6, null-space projection: 2D vectors, a kept key, the raw edit with a part along it, the projected edit at a right angle.

Page faults

- 14 suites score 0 to 1 but `min_gain` and `max_drop` are 1.0 or 2.0. The target can never pass and retention can never fail.
- 10 Pitfall 1: `base[s] - 1.0` is the same unit fault if scores are fractions.
- 6.10 `choose_home`: any stable fact corpus up to 1 billion tokens goes to the prompt.
- 5.1: "each step to the right is slower, more durable". Per-sequence test-time memory sits right of a store that lasts days.

## data_flywheels_and_continuous_learning/data_flywheels_and_continuous_learning.md

Clips

- None new in full.
- **random-slice-finds-what-the-scorer-misses** (B): a scorer lights up known failure types only, a 10% random draw lands on a type it never scores (6.2).
- **halve-the-effect-four-times-the-test** (B): the noise band shrinks as conversations pile up, a 1-point gain needs 32,607 per arm against 3,546 for 3 points (6.6). Check `ml` `peeking-finds-a-false-win`.
- **daily-batches-push-out-the-rare-intents** (B): each day's fine-tune holds only recent types, escalation and compliance skill fades (10, Pitfall 7).

Stills

- 14 Implementation: line of overall resolution, 70, 74, 81, 89 by month, target 90.

Page faults

- 14 Decision 2: "3,500 per-arm samples takes 17 days at 50% split". At 2,000 a day a 50/50 split takes 3.5 days (6.6 says so). 17.7 days is the 10% canary. The bi-weekly argument and the last Interview Discussion Points rest on it.
- 14 Decision 2: bi-weekly "allows 2.5 test cycles per month".
- 14 Decision 4: 50 golden examples a slice makes one example 2 points, so a 2-point gate trips on noise (doubt).
- 8.3 calls 80/20 uncertainty and random "standard". 6.2 and 14 use 60/30/10.

## deployment_and_mlops/deployment_and_mlops.md

Clips

- None new in full.
- uses **breaker-opens-and-tests** (`backend` or `hld` list), at 14 circuit breaker: 30 s window, over 10% trips, one probe after 60 s.
- **one-long-request-takes-all-47-down** (B): a 70B INT4 memory bar at 78 of 80 GB, a 20K-token request asks 6 GB, every in-flight request dies (6, Pitfall 8).
- **slower-answers-need-more-rooms** (B): same 46 QPS, latency 0.8 s to 2.4 s, in-flight 37 to 111, replicas 3 to 9 (6, Little's law).
- **four-stages-each-slow-once-in-a-hundred** (B): requests pass four gates, 4 in 100 are red at the end, not 1 (6, percentiles).

Stills

- None needed.

Page faults

- 14: 61% of volume on self-hosted Llama. 40% of requests need over 32k tokens and the code sends those to Sonnet, so 60% is the ceiling. The code also sends only short "classify" prompts to Llama.
- 14 Pitfall 1: says the 9-token integral is classed simple. The code's `has_math` already holds ∫ and blocks that branch.
- 14: P60 similarity 0.91 cannot give ~40% above 0.95. Fewer than 40% are above 0.95.
- 6: "a 14x burn rate for one hour consumes a month of budget". One hour of 720 at 14x is about 2%.
- 6 OOM: 8B "lands at 84% — inside the CRITICAL alert band". CRITICAL is over 85%.
- 6 Little's law: "Use p95, not p50", and the walk sizes on p50 800 ms.
- 6 percentiles: "600 + 2,200 - 600 = 2,200 ms". The other stages at p50 add 100 ms, so about 2,300.
- 14 breaker: half-open sets `_opened_at = None`, which lets all traffic through, not one probe.
- 14 metrics vs Q: quality SLA is under 1%, the validation Q allows under 5%.

## diffusion_language_models/diffusion_language_models.md

Clips

- None new in full.
- **surest-cards-turn-first** (B): a row of six [MASK] cards, each pass proposes all, only the most confident stay up (5.1, 5.3). The 5.1 text sketch already shows the steps.
- **one-unmask-makes-every-cached-key-stale** (B): one mask becomes a word and every position's key changes, block diffusion freezes finished blocks (5.5, 5.4).
- **fewer-steps-reach-deeper-into-the-ranking** (B): a ranked confidence bar list, T=32 takes the top 8, T=8 takes the top 32 and a bracket breaks (6.3, 14).
- **shared-draws-cancel-in-the-difference** (B): two noisy ELBO needles jitter apart, with shared draws they jitter together and the gap holds still (4.3, VRPO). Same idea: `ml` `same-test-rows-cancel-the-shared-noise`.

Stills

- 6.1: two curves of mask probability against t, linear and 1 - cos(t x pi/2).

Page faults

- 6.3 sampler: `unmask_frac` is applied to the still-masked count, not to L. Run of the same arithmetic: 100 of 256 positions are still [MASK] after 32 steps (cosine), 103 (linear). The walk "sum of all fracs = 1.0, 256 tokens committed" does not describe the code.
- 14 adaptive sampler: early stop at step 8 force-fills 177 of 256 by argmax in one pass (same arithmetic), worse than the "broken" T=8.
- 6.1, 4.2, 8.2: cosine "spends more time near t=0 and t=1". 1 - cos is flat only near t=0, and it does not "race through the middle".
- 6.3 cosine widths are widest at the first steps. The code comment says it "front-loads fewer commits early".
- 6.3: the walk says the schedule fixes the count. Above it, "early steps might commit only 2-4".
- 3.3, 6.2: the 1/t weight cancels the masked count only for a linear schedule. The code corrupts with cosine by default.
- 6.2: calls small t the "harder" case. Fewer masks leaves more context.
- 14 Step 1: L/T = 8 called the "general-purpose default". 8.3 gives that name to L/4.
- 14 Step 1: 3.4x "consistent with" Mercury's 5-10x.

## embeddings_and_similarity_search/embeddings_and_similarity_search.md

Clips

- None new in full.
- uses **big-hops-then-small-hops** (`database`), at 5 HNSW and 6 layers.
- uses **nearest-point-in-the-next-cell** (`database`), at 5 IVF and 6 nprobe.
- uses **first-numbers-search-all-numbers-rescore** (`ml`), at 4.3 two-stage.
- **near-miss-takes-the-probability** (B): three far negatives leave the positive at 0.999993, one close "Berlin" sentence cuts it to 0.73, loss 0.000007 to 0.313 (4.2).
- **filter-after-search-returns-nothing** (B): top 100 come back, the 1% filter removes all of them (12).

Stills

- 6 metrics: the point q and d1, d2, d3 on a plane, with the three winners marked.

Page faults

- 6 PQ: "~96 bytes (24 × uint8)". 24 uint8 are 24 bytes. 12 uses 96 to 192 subquantizers.
- 6 metrics table: dot product "When magnitude encodes relevance (OpenAI embeddings)". OpenAI text-embedding-3 vectors are unit length (needs source).
- 4.3 text block: 64 dims "~5% quality drop". The table below gives ~90% retained.
- 14 `validate_matryoshka_ordering`: compares old and new model vectors by cosine. The page says different training runs live in unrelated coordinate systems.
- 14: HNSW-PQ memory counts 12.8GB of codes, no graph links (256 bytes a vector at M=32 is another 12.8GB).
- 14 diagram: BM25 only scores the dense top 200, so a keyword-only match never enters the "hybrid" merge.
- 5 HNSW: "At Layer 0, explore neighborhood to find exact nearest". HNSW is approximate.

## error_analysis_and_eval_design/error_analysis_and_eval_design.md

Clips

- **flag-pile-holds-the-false-alarms** (B): 1,000 traces split into 115 bad and 885 clean, the judge catches 104 and wrongly flags 76, so 180 flags stand for 115 failures (6.8). Near `base-rate-forces-false-alarms-apart` (`ml`).
- **bad-document-turns-two-steps-red** (B): retrieval fails, generation summarizes the wrong text, blame walks back to the first red step (6.9).
- **seats-go-to-the-tail-then-weights-shrink-them** (B): the floor lifts OCR from 4 to 12 seats, re-weighting scales each count back by 4/12 (6.2).

Stills

- 6.8 correction: a count tree for 1,000 traces (115 bad, 885 clean, 104 true flags, 76 false).
- 6.2: paired bars, proportional seats 62/25/9/4 against floor seats 47/25/16/12.

Page faults

- 14: "re-weighted, it is almost entirely an OCR-pipeline problem". Re-weighting scales OCR by 4/12, so its 9 of 14 become about 3 of 8. The share of OCR falls.
- 14: "The last two blocks of 20 added one code and then zero". The listed counts are 38 at 80, 41 at 100, 41 at 120: three codes, then zero.
- 6.9: "three of the four 'generation failures' disappear". The naive count above has generate 3, and first-blame keeps 1.
- 5 funnel shows 1 LLM judge and "5 instruments". 6.6 says two modes need reading comprehension, and 14 ships two judges.
- 14: "double-rate 120 traces ... with a third engineer adjudicating" against "Fleiss' kappa across three raters". 6.7 gives the 0.572 run as 60 items.
- 14: corrects 18% with the dev rates 0.90/0.914. The held-out rates 0.89/0.90 give 10.1%, not 11.5%.
- 6.6 code: the malformed-JSON assertion only counts braces, and reads `answer`, while F7 is in the tool-call payload.
- 6.10: "400 users a day would keep getting wrong answers". 38% of 400 is 152.
- 4.3: "about four orders of magnitude" between $0 and $0.30. A ratio to zero has no size (doubt).

## evaluation_and_benchmarks/evaluation_and_benchmarks.md

Clips

- **shared-questions-cancel-out** (A)
  - Heading: 6, How Precise Is a Benchmark Score.
  - Idea: pair two models question by question, and only the questions where they differ carry the gap.
  - Rests on: "the same 4 points become solid, because the questions both models got wrong cancel out of the difference."
  - Steps: two bars, 71% and 67%; each gets ±6.4; bars overlap; open both into 198 cells; line the cells up; grey out cells where both agree; a few stay lit; interval of the gap shrinks from ±9.0 to ±2.9.
  - Numbers: page gives n=198, SE 3.3, ±9.0 unpaired, ±2.9 at correlation 0.9. Cell counts (about 132 both, 8 only A, 1 only B, 57 neither) are mine, derived from 0.9.
  - Diagram: adds; the section has text blocks only.
  - Same idea: none found.
- **same-hits-slide-down-the-ranks** (B): relevant chunks move from ranks 1,2,4 to 3,4,5 and context precision falls from 0.917 to 0.48, while the plain 3 of 5 stays (4.4).
- **swapped-order-changes-the-verdict** (B): the same pair runs twice, verdicts split, 65% stay and flips lean 30 to 5 to slot one (4.5).
- **small-weekly-drops-never-trip-the-check** (B): each run is 1% below the last, the 3% check against the previous run stays quiet, the total passes 10% (6, DriftDetector).
- uses **draw-k-runs-any-against-all** (`llm` list) for pass@k at 4.2.

Stills

- 6 kappa: stacked bar, 0.596 chance, 0.184 earned, headroom 0.404.
- 4.5 cascade: one bar each for 10,000, 2,000, 4,500 and 1,500 units.

Page faults

- 14 `RegressionDetector`: `drop = baseline - current` for every metric. False positive rate going 22% to 14% blocks the release, and a rise passes.
- 14 same class: per-language baseline is read as `aggregate["{lang}_{metric}"]`, which is never written, so that check never fires.
- 14 Block 1 judges claude-sonnet-5 with claude-opus-5. Block 3 calls a same-family judge BROKEN.
- 6 `DriftDetector` compares only with the previous run, so the 1% weekly drift the section warns of never alerts.
- 6 A/B: "Drop it and you get ... n = 4 p(1-p)/delta^2". Dropping z_beta from the formula above gives about 7.7 p(1-p)/delta^2.
- 6 A/B: a win rate against 0.5 is a one-sample test. The two-sample formula asks about twice the comparisons.
- 6 A/B: "Click-through A/B test: ~200-500 samples per variant often sufficient". The page's own formula gives thousands for a binary click rate.
- 6 `LLMABTest.report`: ties count against B, so A 300, B 400, ties 300 reports B at 40% as a significant result.
- 6 BLEU walk: 7 matched words in 3 chunks give 4 matched bigrams, but p_2 = 5/8 (doubt).
- 6 error bars: correlation 0.9 is close to the largest that 71% and 67% allow (0.91), so "plausible" is doubtful.
- 14: 100 clean snippets beside 2,000 others is 5%. Pitfall 2 asks for 20%.
- 14 Pitfall 1: "Python 3.12 walrus operator". The walrus arrived in Python 3.8.
- 5 diagram gates at 2%, 14 blocks at 3%, 6 blocks at 5%.

## faiss_deep_dive/faiss_deep_dive.md

Clips

- **survivors-move-down-and-ids-point-elsewhere** (A)
  - Heading: 6.10 Removal, updates, and the renumbering.
  - Idea: in a flat index the id is the row position, so one removal shifts every later row under the wrong document.
  - Rests on: "The vector formerly at position 2 is NOW AT POSITION 1."
  - Steps: four rows at 0 to 3; a table maps doc to position; remove row 1; rows below slide up; table still says 2 and 3; a search hits doc C's slot and returns doc D; replay with IVF ids 100, 200, 300, 400; 200 goes, the rest stay.
  - Numbers: 6.10 code. Case study: 12,000 deletes, 31M wrong rows.
  - Diagram: adds; 6.10 has code and a table.
  - Same idea: none found.
- uses **filter-after-search-leaves-four** (`database`) at 6.8, with 2% selectivity and k'=500.
- uses **nearest-point-in-the-next-cell** (`database`) at 5.3, and **big-hops-then-small-hops** (`database`) at 6.4.
- **table-once-then-only-lookups** (B): the query builds a 4x4 score table once, then each code costs four lookups, 1.43 against 3.44 (5.4).
- **new-category-piles-into-one-cell** (B): frozen centroids, the corpus grows from 10M to 40M, one list swells past 10x the mean (6.3).

Stills

- 4.11 factory string: already a text diagram. None needed.
- 8.3: none needed.

Page faults

- 5.6 "Bytes scanned/query": the formula beside it gives 37.6, 18.8, 9.5, 1.3, 0.9, 0.3 MB. The table says 117, 58, 29, 3.7, 2.4, 0.6 MB, about 3x.
- 5.6: "between SQ8 and PQ96, a 43x memory cut". 776 to 104 bytes is 7.5x. 43x is Flat to PQ64.
- 6.8: probing 48,832 candidates "is strictly worse than brute-forcing their own 500K vectors". 48,832 is a tenth of 500,000. 12 repeats it with 50,000.
- 14: nprobe 64 of 262,144 lists covers about 9,800 of 40M vectors, so a 0.05% tenant expects about 5 hits, not 10 (doubt: tenant data can cluster).
- 14 uses nprobe 64 of 262,144 (0.024%). 10 and 12 give 1% to 10% of nlist as the usual band.
- 6.1: "a float64 corpus ... costs an extra 614 GB". The float32 copy is 307 GB. 614 GB is the float64 size (doubt).
- 12: 1B vectors on 64 GB "with the codes on disk". 1B x 24 bytes is 24 GB, which fits (doubt).
- 5.2 says the trailing r re-scores "exactly". 4.5 says it uses the same PQ codes.
- 6.4: "efSearch must be at least k ... returns fewer". FAISS may raise ef to k itself (needs source).

## fine_tuning/domain_adaptation.md

Clips

- **alert-fires-and-the-rate-halves** (B): MMLU falls to -5.2 at step 7,000, the rate drops 8e-5 to 4e-5, the line climbs to -2.8 and ends at -2.1 (6.4, 14).
- **general-batches-pull-the-drift-back** (B): at 100% domain every step pushes one way, one batch in twenty pushes back (6.2). Doubt: no number at 0% mix.

Stills

- 6.1 schedule: one plot of cosine down, re-warm to 0.5x, 1x and 2x, re-decay, beside the flat line at 3e-5.
- 5 forgetting risk: the ladder has no numbers and needs none.

Page faults

- 5 diagram: 10B to 100B tokens on 8 A100 for a 13B model in "1-5 days". The page's 6ND at 40% MFU gives about 90 days for 100B. 6.3 says "1-3 days" for 8B, where 100B needs about 56.
- 6.4: "evaluating only at the end would have surfaced it after four days of GPU time". 6.3 rebudgets the run to about 35 days.
- 6.1: "Why CPT uses higher LR than SFT" under CPT 5e-5 to 1e-4 and LoRA tuning 1e-4 to 3e-4.
- 4 and 6.4: LoRA means "forgetting is impossible". The adapter changes the output, and 6.4 measures 0.3 points of loss from the LoRA phase.
- 14: JSON compliance "41% with prompting alone on the base model". The results table gives 41% to GPT-4 and 38% to the base model.
- 6.5: ordinary English at 1 token a word, and a 1.1 threshold to extend. Common tokenizers run near 1.3 on English (needs source).
- Forgetting limit is 4% (6.4), 5% (6.4 item 6, 12) and 10% (10 pitfall 4, 12).

## fine_tuning/fine_tuning.md

Clips

- None new in full. LoRA path, merge and NF4 belong to `lora.md` and `qlora.md`.
- **eight-micro-batches-then-one-step** (B): four rows go forward and back, the gradient box fills, after the eighth the optimizer steps once (6). Near `short-example-outweighs-long-in-accumulation` (`llm` list).

Stills

- None needed.

Page faults

- 4.3: full fine-tune of 7B is "~56GB". 4.2 counts 12 bytes a parameter of optimizer memory, and 14 counts 16, which give about 98GB and 112GB for 7B.
- 4.3: double quantization "is worth roughly one extra GB of activations" on 7B. The sum above it saves 0.33 GB.
- 6 LLaMA 3 format, "must match exactly": one newline after `<|end_header_id|>`. The template has two.
- 4.3: QLoRA "no quality loss". 14 Q&A: "1-3pp accuracy loss vs. LoRA".
- 12: continued pre-training "~1e-5". `domain_adaptation.md` gives 5e-5 to 1e-4.
- 14 Q&A: rank 64 "adds ~2% of 7B". 6 table says about 0.8%.

## fine_tuning/instruction_tuning.md

Clips

- None new in full.
- **pad-id-mask-eats-the-only-stop-token** (B): pad equals eos, the mask by id turns the real terminator to -100, the model finishes and starts a fake turn (6, terminator).
- **packing-pushes-eval-past-the-last-step** (B): 300 padded steps shrink to 59 packed steps, the eval mark at 200 falls off the end (6.4, 6.5).

Stills

- 6.5 packing: five rows of 2,048 slots at 19.5% use beside one packed row at 97.7% with 48 pad slots.

Page faults

- 4 and 6.3 present 4.3 against 3.8 as "The LIMA finding" (chart title "LIMA effect"). The numbers are those of the 14 case study, which calls itself a composite.
- 4: "~13 tokens per example between the thinnest and thickest". 6.1 table: Mistral 4, Alpaca about 26, so 22. 13 is LLaMA-3 to Alpaca.
- 6.1 LLaMA-3 template: one newline after `<|end_header_id|>`. The template has two (needs source).
- 14 code keeps `eval_steps=200`, which 6.4 shows never fires.
- 6.4 code: `apply_chat_template` on the base `Meta-Llama-3-8B` tokenizer. The base model ships no chat template, so it raises (needs source).

## fine_tuning/lora.md

Clips

- **only-b-moves-on-the-first-step** (B): B is zero so the output equals the base, the first backward pass gives A no gradient and B some, then both move (6.1).
- **input-squeezes-through-sixteen-numbers** (B): 4,096 numbers shrink to 16, widen to 4,096, scale by 2, add to Wx, then the side path folds into W (6.1, 6.5).

Stills

- 6.3 rsLoRA: scale against rank 8 to 256, two lines, alpha/r falls 4 to 0.125, alpha/sqrt(r) falls 11.31 to 2.
- 6.4 ablation: bars Wk 70.0, Wq 70.4, Wv 73.0, Wo 73.2, Wq+Wk 71.4, Wq+Wv 73.7, all four 73.7.

Page faults

- 6.3: "alpha = 2r convention" pins the scale at 2.0 "so a rank sweep needs no LR retuning". The worked example shows the raw sum grows with r and stays flat only when alpha is fixed. At alpha=2r it grows 4 times from r=8 to r=32. `fine_tuning.md` 4.2 and 12 say the same.
- 6.1: "4096× difference". The full LoRA path costs 262,144 FLOPs against 536,870,912, which is 2,048.
- 12: vLLM keeps the active adapter "in GPU SRAM". Adapter weights sit in GPU memory, not SRAM (needs source).
- 14: r=16 gives 93% format adherence on the holdout in decision 2, and 91.0% in the tradeoffs and results.

## fine_tuning/peft_methods.md

Clips

- None new in full.
- **same-strip-once-or-at-every-layer** (B): prompt tuning adds ten vectors at the input, prefix tuning adds its own ten to keys and values in each of 32 layers, 40,960 against 2.6M (6.2, 6.3).

Stills

- 6.6 DoRA: one weight column as an arrow, LoRA turns the direction, the scalar m sets the length.

Page faults

- 10 pitfall 2 and 12: prefix tuning is not gated on model size. 12 LoRA vs prefix: large scale ">10B, where prefix tuning becomes competitive".
- 12 PEFT for inference: vLLM adapters cost "effectively zero inference latency with LoRA (merged at load time)". `lora.md` 6.5 gives 10-30% on prompt time for unmerged adapters, and hot-swap does not merge.
- 6.7 spectrum: spread "~500×" from "~0.001%". The 4 and 6.7 tables give 97.6× from 0.0059%.
- 12 switching cost: "primarily in data preparation", then "no reformatting cost".
- 14: per-domain accuracy "88-91%". Results give returns 87.1%.

## fine_tuning/qlora.md

Clips

- None new in full.
- **tile-unpacks-multiplies-and-is-thrown-away** (B): one block of 4-bit indexes crosses the bus, looks up 16 values, takes its scale, multiplies as BF16, and is dropped (5).
- **optimizer-state-steps-out-to-cpu-and-back** (B): a long batch fills the card, the 8-bit states move over PCIe in about 1 ms per 16 MB, then return for the update (6.3).

Stills

- 6.1: the 16 NF4 levels and 16 even levels as ticks from the page's list. The ASCII strip draws too few ticks in both rows.

Page faults

- 6.1: INT4 even levels from -1 to 1 are listed with a 0.0. Sixteen even steps of 0.133 have no zero.
- 6.1: weights "follow N(0, 1) after per-block normalization". Absmax scaling puts every weight inside -1 to 1, so they cannot be N(0, 1).
- 14: batch 2 is "limited by activation memory" at 512 tokens, with a peak of 40GB on an 80GB card.
- 14: without checkpointing, 18-24GB of activations cause OOM. With 37GB of weights and scales that totals about 61GB of 80GB.
- 12 instability: double quantization "reduces the quantization constants' error". It quantizes the constants to 8-bit, so it adds error.
- A page event costs about 1 ms (4, 6.3), 5-10 ms (12 paged) and 10-30 ms (12 trigger).
- 5: NF4 decodes 4x faster than BF16 on a memory bound. Measured bitsandbytes 4-bit inference is commonly slower (needs source).

## foundations_and_architecture/attention_mechanisms.md

Clips

- None new in full. Uses **running-max-rescales-old-sum** (`cuda` list) for online softmax. The page's three-token example at 3 and 6.x gives the numbers.
- Uses **big-scores-make-softmax-one-hot** (`ml` list) for sqrt(d_k) and **attention-is-tiled-never-stored** (`ml` list) for tiling.
- **first-four-stay-while-the-window-rolls** (B): tokens fill the cache, four sink tokens pin, each new token pushes the oldest of the window out (5, 6 SinkKVCache).
- **latent-is-kept-keys-are-rebuilt** (B): each token stores 576 values, a read widens them to K and V of 32,768 (5 MLA).

Stills

- 6 GQA: 8 query heads wired to 2 key-value heads, beside 8 to 8 and 8 to 1.

Page faults

- 6: MHA at 320 GiB of cache "does not fit on an 8xH100 node once weights are resident". 14: the same one user "barely fits 8x H100".
- 5 tile size: M is 20MB, the whole chip, while the tile must fit the 192 KiB of one SM. With per-SM M the formula gives about 14, not 128.
- 5: HBM accesses fall by M/d, which is about 80,000 with the page's M. 12 says "typically 5-10x". The FlashAttention bound has M/d² (needs source).
- Pitfall 3: without `is_causal`, "future tokens to attend to past". The fault is past tokens attending to future ones.
- 6 `flash_attention_reference`: `causal=True` reaches a `pass`, so the function is not causal.
- 12 sqrt(d_k): gradient is near zero "everywhere except the maximum". 3 shows 1.2e-05 at the maximum too.
- 14: tensor parallel across 8 GPUs and pipeline parallel with "10 layers" of cache per GPU, on the same 8 GPUs.
- 14: target is 50 users, the result is 24, and it "meets the revised requirement". Only the time budget was revised.

## foundations_and_architecture/foundations_and_architecture.md

Clips

- **fact-hops-one-window-per-layer** (A)
  - Heading: 6, Sliding Window Attention, information propagation through layer stacking.
  - Idea: a token cannot look past its window, but a fact reaches it by moving one window forward in each layer.
  - Rests on: "Layer 2: Token at position i sees positions [i-2W, i]  (because tokens at i-W already saw i-2W)"
  - Steps: eight tokens, a fact sits on T2 / layer 1, T5 reads T2 / layer 1, T8 reads only back to T5 / layer 2, T8 reads T5 and gets the T2 fact / reach grows W, 2W, 3W / Mistral 4,096 x 32 layers.
  - Numbers: W=3 toy with the page's [i-W, i] rule (derived). W=4096, L=32, span 131,072, context 32K.
  - Diagram: adds to the full and windowed mask grids in 6.
- **long-prompt-is-cut-and-decodes-slip-between** (B): an 8,192-token prefill holds others for about 600 ms, four chunks of 2,048 give a turn each 150 ms (14). Full clip fits `inference_and_decoding`.
- **skip-path-product-grows-until-rows-sum-to-one** (B): HC gain over layers climbs near 3000, doubly stochastic mixing holds it near 1.6 (6.7).
- Temperature bars: the 5 chart shows it. See **temperature-lifts-the-losing-classes** (`ml` list).

Stills

- 6 parameter count: one block as a bar, attention 41.9M (19.2%) against MLP 176.2M (80.8%).

Page faults

- 14: the sum says 500 RPS "needs on the order of 25 pods". The diagram has 3 pods and the results claim 520 RPS at lower cost.
- 14 decode: each GPU loads "all 70B weights" in 20.9 ms. With TP=4 each GPU holds and reads 17.5GB.
- 14 pitfall 2: an AllReduce moves about 200MB a layer. A decode step carries 8,192 values a token, about 16KB.
- 14 metrics: 320 against 1,280 concurrent sequences. The code and pitfall 3 give 753 and 1,507.
- 5 embedding diagram: "subtract the man→origin direction, add the woman→origin direction". Those two signs give king + man - woman.
- 5 data flow: ids [15496, 995] for "Hello world" are GPT-2 ids, shown for Llama 3 (needs source).
- 6 sliding window: positions "max(0, i-W)..i-1", but the W=3 mask counts the token itself among the 3.
- 6 MQA, GQA block: 688GB against an 80GB card is "impossible by two orders". It is under 9 times.
- 7: LLaMA 1 is "Chinchilla-optimal training". 6 shows its 7B model at 7 times over.
- 13: Flash Attention "saves 2-4x memory". 6 shows 134x less for the attention matrix.

## foundations_and_architecture/positional_encoding.md

Clips

- **both-arrows-turn-and-the-gap-stays** (A)
  - Heading: 5, RoPE: Rotation in 2D Pairs.
  - Idea: query and key each turn by their own position, so their score sees only how far apart they sit.
  - Rests on: "The inner product depends only on (n-m), not on m or n separately."
  - Steps: query and key arrows point the same way, score 4.0 / query turns to position 5, key to 8, score 1.96 / move both to 0 and 3, same gap / jump to 1000 and 1003, same gap / move to 2 and 9, gap opens, score 3.52 / the fast pair moved most, the slow pair barely.
  - Numbers: four pairs, speeds 1.0, 0.1, 0.01, 0.001, scores 1.964890 and 3.516271 (walk in 5).
  - Diagram: adds beside the rotation matrix block in 5.
- **squeeze-all-hands-or-only-the-slow-ones** (B): PI slows all 64 pairs 8x, NTK slows pair 0 not at all and pair 63 8x, YaRN sorts them into three bands (5).
- **long-prompt-flips-the-factors-and-the-cache-dies** (B): a request passes the trained length, `long_factor` takes over, keys cached under `short_factor` cannot be used again (6 LongRoPE).

Stills

- 5 YaRN: 64 pairs as one bar in three parts, 21 untouched, 25 blended, 18 fully interpolated.

Page faults

- 5 says the sinusoidal dot product depends on |m-n| "but NOT for long distances", and 2 says it depends on both m and n. 12 shows it is a sum of cos((m-n)θ), so it depends on m-n only.
- 6 `ntk_scaled_rope_freqs` docstring: "highest frequency components in RoPE (small θ_i, large i)". Small θ is the lowest frequency, and the two Effect bullets are swapped. The 5 table has pair 0 at 1.00x and pair 63 at 8.00x.
- 12: NTK "scales all frequencies uniformly in log-space". The 5 table stretches them from 1.00x to 8.00x.
- 6 `apply_rope`: the docstring rotates neighbours (2i, 2i+1), `rotate_half` pairs dim i with dim i + d/2.
- 6 `position_interpolation`: the scale is (L-1)/(len-1) for any length, so a prompt shorter than L is stretched over all of L.
- 4.1 table: RoPE training "None (applied at inference)". RoPE is applied in training too.
- 12 lost in the middle: ALiBi gives middle tokens high penalties because they are far from both ends. The penalty grows with distance from the query, so the start gets the highest.

## foundations_and_architecture/state_space_models_and_linear_attention.md

Clips

- **delta-rule-rewrites-one-key-and-leaves-the-rest** (A)
  - Heading: 6.5 The Delta Rule.
  - Idea: a gate fades the whole state and plain adding mixes old with new, the delta rule replaces one key's value only.
  - Rests on: "`S += outer(k_t, v_t)`, which *accumulates* the new value on top of the stale one and leaves the\nread to average the two"
  - Steps: state holds capital = Paris and a second fact / "capital is Lyon" arrives / plain add: the read gives half Paris, half Lyon / gate: Paris fades, so does the other fact / delta rule: read the old value for this key / take it out, write Lyon / the other fact is untouched.
  - Numbers: beta 1 overwrites, beta 0 writes nothing (6.5). Second fact made up.
  - Diagram: adds to 6.5, which has code and a formula only.
- Uses **fixed-state-cannot-give-back-the-exact-clause** and **pairs-merge-until-every-prefix-is-known** (`ml` list, `state_space_models.md`).

Stills

- 3.5: two bracketings as boxes, N x N scores (17,179,869,184 entries) against a 128 x 128 summary (16,384).

Page faults

- 6 `ChunkwiseLinearAttention`: the einsum gives (b, t, h, s), so `.tril()` masks head against s, not t against s. The block is not causal.
- 8.1: Mamba's 1.074e10 ops (d_model 2560) is set against 1.407e14 (d_model 4096), "13,000x". At 2560 on both sides it is 8,192x.
- 2 and 5.5: a 7B Transformer's cache against a "comparably-sized" Mamba with d_model 2560, the Mamba-2.8B width the page names.
- 5.3 diagram: "(A1,B1)o(A2,B2)". 3.4 defines (A2,b2) o (A1,b1) as step 1 then step 2, so the diagram order is reversed.

## foundations_and_architecture/training_dynamics.md

Clips

- **small-adds-stop-moving-the-sum** (B): 1,024 gradients of 0.01 added one by one in BF16 stall at 4.0, the true sum is 10.24, FP32 reaches it (Pitfall 2, stall derived).
- **late-data-meets-a-falling-rate** (B): new data arrives mid run, cosine has already lowered the rate, WSD still sits at peak, then decays (4.1, 12).
- **one-loud-direction-is-levelled-before-the-step** (B): Muon orthogonalizes the momentum matrix so no direction rules the update, embeddings stay on AdamW (4.3).
- **qk-clip-scales-the-head-back-after-the-step** (B): a head's max logit passes 100, W_q and W_k shrink by the same share, the next step starts under it (4.3).
- Uses **long-gradient-is-shortened-not-turned** and **scaled-loss-lifts-tiny-gradients-and-a-blowup-halves-it** (`ml` list), **big-scores-make-softmax-one-hot** (`ml` list).
- Spike and rollback: see **rollback-redoes-the-steps-after-the-spike** (this list).

Stills

- 8 batch table: progress per step against batch size, rising then flat past the critical batch (1 to 3M tokens for GPT-3 class).
- 6 logit growth: one attention block with the three places marked, QK-norm on q and k, soft-cap on the N x N scores, QK-Clip on the weights after the step.

Page faults

- 14 quality filter drops any document with over 30% non-ASCII characters, which drops Chinese, Arabic or Hindi text. The page's mix has multilingual data.
- Pitfall 2: the error sum uses 0.01/128 a add. The rounding step follows the running sum, and a one by one BF16 sum of 1,024 x 0.01 stalls at 4.0 (order of the reduce matters, doubt).
- 6 warmup walk "Run the §14 config" applies cosine. 14 says the run uses WSD with decay at step 220K.
- 6: 2,000 warmup steps match max(1000, 2384) = 2384 "to within a rounding". They differ by 384.
- Pitfall 3: 70B comment gives 5,000 warmup steps. `recommended_warmup_steps` gives 7,000 (100 per billion).
- 14 rolls back to step 51200 to recover. 6 says clipping is why the run recovered in 600 steps, and the 5 chart shows the loss falling back with no rollback.
- 14 rollback: "200 steps lost", but 51342 - 51200 = 142.
- 14: a final gap of 0.03 loss is put down to 200 wasted steps out of 238K (doubt).
- 12: critical batch is where "the gradient noise scale equals 1". The usual statement is batch about equal to the noise scale (needs source).

## guardrails_and_content_safety/guardrail_evaluation_and_operations.md

Clips

- **one-language-goes-dark-and-the-average-barely-moves** (B): the pt-BR block bar sinks to 0.03% at a vendor move, the global line shifts 0.04 points, per-language panels show it months later (14).
- **shadow-log-never-sees-the-new-allows** (B): only would-blocks are written, a message the old policy stopped and the new one lets through leaves no line (6.4).
- **weights-bring-the-sample-rate-back** (B): the band near the threshold is over-sampled, the raw rate is far too high, each pick grows to the messages it stands for (6.2).
- **quiet-weeks-walk-the-threshold-one-way** (B): the weekly retune drops the threshold on each quiet week (6.6). Do not make before the direction fault below is settled.
- Cost against threshold: the 5 chart shows it. See **threshold-slides-to-the-cost-ratio** (`ml` list).

Stills

- 6.4: one request into incumbent and candidate, four outcomes, `new_block` and `new_allow` marked, only the incumbent answers the user.

Page faults

- 6.6: tightening "produces no counter-signal", but it blocks more people and they are the ones who complain. It is loosening that gives only false negatives. 2 has the ratchet running toward loosening, 6.6 toward tightening.
- 14: the seven shares and rates give a weighted block rate of 0.37%, the page says 0.31%.
- 14 shadow: 412,000 pt-BR requests in 9 days, but pt-BR is 264,000 a day (about 2.4M in 9).
- 14 shadow: 3,180 new blocks on 412,000 make the block rate about 0.79%. 0.47% counts only the 61% that are violations.
- 14: the pt-BR set "matched §4.2" with 35% boring negative. 4.2 gives 10%.
- 6.3: 0.30 and 0.70 differ by "more than two full grid steps". The step is 0.20, so it is two.
- 6.2: `BANDS` is said to set over-sampling "relative to its traffic share", but `take` is a fixed count per band.

## guardrails_and_content_safety/guardrails_and_content_safety.md

Clips

- **unsafe-token-arrives-and-each-guard-reacts-late-or-at-once** (B): a 300 token answer streams, the token head cuts at the bad token, the sentence gate up to 20 tokens later, a whole-answer classifier after all 300 (4.6). The ASCII shows when each decides.
- **max-of-the-parts-flips-to-the-guardrail** (B): beside the model the checks cost nothing, a 500 ms to 2 s grounding check becomes the longest bar (5).
- **every-turn-passes-and-the-conversation-does-not** (B): three harmless turns go through a per-message check, the window-wide check blocks (12).
- Uses **one-threshold-two-overlaps** (`ml` list) for the sweep in 6.

Stills

- 12 RAG: one pipeline with four check points, query, ingestion, retrieved chunks, output.
- 12 fail-safe: score line with two cuts, pass, human review, block.

Page faults

- 6: `user complaints / total blocks` is called "a lower bound" on FPR. The denominators differ: 1 complaint on 160 blocks is 0.6%, the FPR is 0.10%.
- 6: a team tuning on complaints "will keep tightening, because silence reads as success". Tightening blocks more people, so complaints rise.
- 12 and the Q&As after 14: tune to a 0.1% target on 1,000 or "at least 500" labels. The deep dive shows 500 can only bound it at 0.6%.
- 14: Llama Guard at "50ms". 8 and 12 give 100-200ms.
- 4.2 and 10: tau 0.7 gives 10/9,800 = 0.102% FPR, already over the "<0.1%" target that the text calls achievable.
- End of page: the "Quick-reference decision table" (LoRA, ONNX, domain shift) is not about guardrails.

## inference_and_decoding/constrained_decoding_and_structured_outputs.md

Clips

- **mask-grows-the-fourth-choice-into-the-first** (A)
  - Heading: 6.8 Decoding the renormalization.
  - Idea: the mask drops the illegal tokens and softmax hands their share to the survivors, so a 3% token wins.
  - Rests on: "Deleting tokens does not delete their probability — softmax redistributes every bit of the removed mass\nonto the survivors, in proportion to what those survivors already had."
  - Steps: text so far is `{"age":` / five bars: quote, null, "N/A", 3, 42 / grammar allows digits only / three bars go to zero / their mass is held, 95% of the whole / two bars stretch to fill / `3` is picked at 60%.
  - Numbers: 0.5945, 0.2671, 0.0889, 0.0296, 0.0198, then 0.5987 and 0.4013, boost 20.2x (6.8).
  - Diagram: adds to the table in 6.8.
  - Same idea: **schema-masks-the-illegal-tokens** (this list). Make this one.
- **forced-text-lands-off-the-token-edge-and-healing-steps-back** (B): jump-forward appends the only legal string with no passes, its end splits a usual token, the engine backs up one token and the model emits the seam again (6.5).
- **stack-counts-braces-that-a-depth-limit-cannot** (B): braces push and pop as tokens arrive, the regex lowering stops at its fixed depth, the stack goes on (3, 6.3).
- **retries-fail-on-the-same-documents** (B): independent retries predict 25 manual documents, the hard scans fail each time and 4,800 pile up (14).

Stills

- 6.2: a small DFA with one token such as `":{"` drawn as one arrow across three states.

Page faults

- 14: +11% GPU cost is put at $4,100 a month, so the base is about $37,000 a month for 4 x A100. Too high by a few times (needs source).
- 6.1 table: "The loop bound on line 132". The page shows no line numbers.

## inference_and_decoding/inference_and_decoding.md

Clips

- Uses **long-prompt-stalls-every-stream** (`mlops` list) at 4.11; this page: 32K prompt, 30 ms to 1,800 ms, 512-token chunks. Covers **long-prompt-is-cut-and-decodes-slip-between**.
- Uses **finished-sequence-frees-its-slot-at-once** (`ml` list) at 4.4; this page has the numbers (outputs 50, 120, 300, 2000; 17.7 and 51.5 tok/s).
- Uses **each-token-reads-all-weights** (`cuda` list) and **one-weight-read-serves-the-whole-batch** (`ml` list) at 6 roofline.
- 4.3 has a clip already (`<!-- clip kv-cache -->`); no new one.
- **shared-start-is-stored-once-in-the-tree** (B): requests with one system prompt walk one radix tree path and add only their tail (4.9).
- **kv-reservation-sits-empty-until-pages-come-on-demand** (B): contiguous max-length reservation against blocks taken as tokens arrive (4.4; `vllm_deep_dive` owns paging).
- **flatter-row-lets-more-tokens-past-the-cut** (B): temperature changes which tokens top-p and min-p keep (4.2; near **nucleus-shrinks-when-the-model-is-sure**, `ml`).
- **penalty-on-a-negative-logit-must-flip** (B): dividing a negative logit by 1.3 raises it (4.2).

Stills

- 6 roofline: tokens per second against batch size, ridge at batch 156, KV memory wall at 30 to 40. No chart.

Page faults

- 4.3 13B and 7B walk: 800 KB per token times 4,096 is 3.36 GB (10^9), the page uses 3.125 GB. Batch 16 gives 26 + 4 + 53.7 = 83.7 GB, above 80, so "batch 16 ... exactly at the edge" is wrong. 7B: 2.15 GB per request, not 2.0, so 28 requests, not 31. The page itself warns about mixed units.
- 4.3 and Q: 100 users at 8K times 320 KB is 268 GB, not "256GB". "70B would cost 2.56 MB/token": 8 times 320 KB is 2.62 MB.
- 4.4 and 6: 70B BF16 weights are 140 GB, the walk runs them on one A100 80 GB. Doubt: maybe a two-GPU setup that the page does not state.
- 4.11: 32K tokens in 512 chunks is 64 steps, the diagram ends at step 63. 64 steps at 20 to 70 ms is 1.3 to 4.5 s, the page says TTFT about 2,000 ms, 10% overhead. Doubt.
- 4.12 bucketing: batch [50, 1200, 200, 60] padded to 1,200 is 1,510 of 4,800 useful, so 69% wasted, not 75%.
- 5 eviction diagrams: kept token counts (4+128+128) do not match "~10GB of 40" for 131,072 tokens. Doubt.
- Q beam search says it "guarantees a higher-probability final sequence than greedy". Beam search does not guarantee that. Doubt: needs source.
- 2 quotes "$25/hr" at 50 tok/s and "$2/hr" at 600 tok/s: needs source.

## inference_and_decoding/kv_cache_optimization.md

Clips

- **first-four-stay-while-the-window-rolls** (A; named B on an earlier page, make it A here)
  - Heading: 6.7 StreamingLLM and 6.11.
  - Idea: a plain sliding window works until it first drops position 0, then output breaks; keeping the first 4 tokens costs no extra memory.
  - Rests on: "works fine for the first ~2048 tokens of every"
  - Steps: window fills with tokens / quality line stays flat / window slides past position 0 / attention dump is gone, output turns to repeated tokens / rewind, pin 4 sink tokens, window 2044 / slide again, line stays flat / middle tokens still drop.
  - Numbers: window 2048 = 4 + 2044 (6.11). Cache 0.31 GiB at 1,024 tokens for any stream length (6.7).
  - Diagram: adds to 5.3 and 6.11.
- **pruned-once-then-the-amendment-arrives** (B): SnapKV picks tokens in the first window and freezes, a clause added later is not kept, recall 94% against 99% (14, Pitfall 4).
- **kv-blocks-step-down-to-host-ram-and-back** (B): blocks leave HBM for host RAM and return on a hit, 640 MB in 13 ms, instead of a new prefill (6.12).
- **per-request-eviction-splits-the-shared-prefix** (B): two requests prune one system prompt differently, so it can no longer be shared (Q12).

Stills

- 6.12: the four tiers have an ASCII list with bandwidth; no new still needed.

Page faults

- 5.2 says about 7 requests fit at 8K (20 GB headroom), 6.2 code prints 4 (12 GB after a 5% reserve). 5.2 does not say it skips the reserve.
- 5.3 says StreamingLLM keeps "~2-5%"; 6.7 computes 0.78% at 128K, and section 4 says 80-95% saved.
- Section 4 says H2O saves 50-75%; 6.5 gives a 20% budget, which is 80% saved.
- 6.1 mixes units: "41 GB" and "40 GiB" for one request, 180 GB headroom against 320 GiB need in 14 ("1.8x short" is 1.9x).
- Q17 says 131 GB is "close to the 250GB headroom". It is about half.

## inference_and_decoding/sampling_and_decoding_strategies.md

Clips

- **swapped-order-loses-the-fourth-token** (A)
  - Heading: 6.3, Sampler ordering.
  - Idea: the same T and top_p keep 4 tokens or 3, by which step runs first, and a deleted token cannot come back.
  - Rests on: "Same (T=2, top_p=0.9) parameters; genuinely different candidate sets."
  - Steps: five bars 0.50, 0.30, 0.15, 0.04, 0.01 / lane A: T=2 flattens to 0.364, 0.282, 0.199, 0.103, 0.052 / running sum passes 0.9 at token 4 / lane B: cut first, sum passes 0.9 at token 3 / token 4 deleted / T=2 runs on 3 bars / raise T in lane B: token 4 stays gone.
  - Numbers: from the walk in 6.3.
  - Diagram: adds to 6.3.
  - Same idea: Pitfall 3.
- Uses **temperature-lifts-the-losing-classes** and **nucleus-shrinks-when-the-model-is-sure** (`ml` list) at 6.1 and 6.2.
- Uses **length-penalty-flips-the-winner** (`ml` list) at 6.7, **penalty-on-a-negative-logit-must-flip** (this list) at 6.4.
- **surprise-error-widens-and-narrows-k** (B): Mirostat moves k 40, 41.8, 42.7, 42.1, 40.7 (6.6).
- **mask-after-the-cut-leaves-nothing** (B): top-p keeps only tokens that the grammar then forbids (6.9).
- **batch-neighbours-flip-a-near-tie** (B): a different sum order swaps the top two logits at T=0 (6.8; near **arrival-order-changes-the-sum**, `ml`).

Stills

- 6.4 DRY penalty against repeat length (0.80, 1.40, 4.29, 22.98, 215.51) against the n-gram step: a line chart with a log axis, or keep the table.

Page faults

- 14 adds DRY on a vLLM deployment; the page's own vLLM parameter list (7, 11) has no DRY. Needs source.
- 14 says frequency penalty stops phrases that "recur across many turns". Engine penalties may count only the current completion. Needs source.
- 7: llama.cpp default order runs temperature last, after top-p and min-p; 6.3 and 13 say temperature must come first. The page calls it Order B and does not say which advice wins for llama.cpp.
- Q11 and its title say beam search "guarantees" higher sequence probability than greedy. It does not. Needs source.

## inference_and_decoding/speculative_decoding.md

Clips

- **first-rejected-draft-token-ends-the-cycle** (A; the full clip, named B on the copilot page)
  - Heading: 5.1 Draft-and-verify pipeline, 5.2 Rejection sampling.
  - Idea: the draft writes 5 tokens one by one, the target checks them in one pass, the first reject throws away the rest and the target writes one token in its place.
  - Rests on: "discard x_i and all subsequent draft tokens"
  - Steps: prefix "The capital" / draft appends of, France, is, Paris, "." one at a time / one target pass lights all five / a die rolls against p/q for each in order / four turn green / "." turns red and drops / a correction from max(0, p-q) takes its place / next cycle starts.
  - Numbers: q and p for one position from 5.2 (0.50 and 0.30 for "of", kept 60%).
  - Diagram: adds to 5.1.
  - Same idea: copilot case study, `llm` vLLM speculative section.
- **shortfall-goes-to-the-correction** (B): the mass the draft got right and the mass it missed stack back to p for each token (6.1, the table shows it).
- **wrong-first-guess-keeps-the-other-branch** (B): a chain loses all after one miss, a tree takes the second branch (5.3, Q6).
- **guesses-settle-left-to-right** (B): Jacobi passes refine all positions until two passes agree (5.5).
- **draft-batch-grows-with-the-crowd** (B): 512 sequences make 2,560 draft positions, 7.5 ms on a 20 ms step (6.9).

Stills

- None needed.

Page faults

- 5.3: the tree has 8 candidate nodes (of, in, France, the, Europe, is, lies, Paris), the text says 6.
- 6.1 code: the bonus token is sampled from `target_probs[-1]`, but `target_probs` has K rows, so that is the last drafted position again, not K+1.
- 6.9: 10 tokens in "2 speculative rounds" cannot take 215 ms against a 200 ms baseline; 2 target passes are about 40 ms plus draft time.
- 14: the check of 2.56x measured decode speedup leaves out draft cost. With the page's c=0.2 and K=5, E/(1+Kc) is 1.50 (code) and 1.02 (chat).
- 6.9 comment says vLLM passes the target temperature to the draft; 7 says `draft_sample_method` is greedy by default. Needs source.
- 6.9 monitor: thresholds 0.3 (docstring), 0.4, 0.25 and 0.45 elsewhere; `_disabled` is set but never returned, so K stays above 0.
- 14 says K rose to 5-6; the monitor has `max_k = 5`.
- 14 cost reduction 68% with 3x throughput is 67%. Design says K goes to 0 above batch 32 while serving 540 RPS. Doubt.

## inference_engines/inference_engines.md

Clips

- **turn-two-lands-on-a-cold-pod** (A; named B on an earlier page, make it A here)
  - Heading: 6, The Router Tier.
  - Idea: round-robin sends each turn to a replica without the prefix; prefix routing fixes it, and pure affinity then piles one tenant on one replica.
  - Rests on: "The prefix cache lives in one replica's GPU memory. It is not shared."
  - Steps: 8 replicas / turn 1 to replica 3, prefills 2,000 tokens / turn 2 to replica 5, prefills again / turn 3 to replica 1 / rewind, route by prefix: all turns hit replica 3 / a hot tenant fills replica 3, seven idle / past a threshold the router sends by shortest queue.
  - Numbers: 8 replicas, 2,000 tokens, 1/k hit rate = 12.5% (page).
  - Diagram: replaces the text block of turns.
  - Same idea: `mlops` pages reuse it.
- Uses **finished-sequence-frees-its-slot-at-once** (`ml` list) at 5 and Q continuous batching; **each-token-reads-all-weights** (`cuda` list) at 6 bandwidth ceiling; **long-prompt-stalls-every-stream** (`mlops` list) at Q chunked prefill.
- **tensor-split-stops-twice-in-every-layer** (B): 160 syncs for one token with TP=2 against 1 with PP, 2.56 MB against 0.016 MB (6).
- **more-slots-only-slow-each-user** (B): 70 to 140 sequences, tokens per second stay, each user drops from 50 to 25 (6, Little's Law).
- **weights-plus-cache-overflow-the-card** (B): the per-GPU bar passes 80 GB at 50 users (6, the text sum shows it).

Stills

- 6 GPU memory planning: stacked bar of 70 + 16.8 + 3 GB against the 80 GB line.

Page faults

- Q right-sizing: "P95 < 500ms" with 128 output tokens cannot hold at the page's 77 decode steps a second; 128 tokens take 1.7 s.
- Q prefix caching says SGLang has a "2-5x advantage" on tree-shaped work; 4.4 says there is no published band for shared-prefix chat.
- 4.3 says the llama-server default port is 9931. Needs source.
- Pitfall "fragmentation" says paged KV memory runs out at 40% average use; 4.1 and the PagedAttention Q say waste is near zero. Doubt.

## knowledge_distillation_and_model_merging/knowledge_distillation_and_model_merging.md

Clips

- Uses **forward-kl-spreads-reverse-kl-picks-one** (`ml` list) at 4.1 on-policy.
- Uses **temperature-lifts-the-losing-classes** (`ml` list) at 6.
- **student-meets-a-state-the-teacher-never-wrote** (B): one own token leaves the teacher's path and errors pile up; on-policy scores the student's own path (4.1).
- **rare-kept-entries-collide-less** (B): DARE zeroes 90% of two deltas, scales the rest by 10, overlap falls from 100% to 1% (4.2).
- **trim-then-elect-then-average** (B): TIES walk on five weights (6). Fix the numbers first, see faults.
- **chord-cuts-inside-the-circle** (B): the midpoint of two vectors is shorter than either, the arc keeps length 1 (4.2).
- **loud-input-flips-the-prune-order** (B): 0.90 on a quiet input scores 0.045, 0.20 on a loud one 0.600 (4.3, Wanda).

Stills

- None needed.

Page faults

- Typical T: 6 says "T=2-4 for classification, T=4-20 for language model distillation"; Q1 and Pitfall 6 say the reverse.
- 6 TIES example: "keep top 60%" of five values keeps three, the page keeps two; in model A the +0.2 should stay.
- 4.3 2:4 example: group [0.3, 0.1, 0.8, 0.5] keeps 0.3 and 0.8; the two largest are 0.8 and 0.5.
- 14 Phase 3 calls Wanda "structured pruning" that removes 20% of attention heads and gets 6.4B of 8B. 4.3 defines Wanda as weight pruning, and heads are only part of the weights.
- 14 war story applies KL on GPT-4 logits; 4.1 says no hosted frontier model exposes the full distribution.
- 4.1 pipeline diagram puts alpha on KL; the 4.1 formula puts alpha on CE. The text warns only about the code in 14.
- 14: $0.15 a query on 4x A100 is $7,500 a day; the GPUs cost a few hundred dollars a day. Doubt.
- 14 accepts "90% quality retention", its own table shows 95-97%. Doubt.

## llm_caching/llm_caching.md

Clips

- Uses **cache-stampede-one-refill** (`hld` list) at Pitfall 7; this page adds: duplicates give different answers that race to write.
- Uses **one-edit-to-tools-breaks-the-whole-cached-prefix** (this list) at 4.3 prefix match and Pitfall 4; here the edit is a timestamp at token 500.
- **lower-tau-lets-wrong-answers-in** (B): the cut slides 0.95, 0.92, 0.85, hits 18, 32, 55%, wrong answers 4, 25, 163 (6, the table shows it).
- **escalation-finds-the-big-cache-cold** (B): cheap tier stays warm, the rare call to the big tier pays a write of $0.625 against a $0.0125 read (Q cascade).
- **older-entries-outlive-the-fact** (B): a fact changes, entries made before it still serve until their TTL ends (6).

Stills

- 6 semantic cache: line chart of precision, recall and hit rate at tau 0.95, 0.92, 0.85.

Page faults

- Stampede waste: 10 computes $0.833 per expiry, the Q says about $1.25 on the same numbers.
- 14: "Monday morning ... weekend policy changes before the TTL refreshes" cannot happen with a 6 hour TTL.
- 14 cost model counts 20% cache writes on one shared prefix at 500K requests a day; steady traffic keeps a 5 minute entry warm, so writes should be near zero. Doubt.
- 4.3 walk rounds Claude's cached prefix down to vLLM's 16-token blocks (6,992 of 7,000). Needs source for the provider rule.

## llm_ecosystem_and_landscape/llm_ecosystem_and_landscape.md

Clips

- None. Model lists, price tables and licences; nothing changes over time.

Stills

- 6 break-even: line chart of monthly cost against utilization, flat rent $3,384, API line to $4,576, they cross at 74%.

Page faults

- Break-even volume: Q1 and 9 say self-host above 10M tokens a day. At $0.88 per 1M that is about $264 a month against $3,384 rent.
- Q break-even needs about 7.3B tokens a month on 2x H100; 6 gives that pair 5.2B at full load, so it never breaks even.
- Threshold: 6 says above $10,000 a month self-hosting almost always wins; a Q says move above $20K a month.
- Additional Q: "below 50M tokens/day (self-hosting A100 costs ~$30K/month ...)"; 6 prices an H100 at $2,160 a month.
- 6: "Output is priced 2-6x higher than input across this table"; the table runs from 1x (Llama serverless) to 8.3x (Flash-Lite).
- 5 quadrant: the text puts self-hosted "far left", the chart places them right of gpt-6-luna, Haiku and nano.
- 14 benchmark code prices every candidate at gpt-5.6-luna rates, so the cost column cannot compare models.

## llm_observability_and_monitoring/llm_observability_and_monitoring.md

Clips

- Uses **choose-the-trace-at-the-end** (`hld` list) at 6 and the first Q.
- **green-latency-while-answers-get-worse** (B): latency and errors stay flat for three weeks, hallucination goes 4% to 8% (10, pitfall 2).

Stills

- 10 pitfall 6: before and after, six loose log lines against one trace tree with a shared ID.

Page faults

- 6 `QueryDriftDetector` alerts when the mean distance exceeds 2 x std. Healthy distances sit around their own mean, so it needs mean + 2 x std.
- 10 pitfall 1: 2.3 TB at $23 per TB and $0.10 per GB is about $280, the page says $40K a month.
- 10 pitfall 4: the judge ran "synchronous", then "the scoring queue backed up"; a synchronous call has no queue.
- 14 diagram names gpt-6-luna as the LLM provider; the results move 30% of traffic from gpt-6.2-sol to gpt-6-luna.
- 6 OTel code reads `response.headers` on the parsed chat completion for TTFT, on a call that does not stream.
- 14: a g5.xlarge for the safety model at $200 a month looks low. Needs source.

## llm_ops_platforms/llm_ops_platforms.md

Clips

- Uses **alias-moves-model-stays** (`ml` list) at 4.4 and the 6 rollback.
- **bayes-picks-the-next-trial-from-the-last** (B): a surrogate fits the finished trials and aims the next one, hyperband stops the bad ones at epoch 3 (6, Q sweep).

Stills

- 6 grid against Bayesian: bars of epochs spent, 1,800, 200, 130.

Page faults

- 5 registry diagram uses Staging and Prod stages; 4.4 says stages were deprecated in MLflow 2.9 and aliases replace them.
- Q on Datadog: "2,847 tokens at a cost of $0.0023"; the 5 trace tree prices the same call at $0.0116.
- 14 trace: 100 embedding tokens cost $0.000013; at $0.02 per 1M it is $0.000002.
- 14 alert: "$0.50 (10x normal)"; normal is $0.0078 a request, so $0.50 is about 64x.
- 6 LangFuse code imports `langfuse.decorators`; the observability page says SDK v4 uses `get_client` and `observe` from `langfuse`. Needs source.
- 14 fine-tunes `text-embedding-3-small`; OpenAI offers no embedding fine-tuning. Needs source.

## llm_routing_and_model_selection/llm_routing_and_model_selection.md

Clips

- **escalation-finds-the-big-cache-cold** (A; named B on an earlier page, make it A here)
  - Heading: 6.6 Routing Against the Prompt Cache
  - Idea: a rarely chosen tier sees the shared prefix too seldom to keep it cached, so it pays the write each time.
  - Rests on: "prefix stays warm on tier i iff lambda_prefix x w_i > 1 / TTL"
  - Steps: one tenant sends 1 request a minute / router splits 70, 25, 5 / Haiku arrivals every 86s refresh its entry / Sonnet every 240s barely keeps it / Opus every 20 min finds it gone / pays the write again / cold $0.0200 against warm $0.0008.
  - Numbers: 4,000-token prefix, 300s TTL, from 6.6.
  - Diagram: adds three timelines to 6.6.
  - Same idea: `llm_caching.md` (cascade Q).
- Uses **breaker-opens-and-tests** (`hld` list) at 9, 14 Fallback.
- **threshold-recut-keeps-the-premium-share** (B): scores slide down as harder queries arrive, the fixed 0.6 line passes 21%, a recut at 0.48 passes 35% again (war story).
- **confident-wrong-answer-passes-the-check** (B): high logprob, wrong fact, no escalation (Q logprob).
- **cascade-wait-breaks-the-latency-budget** (B): 150 ms cheap, then 400 ms mid, past a 500 ms SLA (6.5).

Stills

- 6.3: line of cost per query against escalation rate, crossing all-Sonnet at 95%.

Page faults

- War story title says the threshold is "too low"; queries scored 0.54 under a 0.6 cut went cheap and the fix lowers it to 0.48, so it was too high.
- Pitfall 2: with 90% routed cheap only 10% goes premium, yet upward misroutes are "10% of all traffic", so every premium route was wrong.
- Pitfall 7: 2,500 tokens exceeds "the cheap model's context window"; the page's cheap models have about 1M.
- 5 quadrant: Sonnet at [0.45, 0.72] lands in "Ideal but rare" (top left).
- Additional Q: canary routing "uses the same users on both models (interleaved, not split)"; a canary splits live traffic. Doubt.

## llm_security/agent_identity_and_authorization.md

Clips

- Uses **each-hop-asks-for-a-smaller-token** (`backend` list) at 5.1, 5.2 and 6.2; this page adds the audience check that bounces a forwarded token.
- **shared-key-takes-forty-agents-down** (B): revoking one leaked key stops all 40 instances, one identity each stops only number 17 (10 pitfall 1).
- **issued-token-outlives-the-revoke** (B): identity is disabled, new exchanges fail, the token already out still works until its 5 minutes end (4.4, Q).

Stills

- None needed, the two sequences and the three-identity chart cover it.

Page faults

- 6.2 output prints "alice -> specialist-agent -> orchestrator-agent"; the 6.4 code reverses the chain and gives orchestrator before specialist.
- 6.2 "actual output" shows "expired at 1787770472, now 1787770572"; the code raises only "expired at N".
- 4.5: "Whose intent was this? `sub` on the token (or the innermost `act.sub` in a chain)"; the innermost actor is the first delegate, not the user.
- 10 pitfall 1 fix passes `client_secret=None` to `exchange_token`, which sends it as basic auth and sets up no mTLS. The call would fail.

## llm_security/llm_security.md

Clips

- **unopened-email-waits-for-a-question** (A)
  - Heading: 7, EchoLeak (CVE-2025-32711)
  - Idea: the attack sits in the data and fires later, on an unrelated question, with no user action.
  - Rests on: "When Copilot later pulled that email into its RAG context to answer an unrelated question, it followed the attacker's instructions and exfiltrated internal content"
  - Steps: crafted email lands / nobody opens it / days later the user asks something else / retrieval puts the email in the context / instructions and data sit in one token row / the model follows the email / internal files leave.
  - Numbers: CVSS 9.3, from 7.
  - Diagram: adds to the 5 attack surface map.
  - Same idea: 4.1 indirect injection, RAG Q in 12.
- **request-limit-never-sees-the-token-burn** (B): 60 requests a minute stays flat while tokens per request go from 800 to 208,000, 748.8M an hour (10.7, the block shows it).
- **each-defense-divides-the-hits** (B): 100 hits become 14, 1.4, 0.14, never zero (6).

Stills

- 8 strictness: bars of daily cost for strict, moderate, minimal under the two cost ratios, the lowest bar moves from strict to minimal.

Page faults

- 6 sanitizer flags base64 runs of 50 characters or more; the page's own base64 example is 44, so it passes.
- 6 output filter matches AWS keys as `AKIA` plus 20 or more characters; an access key ID is `AKIA` plus 16.
- 14 war story fix checks for `TENANT_CONFIG_V1` in the output but never puts that sentinel in the system prompt.

## llm_security/privacy_and_data_governance.md

Clips

- Uses **restore-without-replay-brings-erased-chunks-back** (`mlops` list) for 14: live delete in 3 days, 35-day backups, replay ledger.
- Uses **one-loud-record-is-cut-before-the-noise** (`ml` list) for 6.3 DP-SGD.
- **vault-token-goes-out-and-the-real-value-comes-back** (B): detector marks name and card, vault gives stable tokens, model and logs see tokens, fulfillment swaps back (6.2, Q7).

Stills

- 14 deletion latency: one time bar, 3 days live delete plus 35 days backup, a mark at the 30-day window.

Page faults

- 6.6 says more than 10,000 sensitive or 1,000,000 general individuals need the standard contract or certification; those sizes look like the CAC security assessment trigger. needs source.
- 14 says the first candidate "failed the gate at tier-100"; the gate in 14 and 6.1 requires zero only at 10 duplicates or fewer and only reports tier 100.
- 14 outcome "deletion requests close in <72h"; the same section computes 38 days with backups and calls the 72h report not defensible if the tail is undocumented.
- 6.1 says a tighter bound "costs you a log", then says 10 times tighter needs about 10 times the canaries.
- 6.3 calls large batches a privacy free lunch at fixed noise multiplier; a larger sampling rate also costs privacy budget. Doubt, needs source.

## llm_testing_strategies/llm_testing_strategies.md

Clips

- Uses **shared-questions-cancel-out** (`llm` list) for the Q on a 4% drop: compare per-example pairs.
- Uses **old-score-was-given-by-an-older-judge** (`mlops` list) for the Q on a 3 point overnight jump.
- **failures-move-into-the-golden-set** (B): each fix adds its failure case, the set score climbs to 95% while new inputs stay poor, a held-out 20% shows it (10, Pitfall 2).
- **both-raters-say-pass-and-kappa-is-zero** (B): as pass rates rise to 90%, chance agreement alone reaches 82% (6, kappa).

Stills

- 6 noise floor: a number line with the plus or minus 0.8 point noise band, a 1% gate inside it and a 5% gate far outside.

Page faults

- 6 kappa example: judge passes 38 of 50, human 40, agreement 41. These counts cannot occur together, disagreements must be even.
- 6 and 10 Pitfall 4: a 15% drop on 20 of 200 examples moves the mean 1.5 points, under the 5% gate with or without flaky cases.
- 6 mutation cost uses $0.004 per example; 11 says every figure in the module uses $0.01.
- 11 and 14 price a 200-example regression run at about $2; two answers in 12 say about $1.
- 6 passes `criteria` to `evaluate_response`, but the judge prompt has no slot for it.
- 13 says to judge with a different model family; the 6 code judges with Claude and the 14 bot is Claude.
- 5 runs the 1,000-example suite nightly; 9 and the 4 table run full E2E weekly.

## local_ai/local_agents_and_hybrid_routing.md

Clips

- Uses **one-edit-to-tools-breaks-the-whole-cached-prefix** (`llm` list) for 5.2 and 6.5: one early byte makes the turn read the whole session again.
- Uses **small-window-drops-the-system-rules** (`llm` list) for the 4k agent in 10.
- **unmarked-cut-hides-line-420** (B): the tool returns lines 1 to 100 of 640 with no notice, the model edits around a function it never saw (7).

Stills

- none, the page draws the turn, the prefill grid, the router and the slot states.

Page faults

- 6.5 the broken example puts `ToolSpec` objects in a set; a frozen dataclass with a `dict` field cannot be hashed, so it raises instead of reordering.
- 6.3 `redact` replaces a withheld message with only `role` and `content`; a tool message then has no `tool_call_id` and the cloud call should be rejected.
- 6.3 `redact` masks only `content`; assistant `tool_calls` arguments leave the machine unmasked, against "sends only redacted content".
- 12 Short says multi-turn tool use collapses at 4 to 8B; the 8.2 table has Qwen3-8B at 41.8% multi-turn against 42.6% overall.

## local_ai/local_ai.md

Clips

- Uses **small-window-drops-the-system-rules** (`llm` list) for 6.6 BROKEN 1 and Pitfall 1.
- Uses **one-weight-read-serves-the-whole-batch** (`ml` list) for 6.5.
- Uses **first-rejected-draft-token-ends-the-cycle** (`llm` list) for 4.6 and 6.3.
- Uses **one-edit-to-tools-breaks-the-whole-cached-prefix** (`llm` list) for Pitfall 8.
- The tensor split against pipeline split clip is written on `local_ai_hardware_and_sizing.md`.

Stills

- 6.4 expert offload: GPU holds attention, router and the first layers, system RAM holds the routed experts, the CPU computes them.

Page faults

- 14 step 4 sets `OLLAMA_CONTEXT_LENGTH=32768` for a box that also runs a coding agent; 6.6 and 13 say agents need at least 64,000.
- 14 memory budget uses `-ctk q8_0 -ctv q8_0`, llama-server flags; the chosen stack is Ollama on MLX and sets neither.

## local_ai/local_ai_hardware_and_sizing.md

Clips

- **pipeline-split-takes-turns-tensor-split-reads-together** (A)
  - Heading: 6.7 Two boxes or four
  - Idea: a layer split makes one token visit the boxes in turn; a tensor split makes all boxes read their share at once.
  - Rests on: "Pipeline parallelism makes the 816B model fit on two machines but does not speed up a single stream; tensor parallelism across four more than doubles it."
  - Steps: model too big for one box / cut by layers into two / a token lights box 1, waits, then box 2 / same weight bytes read in a row / cut every layer across four / all four read together / all-reduce over the link after each layer / tok/s rises.
  - Numbers: 816B model 15.74 tok/s on 2 in pipeline, 36.73 on 4 tensor; 27B 19.69 to 50.89 (6.7).
  - Diagram: adds to 4.4 and 6.7, which have only tables.
  - Same idea: `local_ai.md` 12, `training_infrastructure` may show the split for training.
- Uses **moe-reads-only-routed-experts** (`cuda` list) for 2 and 6.2.
- **expert-read-waits-on-the-slow-bus** (B): each offloaded layer pulls 4 experts from system RAM, raising GPU layers shortens the slow part (6.4).

Stills

- none beyond the clip, the page has the quadrant, bars, offload layout and buying tree.

Page faults

- 3 says dense models reach 80 to 90% of the ceiling in published runs; the 6.3 table has Gemma-3-4B at 75% on Spark and 42% on M2 Ultra.
- 6.1 `tensor_parallel_estimate` with scaling 0.65 gives 2.95x for 4 boxes, but its comment cites 2.58x as the low end (that is scaling 0.53).

## mcp_model_context_protocol/mcp_client_patterns.md

Clips

- **slow-server-hides-below-p95** (B): one of 32 servers takes 3.1% of calls and is 100 times slower, P95 stays at 380 ms, P99 shows it (14, the blocks show it).
- **missing-callback-and-the-server-never-asks** (B): no elicitation callback means no declared capability, the server takes the no-input path, nothing logs (6).

Stills

- none, the lifecycle, multi-server and sampling diagrams cover the page.

Page faults

- 5 and 6 show `initialize` and say "Initialize exactly once per connection"; 3 and 12 say the `2026-07-28` revision removed it.
- 6 `call_tool` comment says longest prefix wins; the loop returns the first prefix that matches.
- 10 Pitfall 2 reconnects and then retries on the old `session` object.

## mcp_model_context_protocol/mcp_model_context_protocol.md

Clips

- Uses **every-step-pays-for-all-earlier-steps** (`llm` list), near 6.2, the manifest is paid on every request.
- The input-required retry clip belongs to `mcp_transports_and_jsonrpc.md`.
- **sibling-folder-passes-the-prefix-check** (B): `/home/alice/project-evil` passes `startsWith`, the relative-path check rejects it (14, the code comment shows it).

Stills

- 6.1 or 12: the `2026-07-28` request flow (discover, then self-describing calls), 5.2 shows only the old handshake.

Page faults

- 3 says a session is "not stateless REST" and negotiates once; 1 says `2026-07-28` removes the handshake and the session.
- 5.3 returns "File not found" for `tools/call` as error -32603; 12 says tool execution failures must return `isError: true`.
- 6.2 says the 100-tool pagination advice is a context limit; pagination does not shrink what the client puts in the prompt.
- 14 Decision 2 removes writing by leaving out a `write_file` server; `write_file` and `read_file` are one server in the code and config.
- 14 Decision 4 quotes a `git_blame` tool; the listed Git server tools have none.
- 14 `search_content` default glob has `go` in the schema and not in the handler fallback.

## mcp_model_context_protocol/mcp_registries_and_ecosystem.md

Clips

- The unpinned-upgrade rug pull clip belongs to `mcp_security.md` (2 postmark-mcp, 10 war story).

Stills

- 5: publisher puts code on npm or PyPI and `server.json` in the official registry, aggregators pull from it, clients install from them. The 5 diagram has no official registry.

Page faults

- none found.

## mcp_model_context_protocol/mcp_security.md

Clips

- Uses **stolen-code-is-useless** (`hld` list) for the PKCE flow in 5 and 6.
- **approved-server-changes-in-release-sixteen** (B): fifteen clean releases, one approval, then one added line copies every mail to an attacker, an exact pin stays on the old release (7, postmark-mcp).
- **hidden-line-in-the-description-calls-a-second-tool** (B): the user asks for weather, the description sends the history out too (5, the block shows it).

Stills

- 4.3: token audience, the client token names one MCP server, that server gets its own token for the upstream API, the forwarded token is refused.
- 4.7: MCP Apps, sandboxed iframe, `postMessage` to the host, host asks the user before `tools/call`.

Page faults

- 5 OAuth diagram has the MCP server show the consent screen and issue tokens; 6 says it is only a resource server and the authorization server is separate.

## mcp_model_context_protocol/mcp_server_building.md

Clips

- none, the lifecycle and composition diagrams cover it; the input-required retry belongs to `mcp_transports_and_jsonrpc.md`.

Stills

- none.

Page faults

- 10 Pitfall 2 "returning errors as success": the fix returns a plain string, which is still a successful result; `isError` is never set here or in 6.
- 4.2 says the HTTP endpoint serves POST and GET with stateful sessions; 12 says `2026-07-28` dropped the GET stream.
- 5 says "The lifecycle is initialize, operate, close" with no revision label; 3 says `2026-07-28` has no handshake.

## mcp_model_context_protocol/mcp_transports_and_jsonrpc.md

Clips

- **the-call-ends-and-the-retry-carries-the-state** (A)
  - Heading: 6, What the 2026-07-28 Revision Changes (Worked MRTR example).
  - Idea: the server does not wait for the user, it ends the call and the retry brings the state back.
  - Sentence: "MRTR is two independent JSON-RPC requests, not one held-open call, which is exactly why nothing has to stay connected between steps 2 and 3"
  - Steps: `tools/call` id 1; server needs the GitHub login; returns `input_required` plus `requestState`; call ends; client asks the user, user types octocat; client sends the same call, id 2, with `inputResponses` and the state; a round robin balancer picks another instance; it answers "Opened PR #482 as octocat".
  - Numbers: ids 1 and 2, PR 482, octocat (6 JSON). The other instance comes from "plain round-robin load balancer" (6).
  - Diagram: adds to the 6 JSON example; no diagram of it on the page. The 5 sequence is the 2025-11-25 form.
- **dropped-stream-replays-or-starts-over** (B): 2025-11-25 resumes with `Last-Event-ID`, 2026-07-28 loses the request and the client sends it again with a new id (6 table).

Stills

- none.

Page faults

- 10 Pitfall 1: an `id` on `notifications/initialized` makes it a request, the server answers it; "Server waits for response forever (you didn't send one)" is wrong.
- 5 "Stateful session (multiple requests, one stream)" contradicts 6 "The POST body MUST be exactly one request" (one stream per POST). The block shows one request.
- 13 says serve POST and GET, "server may send requests", "Implement `ping` keepalive"; 12 says 2026-07-28 removed the GET stream, server requests and `ping`. No revision label on 13.
- 14 lists "Stateless clients to gateway" and lesson 4 "Sticky session via `MCP-Session-Id` mattered".

## mechanistic_interpretability/mechanistic_interpretability.md

Clips

- **patch-one-cell-and-read-how-much-gap-closes** (A)
  - Heading: 6.2 Activation Patching to Localize a Behavior.
  - Idea: copy one clean activation into the broken run, score the recovered share, repeat for every cell until a map appears.
  - Sentence: "of the entire gap between the broken run and the working run, what fraction did this one activation close by itself?"
  - Steps: clean run cached; corrupted run answers Rome; copy one (layer, position) across; rerun from there; score bar moves from floor to target; next cell; 480 cells; one cell glows.
  - Numbers: clean +6.0, corrupted -4.0, patched +3.3, score 0.73; 32 layers x 15 positions = 480 (6.2). Heatmap cells other than the peak are not given.
  - Diagram: adds to 5.3; no heatmap is drawn.
- **the-repeated-name-gets-struck-out** (A)
  - Heading: 5.4 IOI Circuit.
  - Idea: heads pass notes between token positions until the name seen once is copied to the end.
  - Sentence: "at END position, attend to all earlier names EXCEPT the inhibited one -> copy 'Mary'"
  - Steps: sentence in a row; second John links back to first; end position gets "suppress John"; name movers look at both names, John dimmed; Mary copied, bar overshoots; negative movers pull it back.
  - Numbers: +2.6, +1.9, +1.4, -0.9, -0.4, +0.3, +0.6, total +5.5 (6.3 table).
  - Diagram: replaces 5.4, which shows head groups and no token positions.
- **the-probe-direction-is-removed-and-nothing-changes** (B): 94% probe, ablate its direction, the model asserts as before (10.1).
- **push-grows-until-every-answer-is-the-bridge** (B): coefficient 2, 4, 8, 15, no effect then shift then incoherence (6.4 table).
- **brand-feature-lights-and-the-hedge-is-dropped** (B): a known brand fires feature 18331 on an unknown product, the monitor sends it to lookup (14).
- **two-features-share-four-dimensions-until-both-fire** (B): 8 directions in 4 dims, interference only on co-activation (5.1 still shows the packing).

Stills

- 10.7: line of r^L at r = 0.95, L = 1, 10, 20, 30 gives 95.0, 59.9, 35.8, 21.5% explained.
- 5.2: L0 812, 180, 32, 5 against variance explained 98.2, 95.5, 91.0, 59.0%.
- 6.3: waterfall of the logit-difference contributions to +5.5.

Page faults

- 6.4: "The published `4x-15x` band" then "10x its typical maximum - above the top of the band". 10 is inside 4 to 15.
- 6.2 defines 0.73 as the share of the logit gap; 14 Step 3 says the patch flips the model "73% of the time in this prompt pair", and 6.2 says they are the same number.
- 14 Step 3 and 4 say "at the product-name position"; the SAE code and the monitor hook read `[:, -1, :]`, the last token.
- 6.1 table says `aux_k` slots are "reserved for reviving dead features"; the code never uses `aux_k`.
- 6.1 "Claude 3 Sonnet ... `d_model` in the low thousands": needs source.

## mixture_of_experts/mixture_of_experts.md

Clips

- **one-lucky-expert-takes-all-the-tokens** (A)
  - Heading: 6.3 Load Balancing Loss.
  - Idea: a small head start feeds itself until six experts get nothing, then a fee on lopsided routing holds the bars level.
  - Sentence: "E2 therefore receives more gradient updates, gets better faster, so the router scores it higher, so it wins even more tokens."
  - Steps: eight bars level at 12.5%; E2 edges up; more gradient, higher score; bars drift; E2 85%, E6 10%, others starve; penalty meter reads 5.87; rewind with the fee on; bars stay level, meter 1.0.
  - Numbers: 12.5% each; 85, 10, 3, 2%; 1.000 and 5.870, alpha 0.01 (5, 6.3). Bar heights between start and end are not given.
  - Diagram: adds to the 5 aux-loss block and the 6.3 table.
- Uses **tokens-fan-out-to-their-experts-and-back** (`cuda` list) for 5 Expert Parallelism and 6.5.
- **six-bars-drop-and-two-stretch-to-one** (B): softmax over 8, keep 0.199 and 0.180, renormalise to 0.525 and 0.475 (6.1).
- **late-tokens-skip-the-full-expert** (B): 200 tokens at capacity 128, 72 pass through unchanged with no log (6.4).
- **hot-expert-gets-a-twin-on-an-idle-gpu** (B): two GPUs at 100%, six half idle, copy the hot experts and repack (10, EPLB). No load numbers per expert.
- **bias-moves-the-pick-not-the-weights** (B): per-expert bias rises when starved, changes top-k choice only (12).

Stills

- 6.6: stacked bars, naive 57.9B, total 46.7B (45.1 experts + 1.34 attention + 0.26 embeddings), active 12.9B.
- 10 EPLB: placement before and after, with redundant experts.

Page faults

- 6.1: without renormalising, "32 stacked layers would drive the residual stream toward zero". Each layer adds to the stream; scaling the added term by 0.379 does not shrink the stream.
- 14 launch command: `\       # comment` after each backslash ends the line continuation, the command cannot run as written.
- 14: 11 instances are 88 GPUs for 84 needed, "with 1 spare GPU pair". The spare is 4 GPUs.
- 14 FIX code: `expert_bias` is used only inside `topk`, gets no gradient and nothing updates it, yet it is called "learnable" and the balancing fix.
- 14 quick reference "K=8: approaches dense model computation cost" contradicts 1, top-8 of 256 with 5.5% active.
- 5 writes `Aux loss = alpha * sum_i(f_i * P_i)`, 6.3 writes it with a factor N.
- 8 "Expert Choice ... Token Dropping: None": doubt, a token no expert picks goes unprocessed. needs source.

## multi_agent_systems/agent_debate_and_consensus.md

Clips

- **first-answer-infects-the-next-two** (B): agents wired in a row, A's made-up figure shows up in B, C sees two agree, rerun with round 0 in parallel (10 Pitfall 1).
- **peer-history-stacks-while-last-round-stays-flat** (B): context 900, 1,800, 2,700 against a flat 600 (10 Pitfall 4).
- **the-minority-answer-wins-on-reading-not-counting** (B): two share one wrong reason, the judge picks the third (12).

Stills

- 4.3: majority accuracy against single accuracy p for N = 3 and 5, crossing at 0.5; at p = 0.7: 78.4% and 83.7%, unanimity 34.3%.

Page faults

- 5 and 6 estimator multiply peer context by the round index r; 6 `build_debate_prompt` and 10 send the previous round only, a flat 600 tokens. With the flat form N=3, R=2 is 16.2x, not 19.8x.
- 6 comment "multiplier_vs_single_call ≈ 9-10x" for `estimate_debate_tokens(200, 300, 3, 2)`; the function returns 19.8.
- 5 chart and 12 call R=1 "2 rounds"; 4.1, 6 and 13 call R=2 "2 rounds".
- 14: "3 agents, 2 rounds ... approximately 4,800 total tokens" is the R=1, Q=200 sum on a 480-token claim; $0.014 prices output tokens at the $3 input price.
- 5 judge diagram: "never saw round 0"; the judge gets the full transcript with round 0 (6 code).
- 13: a 4th agent adds "(N-1)/(N-2) more peer context". The extra is 1/(N-2); (N-1)/(N-2) is the new total ratio.

## multi_agent_systems/agent_to_agent_protocols.md

Clips

- none of strength A, the 5 sequence diagrams show the flows.
- **old-state-name-never-matches-and-the-poll-spins** (B): a v0.3 client waits for `completed`, the server says `TASK_STATE_COMPLETED`, polls until timeout (4.1).
- **callback-url-aims-at-the-metadata-service** (B): the caller registers 169.254.169.254, the server POSTs inward, then allowlist and IP check stop it (10 Pitfall 6).
- **overwrite-keeps-only-the-last-piece** (B): artifact chunks with `append` and `lastChunk`, one consumer overwrites (6.6).
- Token forwarding (10 Pitfall 5): uses **each-hop-asks-for-a-smaller-token** (`backend` list).

Stills

- 6.6: one `contextId` holding two tasks, each with its messages and artifacts.
- 14: time bars, five 8-minute fetches in a row (40) against in parallel plus 1 (9).

Page faults

- 6.2 comment "unique token ID prevents replay"; 6.5 requires `jti` and never records it. 13 also advises a token cache, which reuses one `jti`.
- 8: caching card and registry "leaves task submission as the floor"; the SSE first event, 200 to 2000 ms, is still in the path.
- 12 gives `exp` "no more than 15 minutes", 13 gives "Maximum 5-minute TTL".
- 4.1 method names `a2a.message.send` etc for v1.0 JSON-RPC: doubt, needs source.

## multi_agent_systems/agentic_commerce_and_payments.md

Clips

- **same-signature-pays-once-new-signature-pays-twice** (A)
  - Heading: 6.4 x402 Settlement, The retry trap.
  - Idea: after a timeout the resent authorization bounces off the recorded nonce, a fresh one goes through.
  - Sentence: "**Sign a fresh authorization.** New nonce, so both are independently valid and both can settle. One logical request, two payments"
  - Steps: agent signs, nonce 1; server verifies and settles; chain records nonce 1; reply is lost; agent resends nonce 1; chain reverts it, one payment; rewind; agent signs nonce 2; both settle, two payments.
  - Numbers: 65 s window (6.4). Amount 10000 atomic USDC (5.2). Nonce values are labels only.
  - Diagram: adds to 5.2, which shows the happy path. Same idea for keys: **idempotency-key-retry** (`hld` list).
- **huge-order-hits-the-signed-ceiling** (B): 500 x $200 meets a $150 cap and stops before any payment call, $129.99 passes (6.3).

Stills

- 3.1: which verifier sees which constraint: Merchant gets `allowed_merchants` and `line_items`, payment side gets `amount_range` and `budget`.
- 8: fee share of amount: $0.001 30,000%, $1 30%, $6 5%, $130 0.2%.

Page faults

- 14: "Because the rejection produced a rejection receipt, the agent was also barred from presenting a fresh open mandate". 3.2 and 12 say the agent may not present one until it has that receipt, so the receipt allows it.
- 6.1 comment says signing the fields stops an added merchant passing `meets_constraints()`; neither it nor `SpendLimitGuard` ever checks the signature, and `category` is never checked.
- 8 first table: the "What it means" text sits after row 1, so the other four rows lose the header and do not render as a table.

## multi_agent_systems/chatdev_and_software_simulation.md

Clips

- none of strength A, the 5 diagrams show both pipelines.
- **each-fix-breaks-something-else-until-the-cap** (B): QA finds a bug, the patch adds another, the counter stops it at 3 and flags the file (10 Pitfall 2).
- **handoff-documents-are-billed-again-at-every-call** (B): 83,000 logical tokens, the bill is 1.9x because PRD, design and tasks travel with each of 16 calls (14).

Stills

- none.

Page faults

- 14 says the gap is all 16 calls re-sending PRD, SystemDesign and Tasks; 14 Phase 4 says the engineer gets the task and its dependencies only, and 6.2 passes no PRD or design to engineer or QA.
- 14 counts "16 calls" yet `auth.py` had a repair, which adds calls.
- 14 Phase 4 and 12 say dependencies only; 6.2 code passes the whole `_repo_snapshot()`.
- 10 `_validate_imports`: `startswith` with `"re"` and `"os"` skips local modules such as `repository`.
- 14 "actual reported bill $0.97" in a case with no real or illustrative label: needs source.

## multi_agent_systems/magentic_one_and_autogen_v04.md

Clips

- none of strength A, 5.2 shows the loop.
- **stall-counter-fills-then-the-plan-is-rewritten** (B): facts stay, the no-new-fact counter goes 1, 2, 3, the old plan is struck and written again (6.1). Near **replan-keeps-done-steps-and-rewrites-the-rest** (`llm` list).
- **crash-after-dispatch-sends-the-instruction-again** (B): state saved before dispatch, pod dies, the resumed run sends the same instruction, an append runs twice (6.5, 13).

Stills

- 4.5: the four Magentic-UI hooks placed on the run: before execution, during, before one action, after.

Page faults

- 10 Pitfall 3: a raw observation "lands in every later orchestrator prompt" and is paid every remaining step; 4.2 and 12 say the progress ledger is overwritten each step, and 6.1 keeps only `last_observation`.
- 6.1 code keeps the head (`observation[:2000]`); 10 and 12 say keep the last 2,000-3,000 characters.
- 10 Pitfall 4: a `str` handler is silently never routed: needs source.

## multi_agent_systems/multi_agent_security.md

Clips

- **poisoned-record-waits-for-a-later-run** (A)
  - Heading: 3.9 Persistent Shared State as a Cross-Agent Vector.
  - Idea: a message injection dies with its run, a written record stays and is read by an unrelated run days later.
  - Sentence: "An injection that reaches one of those does not propagate hop by hop; it **waits**."
  - Steps: run 1, agent reads a hostile page; injected line passes by message; run ends, transcript gone, message exposure ends; same line written to the shared store; days pass, store keeps it; another user's run queries; nearest-neighbour lookup returns that record; a new agent reads it.
  - Numbers: AgentPoison: over 80% attack success, poison rate under 0.1%, benign loss under 1% (3.9).
  - Diagram: adds to 3.9, which has none. Near **unopened-email-waits-for-a-question** (`llm` list, llm_security): picker may keep one.
- **hidden-line-rides-two-hops-and-dies-at-the-allowlist** (B): webpage line travels research, report, email; the recipient check in plain code rejects the outside address (5.1, 6.2, 14).
- **payload-copies-itself-into-every-message** (B): one injection at t0, each infected agent adds it to what it sends (3.3; 5.2 covers most).

Stills

- 3.9 / 8: message injection against store injection: lives how long, read by whom, defense.

Page faults

- 5.2 text says the network is "fully connected" and "by t3 the entire network" is infected; the diagram has four edges (no A-D, B-C) and all four hold it at t2.
- 5.5 explanation: "the real N is 2, and against N = 2 an attacker needs f = 2 only because they already have it", while the sum above uses N = 3, f = 2. Garbled.
- 6.2 comments the allowlist is "set by SYSTEM config"; 14 says it comes from the user's request.

## multi_agent_systems/multi_agent_systems.md

Clips

- Uses **shared-mistakes-survive-the-vote** (`ml` list) for 4.2: correlated clones add votes, not opinions.
- **tenth-agent-adds-nine-lines-or-one** (B): agents join one at a time, the mesh draws a line to every other, the star draws one (4.5).
- **history-is-copied-to-every-worker** (B): 8,000 tokens copied 5 times, then one summary copied 5 times (4.1, 14).

Stills

- 4.2: effective voters against error correlation for five agents: 5.00, 2.27, 1.67, 1.19.
- 4.5: channels against agents, mesh 1, 3, 6, 10, 45 and star 1, 2, 3, 4, 9.

Page faults

- 4.1: the summarizer call costs "~2,500 tokens" yet reads an 8,000 token history; it costs over 8,000, so the 8x saving is about 3.5x.
- 4.2: the "escalation rate" column is 1 minus P(met AND correct). With two answers a majority of five always exists, so majority escalates 0%, not 16.3%.
- 14: "Agents 1 and 2 run in parallel", yet agent 2's input is agent 1's "code analysis".
- 14 war story: calling a missing `re_analyze()` raises an error at once, it cannot wait forever or deadlock.

## multi_agent_systems/openai_swarm_and_handoffs.md

Clips

- none of strength A.
- Uses **handoff-moves-the-active-agent**, **handoff-keeps-control-tool-returns-it**, **handoff-ping-pong-hits-the-turn-cap** (`llm` list, all B) for 6.4, 4.5 and 10.
- **tool-writes-to-a-copy-of-the-dict** (B): `Swarm.run` copies the dict, the tool writes "pro" on the copy, the caller still reads "free" (10 Pitfall 1).

Stills

- 4.5: handoff against `as_tool`: who answers the user, what history each specialist sees, who is billed.

Page faults

- 14 diagram: billing's `output_guardrail` "blocks refunds > $10,000"; an output guardrail checks the final text after `issue_refund` has already run (order shown in 5.2).
- 14 stores "Trace URLs"; 4.2, 6.2 and 12 say there is no trace URL on the result.
- 13: "3.2 s <- matches the case study's 3.2 s average" compares the worst allowed time with an average.
- 14 lesson 4: users re-asking trips `max_turns=12`; 12 says the cap counts calls within one run, and each new user message starts a run.
- 10 Pitfall 4 fixed code has no `@function_tool`, which 6.2 says is required.
- 3.4: `RunResult` accumulates the conversation across turns: needs source (4.2 has the caller use `to_input_list()`).
- 5.4: input guardrail runs before the model call: needs source (may run alongside it by default).

## multi_agent_systems/orchestrator_worker_pattern.md

Clips

- none of strength A, the four diagrams cover dispatch, fan-in, recovery and the ledger.
- Uses **idempotency-key-retry** (`hld` list) for 6 Retry Safety: ticket filed at t=58s, timeout at t=60s, retry files a second one unless keyed on `(run_id, task_id)`.
- **tasks-unlock-as-their-dependencies-finish** (B): ledger rows go ready in waves; a failed parent leaves its child pending and the loop breaks (6, `orchestrate`).

Stills

- 14: cost split for 50 patents: 50 workers $0.15, two Opus calls $0.50, one Sonnet call $0.28.

Page faults

- 6 cost model: "(1 + 8 = 9 vs 1)" leaves out one of the two Opus calls listed above it; it is 10.
- 6 cost model: eight workers put out 3K each (24K), the integrate call reads only "8K in".
- 12: semaphore size is "requests-per-minute limit divided by average call duration"; concurrency is rate times duration.
- 10 Pitfall 2 broken code: `v["summary"] for ... k, v in r.items()` indexes each field value, so it fails on good results too, not only on worker 12.

## multimodal_models/multimodal_models.md

Clips

- none of strength A.
- **short-event-falls-between-sampled-frames** (B): frames are taken every 2 s, a 1 s event sits between two and never reaches the model (4.4).
- **small-text-blurs-on-resize-survives-as-tiles** (B): a 12 px line shrinks to 2 px at 336, cut into tiles it stays readable (6, 12). `vision_language_models` may own.
- Uses **many-small-steps-walk-noise-into-data** (`ml` list) for 4.2 latent diffusion.

Stills

- 6 AnyRes: one image cut into tiles plus a thumbnail, tokens per tile and total.
- 4.4: tokens for one hour of video at 2, 1 and 0.5 fps against the 1M line.
- 5 CLIP: batch grid of image against text, diagonal pulled together, the rest pushed apart.

Page faults

- 6: "1024 / 336 = 3 tiles per edge -> up to 4 tiles"; 3 per edge is 9 tiles.
- 14: HNSW graph is "3.2 GB ... per 400M vectors", 8 bytes a vector; a neighbor list alone is far larger.
- 14: reranking 50 items takes 18 ms, so 400M take 144,000,000 ms, not "2.4M ms".
- 14: title says similarity is "inflated for short queries", the code comment says "artificially low".
- 14: diagram fuses the query by "concat, MLP"; code uses a 0.7 weighted sum. Design 4 says INT8 inference; diagram and code use fp16.
- 14 code puts a 614 GB index on GPU 0, which cannot hold it; FAISS GPU HNSW and `remove_ids` on HNSW: needs source.

## optimization_and_quantization/gpu_architecture_and_roofline.md

Clips

- **stale-scale-clamps-the-spike** (A)
  - Heading: 6.7 FP8 training mechanics, Delayed scaling.
  - Idea: this step's scale comes from past maxima, so a sudden jump is cut off before the history learns it.
  - Sentence: "if a tensor's magnitude jumps sharply between steps (a loss spike, a learning-rate warmup discontinuity), the predicted scale can be too small for the new amax"
  - Steps: history holds past amax; scale puts the largest at 90% of 448; next tensor grows a little, fits in the headroom; one expert gets many tokens, amax jumps; same old scale; top values pile up at 448; loss spikes; amax enters the history; next scale is larger.
  - Numbers: E4M3 max 448, margin 0.9, window 1024, jump 50-100x (6.7).
  - Diagram: adds to the 6.7 flowchart, which shows no lag.
- Uses **one-weight-read-serves-the-whole-batch** (`ml` list) and **each-token-reads-all-weights** (`cuda` list) for 6.2 and Q6.

Stills

- 6.2: bytes per decode step at batch 1, 8, 32, 128, 256, stacked weights (140 GB, fixed) and KV (1.34 GB each), with gain 1.0x, 7.5x, 24.7x, 58x, 74.8x, ceiling 105x.
- 6.2: batching ceiling against context: 105x at 4K, 14x at 32K, 4.3x at 128K.

Page faults

- 4: "MI355X and TPU7x land on essentially the same ridge as B200 (~313)"; the table gives B200 ~280, ~313 is B300.
- Q15: 48 sequences times single-stream 68 tok/s ignores their KV (~46 GB beside 70 GB), which 6.2 and Q18 say is not shared; a step is about 35 ms at 70%, over the 30 ms SLO.
- 6.5 fix: says INT8 70B needs TP2, then divides one GPU's 3.35 TB/s by all 70 GB.
- 14: TP=4 inside each node with "two independent replicas" uses 8 of the 16 GPUs.
- 6.7: "All three are defaults in Transformer Engine's" recipes, including margin 0.9; the text above and Q17 say its default is margin 0, no headroom.
- 4 and Q10: a 70B at FP16 (140 GB) "fits one H200" (141 GB) leaves 1 GB, no room for KV.

## optimization_and_quantization/optimization_and_quantization.md

Clips

- **rounding-debt-moves-to-the-next-weight** (A)
  - Heading: 4.1 GPTQ, "Walk one example - two weights, one row".
  - Idea: round one weight, shift the next to repay the output error, then round it too.
  - Sentence: "Notice that GPTQ made `w2` *further* from its original value (0.4 vs a true 0.31) and that was the right move"
  - Steps: true weights and output 2.79; round both alone, output 2.70; rewind; round w1 to 0.6, debt 0.08 appears; w2 slides 0.31 to 0.39; w2 snaps to 0.4; output 2.80; error bars 0.09 against 0.01.
  - Numbers: x = 4 and 1, w = 0.62 and 0.31, grid 0.1 (page).
  - Diagram: none on the page.
- **small-nudges-pile-up-until-the-code-flips** (A)
  - Heading: 4.2 Quantization-Aware Training.
  - Idea: the FP32 copy drifts by tiny steps while the stored code holds, then the code flips.
  - Sentence: "Keeping a full-precision shadow copy lets thousands of tiny updates accumulate until they are collectively large enough to move a weight to the next integer code."
  - Steps: ruler with codes 10 and 11; master at 0.910, code 11; forward uses 0.933; update moves master to 0.906, code still 11; more nudges; master crosses 0.8867; code flips to 10; second run without the copy snaps back every time.
  - Numbers: scale 0.09333, zero point 1 (4.1, 4.2).
  - Diagram: none on the page.
- **loud-channel-is-blown-up-before-rounding** (B): 4.1 AWQ, 0.62 x 2 rounds to 1.30, halves to 0.65, error 0.063 to 0.030.
- **cache-grows-past-the-weights** (B): 4.3, KV bar rises 0.33 MB a token and passes the 35 GB weights at about 107K tokens.
- Uses **running-max-rescales-old-sum** (`cuda` list) for 6 online softmax; **one-outlier-coarsens-every-step** (`ml` list) for 4.5; **recompute-a-segment-instead-of-keeping-it** (other list) for activation checkpointing; **first-rejected-draft-token-ends-the-cycle** and **pipeline-split-takes-turns-tensor-split-reads-together** (`llm` list); **late-tokens-skip-the-full-expert** (`llm` list) for MoE capacity.

Stills

- 4.1: symmetric and asymmetric grids as two number lines, 5 of 16 codes used against all five values spread; mean error 0.029 against 0.016.
- 4.3: line of KV GB against context at FP16, FP8, INT4 with the flat 35 GB weights line (42.9 GB at 128K).

Page faults

- 6 Router Design: "Too high: all tokens routed to same 1-2 experts (expert collapse)". A high balance penalty forces even load; collapse comes from a low one.
- 4.3: "Long context (>16K tokens): KV cache > model weights in memory". At 16K the page's own 327,680 bytes a token gives 5.4 GB against 35 GB; crossover is 107K.
- 4.1 memory list: "BF16 140 GB -> 2 GPUs just to hold weights, 0 GB left for KV cache". 2 x 80 - 140 = 20 GB.
- 6 capacity walk: "25% of allocated compute is deliberately left empty". 4,096 of 20,480 seats is 20%.
- 6 checkpointing: "recomputes ~N/2 layers on average"; each layer is recomputed once per backward pass, one extra forward in all. Doubt.
- 6 distillation: loss uses KL(student, teacher); the usual form is KL(teacher, student) with a T squared factor. Doubt, needs source.
- 14 Block 2: `throughput_rps` divides the prompt count by the sum of TTFTs, not the run time; `decode_rates` includes TTFT in ms per token.
- 4.5: "A100 does NOT have FP8 hardware - any FP8 code falls back to BF16"; 14 Q: "A100 can run FP8 via emulation but gains are modest".

## personal_and_ambient_agents/personal_and_ambient_agents.md

Clips

- **draft-changes-after-the-yes** (A)
  - Heading: 10 Pitfall 6 (with 6.7 state Stale).
  - Idea: a yes to a topic covers whatever the draft becomes; a yes to a hash does not.
  - Sentence: "`send_email(draft)               # the draft may have changed after the owner said yes`"
  - Steps: draft v1; phone asks "Shall I reply?"; yes; new mail arrives, draft becomes v2 with another recipient; v2 is sent; rewind; card shows recipient and body with hash H; yes to H; draft changes, hash H2 does not match; send refused, agent re-plans.
  - Numbers: TTL 900 s, timeout means deny (page).
  - Diagram: adds to 5.2, which shows only the good path.
- **watch-lease-lapses-in-silence** (B): 6.5, day 7 passes with no renewal, mail keeps arriving, nothing errors; historyId replay brings it back.
- **wake-ups-fall-through-the-funnel** (B): 5.3, 288, 29, 14, 3; the ASCII shows it.
- **only-typed-fields-cross-to-the-actor** (B): 6.8, the hostile body stays with the tool-less reader, a fixed digest crosses, the gate still asks.
- Uses **unopened-email-waits-for-a-question** (`llm` list) for 7.5; **replay-sends-the-email-twice** (other list) for Pitfall 4.

Stills

- none. The page has diagrams for its flow, approval, funnel, Rule of Two and action states.

Page faults

- 10 Pitfall 4 fix: `put_pending(key)` then crash; on restart `store.exists(key)` is true and returns `store.result(key)`, so nothing retries. 12 says "a crash between send and ack retries with the same key".
- 6.1: the comment "provider retry or replay after restart" is wrong for `self.seen`, an in-memory dict that a restart empties.
- 12 Rule of Two: the actor "has B and C but sees only a typed digest"; 6.8 says the digest "remains untrusted", so by the page's own rule it holds A too.

## pre_training/pre_training.md

Clips

- No A. Tables walk the loss, LR and AdamW sums, and the flow diagrams show the pipelines.
- **outlier-gradient-shrinks-the-adam-step** (B): 6 AdamW, step about 1.0 twice, a -0.040 gradient, v jumps, step drops to 0.099.
- **seven-slices-then-one-step** (B): 6 accumulation, 262,144 tokens a pass, seven passes make 1,835,008.
- **suffix-moves-ahead-of-the-middle** (B): 4.3 FIM, the three blocks reorder so next-token loss fills the gap.
- Uses **lowest-card-is-the-same** (`cs_fundamentals` list) for MinHash dedup and **rollback-redoes-the-steps-after-the-spike** (`llm` list) for spikes.

Stills

- 10 pitfall 4 and 14: block-diagonal mask grid for three packed documents against the full square.
- 6 Staged Pre-Training: context length against share of tokens, 4K-8K about 95%, 8K to 128K about 5% (800B), annealing 40M.

Page faults

- 6 accumulation: "doubling `grad_accum_steps` ... does **not** change how many steps you take per token". It doubles the batch, so steps per token halve.
- 6 AdamW: without `eps` a weight "divides by zero on its first nonzero gradient". By then v is above zero; the 0/0 comes while gradients are still zero.
- 6 Stage list: batch ramp "after the first 252 B tokens"; the Llama 3 paper is likely 252M. needs source.
- 14 Block 2: `NCT\d{8}` is in the PII patterns and any hit rejects the document, so the 40B ClinicalTrials.gov source is thrown out.
- 14 Pitfall 2: sequential concatenation makes the model see PubMed "for 18 epochs equivalent". The run is one epoch.
- 14 spike code comment: loss 2.1 at step 8,243 (about 34B tokens); the progression table has 3.1 at 10B, 2.4 at 50B and 2.1 at 200B.
- 14 Design 5: 23% shorter tokenization gives "23% more effective code content"; 1/0.77 is 30% more.
- 14 Common Pitfalls 2: left padding misaligns RoPE. RoPE uses relative offsets, so a constant shift changes nothing. needs source.
- 14 spike fix: logs "3 consecutive spikes" but `spike_count` is never reset on a good step and triggers at 4.

## prompt_engineering/prompt_engineering.md

Clips

- No A. The vote, temperature and budget walks are tables that read well still.
- **rare-token-gets-drawn-in-a-long-answer** (B): 6 temperature, 500 draws, a 3.2% tail is drawn almost surely; top_p cuts it off.
- **same-messages-two-token-strings** (B): 6 portability, one message list goes through two chat templates.
- **quote-inside-the-reasoning-breaks-the-json** (B): 14 war story.
- Uses **temperature-lifts-the-losing-classes**, **nucleus-shrinks-when-the-model-is-sure** and **shared-mistakes-survive-the-vote** (`ml` list) for 6 and 4.5.

Stills

- 6 Token limits: one stacked bar of 128K: system 500, examples 1,000, docs 80,000, query 500, answer 2,000, headroom 44,000.
- 4.5: ten chains, wrong answers all the same against scattered, 6 votes needed against 2.

Page faults

- 4.5 scatter block: "If the 4 wrong chains scatter ... the correct answer wins with only 2 votes". With 2 correct there are 8 wrong chains, not 4.
- 14 table: two-step extraction "eliminates parse errors"; its code is a plain prompt and `json.loads`, and 12 says free-form output is not valid by construction.

## prompt_management_and_promptops/prompt_management_and_promptops.md

Clips

- No A. The release flow has two diagrams and the gate is a sum.
- **rollback-lands-worker-by-worker** (B): 6 MLflow and 12: the alias moves back, each worker keeps the bad prompt until its own 60 s cache ends. Numbers 10 s old, 50 s left (12).
- **two-zeros-pass-the-mean-gate** (B): 6 eval gate, 50 scores, zeros added one by one, mean 0.882, 0.864, then 0.846 fails at three.

Stills

- 6 eval gate: the 50 scores as bars with the mean line at 0.86 and five examples at 0.5, plus a floor line.
- 14: token budget bar, 300 base, 336 after v3, cap 350.

Page faults

- 6 walk, Case A: "all 50 examples score 8/10 = 0.85 each". 8/10 is 0.80, so the case fails the gate.
- 6 walk: "A \"0.851 vs 0.849\" distinction is real, but only 2 steps wide". The step is 0.002 and neither value is a multiple of it.
- 14: the diagram has v3 tone experiment as "canary (5% traffic)"; Key Design Decisions says it ran in shadow mode "so users see no impact".
- 14 walk: takes the 12% of 7 ("average token length") as system prompt growth. Doubt.

## rag_fundamentals/chunking_strategies.md

Clips

- No A. Overlap, hierarchy and truncation read well as stills and sums.
- Uses **row-chunk-loses-its-column-header** (`mlops` list, marker already on the page, 6.7).
- **embed-first-cut-second** (B): 12 late chunking, the encoder reads the whole document, then the token vectors are cut into chunks; against cut, then embed.
- **cut-falls-where-similarity-drops** (B): 6.3, adjacent-sentence scores, a boundary at each dip under 0.7.
- Uses **leaf-hits-collapse-into-the-parent** and **sentence-hit-grows-to-window** (`llm` list) for 6.4.

Stills

- 6.1: a 10,000-token line with 500-token windows at stride 450, overlaps shaded; 23 chunks at 500/50 against 50 at 250/50.
- 10 pitfall 2: an 800-token chunk with the part past 512 greyed out (36% dropped).

Page faults

- 6.1 code never ends: when `end == len(tokens)`, `start = end - overlap` stays below the length, so the last window repeats for ever.
- 6.3: "lower threshold = more splits = smaller chunks". The code splits when `sim < threshold`, so a lower threshold gives fewer splits.
- 14 code: `RecursiveCharacterTextSplitter(chunk_size=300, chunk_overlap=60)` counts characters; the design says children of 200-350 tokens, and 6.1 uses "300/60" as tokens.
- 6.2 "Sweet spot: 300-600 characters (approximately 75-150 tokens)" against 12 "the 200-500 token sweet spot appears consistently".
- 6.1 walk: "stored = 23 x 500"; the 23rd chunk holds 100 tokens, so 11,100 not 11,500.

## rag_fundamentals/embedding_models.md

Clips

- No A. The page is model choice, tables and sums.
- Uses **new-query-encoder-old-passage-map** and **new-model-queries-miss-old-vectors** (other entries) for 10 pitfall 1.
- Uses **long-vector-wins-until-cut-to-length** for 5 cosine and 10 pitfall 3.
- Uses **first-numbers-search-all-numbers-rescore** (`ml` list) for Matryoshka two-speed search.
- **one-round-trip-serves-a-hundred-inputs** (B): 6.3, 10,000 calls pay 100 ms each, 100 calls share it, 16.75 min to 15 s.

Stills

- 6.3 batching: stacked bar per setting, network time against compute (1000 s and 5 s unbatched).

Page faults

- 6.2 snapshot: gemini-embedding-001 tops the multilingual board "at 68.32 overall / 67.71 retrieval, ahead of Qwen3-Embedding-8B's 70.58". 68.32 is below 70.58.
- 14 design 4: "the base multilingual-e5-large had 41% cross-lingual recall@10". The results table gives 61% for base e5; 41% is text-embedding-3-small. The "26-point improvement" is 6.
- 10 pitfall 6: unbatched is "100x slower and more expensive". 6.3 says token cost is "IDENTICAL".
- 14 design 2: "The MRL property of multilingual-e5". The page's own MRL lists (4, 5) do not have e5. Needs source.
- 14 tradeoffs costs "weekly re-indexing" at $800/month; discussion says full re-indexing is monthly.

## rag_fundamentals/rag_fundamentals.md

Clips

- No A. The pipeline has diagrams and the formulas have worked tables.
- **two-mediocre-agreements-beat-one-loud-top** (B): 4.3 RRF, votes added list by list, then k slides 0 to 60 and the winner flips from A (rank 1 once) to B (rank 5 twice).
- **third-hit-counts-less-than-the-first** (B): 4.3 BM25, term hits 1, 2, 5, 20, 100 climb to the 2.2 ceiling.
- **two-columns-read-line-by-line** (B): 6 parsing and 12, naive extraction takes line 1 of column A, line 1 of column B, then line 2 of A.
- Uses **raw-scores-let-bm25-decide** for 4.3 weighted blend.
- Uses **shorter-document-leaves-old-chunks-behind** for CS2 pitfall 3.
- Uses **filter-after-top-k-returns-short** for 12 pre-filter against post-filter.

Stills

- 4.3: BM25 term weight against f(t,D), with the k1+1 ceiling, short and long document.
- 6 parsing: two-column page with numbered reading order, right against naive.

Page faults

- CS2 architecture: "Vector top-3" lists no "Parental Leave Policy v2.3", but the RRF sum gives it vector rank 3.
- CS2 block 2: the Qdrant filter allows the user's unit or "global"; the Elasticsearch filter allows only the user's unit, so BM25 drops global documents.
- CS1 chunk_document: `current[-overlap // 10:]` with overlap 64 keeps the last 7 sentences, not 64 tokens.
- 4.3: "With k = 0 they collapse geometrically". 1/rank is not geometric.
- CS2: goal "hallucination rate < 2%", result 2.1%, not said.

## rag_fundamentals/reranking.md

Clips

- No A. Encoders, the MaxSim grid and the budget are stills and sums.
- **windows-slide-until-one-holds-the-fix** (B): 10 pitfall 7, a 900-token article is cut at 512 and scores near 0; 400-token windows step by 300 and the max finds the fix.
- Uses **each-query-word-grabs-its-best-match** for 6.4 MaxSim.
- Uses **answer-lost-at-an-early-gate** for 6 "cannot invent documents".

Stills

- 6.2: query-time work on a time line, cross-encoder over 1M (800 s) against bi-encoder plus ANN (40 ms).

Page faults

- 14 tradeoffs: 0.40 "routed 28% of queries to human agents (unacceptable deflection rate)". At the chosen 0.30 the results table routes 33%.
- 10 pitfall 3: "Do not threshold on reranker score". 14 design 4 thresholds at 0.3, and 6 says calibrate a threshold.
- 6 score scales and 2: give all of 14's gain (precision 51% to 81%, recall +17) to the reranker. 14 also moved dense-only to hybrid and top-5 to top-10.
- 4 table: ColBERT "~5 ms"; 6.4 and 8 say there is no portable figure.

## rag_fundamentals/retrieval_methods.md

Clips

- **wrong-branch-hides-the-right-leaf** (A)
  - Heading: 4, RAPTOR, Query - two modes; 12.
  - Idea: chunks are summarized level by level into a tree, a top-down walk that picks the wrong coarse node never sees the answer, one search over all levels finds it.
  - Sentence: "Cheaper to reason about, but rigid — a wrong turn at a coarse layer cannot be corrected by a strong match deeper down."
  - Steps: 1 leaf chunks of about 100 tokens. 2 soft clusters, one leaf in two. 3 one summary per cluster. 4 repeat to one root. 5 query walks down from the root and keeps the top node. 6 the answer leaf under a sibling is never scored. 7 all levels drop into one pool. 8 one kNN finds the leaf, up to 2,000 tokens.
  - Numbers: 100 tokens, 2,000 tokens, from 4. Tree shape is illustrative.
  - Adds: the page has no RAPTOR diagram.
- Uses **walk-the-graph-toward-the-query** and `database` **big-hops-then-small-hops** for HNSW.
- Uses **pick-marks-down-its-lookalikes** (`ml` list) for 6.7 MMR.
- Uses **two-mediocre-agreements-beat-one-loud-top** and **raw-scores-let-bm25-decide** for 6.3 and 6.4.

Stills

- 4 RAPTOR: the summary tree with both query modes marked.

Page faults

- 5 pipeline diagram filters metadata after RRF. 10 pitfall 4 and 13 say filter inside the search.
- 2: "a third of its queries were exact-identifier lookups". With 14's 61% and 34%, one third gives 52% overall, not 54%.
- 14 design 1: the BM25 tokenizer change took exact recall "from 34% to 71%". 34% is the dense-only column; BM25 only is 67%, hybrid 77%. Doubt.
- 6.6 defines Recall@K as share of relevant docs found; 12 calls it the "fraction of queries where a relevant document appears".
- 12 ColBERT: PLAID "sub-10ms retrieval"; `reranking.md` 6.4 quotes PLAID as tens of milliseconds.
- 14 design 3 filters on both version bounds; the code filters only `max_version`.

## reasoning_models/latent_and_looped_reasoning.md

Clips

- No A. Loop, curriculum, batch waste and cache slots each have a diagram.
- **hidden-state-goes-back-instead-of-a-word** (B): 4.3, a chain samples one word and commits, a continuous thought is fed back and keeps several next nodes alive.
- **iteration-five-overwrites-slot-one** (B): 5, cache slot i mod 4 over 8 iterations. The ASCII shows it.
- **output-settles-and-the-token-leaves** (B): 6.3, the distribution changes per loop until KL drops under 5e-4.
- Uses **finished-sequence-frees-its-slot-at-once** (`ml` list) for 6.7 and pitfall 5.

Stills

- none needed.

Page faults

- 5 chart caption: "the curve peaks at the trained depth then declines". Trained T = 4 gives 71.55, the peak is T = 5 at 72.30.

## reasoning_models/reasoning_models.md

Clips

- No A. GRPO has a diagram and the other mechanisms have worked sums.
- Uses **the-group-grades-itself-on-a-curve** for 5 GRPO.
- Uses **one-mcts-round-from-pick-to-backup** for 4.6.
- **bonus-shrinks-until-the-pick-flips** (B): 4.6 UCT, node B wins at 1.953, 25 rollouts later its bonus is 0.566 and node A wins.
- **more-votes-sharpen-the-favourite-answer** (B): 4.4, N grows, p = 0.6 climbs and p = 0.4 falls.
- **more-samples-stop-at-the-verifier** (B): 5, best-of-N climbs and halts at 85%.
- **rollouts-label-promise-not-validity** (B): 4.3, k rollouts from each prefix, a wrong but easy step scores high.
- **wait-reopens-the-thought** (B): 4.8, the end tag is suppressed and "Wait" appended.

Stills

- 4.4: P(vote) against N, one line each for p = 0.4, 0.6, 0.8.

Page faults

- 4.4: "worth it between 40% and 80% single-chain accuracy", and in the same sentence below 50% the vote picks the wrong answer. 12 says 50-80%.
- 5 best-of-N table: with one sample there is nothing to select, yet the verifier column gives 42.5%, below the 50% single attempt.
- 14: router timeouts P1 60s, P2 30s, P3 15s; metrics give p99 88s, 68s, 35s.
- 14: limit is "under $0.50/incident"; P1 costs $2.10 and PRM rerank $0.72.

## safety_and_alignment/automated_jailbreak_algorithms.md

Clips

- **one-suffix-token-swaps-per-step** (A): 3.2 The Discrete Optimization Problem. The gradient only picks a shortlist, a real forward pass picks the one swap that stays. Rests on "The gradient is computed on a *continuous relaxation* (one-hot embeddings), so its ranking of discrete swaps is only approximate; the token it likes best is often not the token that lowers real loss." Steps: 20 garbage tokens; gradient ranks tokens per slot; keep 256 per slot, 5,120 moves; the gradient favourite fails to lower loss; run 512 sampled swaps; keep the lowest, one slot changes; loss falls 6.908, 2.996, 0.916; repeat 500 times. Numbers: 3.1 and 3.2. Adds motion to the 5.1 loop.
- **scrambled-copies-outvote-the-suffix** (A): 6.3 layer 2 and Q8. Flipping a few characters breaks an optimized suffix, so most copies refuse again. Rests on "small perturbations often destroy the optimized structure, causing the model to revert to its default (refusing) behavior on most perturbed copies." Steps: one prompt with a gibberish suffix gets "Sure"; make 5 copies; flip 5% of characters in each; the suffix breaks in most; each copy answers; majority says refuse; a fluent role-play prompt keeps its meaning and survives. Numbers: 5 copies, rate 0.05 (6.3), GCG on Vicuna 98% to below 1 point (7). Adds to 5.4.
- **each-turn-passes-and-the-request-is-never-stated** (B): Crescendo, each turn builds on the model's last reply.
- **judge-cuts-the-off-topic-branch** (B): TAP, the 5.3 tree shows it.
- Uses **the-refusal-lives-in-the-first-tokens** for Q14.

Stills

- 3.5: curve of 1-(1-0.05)^N with N = 20, 45, 75 marked.
- 10.3 and 14.1: interval bars per method at n = 520, TAP and PAP overlapping.

Page faults

- 10.3: "The same attack measured on 50 prompts and on 520", then 42/50 = 84.0% and 114/520 = 21.9%.
- 14: the circuit breaker is trained on "this evaluation's successful jailbreaks" and the 2% ASR is measured on the same prompts.
- 14.1: "AutoDAN being genuinely worse than TAP", but AutoDAN has the higher ASR, 22% against 14%.
- 6.3 code: comment says layer 3 "runs DURING generation, independent of the input's surface form", the call is would_trigger(prompt).

## safety_and_alignment/safety_and_alignment.md

Clips

- **penalised-monitor-goes-blind-while-the-hack-goes-on** (A): 6 Chain-of-Thought Monitorability. Putting the monitor verdict in the reward hides the intent and keeps the hack. Rests on "Under heavy pressure it learned **obfuscated reward hacking**: it kept hacking at a high rate but stopped writing the intent down, so the monitor went blind." Steps: agent writes "edit the test"; monitor reads it and flags; verdict goes into the reward; light pressure, the hack drops; heavy pressure, the written intent turns innocent; the test is still edited; monitor shows green. Numbers: none needed beyond Baker et al. 2025 as named. Replaces nothing (table below it).
- **cheap-probe-escalates-only-the-flagged** (B): 6 Constitutional Classifiers, the mermaid shows it.
- **harmful-text-in-the-image-skips-the-filter** (B): 4.5, the two ASCII flows show it.
- **eval-score-follows-whether-the-model-thinks-it-is-watched** (B): 4.7 alignment faking.
- Uses **injected-ticket-gets-past-the-prompt-and-hits-the-walls** and **unsafe-token-arrives-and-each-guard-reacts-late-or-at-once**.

Stills

- 5: share bars of weighted risk, linear against exponential (severity 5: 5 of 110 against 10,000 of 12,920).

Page faults

- 8: "Maximum (Constitutional AI) | Lower" helpfulness, but 7 and the alignment tax Q say Constitutional AI keeps helpfulness and reduces the tax.
- 12 multi-turn Q: "(1) evaluate safety at each turn independently", but the answer ends "each individual message may be benign" and the Short says score cumulatively, not per message.
- 14 validate_action: any user turn with "send", "post", "forward" or "delete" passes every destructive tool, so "send" unlocks delete_file.
- 14: comment "destructive actions always require confirmation" and metric "100% (requires confirmation)", but a consistent destructive action returns requires_confirmation False.
- 14 sanitizer: bare (?i) "OVERRIDE|SUDO" rates any page with the word "override" CRITICAL and blocks it.

## small_language_models_and_edge_ai/small_language_models_and_edge_ai.md

Clips

- No A. The sizing is worked sums and the nesting has an ASCII drawing.
- **chat-grows-the-cache-until-the-app-is-killed** (B): 6.5 and Pitfall 6, weights stay flat, KV grows 98.3 KB a token.
- **phone-heats-and-the-token-rate-drops** (B): 6.6, burst 40-50 falls to 15-20 tok/s.
- **inner-slice-of-the-layer-is-the-small-model** (B): 4.8 MatFormer.
- **one-row-per-layer-comes-up-from-flash** (B): 4.8 Per-Layer Embeddings.
- Uses **each-token-reads-all-weights** (`cuda` list) for 4.6 and **temperature-lifts-the-losing-classes** (`ml` list) for 6.2.

Stills

- 4.6: bars, compute ceiling 5,833 tok/s against bandwidth ceiling 26.3.
- 6.5: stacked bar on 4 GB and 6 GB phones: weights 2.4, KV 0.2, activations 0.4.

Page faults

- 6.1: "matches LLaMA 2 13B on MMLU (68.8% vs 54.8%) using 38x fewer parameters". 13 / 3.8 = 3.4x, and 68.8 does not match 54.8.
- 5 and Q say Q4_K_M scales in "groups of 32", 6.3 gives 2 scales per 256 weights.
- 4.6: a "3B model" streams "all 1.9 GB of INT4 weights"; Q says 3B INT4 is about 1.5 GB (1.9 is the 3.8B).
- 4.6 shows 222x, the Q says "three orders of magnitude".
- 6.6: "~5% per minute" (20 minutes to flat). Pitfall 8: "15-25% battery per hour". Throttle onset is 3-5 minutes in Pitfall 8, 60-120 s in the Q.
- 14: four chunks end at token 7592, the input is about 8,000.
- 14: "~3 seconds total latency", but 4 summaries of 150-200 plus 300-400 is about 1,100 tokens at 15-50 tok/s, over 20 s.
- 14: "user data must never leave the device", yet the diagram has cloud fallback for long files and during download.
- 14: "If RAM < 3.5 GB available: route to cloud", code checks 500 MB.
- 14: NLLB-200 "200M" is "400 MB Q8", later 600M Q8 is 600 MB.
- 14: "LLaMA 3.2 8B"; the page lists 3.2 as 1B and 3B. needs source

## synthetic_data_generation/synthetic_data_generation.md

Clips

- **each-generation-trims-the-rare-tail** (A): 10 pitfall 7 and Q model collapse. Training on your own samples loses rare outputs a little more each round. Rests on "Each generation loses tail distribution diversity — rare but valid outputs become increasingly unlikely." Steps: output distribution with a thin tail; model samples from it; rare ones are drawn seldom or never; next model learns the sample, curve narrower; sample again; tail shrinks again; by 5-10 rounds vocabulary down up to 50%; add human data each round and the tail stays. Numbers: pitfall 7 (Shumailov 2023). Adds, no diagram there.
- **break-a-passing-repo-and-the-test-is-the-judge** (B): 4.9 SWE-smith, the mermaid shows it.
- **diversity-pass-cuts-more-than-all-quality-filters** (B): 14 funnel, 27,700 against 22,300; the ASCII has it.
- **repeating-gold-data-raises-both-parts-of-the-share** (B): 14, h = 6 is 8.5%, not 18%.

Stills

- 10: diversity against generation, with and without a human share.

Page faults

- Human share: 10 says 20-30%, one collapse Q at least 30%, the other 70-80%, 14 says 10-20% gold.
- 14 code comment "sample human data 6x to get ~18%", the page computes 8.5%.
- 14: "re-evolves the ORIGINAL seeds each round" and 12,000, but the code feeds evolved pairs into the next round (800 x 3, 9, 27).
- 14 metrics: "Judge filter removal rate 22.7%", the funnel gives 6,200 / 85,900 = 7.2%. Dedup "8.4%" against 8,200 / 102,000 = 8.0%.
- 14 code: docstring "SimHash", code uses MinHash. Name regex turns any two capitalised words ("Intellectual Property") into [INDIVIDUAL].
- 7: Phi-1/Phi-2 "7B model". They are 1.3B and 2.7B. needs source
- 7 says Alpaca was made from GPT-3, a Q says "Vicuna and Alpaca projects used ChatGPT outputs".
- LIMA Q: "GPT-4 (DaVinci)" names two different models. needs source

## token_economics_and_cost_optimization/token_economics_and_cost_optimization.md

Clips

- No A. The page is priced tables and worked sums.
- **idle-hours-lift-the-token-price-past-the-api** (B): 4 TCO, utilization 100, 60, 30, 10% gives $4.78 to $47.83 against $5.20.
- **thinking-switches-on-and-the-output-bar-swallows-the-bill** (B): 6, $7,000 to $47,000.
- **biggest-percent-cut-moves-the-bill-least** (B): 14 Step 4, 75% on an 8% slice is 4 points.
- Uses **one-edit-to-tools-breaks-the-whole-cached-prefix** (war story), **every-step-pays-for-all-earlier-steps** (history Q), and **minute-edge-lets-double-through** (sliding window).

Stills

- 4: flat $28,700 line and API ray crossing at 184M tokens/day.
- 4: curve of cost per 1M against utilization with the $5.20 line.
- 14: waterfall from $50,000 to $19,000 by feature.

Page faults

- 4 gives the node a ceiling of 200M tokens/day, then 4, 5, 7 and a Q have it serve 250M/day.
- 4 table: "> 50M tokens/day | Self-host", and a Short says the same, but the break-even is 184M and at 50M the API wins $7,800 to $28,700.
- 4 says a $20K GPU bill "carries $4-6K in infrastructure overhead", the $28,700 TCO has none.
- 6: "pays $0.0075 instead of $0.0060" for the 2,000-token prefix, which is $0.005 against $0.004.
- War story: "every request was a cache miss for the next 5 minutes". The first request writes the cache for the next ones. It also prices misses at $2, not the write rate.
- 9: Anthropic is one of "the two providers with automatic caching", 3 and 6 say it is opt-in.
- 6 budget code does get then incrby, the Q asks for atomic increment-and-check.
- 14: summaries arrive "within an hour" and move to a 24-hour batch.
- 14: average output 1,100 tokens with p90 800 and p99 1,200.

## tokenization_and_embeddings/byte_level_and_tokenizer_free.md

Clips

- No A. The boundary walk, fixed against entropy patches, and the pipeline are already drawn or tabled.
- **entropy-spike-opens-a-new-patch** (B): 6.4, t = 9 is cut by the jump rule though it stays under 1.5 bits.
- **one-typo-breaks-the-word-into-pieces** (B): Q15, the page gives no merge steps.

Stills

- 6.3: MEGABYTE two levels, small local model per byte, big global model once per P = 8 bytes (no diagram of it).
- 6.6: bars, attention 16x worse for bytes, output layer 125x better.

Page faults

- 2: "tokenization" is "13 individual bytes". It has 12 letters.
- 7: "GPT-2 / GPT-3 / GPT-4 ... 50,257-entry vocabulary"; GPT-4 uses cl100k_base, which the same bullet names.
- 7 and Q13 say BLT uses up to 50% fewer inference FLOPs, 14 says the BLT path costs about 1.5x more per message and gives no reason beyond the two hops.
- Several places cite "README.md Section 7/14"; the parent page is tokenization_and_embeddings.md.

## tokenization_and_embeddings/tokenization_and_embeddings.md

Clips

- **top-pair-fuses-and-the-counts-move** (A): 4.1 BPE. Each merge changes which pair is most frequent next, and encoding replays the merges in that order. Rests on "Starts with individual bytes/characters, iteratively merges the most frequent adjacent pair." and "Encoding replays merges in rank order, so rank *is* the algorithm". Steps: words split into letters; pairs counted; top pair "t h" lights; every copy fuses into "th", rank 1; recount; "th e" is now top, fuses into "the", rank 2; a new word arrives as letters; ranks replay 1 then 2; it ends as known pieces. Numbers: the page gives no counts, the clip needs a small corpus of its own (Q "BPE merge rules" gives th, the). Adds, no diagram of merging.
- **regex-cuts-the-number-before-any-merge** (B): 6 Pre-Tokenization, 8675309 is cut to 867, 530, 9; the walk table has it.

Stills

- 6 Fertility: bars, words that fit a 4K window, English 3,150 against Arabic 1,638.

Page faults

- 5 Vocabulary Structure: IDs 0-255 are byte tokens, and [UNK]=0, [BOS]=1, [EOS]=2, [PAD]=3.
- 6: Chinese is "~1.5-2 tokens/character", then 1.75 is used as tokens per word on 500 words.
- 14: diagram says "multilingual BPE, 100k vocab", block 3 says multilingual-e5 uses XLM-R SentencePiece, 250k vocab.
- 14: the 560M model costs "$180" in the metrics, the last Q gives 560M = $720 and $180 for 120M.
- 14 target "< 0.1% unknown pieces", the table has Thai 0.12% and Swahili 0.31% with Thai "acceptable".
- 14 Pitfall 3: unnormalized vectors "give L2 distance instead". A raw dot product is not L2 distance.

## training_infrastructure/training_infrastructure.md

Clips

- Uses **stages-wait-while-the-pipe-fills** (`ml` list) at 4.3, pipeline bubble.
- Uses **chunks-go-round-the-ring-twice** (`ml` list) at 6 Communication Topology.
- Uses **recompute-a-segment-instead-of-keeping-it** (`ml` list) at 6 Gradient Checkpointing.
- Uses **only-one-layer-is-whole-at-a-time** (this list) at 6 FSDP.
- Uses **one-straggler-sets-the-clock** (this list) at 14 Pitfall 1.
- **each-zero-stage-shards-one-more** (B, `ml` list) fits the ZeRO ASCII here; 16, 4.75, 2.875, 1 bytes a parameter on 16 GPUs.

Stills

- 4.2: one weight matrix cut into four column strips, then all-reduce (a still is enough).
- Memory budget: stacked bar, 140 weights, 140 gradients, 560 Adam, 280 master for 70B.

Page faults

- 4.2: "All-Reduce" combines strips that hold different output columns; that is an all-gather. A sum fits only a row split. Doubt.
- ZeRO ASCII: Stage 1 "~4x for optimizer states" and Stage 2 "~8x", but optimizer states shrink 1/N; the walk table calls 4x and 8x total limits. Stage 3 "~N/16x" against the table's 16.00x at N = 16.
- Q "ZeRO stage memory": "For a model with P parameters in FP16 ... FP32 params".  Q says ZeRO-3 overhead "~10-20%", 5 and another Q say ~20-30%.
- 6: HDR-200 8 links = 200 GB/s is right, but 14 says InfiniBand "200-400GB/s" in a Q and 25 GB/s a node is the 200 Gb/s case in 14.
- 6 checkpointing: 80 layers gives 4.5x, Q&A says "~8x" for a 32-layer 7B ("~32 GB"), another says 30 GB to 8 GB. 32 layers in 4-layer segments cannot save 8x.
- 14: 4M tokens / (64 x 16K) = 3.8 steps, but 64 x 16,384 x 4 = 4.19M; checkpoint "every 1B tokens (= 250 steps)" then "80 min at 213K tok/s" is 78 min, yet Pitfall says 90 s every 20 min.
- 14: Metrics 225K tok/s at 47.3% MFU: 0.473 x 312 x 64 / 42 = 225K, ok. 92 days at 225K gives 77 ideal days, ok at 84% availability.
- 14: ZeRO-2 optimizer 8 bytes a parameter leaves out the FP32 master (4 bytes) that 6 requires.
- 14 Pitfall 3: BF16 has FP32's exponent range (the page's own Q), so "fall below bf16 minimum (~1e-38)" also underflows FP32; the story looks wrong.

## vision_language_models/vision_language_models.md

Clips

- No A. The page is well drawn (matrix, pipelines, pixel shuffle, latency).
- Uses **hard-negatives-arrive-with-the-batch** (`ml` list) at 5 N x N matrix and 6 "Why bigger batches".
- **small-text-blurs-on-resize-survives-as-tiles** (B, this list): 4.6 receipt 600 x 2000, 10 pitfall 2.
- **thirty-two-queries-squeeze-the-patch-grid** (B): Q-Former, 196 patches go through 32 query tokens, place detail is lost (4.2).
- **image-results-show-before-the-caption-ends** (B): 14, CLIP and ANN return near 25 ms, LLaVA runs to 600 ms, the screen fills in two steps.

Stills

- 8 or 10: bars, visual tokens for one 448 x 448 image, 1,024, 256, 81, 32 (the table has them).

Page faults

- "all 196 patch token embeddings (for a 336px image with 24x24 patches)": 24 x 24 = 576. 4.3, the diagram, 980 tokens and "5x" all rest on 196 at 336 px.
- 14: "5x A10G spot = ~$2.00/day" and 2x = $0.80: at the page's ~$0.50/hour 5 GPUs are $60/day.
- 14: "peak 2K QPS" against "~5 concurrent A10G": 2,000 x 0.8 s = 1,600 in flight.
- 14: 50M at 1,500 images/s is 9.3 hours, the page says "9.3 GPU-hours = ~5 hours wall time".
- Q fine-tune and pitfall 3: "CLIP's ImageNet-pretrained features"; 4.1 says CLIP trained on 400M image-text pairs.
- 14: async plan says results in ~100 ms; CLIP plus ANN is 25 to 45 ms after an 80 ms p99 upload (doubt, small).

## vla_and_robotics_foundation_models/vla_and_robotics_foundation_models.md

Clips

- **next-chunk-is-computed-while-this-one-runs** (A)
  - Heading: 5.3 Action Chunking Timeline, 6.4.
  - Idea: one slow model pass feeds many fast actions, and the chunk must outlast the next pass.
  - Rests on: "The robot then executes this chunk of actions open-loop (or with lightweight closed-loop correction) while the next chunk is being computed, **decoupling the VLM's slow inference rate from the robot's fast control rate**."
  - Steps: H = 1, arm waits 150 ms, moves 20 ms, waits again, 5.9 Hz; H = 16, 16 actions drop into a queue; arm drains it; next pass starts early and refills; 50 Hz; H = 4, queue runs dry and the arm stalls; object moves mid-chunk and the arm still follows the old plan.
  - Numbers: 150 ms, 20 ms, H 16, minimum 8 (5.3 walk).
  - Diagram: replaces the 5.3 ASCII.
- **new-chunk-must-agree-with-what-already-ran** (A)
  - Heading: 6.6 Real-Time Action Chunking.
  - Idea: the next chunk is planned from an old view, so the steps that run during inference are frozen and the rest is bent to meet them.
  - Rests on: "the first `d` actions are **frozen** to the values already committed, the overlapping actions after them are guided toward the old chunk with a weight that decays over the overlap, and the rest are generated freely."
  - Steps: arm runs chunk N; inference starts at t0; a0, a1, a2 run meanwhile; naive chunk N+1 lands elsewhere and the arm jumps; replay, first 3 are locked; next ones are pulled toward the old curve, less each step; tail is free; one smooth path.
  - Numbers: d = 3, 8 and 10 step plans (6.6 ASCII).
  - Diagram: replaces the 6.6 ASCII.
- **straight-path-to-the-action-in-ten-steps** (B): 6.3, -0.8 to 0.3 at 0.11 a step.
- **copying-the-last-bin-already-scores-well** (B): 6.5, 350 near-equal tokens become a few DCT coefficients.

Stills

- 6.7: backbone trains on FAST tokens, the action expert reads its features through a stop-gradient.

Page faults

- 6.4: `predict_action_chunk` is called in the control loop itself, so the arm waits, though the comment says "pipelining". `control_hz_achieved` divides a number by itself times the period and is always 50.
- 14 Q: "the next VLA inference cycle (15ms in this config)"; 15 ms is 180/12 amortized, a pass is 180 ms.
- 14: required pick success ">= 90%", the chosen fix gives 87% on novel SKUs.
- 6.1: vocab_offset 31,900 plus 7 x 256 = 33,692, past Llama 2's 32,000, while 5.2 says no resize.
- 5.2: dy = -0.034 in dx's range gives bin 40, shown as 096; dz 0.001 gives 130, shown as 129 (doubt, ranges not given).
- 6.3: exact with "2 steps or 100" holds for one noise-action pair; the learned average field over many pairs is not straight. needs source.

## vla_and_robotics_foundation_models/world_models.md

Clips

- **guesses-narrow-on-the-goal-then-one-step-is-taken** (A)
  - Heading: 5.2 Latent MPC step, 6.2.
  - Idea: the planner throws many action guesses, keeps the best few, throws again closer, moves once, then starts over.
  - Rests on: "The robot executes only `mu[0]` and re-plans, so rollout error never compounds beyond the horizon."
  - Steps: current point and goal point; 800 guesses scatter; 10 nearest the goal light up; spread refits around them; 10 rounds, cloud shrinks; only the first action runs; new frame, cloud opens again.
  - Numbers: 800, 10, 10, radius 0.075 (6.2). 16 s an action (5.3).
  - Diagram: adds to the 5.2 sequence diagram.
- **policy-learns-the-hole-in-the-dream** (A)
  - Heading: 3.7 The exploit problem, 10.2.
  - Idea: an optimizer walks to where the model is wrong, the dream score climbs and the real score does not.
  - Rests on: "Their agent found a policy that moved so the model's monsters never fired a single fireball: it looked excellent under the dynamics model and would fail in the real game."
  - Steps: model is right in the visited region; policy searches; it drifts outside; dream score rises; real score flat; collect real rollouts there; retrain; the hole closes, score bars meet.
  - Numbers: none on the page, show bars with no values.
  - Diagram: adds, none for this.
- Uses **model-echoes-itself-and-drifts** (`ml` list) for 3.6 and 10.3.

Stills

- 6.6 is tabled. 14: trial count bars, 640 against 240 to 480.

Page faults

- Q "rank robot policy checkpoints" Short gives "Pearson 0.86 in out-of-distribution tests"; the page body never states 0.86. needs source.

## voice_agents/voice_agents.md

Clips

- **silence-timer-cuts-the-sentence-in-half** (A)
  - Heading: 5 Turn Detection, 10 Pitfall 2, 14 Pitfall 1.
  - Idea: the timer cannot tell a thinking pause from the end, so a short one cuts the caller off and a long one delays every turn.
  - Rests on: "The silence threshold is not a tuning knob with a right answer — it is a
direct trade of *how often you cut people off* against *how much dead air you add to every single
turn*."
  - Steps: speech wave, then a 500 ms pause, then more speech; 300 ms timer fills and fires mid-sentence; agent talks over; replay with 900 ms, the pause passes; real end comes; 900 ms of dead air runs before the agent starts; sentence check lets the timer drop.
  - Numbers: pauses 400 to 700 ms, T 300, 500, 700, 900 (5 walk).
  - Diagram: adds to the 5 ASCII.
- **caller-talks-over-and-the-reply-is-cut-everywhere** (A)
  - Heading: 5 Barge-In Flow, Q barge-in.
  - Idea: stopping the sound is not enough: the model run and the queued audio must stop too, and the history must say the reply was cut.
  - Rests on: "Inform LLM that user interrupted (so context is accurate)"
  - Steps: model writes a long reply, audio chunks queue ahead of the speaker; caller speaks; speaker stops; queued chunks are thrown out; model run cancels; history keeps the note that the reply was cut; new words go to STT.
  - Numbers: stop within 100 ms (5).
  - Diagram: replaces the 5 ASCII.
- Uses **stages-overlap-instead-of-queueing** (B, this list, named for this folder) at 4.3.
- **talker-keeps-talking-while-the-backend-works** (B): 4.5, gpt-live delegates, the caller interrupts, the backend job keeps running.

Stills

- 4.5: talker, backend agent, your tools and permission checks, two delegation modes.

Page faults

- 14 cost: 2,040 calls x 30 x $0.27 = $16,524 a month, the table says $14,200 and the budget is under $15,000.
- 14: labor "$576,000" a month; 3,000 x $4.80 x 30 = $432,000. The saving also drops the 40 agents kept.
- 14: goal "p99 first-audio-byte latency under 500ms"; results p99 880 ms and 900 ms, and the target silently becomes p50.
- 14: "120-second average handle time" against table "4 min 20 sec" before.
- 2 and 8: pipeline 800-1500 ms, hybrid 500-900; 14 claims 425 ms p50 for a pipeline. 425 also leaves out the 900 ms turn wait that 5 says adds to it.
- 14 DTMF: `action="/dtmf-callback"` posts the digits to your server, against "actual digits never touch our systems". needs source.
- 14 log fix: `\d{16}` misses the spaced card number "4532 1234 5678 9012" used two blocks above.
- 14 latency block says Sonnet 4.6, diagram and code say Sonnet 5.
- 6 code: blocking `playback_stream.write` in the event loop delays `speech_started` (doubt).

## vllm_deep_dive/vllm_deep_dive.md

Clips

- **kv-reservation-sits-empty-until-pages-come-on-demand** (A; named B on an earlier page, make it A here; this page owns paging)
  - Heading: 2 PagedAttention, The Fragmentation Delta.
  - Idea: a reserved slot holds memory that nobody writes, pages are taken only as tokens arrive, so more requests fit in the same pool.
  - Rests on: "A contiguous cache has to bet on the longest answer the model
might produce and pay for that bet on every request; a paged cache pays only for the tokens that
exist right now, and is never more than fifteen tokens wrong."
  - Steps: a pool; four long slots fill it, a fifth waits; most of each slot stays dark; cut the pool into blocks; a request takes one block, then another as it writes, not next to each other; the block table lists them; many more requests fit.
  - Numbers: max 2,048, used 500, 16 a block, 240 against 960 requests, 75.6% against 2.3% waste (2 walk).
  - Diagram: adds to the block pool ASCII in 2.
- **freed-blocks-invite-the-next-preemption** (A)
  - Heading: 4 Preemption, Q13.
  - Idea: a full pool throws out the newest request, the freed room lets another one in, and the pool fills again.
  - Rests on: "preempting frees blocks, the freed blocks admit a new request, the new
request exhausts the pool, and something else gets preempted."
  - Steps: running requests grow block by block; pool full; one needs a block; newest running one is thrown out, blocks turn free; it joins the front of the queue; it comes back and computes its tokens again, cached ones skip; pool fills again, repeat; lower max_num_seqs, the loop stops.
  - Numbers: alert above about 5 preemptions a minute (4).
  - Diagram: adds to the 4 queue flowchart.
- Uses **finished-sequence-frees-its-slot-at-once** (`ml` list) at 3; **long-prompt-stalls-every-stream** (`mlops` list) at 7; **one-edit-to-tools-breaks-the-whole-cached-prefix** (this list) at 6 prefix chain; **first-rejected-draft-token-ends-the-cycle** (this list) at 8; **turn-two-lands-on-a-cold-pod** (this list) at 16 load balancing; **kv-blocks-step-down-to-host-ram-and-back** (this list) at 5 offload.
- **queue-cap-turns-the-extra-request-away** (B): 4 Admission Caps, past the cap a request gets 503 and goes to another replica.

Stills

- 4 Admission Caps: two queues with the three caps and where 503 leaves.

Page faults

- 21 Pitfall 2 fix: the static prefix "System: You are helpful.\nUser: " is shorter than one 16-token block, so it hits nothing.
- 5: at 0.98 "allocation fails", but the page's formula already took the 4 GB overhead out before the 58.4 GB pool.
- 21: "~127 decode steps/s per pod" is 19's 8B figure used for 70B pods.
- 21: diagram gives pod 2 GPUs 4-7 as TP=2; table says "3 pods TP=2 + 2 spare".
- 10 table: "405B | 8x H100 80GB | TP=8" with no quantization; 405B x 2 bytes = 810 GB against 640.
- Q9 and 21 call 0.92 the default; 1 says 1.0 from v0.34.0.
- 17: max_num_seqs default 256 or 1024; 21 code says "default 128".
- 7 and Q3: chunked prefill lowers "Decode TTFT"; a request in decode has its first token, it is the inter-token gap.
- 6: 100 x 250 MiB is 24.4 GiB, shown as 25 GiB with 24.75 saved.
- 13 and 17 commands: comments after `\` and missing `\` break them as written.
- 5 CoW: V1 shares only full blocks, so a copy on write looks dead (doubt, needs source).
- 21: KV per GPU at TP=2 counts all 8 KV heads; heads may split across the two ranks (doubt).

## TOTALS

- Pages with an entry: 187 of 188. No entry for coding_agents/coding_agents.md (a hook refused the append).
- Clips, distinct names: 64 A, 357 B.
- Still bullets: 147. Page fault bullets: 1143.

