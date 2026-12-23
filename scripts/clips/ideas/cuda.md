# cuda: clips, stills and page faults

Source: `src/main/java/com/rutik/systemdesign/cuda/`. Paths below are relative to it.
Strength: A = the page is hard to understand without the clip, B = the clip helps.
"Rests on" is copied from the page. "Same idea" names a page that can show the same clip.
`warp-divergence` (pilot clip) already exists for `warps_and_simt_execution`.

## amd_gpu_architecture_cdna_and_rdna/amd_gpu_architecture_cdna_and_rdna.md

Clips

- **same-tile-missed-in-two-l2s** (A)
  - Heading: 6.5, The memory hierarchy (also 6.6, 10 Pitfall 3)
  - Idea: each XCD has its own L2, so neighbouring workgroups on two XCDs fetch the same tile twice; grouping them on one XCD turns the second fetch into a hit.
  - Rests on: "two workgroups on different XCDs that read the same tile each miss in their own L2 and both go to the Infinity Cache"
  - Steps: 1 two XCDs, each a 4 MB L2, one Infinity Cache below. 2 workgroup 0 on XCD 0 reads tile B: miss. 3 workgroup 1 on XCD 1 reads tile B: miss again. 4 start again, remap program IDs. 5 both land on XCD 0. 6 second read hits.
  - Numbers: 8 XCDs, 4 MB L2 (6.5); about 5M to 3.1M L2 misses (6.6).
  - Diagram: adds to 5.1.
  - Same idea: `case_studies/port_an_llm_kernel_to_amd_mi300.md`, `cross_vendor_gpu_concept_map`.
- **stream-five-waits-behind-stream-one** (A)
  - Heading: 6.10, Queues and concurrency (also 10, Pitfall 8)
  - Idea: eight HIP streams share four hardware queues round-robin, so "independent" streams run back to back.
  - Rests on: "Stream 5 shares a queue with stream 1, so work on the two serializes even though the API says they are independent."
  - Steps: 1 four streams, four queues, all run together. 2 add streams 5 to 8. 3 stream 5 goes to queue 1. 4 its kernel waits behind stream 1. 5 timeline: the two run one after the other.
  - Numbers: 8 streams, 4 queues (GPU_MAX_HW_QUEUES default).
  - Diagram: new.
  - Same idea: `streams_events_and_concurrency` pages (check there).
- **half-the-wave64-is-masked** (B): a 32-thread block fills lanes 0-31, so 2 of 4 SIMD cycles do no work (5.3). The diagram 5.3 shows it well. Same idea: `hip_programming_and_porting`.
- **workgroup-waits-for-a-free-resource** (B): the SPI places a workgroup only when wave slots, VGPR, SGPR and LDS are all free, else it queues (5.6).

Stills

- 4.5: one row of 8 XCDs per compute mode (SPX, DPX, QPX, CPX) with the group borders and memory per group (192, 96, 48, 24 GB).

Page faults

- 10, Pitfall 1: the "BROKEN" code seems to give the right sum. After offsets 16 to 1, lane 0 holds lanes 0-31 and lane 32 holds lanes 32-63. `lane = threadIdx.x % 32, wid = threadIdx.x / 32` makes both write (partial[0], partial[1]) and the final loop adds both. So "every block's partial sum silently drops half of its values" looks wrong (sum done by hand).
- 10, Pitfall 2: "leaves 96 KiB idle per CU on MI355X" against the 6.3 table: 64 KiB per workgroup gives 2 per CU on MI355X, so 32 KiB stays idle.
- 14: the 48 KiB tile gives "1 workgroup per CU" of 256 threads (4 wave64s, 1 per SIMD), but the next table row says "+ mfma_16x16, 2 waves/EU kept".

## apple_silicon_gpu_architecture/apple_silicon_gpu_architecture.md

Clips

- **peak-registers-or-current-registers** (A)
  - Heading: 5.4, Why Dynamic Caching raises occupancy
  - Idea: a fixed allocation holds each SIMD-group's peak registers for its whole life, a dynamic one holds only what is in use now, so more groups stay resident.
  - Rests on: "Before Apple9, a SIMD-group allocated its *maximum* register count up front and held it for its whole life"
  - Steps: 1 register use of one group over its program: 20, 24, 96, 24, 16. 2 old way: each reserves 96, four fill the file of 384. 3 three of them use only 24, the rest is reserved and idle. 4 new way: blocks shrink to current use. 5 more groups move in. 6 one enters shadeGlass and grows to 96. 7 if the sum would spill, fewer groups stay.
  - Numbers: 20, 24, 96, 24, 16, capacity 384 (5.4, the page calls them illustrative).
  - Diagram: replaces the 5.4 ASCII.
  - Same idea: `metal_compute_programming`, `metal_profiling_and_debugging` (check there).
- **cpu-reads-before-the-gpu-is-done** (B): shared buffer, no copy, but a CPU read before completion sees half-written results (Q1, 3).
- **staging-copy-doubles-the-memory** (B): staging plus blit holds 8 GB for 4 GB of weights in one pool (10.1). Diagram 5.2 covers most of it.
- **each-token-reads-all-weights** (B): 35 GB streamed once per token through 614 GB/s gives 17.5 tok/s (6.5). Same idea: `case_studies/run_llm_inference_on_apple_silicon.md`.

Stills

- 4.6: TBDR flow: geometry binned into tiles, each tile shaded in tile memory, result to DRAM; compute beside it uses threadgroup memory.

Page faults

- 14, Re-launch shape: "split each output row across one SIMD-group (32 lanes...)" for "a 4,096-row projection becomes 512 threadgroups and 16,384 threads". 4,096 rows x 32 lanes = 131,072 threads (512 x 256). The 16,384 also appears in the result table, against a 10K-20K target.
- 14, Diagnosis 3: the unmasked popcount "sometimes skipped real work", but the code comment says garbage bits "make the count non-zero for all-zero blocks". With a `> 0` test, extra bits can only stop a skip, never cause one.

## async_data_movement_and_warp_specialization/async_data_movement_and_warp_specialization.md

Clips

- **full-and-empty-flags-ring** (A)
  - Heading: 5, The stage ring with full and empty barriers
  - Idea: one warp fills a ring of shelf slots and others empty it, with a "full" and an "empty" barrier per slot.
  - Rests on: "\"Full\" tells consumers the data landed. \"Empty\" tells the producer the consumers are done reading."
  - Steps: 1 ring of 4 stages, one producer, two consumer warpgroups. 2 producer fills stage 0, full[0] opens. 3 consumers compute on 0 while 1 to 3 fill. 4 both arrive on empty[0]. 5 producer waits, then refills 0 with k = 4. 6 lap 2: parity flips. 7 nobody waits when the ring is deep enough.
  - Numbers: 4 stages, 32 KB each, k-tiles 0 to 11 (5).
  - Diagram: adds to the ASCII ring and the sequence diagram.
  - Same idea: `case_studies/build_a_flash_attention_kernel.md`, `case_studies/write_a_blackwell_gemm_with_cute_dsl.md`, `tensor_cores_and_mixed_precision`.
- **count-and-bytes-both-reach-zero** (A)
  - Heading: 6.3, mbarrier phase and parity
  - Idea: a phase ends only when the arrivals and the announced bytes are both zero, then the bit flips and the count reloads.
  - Rests on: "A phase of an `mbarrier` completes when **both** the pending arrival count and the tx-count\nreach zero."
  - Steps: 1 init: phase 0, pending 1, tx 0. 2 producer arrives and announces 32768: pending 0, tx 32768. 3 A lands: tx 16384. 4 B lands: tx 0. 5 phase 1, pending 1 again. 6 waiter on parity 0 passes.
  - Numbers: 6.3 trace.
  - Diagram: replaces the 6.3 text trace.
- **stuck-parity-reads-last-lap** (A)
  - Heading: 10, Pitfall 11
  - Idea: a consumer that always waits on parity 0 passes at once from lap 2 and reads the old tile, with no hang.
  - Rests on: "From the second lap on,\n`try_wait.parity 0` asked about a phase that had already completed, returned at once, and the\nconsumer read the previous lap's tile."
  - Steps: 1 two-stage ring, lap 1 all right. 2 parity stays 0. 3 lap 2: the wait returns at once. 4 the producer has not refilled yet. 5 consumer reads the lap 1 tile. 6 fix: parity (k / S) & 1 waits.
  - Numbers: stage count is an example.
  - Diagram: new.
- **stage-refilled-while-still-read** (A)
  - Heading: 10, Pitfall 5 (also 14, second bug)
  - Idea: wgmma returns before it has read, so an early "empty" lets the next TMA overwrite operands in use.
  - Rests on: "A consumer that arrives on `empty[s]` right after issuing the MMA lets the producer's TMA\noverwrite operands the Tensor Cores have not read yet."
  - Steps: 1 MMA issued, returns at once. 2 consumer arrives on empty. 3 producer starts the copy into that stage. 4 Tensor Cores still read it: mixed data. 5 fix: wait_group 1, then release stage k-1.
  - Numbers: none needed.
  - Diagram: new.
- **both-wait-on-the-first-lap** (B): producer waits for parity 0 on empty, consumers wait on full, nobody moves (10, Pitfall 1). Can be a last part of the ring clip.
- **enough-stages-hide-the-latency** (A)
  - Heading: 6.2, How many stages
  - Idea: each stage computes for 0.28 us but takes 1 us to arrive, so the consumer idles until 4 copies are in flight.
  - Rests on: "The stages in flight must cover the latency: 1 us / 0.28 us = 3.6, so at least 4 stages in\nflight plus the one being consumed"
  - Steps: 1 one stage: copy 1 us, MMA 0.28 us, Tensor Cores idle. 2 two stages: still gaps. 3 four in flight: gaps close. 4 five stages use 160 KB of 227 KB. 5 a sixth adds nothing and takes memory from the tile.
  - Numbers: 6.2.
  - Diagram: new.
  - Same idea: `case_studies/build_a_flash_attention_kernel.md`, `case_studies/optimize_matrix_multiplication_kernel.md`.
- **ping-pong-hides-the-epilogue** (A)
  - Heading: 4.4, Kernel schedules (also 8, Schedule)
  - Idea: when two consumers share one tile they finish together and the Tensor Cores idle; with their own tiles one writes out while the other multiplies.
  - Rests on: "In ping-pong, the producer fills the two consumers' buffers in turn through an ordered sequence barrier, and while one consumer runs its epilogue the other runs MMA."
  - Steps: 1 two consumers, one tile, both MMA. 2 both do epilogue, Tensor Cores idle. 3 ping-pong: A does MMA while B does epilogue. 4 swap. 5 no idle gap. 6 FlashAttention-3 hides softmax this way.
  - Numbers: 570 to 620-640 TFLOPS (7) if wanted.
  - Diagram: new.
  - Same idea: `case_studies/build_a_flash_attention_kernel.md`.
- **announced-bytes-too-few** (B): the edge tile announces 20480 bytes, TMA delivers 32768, tx ends at -12288 and the phase never ends (14). See the page fault first.
- **producer-hands-registers-to-consumers** (B): 170 each at launch, then 40 for the producer and 232 for each consumer (6.5).
- **two-tmem-buffers-take-turns** (B): the MMA warp fills buffer 1 while the epilogue drains buffer 0 (5). The still shows the layout.
- **skipped-commit-counts-wrong-groups** (B): no empty commit in the tail, so wait_group counts older groups and the last tiles race (6.1).

Stills

- 3, principle 8: ladder of cooperation scope: thread (cp.async), warp (mma.sync), warpgroup 128 (wgmma), CTA (tcgen05), CTA pair (cta_group::2), cluster (multicast).

Page faults

- 14 and 10, Pitfall 2: with 20480 announced and two completions of 16384, tx goes 4096 then -12288 in either order, so "the tx-count either crossed zero early ... or ended at -12288" looks wrong: it cannot cross zero early if each TMA completes its bytes once. Needs source for partial complete-tx.

## case_studies/accelerate_2d_convolution_and_stencil.md

Clips

- **load-the-border-once** (A)
  - Heading: 4.3, Shared-Memory Tiling with Halo (also 3)
  - Idea: naive threads each fetch the same pixel 25 times; a block loads the tile plus a 2-cell border once and every window then reads from shared memory.
  - Rests on: "Each apron element is now loaded from global memory **once** per tile instead of up to 25\ntimes"
  - Steps: 1 one 5x5 window over an image. 2 slide it: the same pixel is read again, up to 25 times. 3 load a 20x20 apron once. 4 the window slides inside shared memory. 5 edge cell needs the border: that is why it is there. 6 400 loads for 256 outputs, 1.56 each, 16x fewer.
  - Numbers: B=16, r=2 (2).
  - Diagram: adds to the 3 ASCII apron.
  - Same idea: `shared_memory_and_bank_conflicts`, `memory_coalescing_and_access_patterns` (stencil tiling, check there).
- **second-half-warp-lands-on-the-same-banks** (A)
  - Heading: 4.3, Bank-conflict caution
  - Idea: two half-warps read two rows of 16 words; only a row stride with S mod 32 = 16 puts them on different banks, so +1 padding makes it worse.
  - Rests on: "`S = 20` collides on 4 banks; `S = 21` collides on **5**\n(strictly worse); the smallest padded stride that is actually conflict-free here is `S = 48`"
  - Steps: 1 32 banks in a row. 2 lanes of ty=0 take banks 0-15. 3 ty=1 starts at bank 20, wraps to 0-3: 4 banks hit twice. 4 pad to 21: 5 banks. 5 pad to 48: starts at 16, no overlap. 6 or make the block 32 wide: one row per warp.
  - Numbers: 4.3.
  - Diagram: new.
  - Same idea: `shared_memory_and_bank_conflicts` (it may own the bank clip).
- **clamp-one-row-too-far** (B): the clamp to `height` instead of `height - 1` lets the last halo rows read one row past the buffer (4.3).
- **two-passes-cross-memory-twice** (B): two-pass separable writes and reads a middle image in HBM, the fused kernel keeps it in shared memory (4.4).

Stills

- 4.4: two-pass against fused: image -> row pass -> HBM `mid` -> column pass -> image, against one kernel with the middle in shared memory; 1,300 against 2,600 GB/s.
- 9, boundary tiles: the 256x256 tile grid with its border ring marked, 1,020 of 65,536 tiles.

Page faults

- 9: the bad clamp shows "of every processed photo whose height was not evenly divisible by `TILE=16`". The bottom tile row's apron goes past the image for any height (rows `height` and `height+1` clamp to `height`), so a height divisible by 16 is hit too.
- 1 asks ">= 85% of theoretical HBM bandwidth" for `r <= 4`, but 4.4 gives the fused kernel at r=4 "~2,500 GB/s (83%)".
- 4.5: the code comment says "TWO vertically-adjacent outputs", but `out_row1 = out_row0 + TILE`, 16 rows apart.

## case_studies/build_a_flash_attention_kernel.md

Clips

- **running-max-rescales-old-sum** (A)
  - Heading: 4c, The Online-Softmax Rescaling Trick
  - Idea: softmax over tiles keeps a running max and sum, and when a later tile has a bigger max, all old results shrink by exp(old - new).
  - Rests on: "whenever a later tile reveals a bigger max than everything seen so far, the entire accumulated numerator and denominator are rescaled down by `exp(old_max - new_max)` before the new tile's contribution is added"
  - Steps: 1 one query row, scores arrive in two tiles. 2 tile 1: max m, sum l, output O. 3 tile 2 has a bigger score. 4 alpha = exp(m - m_new) shrinks l and O. 5 add the new terms. 6 last tile: divide once. 7 same answer as one pass. 8 with one tile the missing rescale does not show (9).
  - Numbers: scores are example values, the build must compute alpha and the sums.
  - Diagram: adds to the 3 flowchart.
  - Same idea: `llm` attention kernel pages, `case_studies/optimize_llm_inference_kernels.md`, `ship_one_kernel_across_nvidia_amd_and_apple.md`.
- **score-matrix-never-leaves-the-chip** (A)
  - Heading: 2, Scale Estimation (also Intuition, 4a)
  - Idea: naive attention carries the N x N matrix to HBM and back four times; the fused kernel reads K and V tiles and writes only O.
  - Rests on: "once to write `S = QK^T`, once to read `S` back for the softmax, once to write `P = softmax(S)`, and once to read `P` back for the `PV` matmul."
  - Steps: 1 HBM and on-chip memory. 2 naive: S goes out. 3 S comes back. 4 P goes out. 5 P comes back: 512 MiB per head at N=8192. 6 fused: Q tile stays, K and V tiles stream in. 7 only O leaves: 256 MiB of re-reads.
  - Numbers: 2.
  - Diagram: new, beside the 3 flowchart.
  - Same idea: `case_studies/optimize_llm_inference_kernels.md`, `llm` inference pages.
- **one-query-row-splits-the-cache** (A)
  - Heading: 6, Flash-Decoding
  - Idea: decode has one query tile per head, so one block does all the work; splitting the KV cache gives many blocks, and a last small pass joins their sums.
  - Rests on: "Flash-Decoding instead splits the *KV-cache dimension* across multiple CTAs (each handling a slice of the cached `K`/`V`), computes partial online-softmax results per slice, and does a final lightweight reduction across slices to combine them"
  - Steps: 1 one query row, long cache. 2 one block scans it, other SMs idle. 3 cut the cache in 4 slices. 4 four blocks, each keeps m, l, O. 5 a reduction rescales by the largest m and adds. 6 one result.
  - Numbers: 4 slices is an example.
  - Diagram: new.
  - Same idea: `case_studies/optimize_llm_inference_kernels.md`.
- **keep-one-number-per-row** (B): the forward pass keeps only L_i per row, the backward pass rebuilds each P tile from it (4, Backward Pass).
- **tiles-past-the-diagonal-never-load** (B): the inner loop stops at the diagonal tile. The 6x6 grid in 4d shows it well.

Stills

- 2, shared-memory footprint: one stacked bar, sQ 32, sK 32, sV 32, O 64, scalars 1 KiB, against the 163 KB (A100) and 227 KB (H100) lines.

Page faults

- 9, occupancy war story: going 128 to 256 gave "a 40% *slowdown*" and "from 2 resident CTAs to 1", but 5 says 256x256 is ~320 KiB, "so the kernel does not launch at all". 10 also gives 1 resident CTA at Br=128 on A100.
- 10, decode: "Batching B concurrent sequences shares the KV-cache read cost" and 279 x 32 = 8,928 tok/s. Each sequence has its own 10 GiB cache, so reads do not share, and 32 x 10 GiB does not fit in 80 GB. Looks wrong.
- 9, bank conflict: "Pad by 8 halves (16 bytes) instead" gives a 272-byte stride, 68 words, so rows hit banks 0, 4, ... 28 only: still a 4-way conflict (sum done by hand).
- 4, backward sketch: `p_ij = torch.exp(s_ij - L_i[:, None])` has no causal mask inside the diagonal tile, so masked keys get weight when `causal` is true.
- 4a code comment says HBM is used "THREE separate times", 2 says "four times".

## case_studies/build_a_gpu_ann_search_kernel.md

Clips

- **walk-the-graph-toward-the-query** (A)
  - Heading: 3, One iteration of the graph search (also 4.3)
  - Idea: keep a short sorted list, expand its best unexpanded node, score the new neighbors, merge, and stop when all kept nodes are expanded.
  - Rests on: "The structure is the same: a short serial loop whose body is wide."
  - Steps: 1 graph with a query point, random seeds scored. 2 sorted list, best first. 3 expand the best: its neighbors light up. 4 seen ids dropped. 5 new distances join, worst fall off. 6 next hop moves closer. 7 all kept entries expanded: stop, top k.
  - Numbers: degree 64, itopk 64, about 40 iterations (2, 4.3); drawn with 3 neighbors as an example.
  - Diagram: adds to the one-iteration flowchart.
  - Same idea: HNSW clips in `database` or `llm` (`both-searches-climb-to-the-highway` in `hld` is the layered one, not this).
- **two-teams-claim-the-same-id** (A)
  - Heading: 4.2, The visited set
  - Idea: check-then-set lets two teams see an empty slot, so one passage enters the results twice; atomicCAS lets one win.
  - Rests on: "Two teams take the same\nid at the same time, both read `EMPTY`, both return \"new\", both compute the distance, and both\ncopies enter the kept list."
  - Steps: 1 two parents share a neighbor. 2 both teams read the slot: empty. 3 both write and say new. 4 two copies in the list. 5 top-10 has 9 passages. 6 atomicCAS: one gets EMPTY, the other gets the id.
  - Numbers: top 10, 4 parents.
  - Diagram: new.
  - Same idea: `synchronization_and_atomics` (hash insert, check there); `last-item-sold-twice` (hld) is the same race.
- **code-becomes-a-distance-by-lookup** (A)
  - Heading: 4.5, The IVF-PQ Scan Kernel
  - Idea: a vector is stored as 96 codebook indexes, and its distance to a query is 96 table lookups and adds.
  - Rests on: "96 bytes replace\n1,536."
  - Steps: 1 a 768-number vector cut into 96 pieces of 8. 2 each piece becomes its nearest of 256 entries: one byte. 3 1,536 bytes become 96. 4 a query builds a 96 x 256 table once per list. 5 each code byte picks one cell per row. 6 add the cells. 7 next vector reuses the table.
  - Numbers: 4.5.
  - Diagram: new.
  - Same idea: `llm/faiss_deep_dive`, `database/vector_databases` (PQ, check their lists).
- **refine-reorders-the-short-list** (B): PQ returns 40 with rough distances, exact vectors are read for those 40 and the top 10 changes (4.6).
- **team-reads-one-row-together** (B): 32 lanes on 32 rows use 6.25% of the sectors, 8 lanes on one row read full lines. The 4.1 still shows it.
- **one-read-of-the-centers-serves-the-batch** (B): at batch 1 the coarse step reads 100 MB for one query, at batch 16 the same read serves 16 (2, 9).
- **one-query-one-block-idles-the-gpu** (B): single_cta at batch 1 uses 1 SM of 132, multi_cta spreads it (4.4).

Stills

- 4.5, interleaved layout: row-major (96 bytes per row, lanes read 16-byte bits 96 apart) against 32-row groups (32 lanes read one 512-byte run).

Page faults

- 4.8: `s = (queries @ block.T).float()` with FP16 inputs gives FP16 scores that are cast after rounding, so the ground truth can reorder near ties. The comment says "(B, chunk) in FP32".
- 9, one thread per candidate: "reading several times more through partial sectors" against 4.1, where later loop steps use the other 15 elements of each cached sector. Every byte of a row is read once either way.

## case_studies/case_studies.md

None: index page (learning path, tables, ASCII dependency tree).

## case_studies/cross_cutting/cuda_error_handling_and_launch_config_patterns.md

Clips

- **error-surfaces-three-calls-later** (A)
  - Heading: Sticky Errors and Context Reset (also Kernel Launches Are Asynchronous)
  - Idea: the launch returns at once, the kernel faults later, and the error comes out of an unrelated cudaMemcpy.
  - Rests on: "the call that *reports* `cudaErrorIllegalAddress` is very often not the call"
  - Steps: 1 host and GPU lanes. 2 host launches badKernel, check says success. 3 host goes on. 4 GPU writes out of bounds. 5 host calls cudaMemcpy: it syncs and gets the error. 6 every later call returns it too. 7 sync and check after the launch: the blame lands on the right line.
  - Numbers: none needed.
  - Diagram: new.
  - Same idea: `debugging_correctness_and_numerics`, `cuda_programming_model_and_kernels` (async launch).
- **stride-loop-covers-any-n** (B): a fixed grid, each thread jumps by the total thread count until n is used up.

Stills

- none needed: the code carries it.

Page faults

- none found.

## case_studies/cross_cutting/cuda_memory_hierarchy_reference.md

None: reference tables and a pyramid. The ladder belongs to `cuda_memory_model_and_hierarchy`.

Page faults

- 1 and 2: "Each step down is roughly one to two orders of\nmagnitude higher latency" and "~10-100x higher latency", but the table has L2 ~200 cycles to HBM ~400-800 cycles, which is 2x to 4x.

## case_studies/cross_cutting/nsight_profiling_workflow.md

Clips

- **strided-store-wastes-the-sector** (B): the worked transpose writes 4 useful bytes per 32-byte sector (604 MB moved), the tiled one 134 MB; `memory_coalescing_and_access_patterns` owns it.

Stills

- none needed: the loop flowchart and tables carry it.

Page faults

- none found (604 MB, 134 MB and 4.4x check out).

## case_studies/cross_cutting/numerical_precision_and_determinism.md

Clips

- **arrival-order-changes-the-sum** (A)
  - Heading: 5, Sources of Nondeterminism
  - Idea: the same numbers added in a different arrival order round differently, so atomicAdd gives a new answer per run and a fixed tree does not.
  - Rests on: "a different arrival order produces a different low-order-bit"
  - Steps: 1 three threads, one accumulator. 2 run 1 order, rounding shown. 3 total A. 4 run 2 order. 5 total B differs. 6 fixed tree: same pairs, same total each run.
  - Numbers: the page has none; FP32: (1e8 + -1e8) + 1 = 1, but (1e8 + 1) + -1e8 = 0.
  - Diagram: new.
  - Same idea: `synchronization_and_atomics`, `parallel_patterns_reduction_scan_histogram`, `ml` float pages.

Stills

- 2, FMA: two roundings against one, one worked digit example.

Page faults

- 5: the code comment says "DETERMINISTIC: fixed-topology tree reduction ... the result is bit-identical run over run", and the same kernel then says "arrival order across\n blocks is still nondeterministic". As written (atomicAdd of block sums) it is not deterministic.
- 5 item 3: `cub::DeviceReduce` can change summation order between runs. CUB documents run-to-run determinism on the same GPU for DeviceReduce. Looks wrong, needs source.

## case_studies/cross_cutting/roofline_and_arithmetic_intensity.md

Clips

- **blocking-slides-gemm-past-the-ridge** (A)
  - Heading: The Roofline Model / 3. Dense GEMM
  - Idea: tiling moves one kernel right along the same roof until it goes flat; a Tensor Core roof then moves the ridge past it again.
  - Rests on: "register/shared-memory blocking slides a kernel right along its OWN roofline;"
  - Steps: 1 slope and flat roof, ridge 20. 2 dot at 0.25: low. 3 tile 32: dot to 8, 26.8 TFLOP/s. 4 register block: to 64, on the flat roof. 5 more blocking buys nothing. 6 BF16 roof rises, ridge 295. 7 same dot is memory-bound again.
  - Numbers: 3.35 TB/s, 67 and 989 TFLOP/s, AI 0.25, 8, 64.
  - Diagram: replaces the ASCII roofline.
  - Same idea: `optimize_matrix_multiplication_kernel`, `profiling_and_performance_analysis`, `gpu_computing_foundations`, `llm` roofline page.

Stills

- none beyond the roofline above.

Page faults

- 3 (doubt): "AI ~= 0.25 x Tw x R" for an R x R register block, but AI is defined on DRAM bytes and the text loads "each Tw x Tw tile of A and B". Register blocking cuts shared-memory reads; the factor R holds only if the tiles grow with R.

## case_studies/cross_cutting/vendor_terminology_and_numbers_reference.md

None: lookup card; the pre-port flowchart and the tile budget grid are the diagrams it needs.

Page faults

- none found (tile bytes and partial counts check out).

## case_studies/implement_gpu_radix_sort_and_top_k.md

Clips

- **atomic-scatter-undoes-the-low-byte** (A)
  - Heading: 4.2, The digit pass, and the race that makes it wrong
  - Idea: pass 2 must keep the order pass 1 made, and atomicAdd hands out slots in arrival order, so the sort comes out wrong.
  - Rests on: "LSD sort needs that order\nto be the input order, because the input order holds the result of every earlier pass"
  - Steps: 1 keys 0x0102, 0x0101. 2 pass on low byte: 0x0101 first. 3 high byte equal, same bucket. 4 stable: order kept. 5 atomic: the later thread wins the first slot. 6 unsorted. 7 rank from input order fixes it.
  - Numbers: 4.2.
  - Diagram: replaces the ASCII trace.
  - Same idea: `gpu_algorithms_sort_sparse_graph_and_search`, `parallel_patterns_reduction_scan_histogram`.
- **look-back-stops-at-the-first-prefix** (A)
  - Heading: 4.3, Onesweep
  - Idea: a tile finds its offset by walking left, adding local counts until one finished prefix.
  - Rests on: "A tile does not wait for its predecessor to finish. It adds local counts while it walks and stops\nat the first inclusive prefix it finds."
  - Steps: 1 five status words. 2 tile 4 posts its local count. 3 add 829 (L). 4 add 803 (L). 5 add 1640 (P), stop. 6 3272. 7 tile 4 posts P. 8 an empty word means spin.
  - Numbers: 812, 1640, 803, 829, 3272 (4.3).
  - Diagram: replaces the ASCII status words.
  - Same idea: `parallel_patterns_reduction_scan_histogram` (single-pass scan).
- **keep-only-the-bucket-with-the-kth** (A)
  - Heading: 4.5, Radix select for top-k
  - Idea: count the top byte, walk buckets from the largest until k is covered, throw the rest away, repeat on the next byte.
  - Rests on: "Most of the array is gone after the first pass."
  - Steps: 1 a row of scores. 2 histogram of the top digit. 3 walk from 255, subtract counts from k. 4 bucket found, others fade. 5 next digit inside it. 6 exact k-th key. 7 gather above it plus ties.
  - Numbers: N 128,256, k 50, about N/256 = 500 survivors.
  - Diagram: adds to the top-k flowchart.
  - Same idea: `gpu_algorithms_sort_sparse_graph_and_search`.
- **waiting-tiles-fill-every-sm** (B): tile id from blockIdx.x lets later blocks spin in all slots while the earlier one never starts; an atomic ticket fixes it (4.3).
- **lanes-rank-themselves-before-scatter** (B): match_any finds lanes with the same digit, popc of the lower ones gives the slot (4.2 code).
- **warp-keeps-the-best-k-in-registers** (B): most candidates fail one compare, full queues merge (4.6).

Stills

- 4.1, float to key: number line of raw bit order (negatives last and reversed) against mapped order.
- 2, traffic: bars for sort 2.10 GB, select 657 MB, filtered select 263 MB.

Page faults

- 10: "The table spans 5.5x between a 24-bit keys-only sort\n   and a 64-bit key with a payload." The table gives 2.24 ms and 16.0 ms, which is 7.1x. 5.5x is against the 32-bit keys row (2.88 ms).
- 3 (doubt): "a tile writes 256 runs of about 16 keys each", but `stable_scatter` writes one 256-key round at a time with a barrier, so one store sends about one key per bucket. Long runs need L2 to merge 16 rounds.

## case_studies/implement_high_performance_reduction.md

Clips

- **fix-one-defect-gain-another** (A)
  - Heading: 4.1 to 4.3, rungs 1 to 3
  - Idea: the same tree with three index rules: masked lanes, then full lanes piled on few banks, then both fixed.
  - Rests on: "Divergence is fixed, the modulo is gone, and bandwidth barely moves"
  - Steps: 1 eight lanes, eight banks. 2 modulo: every other lane dark, banks distinct. 3 strided index: lanes pack left. 4 their words fold on the same banks and queue. 5 sequential: first half adds second half. 6 lanes packed and banks distinct. 7 times 2.35, 1.98, 0.68 ms.
  - Numbers: 4.1 to 4.3, 32 banks of 4 bytes, up to 8-way.
  - Diagram: adds to the ASCII tree.
  - Same idea: `shared_memory_and_bank_conflicts`, `parallel_patterns_reduction_scan_histogram`, `warps_and_simt_execution`.
- **drifting-lanes-race-on-the-last-warp** (A)
  - Heading: 4.5, Rung 5
  - Idea: with a program counter per thread, one lane overwrites a slot before another lane reads it, unless __syncwarp splits read and write.
  - Rests on: "lanes may now be at different instructions, so a lane's write and another lane's read of the same slot are unordered"
  - Steps: 1 lanes 0 and 1, shared slots. 2 lockstep: both read, then both write, right. 3 lane 1 runs ahead. 4 it writes the slot lane 0 has not read. 5 wrong sum. 6 barrier between read and write: order held.
  - Numbers: 9 to 3 block barriers (4.5 table).
  - Diagram: new.
  - Same idea: `warps_and_simt_execution` and `warp_level_primitives_and_cooperative_groups` (independent thread scheduling).
- **shuffle-folds-the-warp-in-five-steps** (B): 32 lanes to lane 0 with offsets 16, 8, 4, 2, 1; owned by `warp_level_primitives_and_cooperative_groups`.
- **second-element-added-on-the-way-in** (B): half the blocks, each thread adds two on load (4.4).
- **too-few-requests-to-fill-the-memory-pipe** (B): 108 blocks reach 21% of peak, a larger grid 88% (4.7). Like `stages-wait-while-the-pipe-fills` (ml).

Stills

- none needed: tree and summary table exist.

Page faults

- 4.8 table: rung 1 is "baseline (divergent + bank-conflicted)", and 4.1 says "Rung 1 is conflict-free". Rung 2 says "bank conflicts remain", and 4.2 says it introduces them.
- 2: "N = 2^10 (1,024):    4 blocks           -- single kernel launch fully reduces" against "Every rung above 1 block requires a SECOND combine step".
- 4.6 `launchReduce6`: the default case launches 256 threads with `grid` and `shmem` computed from the other `block_size`. For 1024 it sums a quarter of the input; for 64 it overruns shared memory.
- 9, TF32 pitfall: "cuBLAS's own default math mode permits TF32 on Ampere and later", while `numerical_precision_and_determinism` section 4 says cuBLAS GEMM does not use TF32 by default. Needs source.

## case_studies/optimize_llm_inference_kernels.md

Clips

- **fast-kernels-leave-the-gpu-waiting-on-the-cpu** (A)
  - Heading: 4.5, CUDA Graphs for the Decode Loop
  - Idea: the CPU needs about 5 us per launch; once kernels get shorter than that, gaps open on the GPU line, and one graph launch closes them.
  - Rests on: "success at making the kernels fast is what drives the loop into the launch-bound regime."
  - Steps: 1 CPU and GPU lanes. 2 13B FP16: 27 us kernels, the CPU runs ahead. 3 quantize: kernels shrink to 4.7 us. 4 the GPU queue drains. 5 gaps appear. 6 capture the step. 7 one launch, the lane is solid again.
  - Numbers: 5 us, 27 us, 4.7 us, 320 kernels per token.
  - Diagram: replaces the regime table.
  - Same idea: `cuda_graphs`, `cuda_programming_model_and_kernels` (launch overhead).
- **paged-read-follows-the-block-table** (B): logical blocks jump to scattered physical blocks, coalesced inside each; `llm/vllm_deep_dive` owns paging.
- **dequant-to-a-buffer-moves-five-times-the-bytes** (B): read INT8, write FP16, read FP16, against one fused read (4.3).
- **stale-block-table-inside-a-graph** (B): a pointer baked at capture keeps reading freed blocks (9).
- batching and online softmax: use `one-weight-read-serves-the-whole-batch` (ml) and `running-max-rescales-old-sum` (flash attention case study).

Stills

- 2, AI on a number line: decode 1, batch 32, ridge 330, prefill 512.

Page faults

- 4.2 and 5: a 32 KB score write and read per query "becomes the dominant cost at long context" and "dwarfs the actual K/V read cost". At 4,096 tokens the K and V read per head and layer is about 2 MB (400 KB with the 5:1 GQA share), far above 32 KB.
- 4.4: the RMSNorm fusion saves 1.6 MB per token against 26 GB of weights (0.006%), yet the comment says "~4-6% decode-step latency reduction from\n    // this one fusion alone".
- 4.1: the naive kernel comment says Memory Throughput "reads 85%+", and the comment under the fix says "naive kernel achieves ~52%\n// of peak HBM bandwidth".
- 2: "batch=32:  AI ~= 32.0 ... (near ridge; returns diminishing)", and the ridge on the same page is ~330.
- Intuition: decode intensity is "roughly 2 FLOPs/byte", section 2 computes 1.0.
- 4.3 BROKEN: "5x the original weight size". The 5 units are INT8 sizes; against the original FP16 weights it is 2.5x.

## case_studies/optimize_matrix_multiplication_kernel.md

Clips

- **one-slab-loaded-then-used-by-the-whole-block** (A)
  - Heading: 3, High-Level Architecture (also 4.3)
  - Idea: a slab of A and B moves from HBM once, every thread works on it many times, then the next slab replaces it while the sum stays in registers.
  - Rests on: "Each pass through the loop moves one `BK`-deep slab of `A` and `B` from HBM into shared memory\nonce"
  - Steps: 1 A, B, C grids in HBM. 2 one BK slab flies to shared memory. 3 barrier. 4 each thread takes its 8 A and 8 B values. 5 64 multiply-adds into its tile. 6 next slab, accumulator kept. 7 K done: write C once.
  - Numbers: 64x64 tile, BK 8, TM = TN = 8, 64 threads; AI 0.25, 8, 16.
  - Diagram: adds to the flowchart and the tiling grid.
  - Same idea: `gpu_computing_foundations`, `shared_memory_and_bank_conflicts`, `tensor_cores_and_mixed_precision`.
- **warp-walks-down-a-column** (B): row from threadIdx.x scatters 32 lanes, swapping to col joins them (4.1, 4.2); `memory_coalescing_and_access_patterns` owns it.
- **each-value-read-once-for-64-sums** (B): register micro-tile cuts shared reads from 2 to 0.25 per FMA (4.4).
- roofline climb: use `blocking-slides-gemm-past-the-ridge`.

Stills

- none needed: table, flowchart and grid cover it.

Page faults

- 4.5: "both operands live inside the H100's 50 MB L2". A and B are 33.5 MB each, 67 MB together, so they do not both fit, and the ~1,000 FLOP/byte and compute-bound result do not follow.
- 9: at K < 256 "the fix that actually helped was increasing `BK`", while section 2 says "BK cancels out of the ratio" and HBM bytes per FLOP depend on BM and BN alone.
- 9 and 11: row-major buffers passed straight to cuBLAS "silently returns the transpose of the intended result". Column-major reads them as A^T and B^T, so for square matrices the row-major result is B @ A, not (A @ B)^T.
- 4.1: a scattered 4-byte load reaches "roughly 1/32" of bandwidth, but section 8 counts 32-byte sectors with a floor of 4 per warp, which is 8x waste, 1/8.
- 4.5 and 6: 850 TFLOP/s is the rung 5 result and is used for fleet sizing, yet section 6 says cuBLAS at that figure is "well\nahead of the hand-tiled WMMA kernel above".
- 4.4 (doubt): 48 TFLOP/s at AI 16 needs all of 3 TB/s, above the 90% the page takes as reachable.

## case_studies/optimize_moe_expert_parallel_dispatch.md

Clips

- **tokens-fan-out-to-their-experts-and-back** (A)
  - Heading: 3, High-Level Architecture (also Intuition)
  - Idea: the router picks experts at run time, so counts travel first, rows are sorted by expert, sent in uneven chunks, computed, and returned to be weighted and summed.
  - Rests on: "You cannot send\na ragged payload until every receiver knows how many bytes to expect"
  - Steps: 1 tokens on ranks, each tagged with 2 experts. 2 count per expert. 3 small count exchange. 4 rows regroup by expert. 5 uneven chunks cross. 6 grouped GEMM. 7 partials fly home. 8 weighted sum to one row.
  - Numbers: k = 8 drawn as 2; 234.9 MB out, 469.8 MB back (2).
  - Diagram: adds to the six-stage flowchart.
  - Same idea: `llm/mixture_of_experts` (routing only), `multi_gpu_programming_and_nccl`.
- **overlap-hides-compute-not-the-wire** (A)
  - Heading: 3, Where the time actually goes
  - Idea: sliding the GEMM under the next dispatch removes its 1,070 us, and the two transfers stay.
  - Rests on: "Overlap converts the\n1,070 us of compute from additive to free. It does not touch the 7,700 us of transfer"
  - Steps: 1 bars end to end. 2 GEMM slides under dispatch. 3 total shrinks a little. 4 wire bars unchanged. 5 intranode: wire bars shorter than GEMM, all hidden.
  - Numbers: 2 and 3; see the combine fault below before drawing.
  - Diagram: replaces the ASCII timeline.
  - Same idea: `async_data_movement_and_warp_specialization`, `multi_gpu_programming_and_nccl`.
- **row-leaves-when-its-slot-is-known** (A)
  - Heading: 4.6, The device-initiated version
  - Idea: the host path waits for the kernel to end, then the CPU, then the collective; the fused kernel writes each row into the peer as soon as it has a slot.
  - Rests on: "The row leaves the moment it is ready -- not when the kernel ends."
  - Steps: 1 GPU, host, peer lanes. 2 permute all rows. 3 kernel ends. 4 host reads counts and waits. 5 collective starts. 6 fused: row 1 lands while row 40 is computed. 7 barrier signals the peer.
  - Numbers: 88 us gather folded away.
  - Diagram: new.
  - Same idea: `multi_gpu_programming_and_nccl/device_initiated_communication`.
- **two-tokens-claim-slot-17** (B): a plain read and write of the cursor loses a row, atomicAdd gives a ticket (4.2).
- **peer-reads-before-the-signal** (B): the GEMM reads the last batch when the barrier is missing (4.6).
- **one-hot-expert-holds-every-rank** (B): the collective ends at the slowest rank (10, 11).

Stills

- 2: bytes and time per layer, intranode against internode, dispatch and combine.

Page faults

- 3 and 10: the timeline gives combine 3,850 us internode, but combine is 469.8 MB, twice dispatch, so about 7,700 us at 61 GB/s. The 7,800 us layer, 476 ms pass and "7700 us of the 7800" all follow from this.
- 10: "FP8 dispatch is worth 324 us per layer internode". FP8 saves 234.9 MB, which is 3,850 us at 61 GB/s; 324 us is the intranode figure.
- 9 and 11: "800 GB/s on 64 SMs against one\n  at 726 GB/s on up to 64: the second is better ... the 52 SMs it gives back". Up to 64 gives back none; 52 means 12.
- 1 and 6: the 12 SM budget with 700 GB/s intranode cites 726 GB/s, which section 6 says used up to 64 SMs; 12 SMs is the internode row.
- 4.6 `fusedDispatch`: only warp 0 gets the slot. Lane 0 of every other warp has threadIdx.x != 0, so it shuffles 0 and writes into slot 0. It also uses a fixed `INV_SCALE` where section 1 asks for per-token scales.
- 4.7: the row-count check "fails loudly on the atomicAdd race in 4.2". The race overwrites a slot and leaves the dispatched row count at tokens x k, so the check passes.
- Intuition: "234 MB of activations to seven different\n> destinations". 234 MB is the whole rank batch, which goes to up to 63 other ranks.

## case_studies/port_a_cpu_pipeline_to_gpu.md

Clips

- **state-crosses-the-bus-every-step** (A)
  - Heading: 4.3, BROKEN -> FIX
  - Idea: the first port ships state out and back on each of 252 steps while the GPU waits; the fix sends params once, loops inside, and returns payoffs once.
  - Rests on: "BROKEN: first draft -- copies per-path state back to host every single time"
  - Steps: 1 state on host. 2 copy in (slow bar). 3 one short kernel tick. 4 copy out. 5 CPU walks every path. 6 repeat, GPU mostly idle. 7 fixed: one copy in, 252 ticks in registers. 8 one copy out.
  - Numbers: 500 us transfer against 11.8 us compute per step; 5.6 h against 4.2 h CPU against 772 s fixed.
  - Diagram: new.
  - Same idea: `memory_management_and_data_transfer`.
- **serial-tail-stays-when-the-rest-shrinks** (B): 95 percent shrinks to 15 s, the 756 s CPU tail stays, four GPUs change 772 s to 761 s (2, 10).
- **checkpoint-reads-a-half-copied-buffer** (B): the host reads the pinned buffer before the async D2H ends (4.5).
- **next-shard-loads-while-this-one-computes** (B): two streams, two buffers (4.5); `streams_events_and_concurrency` owns it.

Stills

- 2: three stacked wall-time bars (CPU 15,120 s; naive 20,160 s = memcpy 4,480 + kernels 15 + host check 15,665; fixed 772 s = serial 756 + GPU 14.8 + 1).

Page faults

- 4.5 `price_portfolio_pipelined`: nothing reads `h_payoffs_pinned` and the function returns void, so shards 2 to 7 overwrite earlier results. Sections 8 and the text call shards "checkpointed independently".
- 8: the `GpuIdleDuringComputePhase` alert needs a 5 min average and `FOR 2m` in the compute phase, which lasts 14.8 s, so it cannot fire.
- 4.5 (doubt): the 20 GB payoff array is the "binding reason" for shards to fit a 24 GB L4, but 20 GB is below 24 GB.

## case_studies/port_an_llm_kernel_to_amd_mi300.md

Clips

- **wave64-mask-drops-the-upper-lanes** (A)
  - Heading: 4.2, Wave64 traps
  - Idea: a 64-lane vote squeezed into 32 bits loses the upper half, so 24 valid slots count as 0 and lane ids 32 to 63 reuse 0 to 31.
  - Rests on: "The 24 valid slots sit entirely in the half that the 32-bit copy throws away."
  - Steps: 1 64 lanes, 40 to 63 valid. 2 ballot fills a 64-bit word. 3 copy into 32 bits, top half falls off. 4 count reads 0. 5 ids wrap at 32. 6 all writers hit slot 0. 7 fixed: 64-bit mask, count 24, each its own slot.
  - Numbers: 32 and 64 lanes, valid 40 to 63, 24.
  - Diagram: replaces the ASCII lane row.
  - Same idea: `case_studies/ship_one_kernel_across_nvidia_amd_and_apple`, `warp_level_primitives_and_cooperative_groups`, `hip_programming_and_porting`.
- **shuffle-from-16-leaves-two-sums** (B): a 64-lane reduce that starts at offset 16 ends with partials in lanes 0 and 32 (4.2).
- **same-bits-other-number** (B): OCP FP8 bytes viewed as FNUZ decode to other weights with no error (4.7).
- XCD remap: use `same-tile-missed-in-two-l2s`.

Stills

- 4.3: LDS bytes per tile shape (130, 66, 34, 18, 10 KB) against the 64 KB line, with 227 KB for H100.

Page faults

- 4.9: `B * L * 8 * 128 * 2 * 2` for B = 16, L = 8192 is 536,870,912, not "268,435,456 B = 268 MB". The "268 MB, about 51 us" below is also half. Section 2 gives 33.5 MB per sequence per layer, so 537 MB.
- 4.8: ".vgpr_count` at or below 168" for 3 waves per SIMD. VGPRs come in blocks of 16, so 168 rounds to 176 and 3 x 176 = 528 > 512. The limit is 160.
- 3: the caption says "The red boxes are where straight ports break", but the diagram has no red box; `wave` and `lds` are purple.

## case_studies/run_llm_inference_on_apple_silicon.md

Clips

- **lanes-stride-a-packed-row** (B): 32 lanes take 32 words, jump by 32, unpack 8 nibbles each, then `simd_sum` to one value (4.3); the ASCII grid shows most of it.
- **wrong-nibble-first** (B): reading the high end of a word first pairs each weight with the wrong input, at full speed (4.3).
- **model-passes-the-ram-check-then-pages** (B): 26.6 GB "fits" 32 GB, exceeds the GPU working set and re-reads pages each token (4.1, 9).
- **moe-reads-only-routed-experts** (B): 16.9 GB stays resident, 1.69 GB is read per token (2).
- decode roofline: use `each-token-reads-all-weights`; batching: use `one-weight-read-serves-the-whole-batch` (`ml` list).

Stills

- none needed: chart, budget bars and tables cover it.

Page faults

- 3: the caption says "the unified memory pool (red)", but `UM` has class `req`, which is cyan; no node is red.
- 9 (doubt): a `half` accumulator overflowed past 65,504 over 4,096 products with activations near 3. With weights near 0.02, as in the test, the worst case is below 1,000.
- 9: a 60K-token paste gives "8.6 GB of KV cache"; 60,000 x 147,456 B is 8.85 GB.

## case_studies/ship_one_kernel_across_nvidia_amd_and_apple.md

Clips

- **literal-32-reads-unwritten-slots** (A)
  - Heading: 4.3, the wavefront width is a template parameter
  - Idea: the block fills one partial sum per real warp, then adds as many as a literal says, so on 64-lane hardware it adds four slots nobody wrote.
  - Rests on: "On CDNA the final reduction reads four shared-memory slots that nobody wrote in this launch"
  - Steps: 1 256 threads. 2 NVIDIA: 8 warps write slots 0 to 7. 3 reads 0 to 7, right. 4 AMD: 4 waves write 0 to 3. 5 reads 0 to 7, four hold old values. 6 the norm changes between runs. 7 one width for both lines fixes it.
  - Numbers: 256, 32, 64, 8 and 4 (diagram).
  - Diagram: replaces the ASCII block row.
  - Same idea: `case_studies/port_an_llm_kernel_to_amd_mi300`, `hip_programming_and_porting`.
- **reader-arrives-before-the-writers** (A)
  - Heading: 4.4, Metal Shading Language through MLX
  - Idea: SIMD-groups do not move together, so group 0 adds partial sums before the others write them; a barrier makes it wait.
  - Rests on: "SIMD-groups in a threadgroup are not in lockstep with each other. SIMD-group 0 can\n# reach the read while SIMD-groups 1-7 are still summing"
  - Steps: 1 8 groups sum at different speeds. 2 group 0 finishes first. 3 it reads 8 slots, some old. 4 wrong norm. 5 barrier: group 0 waits. 6 writes the total. 7 second barrier: all read it.
  - Numbers: 8 SIMD-groups of 32.
  - Diagram: new.
  - Same idea: `synchronization_and_atomics`, `metal_compute_programming`, `vulkan_compute_fundamentals`; one barrier clip can serve all four.
- **square-overflows-to-a-zero-row** (B): 300 squared passes 65,504, the mean is inf, rsqrt is 0, the row is all zeros (4.2).

Stills

- none needed: the two flowcharts and the ASCII block cover it.

Page faults

- 4.5: the Vulkan fallback "moves about 1.5x the bytes of the tuned backends". It makes 6 FP32 accesses per element (24 B) against 4 FP16 accesses (8 B), which is 3x.
- 3: the caption says "The CI (red)", but `CI` has class `io`, which is blue; no node is red.
- 2 (doubt): the chart at 80% of peak is called the done line, but sections 4.6 and 8 gate at 80% of measured copy bandwidth, which is a lower bar.

## case_studies/write_a_blackwell_gemm_with_cute_dsl.md

Clips

- **accumulate-flag-adds-the-last-tile** (A)
  - Heading: 4.6, The MMA warp, and the accumulate flag
  - Idea: a persistent block reuses one accumulator, so if the first multiply of a tile does not overwrite, each tile carries all earlier ones.
  - Rests on: "The very first output tile a CTA computes is\n*correct* — TMEM happened to be zero. Every subsequent tile carries the residue of the previous\none."
  - Steps: 1 empty accumulator. 2 tile 1 adds K slices, right. 3 store, box keeps its sum. 4 tile 2 adds on top, wrong. 5 tile 3 worse. 6 fix: first slice overwrites, later ones add.
  - Numbers: 3 tiles drawn; flag False then True.
  - Diagram: new.
  - Same idea: `tensor_cores_and_mixed_precision`.
- **persistent-block-pulls-the-next-tile** (A)
  - Heading: 2, Tile count and the persistent-kernel argument
  - Idea: one block per tile pays a cold start each wave; a persistent block takes the next tile and loads it while the last one drains.
  - Rests on: "every wave, a fresh CTA launches with empty\nshared memory, issues its first TMA, and stalls for the full HBM latency"
  - Steps: 1 grid of tiles, 4 SM lanes. 2 wave 1: stall, compute, drain. 3 wave 2 stalls again. 4 persistent: one stall. 5 next tile loads under the drain. 6 lanes end sooner.
  - Numbers: 2,048 tiles, 148 SMs, about 28 waves.
  - Diagram: new (the ASCII timeline shows only the steady state).
  - Same idea: `case_studies/build_a_flash_attention_kernel`, `occupancy_and_launch_configuration`.
- stage ring: use `enough-stages-hide-the-latency`; early release of the accumulator: use `ping-pong-hides-the-epilogue`.
- **one-fetch-lands-in-both-blocks** (B): a multicast copy fills two shared memories with one HBM read (4.5).

Stills

- none needed: flowchart and ASCII pipeline cover the roles.

Page faults

- 4.5 and 11: multicast "halves B traffic — 134 MB down to 67 MB". Section 2 gives B as 134,217,728 B, so HBM cannot read it in 67 MB.
- 9: "a single CTA processes\n  ~14 tiles, so **13 of 14 output tiles are wrong**". 2,048 MMA tiles over 74 two-CTA clusters is about 28 tiles per CTA.
- 2: "220 KB / 32 KB = 6 stages    (192 KB), 36 KB left over". 220 - 192 is 28 KB.
- 2 (doubt, needs source): intensity 2,731 counts each matrix once. Each output tile stages 256 x 8192 of A and 128 x 8192 of B, about 12.9 GB over 2,048 tiles, so the figure holds only if L2 serves almost all of it.

## cross_vendor_gpu_concept_map/cross_vendor_gpu_concept_map.md

Clips

- **fold-from-16-stops-at-lane-31** (A)
  - Heading: 6.3, the hardcoded offset on a 64-lane wavefront (also 14)
  - Idea: five shuffle steps gather 32 lanes into lane 0, so on 64 lanes the upper half never arrives and each softmax row sums to about 2.
  - Rests on: "lanes 32..63 never reach lane 0"
  - Steps: 1 64 lanes hold values. 2 offset 16 folds. 3 then 8, 4, 2, 1. 4 lane 0 has 0 to 31, lane 32 holds the rest, unread. 5 denominator half, row sums 2. 6 start at width / 2: six steps reach all.
  - Numbers: offsets 16 to 1, 32 of 64 lanes, row sum 2.0.
  - Diagram: replaces the text walk in 6.3.
  - Same idea: `case_studies/ship_one_kernel_across_nvidia_amd_and_apple`, `case_studies/port_an_llm_kernel_to_amd_mi300`, `hip_programming_and_porting`; pairs with the five-step warp fold in `warp_level_primitives_and_cooperative_groups`.
- ballot truncation: use `wave64-mask-drops-the-upper-lanes`.
- **narrow-subgroup-makes-more-partials-than-lanes** (B): a 4-wide subgroup turns 256 threads into 64 partials, so the last stage needs a loop (6.2).

Stills

- none needed.

Page faults

- 5, "One concept, four names": the caption says "each red concept", but `B`, `M` and `X` have class `amd`, which is orange, the colour the same caption gives to AMD.

## cuda_graphs/conditional_nodes_and_device_graph_launch.md

Clips

- **tail-launch-waits-for-the-parent** (B): fire-and-forget g1 starts at once beside the parent, tail g2 starts after the parent ends, so a decode graph can relaunch itself (5).
- **device-loop-asks-the-host-once** (B): 150 host launches and token copies fall to one launch while a WHILE node loops on the GPU (14); the unrolled ASCII in 5 shows most of it.

Stills

- none needed.

Page faults

- 10 and 12, stale handle: "The handle is evaluated when the node executes and again after each completion of the body" against "the conditional node can read a stale value from a prior iteration". If the re-check follows body completion, a write in the body cannot be missed; the real risk is the check kernel reading the token before sampling writes it.
- 5, self-relaunch: "the relaunch is unconditional inside the kernel's own code path", but `selfRelaunchKernel` in 6.3 relaunches only under `if (*stop_flag == 0)`.
- 14, FIX code: `d_step_count` is never reset in `runToCompletion`, so a second request starts from the old count (doubt: reset may be left out of the sketch).

## cuda_graphs/cuda_graphs.md

Clips

- eager launch gaps against one graph launch: use `fast-kernels-leave-the-gpu-waiting-on-the-cpu` (2, walk example: 60 nodes, 300 us eager, 185 us graph).
- **graph-keeps-the-old-address** (B): the name moves to buffer B, the captured nodes still point at buffer A, `copy_` into A is what reaches them (10).
- **capture-records-instead-of-running** (B): inside the capture brackets each launch drops into a graph, nothing runs until the graph launch (4.1).

Stills

- 4.5 Multi-stream capture: two stream lanes, record and wait event arrows, and the fork and join DAG they become.

Page faults

- 5, heading "A small dependency DAG (fan-out / fan-in)": the diagram is one straight chain, H2D to D2H, with no fan-out or fan-in.
- 6.3, `replayWithNewBuffers` takes `graphExec` by value, then destroys and re-instantiates it: the caller keeps a destroyed handle and the new one leaks.
- 14, FIX: the comment says "patched via cudaGraphExecUpdate rather than a full re-capture", but `generateToken` calls only `setKvCacheSlot` and no update.
- 2: "`roughly 1.2-2x` reported by vLLM and TensorRT-LLM above sits below it" about the 1.62x to 3.16x bracket; the two ranges overlap.

## cuda_math_and_dnn_libraries/cuda_math_and_dnn_libraries.md

Clips

- **stream-k-spreads-the-k-loop-over-idle-sms** (A)
  - Heading: 6, GEMM Work Decomposition
  - Idea: 64 output tiles leave half of 132 SMs idle until the K loop itself is cut, first in halves, then in equal runs that cross tile edges.
  - Rests on: "Data-parallel finishes in 128 iteration-times with 52% of the chip idle."
  - Steps: 1 64 tiles, 132 SMs, 128 K steps each. 2 one CTA per tile: 68 SMs sit idle. 3 split-K 2: 128 CTAs, 64 steps, partials added. 4 Stream-K: one long strip of 8,192 steps. 5 cut into 132 runs of 62 or 63. 6 a run ends mid-tile, partial is passed on. 7 finish at 63 steps, all busy.
  - Numbers: M = N = 1024, K = 8192, 128x128 tiles, BK 64, 132 SMs, all on the page.
  - Diagram: replaces the three-row ASCII.
  - Same idea: `tensor_cores_and_mixed_precision`, `occupancy_and_launch_configuration` (tail effect).
- **gelu-round-trip-folds-into-the-gemm** (B): the separate GELU kernel reads and rewrites the tensor in HBM; as an epilogue it never leaves the chip, 1007 us to 810 us (14).

Stills

- none needed.

Page faults

- 5, row-major against column-major: `| 1 3 5 | / | 2 4 6 |` is called "the TRANSPOSE of A". The transpose of the 2x3 A is 3x2: rows 1 4, 2 5, 3 6. "two fixed points of the transpose" rests on the same error.
- 10, BROKEN GEMM: "just C = A^T * B^T instead of C = A * B" holds only for square shapes; with `lda = M` a non-square buffer is a reshuffle, not a transpose.
- 8 against 4: the precision table gives cuBLAS "FP8 (GemmEx paths)", but 4 says "`cublasGemmEx` has no FP8 path".
- 14: "more than the GELU kernel's own 186 us, because the separate launch's overhead vanished too". The 1007 us sum holds kernel times only; the extra 11 us is Linear 1 going from 412 to 401 us.

## cuda_memory_model_and_hierarchy/cuda_memory_model_and_hierarchy.md

Clips

- stencil halo staged once in shared memory (14): use `load-the-border-once`.
- **divergent-constant-read-replays-per-address** (B): one address serves 32 lanes in one fetch, 32 addresses replay 32 times (4.5).
- **local-array-multiplies-by-the-block-size** (B): 256 private 1 KB histograms in HBM shrink to one shared 1 KB array, then 256 atomics (10).
- **copy-ladder-drops-registers-then-addressing** (B): register-staged copy stalls the warp, `cp.async` skips the register, TMA uses one thread (4.9).

Stills

- none needed.

Page faults

- 3 and 5: "Each level down is roughly 10-20x slower than the level above it", but the chart's 1, 30, 200, 500 cycles give 30x, 7x and 2.5x.
- 3 against 5: "64 KB working set for constant" and "the 64 KB is the address-space limit, not the cache size".
- 8, quadrant: the title says "six memory spaces", but it plots L2 Cache, which is not one of the six, and leaves out Local.
- 10: the BROKEN kernel writes one histogram per thread to `out[idx * 256 + b]`; the FIX adds into one histogram `out[b]`, so it computes a different result.

## cuda_programming_model_and_kernels/cuda_programming_model_and_kernels.md

Clips

- launch errors that show up later (2, 10): use `error-surfaces-three-calls-later`.
- **blocks-go-to-whichever-sm-is-free** (B): one grid drains onto 20 SMs or 132 SMs in any order, with no rebuild (1, 2).
- **grid-rounds-up-past-the-data** (B): n = 6 launches 8 threads and the guard turns 2 away (5); the ASCII shows it.
- **grid-stride-thread-hops-by-the-total** (B): each thread takes one element, jumps `gridDim.x * blockDim.x`, and stops at n (6.2).

Stills

- none needed.

Page faults

- 6.1 against 12: the CuPy call passes a plain Python `n`, but 12 says the type must be `cp.int32(n)`, "not a bare Python `int`".
- 10 and 12: a bad launch configuration "fails asynchronously", but 12 also says `cudaGetLastError()` sees launch errors "essentially synchronously", as does the code comment in 6.1.
- 14: the extra threads in x "compute `idx` values past the end of `gray`". Columns 1000 to 1007 mostly land on the next row's pixels, inside the buffer; only the last rows run past the end.

## cuda_toolkit_and_compilation/cuda_toolkit_and_compilation.md

Clips

- **one-fatbinary-meets-three-gpus** (B): the same file runs native SASS on A100, JITs PTX on a newer GPU, and fails with no PTX (5, 14); the flowcharts show it.
- **register-drawer-fits-fewer-blocks** (B): 16 registers stop at the 2,048-thread cap, 48 registers stop at 5 blocks (6); give it to `occupancy_and_launch_configuration`.
- **lazy-load-keeps-the-consumer-from-starting** (B): a spinning producer blocks the first load of the kernel that would set its flag (6).

Stills

- none needed.

Page faults

- 2 against 4: SASS is "tied to one exact `sm_XX` and will not run" on a different one, but "a `sm_80` cubin, for instance, runs on every Ampere and Ada part".
- 14, JIT cost walk: it amortizes to "0.45 ms per run", then takes the share of a 1-hour run as `0.450 / 3,600 s`, which is the whole 450 ms and not 0.45 ms.

## cute_layout_algebra/cute_layout_algebra.md

Clips

- **composition-walk-splits-at-the-mode-edge** (A)
  - Heading: 6.2 Composition
  - Idea: B picks 1-D indices of A; B's stride of 3 fits twice in A's mode of size 6 and then crosses into the next mode, so B's size-4 mode becomes (2,2).
  - Rests on: "two steps fit inside the mode, then the walk crosses into A's second mode. CuTe expresses that crossing as a new sub-mode."
  - Steps: 1 draw A as two columns of 6 with offsets 8 x row + 2 x column. 2 B starts at index 0, offset 0. 3 step by 3 to index 3, offset 24. 4 next step, index 6, jumps to column two, offset 2. 5 index 9, offset 26. 6 label the four as (2,2) with strides (24,2). 7 B's second mode repeats it 3 times, stride 8.
  - Numbers: A = (6,2):(8,2), B = (4,3):(3,1), R = ((2,2),3):((24,2),8), all on the page; offsets 2 and 26 computed from A.
  - Diagram: new.
  - Same idea: none.
- **eight-row-reads-spread-across-the-banks** (B): chunk 0 of rows 0 to 7 stacks on banks 0-3, then SW128 sends each row to its own slot (5.4, 14); the grid shows most of it; `shared_memory_and_bank_conflicts` may own it.

Stills

- 6.3 complement: strip of 24 cells, colour A's {0,1,4,5} and each shifted copy at {2,8,10,16,18}, each cell covered once.

Page faults

- 14 step 2, doubt: "`partition_S(gA)` and `partition_D(sA)` give `(CPY,CPY_M,CPY_K,k)` and `(CPY,CPY_M,CPY_K)`", but sA is `(128,64,3)` with a stage mode, so the second shape should keep PIPE.

## debugging_correctness_and_numerics/debugging_correctness_and_numerics.md

Clips

- No A of its own. Reuses error-surfaces-three-calls-later (6.1, 6.2) and reader-arrives-before-the-writers (14, the missing barrier).
- **lucky-schedule-hides-the-race** (B): one schedule gives the right sum and one a stale sum, racecheck flags both (14.2); the sequence diagram shows the hazard.
- **last-block-writes-past-the-end** (B): 3907 blocks of 256, the last one has 64 valid threads and 192 that write 768 bytes past the array (10.1).
- **fused-add-keeps-the-lost-bit** (B): 2^-24 is rounded away in two steps and survives in one `fmaf` (6.8).

Stills

- none needed.

Page faults

- 6.8 against 12: the code comment says "TF32 is the SILENT DEFAULT for FP32 matmul/conv on Ampere+", but 12 says "`torch.matmul` stays exact until you opt in".
- 14.1: worst-case gap is "1.53e-05 + 4.77e-07 = 1.58e-05", above the `rtol=1e-5` that 14.4 asserts and calls the sequential bound `256u` (which is 1.53e-05).
- 4.2 and 12: racecheck costs "an order of magnitude more than the other three tools", but the table has memcheck 2-20x against racecheck 10-100x, a factor of 5.
- 5.1, small: the node asks "Did a CUDA API call or launch report an error?" and one of its edges is "wrong output", which does not answer it.

## dynamic_parallelism_and_advanced_kernels/dynamic_parallelism_and_advanced_kernels.md

Clips

- **free-sms-steal-the-busy-sms-tiles** (A)
  - Heading: 4.6 Cluster Launch Control
  - Idea: a fixed persistent grid leaves one SM's share waiting; with CLC a running block cancels an unlaunched block and takes its index.
  - Rests on: "lets a running block\n**cancel a not-yet-launched block and take its index**"
  - Steps: 1 12 tiles, 4 SMs, SM3 busy. 2 static split: SM3 owns t3, t7, t11. 3 SMs 0-2 finish and idle while those wait. 4 rewind, 12 unlaunched blocks. 5 block on SM0 cancels block 4 and takes t4. 6 steals go on to t11. 7 SM3 frees and runs t3 only. 8 request fails, blocks exit.
  - Numbers: the page's ASCII grid: SM0 t0 t4 t7 t10, SM1 t1 t5 t8 t11, SM2 t2 t6 t9, SM3 t3.
  - Diagram: replaces the ASCII grid in 4.6.
  - Same idea: persistent-block-pulls-the-next-tile (global counter, different mechanism).
- **flag-overtakes-the-data** (A)
  - Heading: Producer-consumer hand-off (also 10)
  - Idea: without a fence the ready flag can reach another SM before the data, so the consumer reads an old value.
  - Rests on: "without the producer's\nfence, the \"ready\" flag can become visible before the data write does"
  - Steps: 1 producer writes data, then flag. 2 the two writes travel apart. 3 flag lands first. 4 consumer sees flag = 1. 5 reads the old slot. 6 replay with `__threadfence()`: flag waits for data. 7 consumer reads the new value.
  - Numbers: none needed.
  - Diagram: adds to the sequence diagram, which shows only the correct order.
  - Same idea: `synchronization_and_atomics`.
- **compacted-list-turns-21000-launches-into-one** (B): flagged cells gather into a dense list and one flat launch replaces about 20,972 child launches (14).
- Reuses tail-launch-waits-for-the-parent and persistent-block-pulls-the-next-tile.

Stills

- none needed.

Page faults

- 6.3 code: the producer loop `for (int i = blockIdx.x / 2; i < numTasks; i += gridDim.x / 2)` has no `threadIdx`, so every thread of a producer block pushes the same task.
- 6.3 code: `producerPush` takes `head % capacity` and writes without checking that `ready[slot]` is 0, so a fast producer overwrites unread items.
- 12: "the excess blocks queue forever behind a resident set that never yields", but the worker in 6.2 does `if (base >= numItems) break;`, so blocks exit; only a grid-wide wait deadlocks.
- 6.2 code: `__device__ unsigned long long g_nextWorkItem = 0;` is never reset, so a second launch finds the queue drained.
- 13: "Set `cudaDeviceSetLimit` for both sync depth and pending-launch count", but 3 says CDP2 has no device-side sync.
- 14, doubt: about 20,972 child launches against a pool that 3 gives as 2048 pending, with `cudaErrorLaunchPendingCountExceeded` on overflow; the BROKEN case is described only as slow.

## gpu_algorithms_sort_sparse_graph_and_search/gpu_algorithms_sort_sparse_graph_and_search.md

Clips

- **merge-path-cuts-rows-and-nonzeros-evenly** (A)
  - Heading: 6.5 SpMV, merge-path CSR
  - Idea: line up row ends and nonzeros as one list and give each thread an equal slice, so a long row is shared and finished later.
  - Rests on: "Each thread takes an equal-length diagonal of the merge, so every thread gets the same number of (row-end + nonzero) items, whatever the row lengths."
  - Steps: 1 eight rows, lengths 1,2,1,9,1,2,1,3. 2 one thread per row: thread 3 walks 9, others finish. 3 rewind, merge 20 nonzeros and 8 row ends into 28 items. 4 cut into 4 slices of 7. 5 slice 2 is all row 3. 6 slice 3 finishes row 3. 7 partial sums of row 3 are added at the end.
  - Numbers: row lengths from the page's 5 example; the slices of 7 are computed, not on the page (doubt: the page gives only three sentences on merge-path).
  - Diagram: new.
  - Same idea: none.
- **bfs-switches-from-push-to-pull** (A)
  - Heading: Direction-optimizing BFS
  - Idea: when the frontier gets large, unvisited vertices look for a parent and stop at the first one, which skips most edges.
  - Rests on: "Bottom-up has each unvisited vertex scan its neighbors and stop at the first one in the frontier, which skips most edges in the middle levels of a low-diameter graph."
  - Steps: 1 small graph, one source. 2 push level 1, few edges. 3 frontier grows. 4 push would check many visited neighbours. 5 switch: unvisited vertices pull. 6 each stops at its first hit. 7 frontier shrinks, back to push.
  - Numbers: alpha 14 and beta 24 as the switch rule; edge counts of the drawn graph are illustrative.
  - Diagram: adds to the state diagram.
  - Same idea: none.
- **two-inserts-both-see-an-empty-slot** (B): check then write loses a key; one `atomicCAS` sends the loser to the next slot (10); `synchronization_and_atomics` may own the idea.
- Reuses atomic-scatter-undoes-the-low-byte, look-back-stops-at-the-first-prefix, keep-only-the-bucket-with-the-kth, walk-the-graph-toward-the-query, code-becomes-a-distance-by-lookup.

Stills

- 6.6: frontier degrees, their prefix sum, and the equal edge slice each thread takes (the Merrill gather).

Page faults

- 14 option 1, doubt: `cusparseSpMV` is called on a "pattern-only matrix", but the CSR descriptor in 6.5 takes a values array, so the 4 GB of `val` would still be read and the 1.4 ms floor would not apply; needs source.

## gpu_computing_foundations/gpu_computing_foundations.md

Clips

- **stalled-warp-hands-the-cycle-to-a-ready-one** (A)
  - Heading: Latency Hiding via Parallelism
  - Idea: a warp that waits on a load costs nothing while another resident warp is ready to issue; with too few warps the scheduler sits idle.
  - Rests on: "As long as SOME warp is always ready, the ~400-800 cycle memory latency\nis fully hidden and the ALUs never sit idle."
  - Steps: 1 one warp, one scheduler. 2 warp 0 loads and stalls. 3 alone, the lane stays empty. 4 add warp 1 and warp 2. 5 warp 2 does FMAs while 0 and 1 wait. 6 data returns, warp 0 is ready. 7 enough warps, no empty cycle.
  - Numbers: load 400-800 cycles, arithmetic about 1 cycle, 4 schedulers per SM, all on the page.
  - Diagram: replaces the ASCII cycle timeline.
  - Same idea: `warps_and_simt_execution`, `occupancy_and_launch_configuration`; not enough-stages-hide-the-latency (software stages).
- **serial-part-becomes-the-whole-bar** (B): at N = 10, 100, 1000 the 0.95 part shrinks and the 0.05 part stays, 6.90x, 16.81x, 19.63x (6); serial-tail-stays-when-the-rest-shrinks is the same idea.

Stills

- none needed.

Page faults

- 5 scoreboard: the GPU needs "~2-4 ns" for one op but "~1 ns" for 10,000 ops in parallel, which cannot be less than one op.
- 6 code: `axpy<<<blocks, threads>>>(1.0f, d_x, d_y, n)` writes `d_y`, then `cudaMemcpy(h_out, d_out, ...)` copies `d_out`, which nothing wrote.
- 9 caption: "every \"no\" routes back to the CPU", but in the flowchart a "no" on arithmetic intensity goes on to a third question that can end in "GPU: bandwidth win".
- 4.4, small: "Every hop away from the GPU's own memory costs roughly an order of magnitude", but 3.35 TB/s to 900-1,800 GB/s is 2-4x.

## gpu_hardware_architecture/blackwell_and_rubin_architecture.md

Clips

- none: die layout, capability numbers and vendor specs are still facts.

Stills

- none needed.

Page faults

- 5, small: the caption says "Four compute-capability numbers" and the diagram draws five (10.0, 10.3, 11.0, 12.0, 12.1).
- 5, small: the data-center nodes 10.0 and 10.3 use the consumer colour `cons`, and the `dc` class is never used.

## gpu_hardware_architecture/gpu_hardware_architecture.md

Clips

- No A of its own. Reuses stalled-warp-hands-the-cycle-to-a-ready-one (6, warp scheduling).
- **lifting-one-ceiling-hands-the-limit-to-the-next** (B): carveout fix raises shared memory from 12.5% to 37.5%, then registers at 25% bind (14).

Stills

- none needed.

Page faults

- 14: "A 64 KB static __shared__ array does not compile at all", yet the diagnosis measures "Achieved Occupancy: 12.3%" on the "unchanged source, recompiled" for sm_90.
- 5 memory hierarchy: "Each hop down is roughly an order of magnitude slower and an order of magnitude larger" and "The capacity ratio between two tiers is always much larger than the latency ratio", but the walk below gives registers to shared as 30x latency and 0.9x capacity.

## gpu_portability_hip_sycl_and_beyond/gpu_portability_hip_sycl_and_beyond.md

Clips

- none: survey of APIs. The wave64 fold belongs to hip_programming_and_porting (fold-from-16-stops-at-lane-31).

Stills

- none needed.

Page faults

- 5 quadrant: "SYCL/oneAPI: [0.55, 0.62]" is top right, the caption says "nothing sits in the top-right".
- 8 chart: HIP untuned 68, tuned 89, caption ties the gap to 14. 14 gives 31% and 74% of peak, which is 40% and 95% of the CUDA 78%.
- 8 chart: SYCL 65 and OpenCL 47 (35 and 53 points lost) against "commonly cited in the 5-20% range" (6, also 2 and 12). needs source

## hip_programming_and_porting/hip_programming_and_porting.md

Clips

- **wave64-mask-drops-the-upper-lanes** (A)
  - Heading: 14, Step 3 and Step 4.
  - Idea: three 32s in one compaction kernel make the upper half of a wave64 write to wrong slots, with no crash.
  - Rests on: "`threadIdx.x & 31` gives lanes 32-63 the same lane IDs as lanes 0-31; the narrowed ballot drops the upper half's votes; and the explicit width of 32 makes lane 32 read its slot from lane 32's own `slot`, not from lane 0's atomic."
  - Steps: 1 one wave of 64 lanes, some lanes keep a token. 2 `&31` gives lanes 32-63 the ids 0-31. 3 the 64-bit ballot falls into 32 bits, upper votes drop. 4 lanes 0 and 32 both reserve slots, each with the lower half's count. 5 width 32: each half keeps its own base. 6 upper lanes rank by lower votes, writes collide, tokens are lost. 7 fix: `% warpSize`, `__popcll`, full-width shuffle, every kept token gets one slot.
  - Numbers: 64 and 32 from the page. Keep pattern (for example 3 below, 5 above: broken adds 3+3, fixed adds 8) is ours, mark as example.
  - Diagram: adds to 5.3.
  - Same idea: warp_level_primitives, concept map.
- **width-32-splits-the-wave-in-two** (B): a reduction with width 32 leaves two partial sums on a wave64 (10 pitfall 6).

Stills

- none needed.

Page faults

- cross page: portability 5 and 10 say this page teaches the offset-16 reduction and its fix. This page has no such code, only width=32 in pitfall 6.

## memory_coalescing_and_access_patterns/memory_coalescing_and_access_patterns.md

Clips

- **transpose-through-a-shared-tile** (A)
  - Heading: 14.1 to 14.3.
  - Idea: a warp reads a row into a shared tile, then the block writes rows of the mirrored block, so both global sides stay unit stride.
  - Rests on: "Swap block coordinates so the WARP still writes unit-stride addresses, just into the transposed block position of `out`."
  - Steps: 1 one 32x32 block of `in`, mirrored block in `out`. 2 a warp reads a row: 4 sectors. 3 naive: the same values go down a column, 32 sectors, 16 KB apart. 4 rewind, park the rows in the tile. 5 all warps wait at `__syncthreads`. 6 a warp reads a tile column and writes an `out` row: 4 sectors. 7 bus bytes: store side 8x before, 1x after.
  - Numbers: N 4096, TILE 32, stride 16384 B, 12.4% and 80.1% of 1935 GB/s (14.3.1, midpoints of quoted ranges).
  - Diagram: adds to the 14.1 flowchart.
  - Same idea: bank side of the tile read is on the shared_memory page.
- **warp-walks-down-a-column** (B): 10.1, one thread per row puts each lane in its own sector, one warp per row fills 4.
- **strided-store-wastes-the-sector** (B): stride 4, 8, 16, 32 bytes opens 4, 8, 16, 32 sectors, then the count stops at 32.

Stills

- none needed.

Page faults

- 6.8: `rowSumPitched` gives one thread per row, so lanes are `pitch` bytes apart. That is the pattern 10.1 marks BROKEN, and padding does not help it.
- 5.2: "Larger strides make it worse, not linearly but combinatorially". The 6.1.1 table doubles linearly (4, 8, 16, 32 sectors) and then stops.
- 5.5: a misaligned but consecutive access fails "Consecutive and 128B-aligned?" and "Stride 2 to 4", so it lands on "32 sectors 12.5%". 4.1 says 5 sectors, 80%.
- 14.6, small: without padding the transposed read hits "only a handful of the 32 banks". It hits exactly one.

## memory_management_and_data_transfer/memory_management_and_data_transfer.md

Clips

- No A: the copy and compute overlap belongs to next-shard-loads-while-this-one-computes (streams page).
- **page-faults-move-one-page-at-a-time** (B): touches fault pages across one by one, then one prefetch moves the range, then NVLink-C2C moves single cache lines (4.4, 4.5).

Stills

- none needed.

Page faults

- 14, big: `processFrame` queues H2D, kernel and D2H on one stream and calls `cudaStreamSynchronize` each frame, so nothing overlaps. With the page's times that is 2+3+2 = 7 ms, not "~4-5 ms". The comment says it lets "frame N+1's upload begin while frame N's kernel is still running".
- 4.4: the 2 MB row gives 512 faults x 20 us = 10 ms for 1 GB, "beats the bulk copy on paper". The row leaves out transfer time. 1 GB at 25 GB/s is 40 ms.
- 9: the tree sends "Transferred more than once? No" to pageable. The text under 8 says the tree "routes single-touch data to" zero-copy.
- 5: "14 of those milliseconds are pipeline fill and drain, and only 5 came free". The saving shown is 28 - 19 = 9 ms.
- 5, small: the pageable path "inserts a full-speed CPU memcpy and a second DMA hop". The diagram has one DMA hop on each path.
- 8 quadrant, doubt: "Unified, no prefetch: [0.15, 0.55]" is in "Ideal: fast and cheap", against "unpredictable fault stalls".

## metal_compute_programming/metal_compute_programming.md

Clips

- No A: host objects and dispatch shapes are covered by 5.1 to 5.5.
- **cpu-reads-while-the-gpu-still-writes** (B): `commit` returns at once, the CPU reads a half-written shared buffer, a completion wait fixes it (10.1).
- Reuses reader-arrives-before-the-writers for 10.2 and 14.

Stills

- none needed.

Page faults

- 14: "Upstream producers now write -MAXFLOAT (not -inf) for masked logits", but the logits are `half`. FP16 ends at 65504, so -MAXFLOAT cannot be stored. If it lands as -65504, `m <= -MAXFLOAT` is false and a fully masked row is not zeroed.

## metal_performance_shaders_mlx_and_pytorch_mps/metal_performance_shaders_mlx_and_pytorch_mps.md

Clips

- No A: layers, lazy graph and 4-bit packing are covered by 5.1 to 5.5.
- **first-tensor-sets-the-thread-count** (B): with no `threads=`, the big input launches R*C threads and rows past R write beyond `out` (10 pitfall 4).
- Reuses reader-arrives-before-the-writers for 14 Step 3.

Stills

- none needed.

Page faults

- 14 Step 4, doubt: "For decode at batch 1" and then the intermediate is "8 x 11008 fp16". Batch 1 should give one row, unless 8 means something else.

## metal_profiling_and_debugging/metal_profiling_and_debugging.md

Clips

- None. Tool workflow; 5.1 to 5.6 show the funnel, lifecycle and sample points.

Stills

- none needed.

Page faults

- 5.4, doubt: "Same branch at a SIMD-group-aligned boundary: if (simd_id < 2) heavy();". It runs 64 threads, not the 8 of `tid < 8`, and `simd_id` reads as a lane index, which would give divergence 0.94.

## multi_gpu_on_amd_rccl_and_xgmi/multi_gpu_on_amd_rccl_and_xgmi.md

Clips

- No A: the link matrices, the chart and the time sums carry the mesh.
- **smaller-group-sends-less-and-takes-longer** (B): 1 GiB all-reduce at 8, 4, 2 GPUs lights 7, 3, 1 links and ends at 4.19, 8.39, 16.8 ms (6.3).
- **one-process-starts-the-collectives-in-turn** (B): serialized launches leave gaps, and each collective waits for the last GPU (14).

Stills

- none needed.

Page faults

- 14 BROKEN code: eight threads of one process each call `dist.init_process_group`. The default process group is one per process, so the second call should raise, not run slowly. Needs source.
- 7 Character.ai, doubt: "about 2x the QPS for two TP4 groups ... against one TP8 group" and "about 45% more throughput than DP1/TP8/EP8" read as the same comparison. Needs source.
- 4.3, doubt: diagram says "8 ranks, 24 GB each", table says each CPX device has "a quarter of the HBM stacks" (48 GB, shared by two).

## multi_gpu_programming_and_nccl/device_initiated_communication.md

Clips

- **row-leaves-when-its-slot-is-known** (A)
  - Heading: 5, Host-launched vs. device-initiated: where the floor sits.
  - Idea: the same tiles cross the same wire, but each may leave as soon as it is done instead of after the whole kernel.
  - Rests on: "Tile 1 was ready at t=10%, but the first byte does not move until t=100%."
  - Steps: 1 top lane runs the kernel, tiles finish one by one and wait. 2 bottom lane runs the same kernel. 3 bottom tile 1 leaves at once. 4 tiles 2 to 4 follow. 5 top kernel retires, only now bytes move. 6 bottom is done, top is still sending.
  - Numbers: tile ready at t=10%, first host byte at t=100% (5). No other times; the page gives no measured ones.
  - Diagram: replaces the ASCII timeline in 5.
- **reader-beats-the-put** (B): a load runs before the peer's store lands, gets the stale value, a barrier fixes it (10). Same shape as flag-overtakes-the-data.
- **one-shot-traffic-grows-with-ranks** (B): 1,792 vs 448 KB at N=8, 16,128 vs 504 KB at N=64 (5).

Stills

- none needed.

Page faults

- 14 FIX code: every rank writes `peerPtr[t * tokenDim + d]` with its own `t`. There is no source-rank part in the index, so two ranks that route token t to one GPU overwrite each other. 6.3 uses `myRank * n + tid`.
- 14 BROKEN code: `ncclSend(&tokens[t], tokenDim, ...)` should start at `t * tokenDim`, as the FIX indexes it.
- 5 worked example: one-shot vs reduce-scatter plus all-gather is applied to "dispatching a `size = 256 KB` batch of token activations". Dispatch is an all-to-all with nothing to reduce.

## multi_gpu_programming_and_nccl/multi_gpu_programming_and_nccl.md

Clips

- uses **chunks-go-round-the-ring-twice** (`ml` list), at 5 Ring all-reduce. Replaces the two ASCII phase tables.
- uses **bucket-leaves-while-backward-still-runs** (`ml` list), at 6.5 and 14.
- **switch-adds-the-chunks-on-the-way** (B): with NVLS the GPUs send up, the switch sums and fans out, no GPU forwards a peer's data (4.4).
- **one-extra-call-hangs-the-job** (B): the rank with one more collective waits for peers that never come (10). `ml` `one-dead-rank-stops-all` is close.

Stills

- 4.4 NVLS bullet: four GPUs, one NVSwitch, arrows up (multimem store), sum in the switch, arrows down. No diagram shows it.

Page faults

- 6.9: the sample row says `5220.0` us, `2.06e+02`, `3.60e+02`. The walk below says "Reproducing every column of the sample output row" and gets 2,610 us, `4.11e+02`, `7.20e+02`.
- 6.9: the row is labelled "healthy 8x H100 ring" but is judged against "NVLink 5 PER DIRECTION, ~900 GB/s". H100 is NVLink 4 (450 per direction), so 720 would be above its ceiling.
- 14: 7B model on 8x H100 has a 25 ms all-reduce. By section 5 it sends 49 GB per GPU, about 109 ms at 450 GB/s (54 ms even at 900).
- 14: `bucket_cap_mb=4096` is called "~whole 7B model ... one enormous bucket". The page's gradient is 28 GB, so that is about 7 buckets.
- 6.2, doubt: without `ncclGroupStart` the page says the calls serialize. NCCL docs may say one thread driving several devices can hang. Needs source.

## occupancy_and_launch_configuration/occupancy_and_launch_configuration.md

Clips

- **register-drawer-fits-fewer-blocks** (A)
  - Heading: 5, What Limits Occupancy.
  - Idea: blocks are packed one at a time until one budget is full, so shrinking another budget adds no block.
  - Rests on: "The register work bought nothing. Only shrinking the 48 KB tile moves this kernel."
  - Steps: 1 two drawers: 65,536 registers, 164 KB shared. 2 block of 128 threads, 40 regs, 48 KB drops in. 3 three fit, shared drawer full. 4 fourth bounces, register drawer mostly empty. 5 regs 40 to 20, register slices shrink. 6 fourth still bounces. 7 tile shrinks to 24 KB, more blocks drop in.
  - Numbers: steps 1 to 6 from 5 (3 blocks, 18.75%, 50,176 idle). Step 7 is mine: 164/24 gives 6 blocks, 37.5%.
  - Diagram: adds to the min() flowchart in 5.
- **forty-stragglers-cost-a-second-wave** (A)
  - Heading: 6.6 Wave Quantization.
  - Idea: 40 extra blocks hold the whole GPU for a second full round while 620 slots sit idle.
  - Rests on: "Read the 700-block row twice. It costs the same wall-clock as the 1320-block row"
  - Steps: 1 132 SMs, 5 slots each, 700 blocks queued. 2 wave one fills all 660 slots. 3 40 left. 4 they light 40 slots. 5 the clock runs a whole wave. 6 efficiency 53%. 7 replay with 660 larger blocks: one wave.
  - Numbers: 6.6. Draw SMs in groups.
  - Diagram: new.
- uses **stalled-warp-hands-the-cycle-to-a-ready-one** at 5 Latency Hiding.

Stills

- none needed.

Page faults

- 5 cliff table and chart: "33 - 64 ... 4 blocks ... 50 %". The same section computes 48 regs as 65536/12288 = 5.3, so 5 blocks and 62.5%, and 14 computes 40 regs as 6 blocks and 75%. With 256-thread blocks the steps fall at 32, 36, 42, 51, 64, 85 and 128 regs, not only 32, 64, 128. Draw no clip from that table.
- 2 quadrant: the fixed kernel `[0.35, 0.50]` sits on the line between quadrants 2 and 3, though the caption says it moves into the top-left.
- 14: the 96 registers come from "two temporaries for the running-statistics update ... across a modestly unrolled loop". `batchnorm_v1` has no loop and no statistics update.
- 10 and 14, doubt: 128 registers for eight float sums, and 96 for a few scalars, look far too high. Needs source.

## parallel_patterns_reduction_scan_histogram/parallel_patterns_reduction_scan_histogram.md

Clips

- **sums-climb-the-tree-then-walk-back-down** (A)
  - Heading: 6.4 Blelloch.
  - Idea: the up-sweep leaves subtree totals in place, then the down-sweep hands each node the sum of all to its left.
  - Rests on: "Climb the reduction tree once to build every subtree's total,"
  - Steps: 1 eight cells `3 1 4 1 5 9 2 6`. 2 up-sweep by strides 2, 4, 8, last cell is 31. 3 set the last cell to 0. 4 swap and add at stride 8. 5 at 4. 6 at 2. 7 row reads `0 3 4 8 9 14 23 25`.
  - Numbers: input and output from 5; the in-between rows follow from the 6.4 code.
  - Diagram: new, the page has none for the down-sweep.
- uses **fix-one-defect-gain-another** (reduction case study), at 6.1 and 10.
- uses **look-back-stops-at-the-first-prefix**, at 6.5b.
- **bins-move-from-one-queue-to-private-tallies** (B): 2,073,600 atomics on 256 shared counters against 262,144 merges (5, 6.6); the ASCII shows the shape.

Stills

- none needed.

Page faults

- 5 Hillis-Steele walk: "add count for n=8 : 3 steps x 8 elements = 24 adds". Only cells with `i >= d` add: 7 + 6 + 4 = 17.
- 6.3 code: `g_data[tid] = temp[tid];` has no `tid < n` guard, unlike the load, so a block larger than n writes past the end.
- 6.5b: a second read of the input "is most of the runtime", but the sum below is 4 MB of 12 MB (1.5x).
- 6.5b diagram: B4 is flagged `X` (nothing published) while it walks back. Step 1 says a block publishes `A` before it walks.

## profiling_and_performance_analysis/profiling_and_performance_analysis.md

Clips

- **extra-math-outgrows-the-memory-stall** (A)
  - Heading: 14, case study.
  - Idea: added math costs nothing while it hides in the memory wait, then stretches the kernel, so the memory bar falls with the same bytes.
  - Rests on: "at 41% SOL Compute the arithmetic no longer fits inside the memory stalls that were hiding it."
  - Steps: 1 time bar 0.59 ms: long memory wait, a little math inside. 2 memory 94%, compute 14%. 3 add math, it fills the wait. 4 it spills past, bar grows to 0.84. 5 same bytes over more time: memory 66%, compute 41%. 6 remove `expf`/`logf`, back to 0.59.
  - Numbers: 14, steps 2 and 5 tables.
  - Diagram: new, beside the flowchart.
  - Doubt: see page faults before making it.
- **host-clock-stops-before-the-kernel-does** (B): two host stamps close before the GPU starts; two events in the stream bracket the real run (6.1, 10).
- uses **blocking-slides-gemm-past-the-ridge**, at 6.7 (tiling cuts bytes, not FLOPs).

Stills

- 6.7: roofline, log axes. Sloped roof 3.35 TB/s, flat roof 989 TFLOP/s, ridge 295 FLOPs/byte, SAXPY dot at 0.17, FP16 GEMM 4096 dot at 1365. The page has no roofline picture.

Page faults

- 14 (doubt): 66% memory and 41% compute means neither unit is full, so "no longer fits inside the memory stalls" does not follow from the bars. Also the code adds one `expf`/`logf` per `head_dim`-long dot product, which is unlikely to raise compute about 3x.
- 12: "`ncu` ... at 10-100x slowdown per launch" against "turn a 50ms step into a 30-second replay" (600x).
- 6.9 table: the "88%-SOL/25%-efficiency case" is filed under a global load and the `op_ld` metric, but 5 calls it "25% store efficiency" on a strided write.

## python_gpu_ecosystem/python_gpu_ecosystem.md

Clips

- No A clip: the launch-count bars, the two DLPack sequences and the ladder carry the page.
- **array-detours-through-the-host-and-back** (B): 8 MB leaves the GPU and returns, then only a small capsule moves (5, 14).
- **opaque-op-cuts-the-compiled-region** (B): a `pybind11` call splits one fused kernel into three launches, the fake impl joins them again (10).
- uses **fast-kernels-leave-the-gpu-waiting-on-the-cpu**, for the loop of 100,000 launches (5, 10).

Stills

- none needed.

Page faults

- 5: "fused_time = 10.0 + 0.8 = 10.8 us" against the chart bar "0.2 ms" and the ratio "5,000x" built on it.
- 6.1 comment: `a * b + 1.0` is "THREE kernel launches", the third being "a temporary write-back". A write is not a launch.
- 10: "ONE (or two, if not fused by CuPy's kernel fusion pass)". needs source: whether CuPy fuses without `cupy.fuse`. Also the loop may launch more than one kernel per element.
- 6.2: a growing-stride loop has "the bank-conflict pattern". `parallel_patterns_reduction_scan_histogram` 12 says the modulo form of that loop "is *not* bank-conflicted". Holds only for the strided-index form.

## rocm_libraries_and_kernel_dsls/rocm_libraries_and_kernel_dsls.md

Clips

- No A clip: the page is mostly library maps, knobs and code.
- **every-second-partial-slot-is-never-reduced** (B): 256 threads make 4 wavefronts, not 8, so slots 1, 3, 5, 7 get garbage and the max reads them (5 ASCII, 10 pitfall 1). Near **width-32-splits-the-wave-in-two** (hip page), the reverse case.
- **waves-share-one-k-chunk-or-run-the-whole-range** (B): interwave loads the same chunk, syncs and computes; intrawave lets each wave run alone (6.9).
- uses **fast-kernels-leave-the-gpu-waiting-on-the-cpu** for the heuristic in the loop (10 pitfall 2), and **stream-k-spreads-the-k-loop-over-idle-sms** (6.4, 12).

Stills

- none needed.

Page faults

- 10 pitfall 5: "Row-major data into rocBLAS without the transpose trick. No error, transposed output." Passing row-major A and B unchanged gives B x A (square case), not the transpose of A x B.
- 12 (`matrix_instr_nonkdim`): "calls it an experimental feature aimed at flash-attention-like kernels and states the 16x16 result for GEMMs" does not say what the result is; 6.8 says "16x16 typically wins".

## rocm_profiling_and_debugging/rocm_profiling_and_debugging.md

Clips

- No A clip: tool maps and commands; the wave-width picture is already an ASCII still.
- **profiler-lays-overlapped-kernels-end-to-end** (B): a GEMM and an all-reduce overlap on two streams, then run back to back under `rocprof-compute` (3, 10 pitfall 2).
- uses **half-the-wave64-is-masked**, for VALU Active Threads 32 of 64 (5, 14).

Stills

- none needed.

Page faults

- 5 and 6.6 (needs source): the sample run's workload directory is `MI325X`, but 6.6, 10 pitfall 7 and 12 compare its 4,705 GB/s with "the MI300X datasheet peak is 5.3 TB/s". MI325X has its own, higher datasheet figure.

## shared_memory_and_bank_conflicts/shared_memory_and_bank_conflicts.md

Clips

- No A clip: the two 32-row bank grids in section 5 already show the conflict and the fix.
- **thirty-two-lanes-queue-at-one-bank-until-the-stride-turns-odd** (B): a column read lines 32 requests up on one bank for 32 cycles, +1 padding serves them in one (5, 10).
- **peer-tile-is-read-between-two-cluster-syncs** (B): two blocks fill their tiles, sync, read across, sync again before reuse (6.7).
- uses **transpose-through-a-shared-tile**, for section 14.

Stills

- 4.4 or 6.7: one GPC with a 2-block cluster, each block with its own shared window, an arrow from each block into the peer's window (`map_shared_rank`), `cluster.sync()` before and after. No L2 or HBM on the path. The page has code only.

Page faults

- 6.1 code (checked by hand): "this is the column-access pattern from Section 5; the +1 padding on Bs keeps it conflict-free." In `Bs[k][threadIdx.x]` the lanes of a warp share `k` and differ in `threadIdx.x`, so they read 32 consecutive words of one row. No conflict, with or without padding. The top comment "Bs is the one that needs it" is wrong too.
- 6.5.1: "cycles(shared access) = N x base_shared_latency" (32-way = 800 cycles, slower than global) against 3, 5 and 12: "an N-way conflict takes N sequential cycles" (32 cycles). The break-even of 24 rests on the first form.
- 14 table: 8192 x 8192 float32 in and out is 537 MB. 537 MB / 1.81 ms = 297 GB/s, not 370. / 0.46 ms = 1,167 GB/s, not 1,480.
- 12 (double padding): "the resulting word-stride is coprime with 32 for the actual element width". A double row is always an even number of words, and 32 doubles are 64 words on 32 banks, so this cannot be done.
- 7: the naive reduction "both diverges and bank-conflicts simultaneously". `parallel_patterns_reduction_scan_histogram` 12 says it "is *not* bank-conflicted".
- 6.7 code (doubt): the comment describes a 512-wide reduction window too large for one block; the code adds two 256-float tiles element by element, and both blocks write the same sums.

## streams_events_and_concurrency/green_contexts_and_sm_partitioning.md

Clips

- **resident-blocks-keep-the-sms-until-a-fence-holds-some-back** (A)
  - Heading: 14, case study.
  - Idea: priority only picks the next ready block, so a prefill burst that already sits on the SMs makes decode wait; a fenced group stays free for it.
  - Rests on: "because prefill's already-resident blocks are never evicted for decode's higher-priority stream"
  - Steps: 1 132 SMs, decode blocks run fast. 2 a prefill burst fills every SM. 3 the next decode token waits, high priority or not. 4 p99 jumps to 340 ms. 5 fence 48 SMs for decode. 6 the burst fills only 84. 7 p99 holds at 19 ms. 8 burst over: 48 SMs sit idle for prefill.
  - Numbers: 14, the metrics table (the page calls them illustrative).
  - Diagram: adds to the two flowcharts in 5 and 14.
- **rounding-up-to-eight-loses-a-whole-group** (B): six groups of 20 become 24 each, 144 over 132, so only 5 exist and the sixth is garbage (10).

Stills

- none needed.

Page faults

- 14 FIX: "Prefill gets the remainder (84 SMs ...)" read back as "84, confirmed", and "off-peak (16/116)", against 5: "`smCount` to be a **multiple of 8** per partition". 84 and 116 are not.
- 14: "9.1 seconds" against 6.2 is called "a **47% throughput regression**". Time rises 47%; throughput falls 32%.
- 4.2 (needs source): MPS isolates "Nothing by default — shared address space". MPS since Volta gives each client its own GPU address space.
- 8: the text points at "the \"blind spot\" quadrant label"; no quadrant has that label.

## streams_events_and_concurrency/mps_and_gpu_sharing.md

Clips

- No A clip: the time-slicing ASCII, the launch path, the server states and the fault picture are all drawn.
- **one-fault-spreads-through-the-client-that-spans-two-gpus** (B): client A faults on GPU 0, B carries it to GPU 1, C fails, D on GPU 2 runs on; server goes `FAULT` then `ACTIVE` (5).
- **contexts-take-turns-then-run-side-by-side** (B): the 40 of 132 SMs picture as motion (5, ASCII shows it).

Stills

- none needed.

Page faults

- 14 (doubt): models "measured at 20-30 SMs each" get "2 chunks (16 SMs)" in two cases, below their measured need.

## streams_events_and_concurrency/streams_events_and_concurrency.md

Clips

- **one-default-stream-op-walls-off-every-other-stream** (A)
  - Heading: 3, core principles; 10, pitfall 2.
  - Idea: one launch with no stream argument waits for all earlier work and holds back all later work.
  - Rests on: "implicitly waits for *all* prior work on the device and blocks all *later*-issued work on every other stream until it completes"
  - Steps: 1 three streams run side by side. 2 one launch omits the stream. 3 it queues on stream 0. 4 it waits for all three to drain. 5 later work stacks up behind it. 6 it runs alone. 7 pass the stream: the lanes overlap again.
  - Numbers: 3 lanes, 10 ms blocks as in 5.
  - Diagram: adds to the legacy vs per-thread ASCII and the choosing flowchart.
- **next-shard-loads-while-this-one-computes** (B): serial 90 ms slides into three lanes, 50 ms (5); the ASCII timelines show it.
- **next-kernel-runs-its-prologue-while-the-tail-drains** (B): PDL launch, grid sync, then the main body; a read before the sync races (6).

Stills

- none needed.

Page faults

- 5, sequence diagram and text: at "t=20-30ms" it has Stream 0 computing, Stream 1 copying in, Stream 2 copying out. The timeline above has Stream 0 copying out, Stream 1 computing, Stream 2 copying in.
- 5: "keep all three engines simultaneously busy from `t=20ms` onward". With 3 chunks all three are busy only from 20 to 30 ms.
- 12: with `asyncEngineCount` 1 "the ceiling is 2x instead". Equal 10 ms stages give the one copy engine 20 ms per chunk against 30 ms serial: 1.5x.
- 14, code: `memcpy(h_pinned_in[slot], ...)` comes before `cudaStreamSynchronize(s)`, which then waits for the photo just queued. The reused buffer can be overwritten while the previous H2D reads it.
- 14: 2 GPUs "versus needing 2x that many GPUs under the serial, pageable baseline". The table says the baseline needs "~2 (with no margin)".
- 10, FIX: "~1.8-2.4x" with `streams[4]`. The page's own table gives 2.00x at 4 chunks and 2.40x only at 8.
- 6: "4 streams already captures `2.00 / 3.00`" treats stream count as chunk count. The same section gets 2.57x from 12 chunks on "3-4 streams".
- 2: overlap needs "**non-default streams** (or the **legacy default stream**, which implicitly synchronizes with every other stream". The legacy stream is what stops overlap; per-thread default is meant.
- 3 and 5: the legacy stream syncs "every other stream". 4.1 says `cudaStreamNonBlocking` streams opt out.
- 6, PyTorch: returns `d.to("cpu", non_blocking=True)` results with no synchronize after, so the host can read before the copies end.

## synchronization_and_atomics/synchronization_and_atomics.md

Clips

- No new A. Reuses reader-arrives-before-the-writers (5, 10), flag-overtakes-the-data (6.3), bins-move-from-one-queue-to-private-tallies (5, 14). Stale mbarrier parity belongs to the async data movement page.
- **two-threads-read-the-same-count-and-one-add-is-lost** (B): both read old, both write old+1; `atomicAdd` puts them in a queue (12).
- **losing-cas-goes-round-again** (B): read, compare, one thread wins, the other reloads the new max and retries or stops (6.2).
- **sixteen-threads-wait-for-arrivals-that-never-come** (B): a divergent barrier hangs the block (6.1).

Stills

- none needed.

Page faults

- 14: "the reduction factor *is* the block count. Want 1,024x? Launch 256 blocks." The factor is 65,536 / blocks, so 256 blocks give 256x, not 1,024x.
- 14: with all bytes equal, "privatization has moved the 65,536-deep queue on-chip". Each block then queues 131,072 updates on one slot.
- 14: "`128 x 256 = 32,768` *effective* addresses, of which 32,512 are cheap on-chip ones". All 32,768 `sBins` slots are on-chip; the 256 global bins are extra.
- 6.4: every block's thread 0 runs `payload = computeExpensiveValue();` and sets `ready`, on `__device__` globals. With more than one block a reader races another block's write.
- 6.6 (needs source): every thread calls `cuda::memcpy_async(tile, ..., sizeof(float) * blockDim.x, bar)`, so each one copies the whole tile to the same place.
- 6.6, small: `precomputeSomethingIndependentOf(tile)` takes the tile that is still being copied.

## tensor_cores_and_mixed_precision/tensor_cores_and_mixed_precision.md

Clips

- **loss-scale-slides-small-gradients-into-the-fp16-window** (A)
  - Heading: 6.5, `torch.autocast` and mixed-precision training (also 10, 14).
  - Idea: FP16 holds a fixed window of sizes; the scale slides gradients into it, and an overflow slides it back.
  - Rests on: "`S` slides a fixed-width window (FP16 spans about 6e-8 to 6.5e4, roughly 12 decades) up and down the real number line; it cannot widen the window."
  - Steps: 1 number line, FP16 window. 2 gradient 1.0e-8 falls left, becomes 0. 3 times S = 65,536: 6.554e-4, kept. 4 divide back: 1.0e-8. 5 a gradient above about 1.0 times S passes 65,504: inf. 6 step skipped, S halves. 7 clean steps: S grows.
  - Numbers: 6.5.
  - Diagram: new.
  - Same idea: `numerical_precision_and_determinism`.
- K loop over 16-deep slabs with a resident accumulator: use `one-slab-loaded-then-used-by-the-whole-block`.
- **softmax-leaves-tensor-memory-and-comes-back** (B): only Tensor Cores touch TMEM, so a softmax copies out to registers, works, copies back (4.1b, 6.11; a still shows where each lives).

Stills

- 4.1b, FP4 block scale: one row with one large value. With one scale for the tensor the small values fall on one or two codes; one scale per 16 or 32 along K keeps them apart.
- 4.3, 2:4 sparsity: groups of 4 weights with 2 zeros each, zero multiplies skipped.

Page faults

- 6.1 code: B is read row-major (`B + bRow * N + bCol`, stride N) into a `matrix_b` fragment declared `wmma::col_major`, which reads the transposed tile (needs source).
- 6.1: a `blockDim.x` not a multiple of 32 "fails at launch time, not silently", then a block that splits a warp "produces incorrect results with no compiler diagnostic".
- 5, quadrant chart: FP8 E5M2 (x 0.55) is right of FP16 (x 0.35); both have 5 exponent bits.
- 14: gradients under 6.1e-5 are "rounding to exactly zero". 6.5 says FP16 keeps subnormals down to 2^-24 and only smaller values become 0.
- 14, table: "FFN: healthy (padded to 50304)". 50304 is the LM head padding.
- 7: FlashAttention-3 uses "asynchronous `mma.sync` pipelines". By 4.1b the asynchronous Hopper instruction is `wgmma.mma_async`.

## triton_and_kernel_dsls/triton_and_kernel_dsls.md

Clips

- No A: the compile pipeline, block ownership and autotune loop are drawn.
- **last-block-runs-448-lanes-past-the-buffer** (B): 977 blocks of 1024 cover 1,000,448 lanes for 1,000,000 elements; the mask switches 448 off (6.1, 10).
- **three-softmax-launches-fuse-into-one-pass** (B): the tensor crosses HBM three times, then once (6.2, 14).
- TileLang stages: use `enough-stages-hide-the-latency`.

Stills

- none needed.

Page faults

- 6.3, CUDA code: the output tile is indexed by `threadIdx.y` and `threadIdx.x` with `BLOCK_M` 64 and `BLOCK_N` 64, which needs 4,096 threads in one block (limit 1,024). `As[64][32]` is indexed by `threadIdx.x` up to 63.
- 5, chart: peak ceiling is cuBLAS 90, CUTLASS 98, CUDA C++ 92. 8 measures them as a percent of the vendor library.
- 4.4: cuTile's 8.x-12.x is called "a wider stated floor than Triton's Ampere-only (CC 8.0) cutoff". 12 says both floors are 8.x.
- 6.2, small: `bytes_per_pass` is defined as `rows x cols x 2`, "one full read *plus* one full write". That product is one direction; the formula then doubles it.

## vulkan_compute_advanced_and_ecosystem/vulkan_compute_advanced_and_ecosystem.md

Clips

- No A: the lane map, the capability ladder and the tile walk are drawn.
- **one-shader-returns-the-sum-twice-or-half** (B): leaders at lanes 0, 32, 64 land in 32, 64 or 16 wide subgroups and the total is 1x, 2x, or 0.5x (5.4, 10.1; the ASCII shows it). Same family as width-32-splits-the-wave-in-two.
- cross-workgroup flag: use `flag-overtakes-the-data` (6.6).

Stills

- none needed.

Page faults

- 14 table: Arc 140V subgroup size "32 (16-32)". 10.1, the 14 results table and 12 say its 16-wide subgroups halve the output; at its listed default of 32 the broken kernel would be right.

## vulkan_compute_fundamentals/vulkan_compute_fundamentals.md

Clips

- No A of its own. The missing barrier (6.6, 10.1, 14) uses reader-arrives-before-the-writers. `barrier()` on a storage buffer (10.2) uses flag-overtakes-the-data. The capped grid (10.3) uses grid-stride-thread-hops-by-the-total.
- **small-input-hides-the-missing-barrier** (B): at small size dispatch A ends before B starts, at full size they overlap and some rows are wrong (10.1).
- **fence-passes-but-the-cpu-reads-old-bytes** (B): on a non-coherent type the fence signals, the CPU cache still holds old data, invalidate then read (10.4).
- **ring-slot-waits-for-its-fence** (B): command buffers move Executable, Pending, Executable, and the host waits before it records a slot again (10.6; 5.3 draws the states).

Stills

- none needed.

Page faults

- 14: "about 5 dispatches per layer, so about 80 dispatches per token" and the chain "RMSNorm -> scale -> matmul". The fixed loop records 2 dispatches per layer (no scale) and the text says 32 barriers.
- 14 Step 3 table (doubt): "Reduction over 65,536 positions in one 1-D dispatch" exceeds 65,535 groups only at one group per position. At 256 per group it is 256 groups.

## warp_level_primitives_and_cooperative_groups/warp_level_primitives_and_cooperative_groups.md

Clips

- **shuffle-folds-the-warp-in-five-steps** (A)
  - Heading: The warp-shuffle reduction butterfly (5), also 6.1
  - Idea: each shuffle drops the upper half onto the lower half until one lane holds the sum, with no memory and no barrier.
  - Rests on: "after step *k*, only the lowest `32 / 2^k` lanes still hold a\nvalue anyone will read again"
  - Steps: 1 32 lanes hold v = lane number. 2 offset 16: lane 0 = 16. 3 offset 8: 48. 4 offset 4: 112. 5 offset 2: 240. 6 offset 1: 496.
  - Numbers: the walk in 5, 496 = sum of 0 to 31.
  - Diagram: adds to the ASCII grid and the sequence diagram.
  - Same idea: `parallel_patterns_reduction_scan_histogram`, listed there as B under this name. This page owns it.

- **leader-books-sixteen-slots-with-one-atomic** (A)
  - Heading: Warp-aggregated atomics (6.5)
  - Idea: one lane reserves slots for the warp, then each lane finds its own slot by counting active lanes below it.
  - Rests on: "One lane books a block of slots for the whole warp in a single\natomic; each other lane then works out its own slot by counting how many active lanes\nsit below it."
  - Steps: 1 even lanes want a slot, mask 0x55555555. 2 lane 0 leads. 3 one atomicAdd of 16, counter 1000 to 1016. 4 base 1000 goes to all. 5 lane 10 counts 5 bits below, takes 1005. 6 lane 30 takes 1015. 7 16 lanes, 16 slots, 1 atomic.
  - Numbers: the walk in 6.5.
  - Diagram: adds to the flowchart in 4, which stops at the single atomicAdd.

- **grid-sync-waits-for-a-block-that-never-starts** (A)
  - Heading: Grid-wide synchronization (6.7)
  - Idea: resident blocks wait at the grid barrier and keep their slots, so a block with no slot can never arrive.
  - Rests on: "a barrier that waits for a block the scheduler has not started yet\nwaits forever."
  - Steps: 1 device holds 8 x 132 = 1,056 blocks. 2 ask for 65,536. 3 1,056 start and reach grid.sync. 4 none retires. 5 block 1,057 has no slot. 6 nothing moves. 7 clamp to 1,056: all arrive, barrier opens.
  - Numbers: the walk in 6.7.
  - Diagram: new.
  - Doubt: the runtime may refuse such a launch with an error (see faults). Show it as the reason for the limit.
  - Same idea: waiting-tiles-fill-every-sm (another page, B).

- **xor-pairs-double-what-lane-five-has-heard** (B): lane 5 covers 2, 4, 8, 16, 32 lanes over five XOR rounds (6.2).
- **lane-five-stops-adding-after-three-rounds** (B): up-shuffle scan of ones, lane 5 ends at 6 while lane 31 goes on to 32 (6.3).
- **lanes-with-the-same-bin-share-one-atomic** (B): match-any groups a warp by bin; sorted input gives 1 or 2 groups, random input about 30 (14).

Stills

- none needed.

Page faults

- 6.7: the text says to clamp the grid and "let each block loop over multiple elements with a grid-stride", and the walk gets about 63 iterations. `gridReduceKernel` has no loop, so a clamped launch skips most of the input.
- 6.5: inactive lanes also call `__shfl_sync(mask, base, leader)` with a mask that does not name them. A calling lane must be in its own mask (needs source).
- 14: "reading 100M 4-byte values", but the kernels take `const unsigned char* data`. Also "71% of peak" for 5.1 ms is about 7 GB on an A100 (about 2 TB/s), and the input is 0.1 to 0.4 GB.
- 6.2: "xor-butterfly: 5 shuffles = 5 instructions" against 6 for down-shuffle plus broadcast. 13 says of the same pair "it is the same instruction count with one fewer conceptual step".
- 10, fix comment: "Removes the last 5 __syncthreads() calls". The broken loop has 8 (s = 128 down to 1), the fixed loop 2 (128, 64), so 6.
- 10 and 12: 10 says too many blocks is "a silent hang, not a crash", 12 says "either fails to launch or hangs". CUDA may return `cudaErrorCooperativeLaunchTooLarge` (needs source).

## warps_and_simt_execution/warps_and_simt_execution.md

Clips

- **split-moves-from-lanes-to-whole-warps** (A)
  - Heading: Key insight (2), FIX 1 (10)
  - Idea: the same half-and-half split costs two passes per warp when it falls inside warps, and one when it falls between warps.
  - Rests on: "If the very same 50/50 split instead falls along warp boundaries (the first half of all warps takes path A, the second half takes path B), **zero warps diverge**"
  - Steps: 1 block of 256, 8 warps. 2 `threadIdx.x % 2` colours every warp half and half. 3 each warp issues A, then B: 16 passes. 4 recolour by `warpId % 2`. 5 4 warps all A, 4 all B, still 128 each. 6 each warp issues once: 8 passes. 7 412 us to 218 us.
  - Numbers: 10 metrics; 8 warps from a 256 block.
  - Diagram: new. The warp-divergence pilot shows one warp only.
- Already made or written: warp-divergence (pilot, divergent branch), stalled-warp-hands-the-cycle-to-a-ready-one (5), drifting-lanes-race-on-the-last-warp (`__syncwarp`, 6 and 10).
- **one-lane-alone-still-costs-a-second-pass** (B): move the split from 16/16 to 31/1 and efficiency stays at 50% (5).
- **two-long-rows-hold-thirty-lanes-masked** (B): short rows go dark while lanes 2 and 31 loop about 2,000 times (14; the ASCII shows it).
- **one-warp-strides-through-one-row** (B): 32 lanes take every 32nd nonzero, then fold to lane 0 (14).

Stills

- none needed.

Page faults

- 6 and 10, `warpReduce_fixed`: no lane guard. In the first step lanes 0-15 read `sdata[16..31]` while lanes 16-31 write them, which `__syncwarp()` between steps does not order. Lanes 16-31 also read past slot 31.
- 6 and 13 use `__activemask()` as the mask for `__match_any_sync` and advise it for "the true live set". `warp_level_primitives_and_cooperative_groups` calls that the wrong fix: "Never substitute `__activemask()` for a mask you should have derived from program logic".
- 14: "~1.2M nonzeros" in 4.8 ms at 38 GB/s is about 180 MB. 1.2M nonzeros at about 12 bytes each is about 14 MB.
- 14 (doubt): 89% warp efficiency with one warp per row. Most rows have 5-20 nonzeros, so most of the 32 lanes get no loop turn in them.
- 6: "The 87.5% figure quoted above" is not quoted anywhere above its table.
- 9, chart (doubt): the `threadIdx.x % 2` point sits in "Predication wins", but 10 fixes that case by making the predicate warp-uniform.

## TOTALS

- Pages: 64 of 64.
- Clips A: 56 names (58 entries: `row-leaves-when-its-slot-is-known` and `wave64-mask-drops-the-upper-lanes` are written twice, count each once). For `row-leaves-when-its-slot-is-known`, the `device_initiated_communication` entry replaces the ASCII timeline in section 5.
- Clips B: 105 names that are not also A (`shuffle-folds-the-warp-in-five-steps` and `register-drawer-fits-fewer-blocks` appear as A and B, take the A).
- Missing stills: 22.
- Page faults: 200. Those marked doubt or `needs source` are not confirmed.
