# Memory Management and Virtual Memory

> Virtual memory is the OS's greatest magic trick: every process believes it has the entire address space to itself, while the OS quietly manages the illusion.

---

## 1. Concept Overview

**Virtual memory** is the abstraction that gives every process the illusion of a private, contiguous address space larger than the available physical RAM. The OS and MMU hardware collaborate to translate virtual addresses to physical addresses on every memory access, and to transparently move pages between RAM and disk when physical memory is exhausted.

**Memory management** encompasses: how the OS allocates and frees physical memory frames; how the page table maps virtual addresses to physical frames; how the TLB (Translation Lookaside Buffer) caches recent translations; and how the OS handles page faults when a required page is not in RAM.

This module covers paging (the dominant memory management scheme), page table structures, TLB mechanics, page-replacement algorithms (OPT, LRU, Clock), and the conceptual relationship to language-level memory management (GC, refcounting) covered in [`java/jvm_internals`](../../java/jvm_internals/jvm_internals.md) and [`python/cpython_memory_model`](../../python/cpython_memory_model/cpython_memory_model.md).

---

## 2. Intuition

> **One-line analogy**: Virtual memory is like a hotel booking system. Guests (processes) are given a room number (virtual address) and believe they have a private room. The hotel (OS/MMU) maps room numbers to actual physical rooms, overbooking knowing most guests won't use their room simultaneously — and putting overflow guests in temporary storage (swap) if demand peaks.

**Mental model**: Divide all memory into fixed-size pages (typically 4 KB). Each process has a page table: a mapping from virtual page numbers (VPNs) to physical frame numbers (PFNs). The MMU hardware walks the page table on every memory access. The TLB caches recent VPN→PFN translations (~64 entries on x86-64 L1 TLB). The OS manages the physical frame allocator and the swap device.

**Why it matters**: Virtual memory is what makes modern multiprogramming possible. Without it: programs must know their physical addresses at compile time; one program's bug corrupts another's memory; RAM is limited to what's physically installed. With virtual memory: programs use arbitrary virtual addresses; the OS isolates processes; programs can use more memory than physically installed (at the cost of page faults).

**Key insight**: The TLB miss cost (~400 ns for a cold 4-level page-table walk — four dependent DRAM reads; the CPU's page-walk caches often shave this to tens of nanoseconds, but the cold case is what a thrashing working set pays) is the hidden penalty for large working sets. A program that fits in the TLB (~128 MB for 64 L1 TLB entries × 2 MB per huge page) runs at full speed; a program that exceeds the TLB's coverage pays hundreds of nanoseconds per unique page access.

---

## 3. Core Principles

**Paging**: Divide physical memory into fixed-size frames (4 KB standard on x86-64 and most Linux; **16 KB on Apple Silicon macOS and on Android 15+ 16 KB devices**, and 4/16/64 KB granules on ARM64; plus 2 MB or 1 GB "huge pages"). Divide virtual address space into pages of the same size. The page table maps virtual page number → physical frame number + flags (present, dirty, accessed, read-only, user/kernel). Paging eliminates external fragmentation (no contiguous allocation needed) at the cost of internal fragmentation (last page partially filled).

**Page fault**: When the CPU accesses a virtual address whose page table entry has present-bit = 0, the MMU raises a page-fault exception. The OS handler: (1) checks if the access is valid (not a segfault), (2) finds the required page (in swap, from a file, or zero-filled on first access), (3) loads the page into a free physical frame, (4) updates the page table entry (sets present-bit), (5) resumes the faulting instruction.

**TLB (Translation Lookaside Buffer)**: A hardware cache for page table entries, managed automatically by the MMU. A TLB hit (VPN in cache) takes ~1 cycle. A TLB miss triggers a page-table walk: on x86-64, 4 levels of page table → up to 4 dependent DRAM accesses (~100 ns each = ~400 ns worst case; dedicated page-walk caches for the upper levels usually make the real cost much lower). x86-64 also defines **5-level paging** (LA57), which extends the walk to 5 levels and the virtual address to 57 bits — supported by Ice Lake-SP and later Xeons and by Linux since 4.14, but 4-level/48-bit remains the default. The TLB is itself hierarchical: a small, highly-associative L1 dTLB (64–100 entries on current x86-64) backed by a larger set-associative L2 "STLB" (1,500–3,000+ entries). On context switch between processes, the TLB is flushed (PCID/ASID tagging avoids most of these flushes on modern CPUs).

**Copy-on-write (COW)**: After `fork()`, parent and child share physical pages mapped read-only. The first write to a shared page triggers a page fault; the OS copies the page and maps the copy privately. This makes `fork()` fast (O(page-table-size), not O(address-space-size)).

**Swap**: A disk partition or file that stores pages evicted from RAM. Reading from SSD swap: ~100 µs. Writing to swap (eviction): ~100 µs. If a process's working set exceeds available RAM, the OS continuously evicts and re-loads pages — "thrashing" — causing order-of-magnitude slowdowns.

---

## 4. Types / Architectures / Strategies

### Page Table Structures

| Structure | Description | Used in |
|-----------|-------------|---------|
| Single-level (flat) | One array indexed by VPN; O(1) lookup but huge for large address spaces | 32-bit simple OSes |
| Multi-level (hierarchical) | Tree of page tables; only allocated for used regions; 4-level (48-bit VA) or 5-level (57-bit VA, LA57) on x86-64 | Linux x86-64 — 4 levels PGD/PUD/PMD/PTE, or 5 with P4D inserted below PGD when LA57 is on |
| Inverted page table | Indexed by physical frame (not VPN); smaller; requires hash for VPN lookup | IBM PowerPC, HP-UX |
| TLB-managed (software TLB) | OS handles all TLB misses in software; flexible but slower | MIPS, some RISC architectures |

### Page Replacement Algorithms

| Algorithm | Strategy | Miss rate | Implementable? |
|-----------|----------|-----------|----------------|
| OPT (Optimal/Bélády) | Evict the page used furthest in future | Minimum possible | No (requires future knowledge) |
| FIFO | Evict the oldest loaded page | Poor (Bélády's anomaly) | Yes (simple) |
| LRU | Evict the least recently used page | Near-optimal in practice | Costly (need exact recency) |
| Clock (Second Chance) | Approximates LRU; use-bit per page | Good | Yes (Linux's active/inactive two-list reclaim is a Clock variant) |
| Clock-Pro | Two-clock hands; distinguishes hot/cold | Better than Clock | Proposed for Linux but never merged; used in research and some DB buffer pools |
| MGLRU (Multi-Gen LRU) | Ages pages across several generations instead of two lists; reclaims the oldest generation first | Better than the two-list scheme under memory pressure | Yes — merged in Linux 6.1 behind `CONFIG_LRU_GEN`, toggled at `/sys/kernel/mm/lru_gen/enabled`; shipped on by default on Android and ChromeOS, opt-in in mainline distros |
| LFU | Evict least frequently used | Poor for recency | Yes |

### Memory Allocation in the OS

| Component | Mechanism | Notes |
|-----------|-----------|-------|
| Physical frame allocator | Buddy system (powers of 2) | Splits/merges buddy pairs; reduces fragmentation |
| Kernel object allocator | Slab allocator (SLUB) | Cuts pages from the buddy system into fixed-size caches for common kernel objects |
| User-space heap | malloc (dlmalloc, ptmalloc2, jemalloc, tcmalloc) | Returns virtual memory; may not map to physical until first access |
| mmap | Maps file/anonymous pages | Used by dynamic linker, shared libraries, `new` via malloc |

---

## 5. Architecture Diagrams

### 4-Level Page Table Walk (x86-64)

```
Virtual address (48 bits used):
  [47:39] PGD index (9 bits) | [38:30] PUD index (9 bits) |
  [29:21] PMD index (9 bits) | [20:12] PTE index (9 bits) | [11:0] offset (12 bits)
```

```
offset_bits       = log2(page_size)
entries_per_table = page_size / entry_size
index_bits        = log2(entries_per_table)
levels            = (address_bits - offset_bits) / index_bits
```

**The idea behind it.** "A virtual address is not one number — it is five numbers glued together: four table indices that say which shelf to look on at each of four levels, and one offset that says how far into the final 4 KB page to land."

Every one of those bit-widths is forced by a physical constraint, not chosen for tidiness. Working out *why* each number is what it is makes the whole x86-64 paging design fall out in about six lines of arithmetic.

| Symbol | What it actually is |
|--------|---------------------|
| `[47:39]` | A 9-bit slice of the address. Inclusive on both ends, so `47 - 39 + 1 = 9` bits |
| offset | Byte position inside the final page. Never goes through a table — it is copied straight through |
| PGD/PUD/PMD/PTE | The four table levels, outermost to innermost |
| `2^n` | How many distinct values `n` bits can name. 9 bits name 512 things |
| PTE | One 8-byte row: a physical frame number plus flag bits (present, RW, NX, dirty, accessed) |

**Walk one example with real numbers.** Derive the whole split from two given facts — 4 KB pages, 8-byte entries:

```
  Fact 1: page size = 4 KB = 4,096 B
    offset must address every byte in a page
    offset bits = log2(4,096)                     = 12 bits
    Bits [11:0] are now spent. 48 - 12            = 36 bits left to index tables.

  Fact 2: an entry is 8 B, and a table should be exactly one page
    entries per table = 4,096 B / 8 B             = 512 entries
    index bits per table = log2(512)              = 9 bits
    levels needed = 36 bits / 9 bits per level    = 4 levels   <- hence "4-level"

  Check: 9 + 9 + 9 + 9 + 12 = 48 bits.  Exactly the address width.

  What each level spans (multiply by 512 going outward):
    one PTE   covers                 4,096 B  = 4 KB
    one PMD   covers    512 x 4 KB =     2 MB          <- also the huge-page size
    one PUD   covers    512 x 2 MB =     1 GB          <- also the giant-page size
    one PGD   covers    512 x 1 GB =   512 GB
    full PGD  covers   512 x 512 GB =  256 TiB = 2^48  <- 128 TiB user + 128 TiB kernel

  Why not one flat table?
    entries = 2^36                 = 68,719,476,736
    size    = 68,719,476,736 x 8 B = 549,755,813,888 B = 512 GiB   PER PROCESS
    A 4-level tree instead allocates only the branches actually used:
    a process touching one page needs 4 tables x 4 KB = 16 KB total.
```

**And the same arithmetic gives you 5-level paging for free.** Bolt one more 9-bit index (the P4D level) on top and the address widens to `9 + 9 + 9 + 9 + 9 + 12 = 57 bits` — 128 PiB of address space, 64 PiB of it user-side. That is exactly what x86-64's LA57 mode does; it is available on Ice Lake-SP and later Xeons and supported by Linux since 4.14, but 4-level/48-bit is still the default because the fifth level adds a fifth dependent memory read to every cold page-table walk for address space almost nobody needs yet.

**Why 2 MB and 1 GB are the huge-page sizes.** They are not arbitrary marketing numbers — they are precisely the spans of one PMD and one PUD entry. A huge page is nothing more than stopping the walk one level early and treating that entry's whole span as a single page, which is why only those two sizes exist and why no one offers a 512 KB page. The same identity explains the "512" in "one 2 MB TLB entry replaces 512 4 KB entries" later in Section 7: `2 MB / 4 KB = 512`, the branching factor of the tree.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    va([Virtual address]) --> tlb{"TLB hit?"}
    tlb -->|"yes ~1 cycle<br/>under 1ns"| pa([Physical address])
    tlb -->|"no"| cr3["CR3 register"]
    cr3 --> pgd["PGD"]
    pgd --> pud["PUD"]
    pud --> pmd["PMD"]
    pmd --> pte["PTE"]
    pte -->|"400ns total<br/>4 DRAM reads"| pa

    class va,pa io
    class tlb mathOp
    class cr3,pgd,pud,pmd,pte base
```
*The MMU checks the TLB first (~1 cycle, under 1 ns on a hit); a miss walks all four page-table levels — CR3 -> PGD -> PUD -> PMD -> PTE — costing about 400 ns for the four DRAM reads before the physical address (frame x 4096 + offset) is known.*

<!-- clip four-shelves-to-one-page -->

**Stated plainly.** "Translating an address is itself four memory reads, so the CPU caches translations; the TLB hit rate decides whether your program does one memory access per load or five."

The critical framing is that the walk cost is *not* the data access — it is pure overhead paid before the real read even begins. That is why a modest-sounding TLB hit rate is so expensive: the penalty is 400 ns bolted onto a 100 ns operation.

| Symbol | What it actually is |
|--------|---------------------|
| TLB | Translation Lookaside Buffer. A tiny cache of virtual-page -> physical-frame answers |
| `h` | TLB hit rate. Fraction of translations already cached |
| `1 - h` | Miss rate. The fraction that must pay for a full page-table walk |
| EAT | Effective access time. What one memory reference costs on average, translation included |
| walk cost | ~400 ns = 4 levels x ~100 ns, one DRAM read per level |

**Walk one example with real numbers.** TLB lookup 1 ns, actual data read 100 ns, walk penalty 400 ns on a miss:

```
  EAT = TLB_lookup + data_access + (1 - h) x walk_cost
      = 1 ns       + 100 ns      + (1 - h) x 400 ns

  h        (1-h)    walk term          EAT        vs perfect TLB (101 ns)
  -------  -------  ----------------   ---------  ----------------------
  1.00     0.00     0.00 x 400 =   0    101.0 ns   1.000x   (the floor)
  0.99     0.01     0.01 x 400 =   4    105.0 ns   1.040x
  0.95     0.05     0.05 x 400 =  20    121.0 ns   1.198x
  0.90     0.10     0.10 x 400 =  40    141.0 ns   1.396x
  0.70     0.30     0.30 x 400 = 120    221.0 ns   2.188x   <- TLB thrashing

  Read the last row carefully: losing 30 points of hit rate did not cost
  30% — it MORE THAN DOUBLED every memory access in the program.
```

**Why huge pages are the standard fix, in one line of arithmetic.** The TLB has a fixed *entry count*, so its coverage — its "reach" — is entries x page size. A 64-entry L1 dTLB reaches `64 x 4 KB = 256 KB`; the same 64 entries with 2 MB pages reach `64 x 2 MB = 128 MB`, a 512x increase for zero extra hardware. A database whose working set is 6 GiB will thrash a 4 KB TLB no matter how the code is written, because the whole TLB cannot describe even a thousandth of what the process is touching. Switching to 2 MB pages moves `h` back toward 0.99 and, per the table above, pulls EAT from the 221 ns row toward the 105 ns row. This is the mechanism behind the huge-page entry in Section 7 and the "TLB coverage" column in the page-size tradeoff table in Section 8.

### Page Fault Handling

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph lookup["Address lookup"]
        direction TB
        cpu(["CPU accesses<br/>virtual address V"]) --> tlbq{"TLB hit?"}
        tlbq -->|"yes"| usepfn1(["Use PFN"])
        tlbq -->|"no"| walk["Page table<br/>walk"]
        walk --> pteq{"PTE<br/>present=1?"}
        pteq -->|"yes"| usepfn2(["Use PFN"])
        pteq -->|"no"| fault(["PAGE FAULT<br/>exception"])
    end

    subgraph handler["OS fault handler"]
        direction TB
        vma{"in process VMA?"}
        vma -->|"no"| segv(["SIGSEGV"])
        vma -->|"yes"| src["Find page source<br/>swap / file / zero"]
        src --> alloc["Allocate<br/>physical frame"]
        alloc --> load["Load page<br/>~100us SSD I/O"]
        load --> setpte["Set PTE<br/>present=1"]
        setpte --> retry(["Retry instruction"])
    end

    lookup -->|"on a<br/>page fault"| handler

    class cpu io
    class tlbq,pteq,vma mathOp
    class usepfn1,usepfn2,retry train
    class fault,segv lossN
    class walk,src,alloc,load,setpte base
```
*A TLB miss triggers a page-table walk; if the PTE's present bit is 0, the MMU raises a page-fault exception and the OS handler resolves it in up to six steps — ending in a retried instruction, or a SIGSEGV if the address falls outside any VMA.*

<!-- clip memory-comes-on-the-first-touch -->

### LRU Approximation — Clock Algorithm

```
8 frames; use-bit per frame. Clock hand sweeps pages.

State: [A:1, B:1, C:0, D:1, E:0, F:1, G:1, H:0]
       (1 = recently used, 0 = not recently used)
Clock hand points at C (use-bit=0).
```

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    need(["Page X needed<br/>evict at hand"]) --> chk{"use-bit at hand?"}
    chk -->|"0"| evict(["Evict page<br/>load X, use-bit=1"])
    chk -->|"1"| clear["Clear use-bit to 0<br/>advance hand"]
    clear --> chk

    class need io
    class chk mathOp
    class evict mathOp
    class clear base
```
*Starting at C (use-bit 0), the hand evicts immediately; had C's use-bit been 1, the hand would clear C, then D (both use-bit 1), finally evicting E — the "second chance" every page gets before eviction.*

<!-- clip used-pages-get-a-second-chance -->

### Memory Access Latency Ladder

```mermaid
xychart-beta
    title "Memory Access Latency by Path (log10 ns)"
    x-axis ["TLB hit (under 1ns)", "TLB miss walk (~400ns)", "Soft fault (~few us)", "Hard fault SSD (~100us)", "Hard fault HDD (~10ms)"]
    y-axis "log10(latency in ns)" 0 --> 8
    bar [0, 2.6, 3.5, 5, 7]
```
*Latencies span seven orders of magnitude: a TLB hit resolves in about a cycle, a TLB miss adds roughly 400 ns for the page-table walk, and a hard page fault costs ~100 us on SSD or ~10 ms on HDD — the y-axis is log10(ns), so the steps between the slow paths stay visible. The TLB hit has no bar, because log10 of 1 ns is 0.*

---

## 6. How It Works — Detailed Mechanics

### Simulating Page Replacement

```python
from __future__ import annotations
from collections import deque, OrderedDict
from typing import List, Tuple


def page_replace_opt(pages: List[int], n_frames: int) -> int:
    """Optimal (Bélády's) algorithm. O(n * n_frames). Requires full future knowledge."""
    frames: list[int] = []
    faults = 0
    for i, page in enumerate(pages):
        if page not in frames:
            faults += 1
            if len(frames) < n_frames:
                frames.append(page)
            else:
                # Find page used furthest in future
                future_use = {}
                for f in frames:
                    try:
                        future_use[f] = pages.index(f, i + 1)
                    except ValueError:
                        future_use[f] = float("inf")
                evict = max(future_use, key=lambda f: future_use[f])
                frames.remove(evict)
                frames.append(page)
    return faults


def page_replace_fifo(pages: List[int], n_frames: int) -> int:
    """FIFO page replacement. O(n)."""
    frames: deque[int] = deque(maxlen=n_frames)
    frame_set: set[int] = set()
    faults = 0
    for page in pages:
        if page not in frame_set:
            faults += 1
            if len(frames) == n_frames:
                frame_set.discard(frames[0])   # leftmost = oldest
            frames.append(page)
            frame_set.add(page)
    return faults


def page_replace_lru(pages: List[int], n_frames: int) -> int:
    """
    LRU page replacement using an OrderedDict (most-recent at end).
    O(n) amortised.
    """
    cache: OrderedDict[int, None] = OrderedDict()
    faults = 0
    for page in pages:
        if page in cache:
            cache.move_to_end(page)    # mark as most recently used
        else:
            faults += 1
            if len(cache) == n_frames:
                cache.popitem(last=False)   # evict LRU (front)
            cache[page] = None
    return faults


def page_replace_clock(pages: List[int], n_frames: int) -> int:
    """Clock (Second Chance) algorithm. O(n). Approximates LRU."""
    frames = [-1] * n_frames         # -1 = empty slot
    use_bits = [False] * n_frames
    hand = 0
    frame_set: set[int] = set()
    faults = 0

    for page in pages:
        if page in frame_set:
            # Hit: set use bit
            idx = frames.index(page)
            use_bits[idx] = True
            continue

        faults += 1
        # Advance clock hand until finding a frame with use_bit=0
        while use_bits[hand]:
            use_bits[hand] = False
            hand = (hand + 1) % n_frames

        if frames[hand] != -1:
            frame_set.discard(frames[hand])
        frames[hand] = page
        use_bits[hand] = True
        frame_set.add(page)
        hand = (hand + 1) % n_frames

    return faults
```

These functions show Bélády's anomaly on the page list `1 2 3 4 1 2 5 1 2 3 4 5`: `page_replace_fifo` gives 9 faults with 3 frames and 10 faults with 4 frames, while `page_replace_lru` gives 10 and 8.

<!-- clip one-more-frame-more-misses -->

### Demonstrating TLB Impact (Stride Access)

```python
import ctypes
import time


def measure_tlb_impact(size_mb: int = 256, strides: list[int] = None) -> dict[int, float]:
    """
    Access a large array with different strides.
    Small stride (4B): sequential, every access same cache line, few TLB entries.
    Large stride (4096B = page size): every access hits a new TLB entry.
    Larger stride: TLB thrashing when unique pages > TLB size.
    """
    if strides is None:
        strides = [4, 64, 512, 4096, 65536]  # bytes

    arr_size = size_mb * 1024 * 1024 // 4    # int32 elements
    arr = (ctypes.c_int * arr_size)()        # allocate in C, avoids Python overhead

    results: dict[int, float] = {}
    for stride_bytes in strides:
        stride_elems = max(1, stride_bytes // 4)
        n_accesses = 1_000_000
        start = time.perf_counter()
        total = 0
        idx = 0
        for _ in range(n_accesses):
            total += arr[idx]
            idx = (idx + stride_elems) % arr_size
        elapsed = time.perf_counter() - start
        ns_per_access = elapsed / n_accesses * 1e9
        results[stride_bytes] = ns_per_access
        _ = total   # prevent optimisation

    return results
    # Expected HARDWARE-level cost per access. A CPython for-loop adds roughly
    # 50-100 ns of interpreter overhead to every row, so read the differences
    # between rows, not the absolute numbers (0.5 ns/iteration is not reachable
    # from pure Python — port the loop to C or Cython to see these directly):
    # stride=4B:     ~1 ns     L1 hit; 16 int32 per 64 B line, one page per 1024 accesses
    # stride=64B:    ~1-4 ns   new cache line each access, still one page per 64 accesses
    # stride=4096B:  ~10-30 ns a new page on EVERY access; 256 MB / 4 KB = 65,536
    #                          distinct pages, far more than any TLB holds -> thrashing
    # stride=65536B: ~10-30 ns also a new page every access (4,096 distinct pages), and
    #                          the stride is too large for the hardware prefetcher
```

---

## 7. Real-World Examples

**Linux overcommit**: By default (`vm.overcommit_memory = 0`), Linux allows processes together to allocate more virtual memory than physical RAM + swap. On a machine with 2 GB of RAM and no swap, four `malloc(1 GB)` calls succeed — the pages are not physically allocated until first write. Only a single request larger than all RAM plus swap, such as one `malloc(4 GB)` there, is refused. The OOM (Out of Memory) killer terminates processes when physical memory is actually exhausted. This enables fork/exec efficiency (child process gets virtual pages mapped COW; most are never written).

**JVM heap and virtual memory**: JVM allocates its heap via `mmap` with `PROT_NONE` (reserved but not mapped). Physical pages are committed lazily as the GC allocates objects. A 4 GB heap reservation does not require 4 GB of RAM immediately — only committed (accessed) pages consume physical memory. The GC manages object allocation within the heap; the OS manages physical frame allocation and page faults within the heap region. See [`java/jvm_internals`](../../java/jvm_internals/jvm_internals.md).

**Huge pages**: x86-64 supports 2 MB and 1 GB huge pages. Benefits: fewer TLB entries needed for the same memory coverage (one 2 MB huge-page TLB entry covers what 512 regular 4 KB TLB entries would). For databases (PostgreSQL, MySQL), memory-mapped files, and JVM heaps, huge pages reduce TLB miss rate dramatically. In Linux: `mmap(MAP_HUGETLB)` against a pre-reserved hugetlbfs pool, or Transparent Huge Pages (THP). THP's mode is per-distribution — read `/sys/kernel/mm/transparent_hugepage/enabled` to see whether yours ships `always` or `madvise`; only `always` promotes regions you never asked to be promoted.

**Multi-size THP (mTHP)**: since Linux 6.8 THP can also allocate anonymous memory in power-of-2 blocks between 4 KB and 2 MB, such as 16, 32 or 64 KB, each its own folio. These stay mapped by ordinary PTEs, so they do not shrink the page-table walk the way a 2 MB page does, but they cut page faults by 4x to 16x, clear far less memory per fault than a 2 MB page, and on CPUs with contiguous-PTE TLB compression (ARM64 `contpte`) they also save TLB entries. Each size has its own switch at `/sys/kernel/mm/transparent_hugepage/hugepages-<size>kB/enabled`, and every size other than PMD-sized defaults to `never`. Swap uses the same units: Linux 7.2 (August 2026) allocates anonymous and shmem swap per folio and drops the static per-slot swap array, which saves about 512 MB of metadata when mounting a 1 TB swap device.

**Memory-mapped files**: `mmap()` maps a file into the virtual address space. Reads and writes go through the page cache — the file is loaded page-by-page as needed (demand paging). Databases (LMDB, the SQLite WAL index) and executables (ELF loading via dynamic linker) use mmap. PostgreSQL also calls `mmap` for its shared buffers, but that is anonymous shared memory with no file behind it. The OS flushes dirty mmap pages to the file asynchronously; `msync()` forces synchronous flush.

**Android's swap mechanism (zRAM)**: Android devices typically have no swap partition. Instead, Linux's `zram` driver creates a compressed in-memory swap device. Pages evicted to zRAM are compressed (~2:1 ratio), effectively extending RAM. A 4 GB device effectively has ~6 GB of "available memory" via zRAM. Compressing or decompressing one 4 KB page with lzo-rle or zstd costs only a few microseconds, one to two orders of magnitude less than the ~100 µs of an SSD swap read — which is the entire reason zRAM is worth the CPU.

**Android 16 KB pages**: Android 15 added support for devices whose kernel uses a 16 KB page size, and Google Play has required apps targeting Android 15+ to support 16 KB pages since November 1, 2025 (updates that do not support them are blocked from release after February 1, 2027). Google's measurements on 16 KB devices: app launch under memory pressure 3.16% faster on average (up to 30% for some apps), 4.56% less power during launch, camera hot start 4.48% and cold start 6.60% faster, and boot about 8% (roughly 950 ms) faster, at the cost of slightly higher memory use. The gain is the same TLB-reach arithmetic as huge pages, at 4x instead of 512x. Apps written only in Java or Kotlin are unaffected; native libraries must have ELF `LOAD` segments aligned to 16 KB (NDK r28+ does this by default, older NDKs need `-Wl,-z,max-page-size=16384`), and code must not assume 4096 (see Pitfall 6).

**CXL memory tiering**: Compute Express Link (CXL) memory expanders add DRAM over a PCIe-based link. Linux presents that memory as a NUMA node with no CPUs, slower than local DRAM. Instead of letting allocations land there at random, the kernel treats it as a lower *tier*: with `/sys/kernel/mm/numa/demotion_enabled`, reclaim *demotes* cold pages from local DRAM to the CXL node before resorting to swap, and with `kernel.numa_balancing = 2` (`NUMA_BALANCING_MEMORY_TIERING`), NUMA-balancing page faults *promote* hot pages back. This is Meta's TPP (Transparent Page Placement), most of which merged in Linux 5.18; on Meta's fleet it kept a tiered system within 1% of an all-local-DRAM baseline and 18% ahead of the previous Linux behaviour. It is the page-replacement idea from §4 applied between two kinds of RAM instead of between RAM and disk.

---

## 8. Tradeoffs

### Paging vs Segmentation

| Aspect | Paging | Segmentation |
|--------|--------|-------------|
| Unit of allocation | Fixed-size pages (4 KB) | Variable-size segments |
| External fragmentation | None | Yes (holes between segments) |
| Internal fragmentation | Yes (last page partially used) | None |
| Protection | Per-page (present, RO, XN) | Per-segment (base+limit) |
| Sharing | Share individual pages | Share segments |
| Hardware support | Universal (x86, ARM, RISC-V) | x86 only (mostly legacy) |
| Used by Linux | Yes | Minimal (flat segments) |

### Page Replacement Algorithm Comparison

| Algorithm | Miss rate | Implementation cost | Used in practice |
|-----------|-----------|--------------------|-|
| OPT | Minimum (theoretical lower bound) | Not implementable | Benchmark only |
| FIFO | High (Bélády's anomaly: adding frames can increase misses!) | O(1) | Rarely; educational only |
| LRU | Near-optimal | Expensive: needs exact recency order | Rarely (cost prohibitive) |
| Clock | 5–10% worse than LRU | O(1) amortised | Yes (Linux's inactive/active list) |
| LFU | Poor for bursty access | O(log n) | No |

```mermaid
quadrantChart
    title "Page Replacement: Cost vs Miss Rate"
    x-axis "Low cost" --> "High cost"
    y-axis "Low miss rate" --> "High miss rate"
    quadrant-1 Costly and inaccurate
    quadrant-2 Cheap but inaccurate
    quadrant-3 Practical sweet spot
    quadrant-4 Accurate but expensive
    OPT: [0.95, 0.05]
    LRU: [0.8, 0.15]
    FIFO: [0.1, 0.8]
    LFU: [0.55, 0.65]
    Clock: [0.15, 0.25]
```
*Clock sits in the practical sweet spot — O(1) amortised cost with a miss rate only 5–10% worse than LRU — while OPT is the unreachable ideal (needs future knowledge) and LRU pays for its near-optimal miss rate with expensive bookkeeping; FIFO is cheap but inaccurate, and LFU costs more bookkeeping and is still inaccurate, which is why Linux ships a Clock variant instead.*

### Page Size Tradeoffs

| Page size | TLB coverage | Internal fragmentation | Page fault cost | Used in |
|-----------|-------------|----------------------|-----------------|---------|
| 4 KB | 4 KB per entry | Low | Low per fault | Default on x86-64 and most Linux (some ARM64 distros use 64 KB) |
| 16 KB | 16 KB per entry | Low to moderate | Fewer faults, 4x TLB reach | Apple Silicon macOS and iOS; Android 15+ 16 KB devices |
| 16-64 KB (mTHP) | 4 KB per entry (more with ARM64 contiguous PTEs) | Low to moderate | Fewer faults, cheap zeroing | Anonymous memory with mTHP enabled, Linux 6.8+ |
| 2 MB | 2 MB per entry | High (last 2MB partially used) | Higher per fault | Databases, JVM heap |
| 1 GB | 1 GB per entry | Very high | Very high per fault | Large in-memory databases |

### Decoding "Internal Fragmentation" — Putting a Percentage on It

**What the formula is telling you.** "Memory is handed out in whole pages only, so every allocation rounds up — and the wasted tail averages half a page, whatever that page happens to be."

The "Low / High / Very high" column above is doing a lot of unquantified work. Turning it into bytes shows the cost is not proportional to your allocation at all; it is proportional to the page size and to how *many* separate mappings you have.

| Symbol | What it actually is |
|--------|---------------------|
| internal fragmentation | Bytes inside an allocated page that nobody uses. Paid for, unreachable |
| external fragmentation | Free bytes *between* allocations, too scattered to use. Paging has none |
| `ceil(a / p)` | Pages needed for `a` bytes at page size `p`. Round up, never down |
| waste | `ceil(a/p) x p - a`. The unused tail of the final page |
| `p / 2` | Expected waste per mapping, if allocation sizes land uniformly within the last page |

**Walk one example with real numbers.** One 10,000-byte allocation, at each page size:

```
  4 KB pages
    pages  = ceil(10,000 / 4,096)          = 3 pages
    used   = 3 x 4,096                     = 12,288 B
    waste  = 12,288 - 10,000               =  2,288 B
    ratio  = 2,288 / 12,288                =  18.62% of the memory charged to you

  2 MB pages
    pages  = ceil(10,000 / 2,097,152)      = 1 page
    used   = 1 x 2,097,152                 = 2,097,152 B
    waste  = 2,097,152 - 10,000            = 2,087,152 B
    ratio  = 2,087,152 / 2,097,152         =  99.52%   <- 200x the payload

  Now scale it: 1,000 separate small mappings, expected waste p/2 each
    4 KB:  1,000 x 2,048 B      =     2,048,000 B =  1.95 MiB   (ignorable)
    2 MB:  1,000 x 1,048,576 B  = 1,048,576,000 B =  0.98 GiB   (a whole GB, gone)
```

**Why this does not veto huge pages.** The waste scales with the *number of mappings*, not with total memory, so the decision hinges entirely on allocation shape. A PostgreSQL shared-buffer pool or a JVM heap is a handful of enormous contiguous mappings — one 8 GiB region wastes at most 2 MiB of tail, a rounding error, while collecting the 512x TLB-reach win from the previous section. A process with thousands of small `mmap`s inverts that arithmetic completely and pays about a gigabyte for nothing. That split is exactly why Linux enables Transparent Huge Pages for large anonymous regions but never promotes small ones, and why the "Used in" column above lists databases and JVM heaps rather than "everything".

---

## 9. When to Use / When NOT to Use

**Use huge pages when**: your application has a large, stable working set (database buffer pool, JVM heap > 8 GB, in-memory cache). The reduction in TLB misses can yield 10–30% performance improvements for memory-intensive workloads.

**Set Transparent Huge Pages (THP) per database, from its own docs**: THP automatically promotes contiguous 4KB pages to 2MB huge pages. For workloads with unpredictable allocation patterns (Redis, MySQL), THP can cause large memory compaction stalls (the OS periodically compacts memory to create 2MB-aligned regions, which causes multi-millisecond latency spikes), and Redis recommends disabling it. MongoDB 8.0+ is the opposite: its per-CPU TCMalloc wants THP `enabled=always` with `defrag=defer+madvise`. MongoDB 7.0 and earlier, and MongoDB on PPC64LE or s390x (legacy TCMalloc), still need THP disabled.

**Use mmap for large read-mostly files**: Memory-mapped files integrate with the OS page cache and allow demand-loading — only pages that are accessed consume physical memory. Appropriate for read-only datasets, log files, and memory-mapped databases (SQLite, LMDB).

**Do NOT rely on overcommit for memory-sensitive services**: In containers and production services, overcommit can lead to OOM kills. Set resource limits explicitly (Java's `-Xmx`, Python's resource module), use `vm.overcommit_memory = 2` (never overcommit), and monitor RSS (Resident Set Size) not just virtual size.

---

## 10. Common Pitfalls

### Pitfall 1 — Confusing virtual size (VSZ) with physical memory (RSS)

```bash
# BROKEN interpretation: process with VSZ=8GB is using 8GB of RAM
ps aux
# USER  PID  %CPU %MEM  VSZ    RSS
# java  123   25   10  8192M  1024M

# Reality: VSZ=8192 MB = JVM heap reservation (virtual address space)
#          RSS=1024 MB = actually used physical RAM (resident set size)
# FIX: monitor RSS, not VSZ, for actual memory pressure.
# RSS includes stack, text, data, heap, and mapped files.
```

### Pitfall 2 — Thrashing from over-allocating threads

```python
# BROKEN: 10,000 threads, each with 8MB default stack
# 10,000 * 8 MB = 80 GB virtual address space reservation (ulimit -v check)
# If threads touch their stacks: 10,000 * actual-stack-usage = possible GB of physical RAM
# Plus context-switch overhead: 10,000 * 5µs per switch = significant CPU

# FIX: use a thread pool with bounded size; use virtual threads (Java 21) or
# async I/O (asyncio) to avoid thread-per-connection overhead
```

### Pitfall 3 — Memory leak via unreleased mmap regions

```python
import mmap
import os

# BROKEN: mmap not closed -> file descriptor and mapping stay open
def broken_mmap_read(path: str) -> bytes:
    f = open(path, "rb")
    m = mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ)
    data = m[:]      # read entire file
    # BUG: f and m are not closed -> memory leak + fd leak
    return data
```

```python
# FIX: use context managers for both file and mmap
def fixed_mmap_read(path: str) -> bytes:
    with open(path, "rb") as f:
        with mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ) as m:
            return m[:]
```

### Pitfall 4 — Page fault storms on first access to large allocations

```python
# BROKEN: allocating a large numpy array causes a page fault storm on first touch
import numpy as np
import time

# First access to each page -> page fault -> OS maps physical frame
# For a 1 GB array: 1 GB / 4 KB = 262,144 page faults with 4 KB pages.
# NumPy asks for 2 MB pages on Linux 4.6+, so where THP allows it: 1 GB / 2 MB = 512 faults.
# Each of those zeroes 2 MB, so the total time is shorter but one fault takes longer.
arr = np.zeros((256 * 1024 * 1024,), dtype=np.int32)   # 1 GB allocation
start = time.perf_counter()
arr[:] = 1   # first write -> all the page faults happen here
elapsed = time.perf_counter() - start
print(f"First touch: {elapsed:.3f}s")   # much slower than subsequent access
```

```python
# FIX: touch one byte of each page at startup, before the first request
import mmap
arr.view(np.uint8)[::mmap.PAGESIZE] = 0
# In C on Linux 5.14+: madvise(addr, len, MADV_POPULATE_WRITE) does it in one call.
# mlock() also makes the pages resident and keeps them out of swap, up to RLIMIT_MEMLOCK.
# MADV_WILLNEED does not help here: it reads ahead from a file or swap, and this memory has neither.
```

### Pitfall 5 — swap enabled on database servers (writes amplify latency)

```
Problem: PostgreSQL data pages in shared_buffers get swapped to disk
         when the OS needs physical memory for other processes.
         Next query that needs those pages -> hard page fault -> 100µs–10ms stall.

FIX: pin PostgreSQL to physical memory:
  1. Set vm.swappiness=0 (reduce swap tendency, not eliminate)
  2. Use mlock() or mlockall() to pin shared_buffers to RAM
  3. In containers: set memory.limit = memory.request (no oversubscription)
  4. Allocate huge pages for shared_buffers: huge_pages=on in postgresql.conf
```

### Pitfall 6: hard-coding a 4 KB page size in native code

An Android NDK library that worked on every phone for years crashes or fails to load on a 16 KB
page device. Two separate causes produce this: the `.so` file's `LOAD` segments are aligned to
4 KB, so the dynamic linker cannot map them, or the code computes page-aligned offsets with the
constant 4096.

```c
/* BROKEN: assumes 4 KB pages. mmap() needs the file offset to be a multiple of the
   real page size, so on a 16 KB kernel any offset like 4096 or 12288 returns EINVAL. */
#define MY_PAGE 4096
off_t off = file_offset & ~(off_t)(MY_PAGE - 1);
void *p = mmap(NULL, len + (file_offset - off), PROT_READ, MAP_PRIVATE, fd, off);

/* FIX: ask the kernel. Works on 4 KB, 16 KB and 64 KB kernels. */
long page = sysconf(_SC_PAGESIZE);
off_t off = file_offset & ~(off_t)(page - 1);
void *p = mmap(NULL, len + (file_offset - off), PROT_READ, MAP_PRIVATE, fd, off);
```

The same assumption hides in guard-page arithmetic, custom allocators that round sizes to 4096, and
`mprotect()` calls on 4 KB-aligned addresses. For the linker side, build with NDK r28+ or pass
`-Wl,-z,max-page-size=16384`, then confirm that `llvm-readelf -l lib.so` shows `LOAD` alignment
`0x4000`. Test on a 16 KB emulator image; a 4 KB device never exposes either bug.

---

## 11. Technologies & Tools

| Tool / Command | Purpose | Notes |
|----------------|---------|-------|
| `free -h` | Show total/used/free RAM and swap | "available" is more useful than "free" |
| `vmstat 1` | Virtual memory stats per second: si/so (swap in/out) | si/so > 0 means thrashing |
| `cat /proc/<pid>/status` | VmPeak, VmRSS, VmSwap per process | Resident vs virtual |
| `pmap -x <pid>` | All memory mappings of a process | Shows text, data, heap, stack, mmap regions |
| `perf stat -e dTLB-load-misses` | TLB miss rate | High rate → reduce working set or use huge pages |
| `mlock` / `mlockall` | Pin pages to RAM (prevent swap) | Any process up to `RLIMIT_MEMLOCK`; more needs CAP_IPC_LOCK |
| `madvise` | Hint to OS about access patterns | MADV_SEQUENTIAL, MADV_RANDOM, MADV_WILLNEED |
| `numactl` | NUMA memory policy (bind to node) | For multi-socket servers; latency-critical processes |
| `getconf` / `sysconf(_SC_PAGESIZE)` | Report the running kernel's page size | Use instead of a 4096 constant; returns 16384 on 16 KB Android and Apple Silicon |
| `/sys/kernel/mm/numa/demotion_enabled` | Demote cold pages to a slower memory tier (CXL) during reclaim | Pair with `sysctl kernel.numa_balancing=2` to promote hot pages back |
| `sysctl vm.swappiness` | Control swap tendency (0–200 since Linux 5.8; 0–100 before) | 0 = avoid swap until reclaim has no alternative; 60 = default; >100 favours evicting anonymous pages over page cache |

---

## 12. Interview Questions with Answers

**Q1: What is the difference between virtual memory and physical memory?**
**Short:** Physical memory is the actual DRAM in the machine; virtual memory is a per-process address space the MMU translates to physical frames via the page table.
Physical memory is the actual DRAM in the machine. Virtual memory is an abstraction: each process sees a private virtual address space (0 to ~128 TiB of user space on x86-64 with the default 4-level/48-bit paging; 64 PiB with 5-level/57-bit LA57). The MMU translates virtual addresses to physical addresses on every access using the page table. Virtual address spaces can be larger than physical RAM — pages not currently needed are stored on swap disk. The key benefit is isolation: two processes can use the same virtual address (e.g., code loaded at 0x400000) without conflict — they map to different physical frames.

**Q2: What is a page fault, and what is the difference between a soft and hard page fault?**
**Short:** A soft fault is solved in RAM with no disk I/O; a hard fault must read from swap or disk, costing 100 microseconds to 10 milliseconds.
A page fault is a hardware exception raised by the MMU when the accessed page's present-bit is 0, or when the page is present but the access is not allowed, such as a write to a read-only copy-on-write page. Soft (minor) page fault: no disk read is needed (e.g., the first touch of anonymous memory, a copy-on-write trigger, a shared library already loaded for another process). The OS takes or copies a frame where needed and updates the page table entry — handled in microseconds. Hard (major) page fault: the page must be read from swap disk or a file — takes ~100 µs (SSD) to ~10 ms (HDD). Frequent hard page faults cause "thrashing" — the system spends more time swapping than computing.

**Q3: How does the TLB work and what is a TLB miss?**
**Short:** The TLB caches recent VPN-to-PFN translations; a hit resolves in about 1 cycle, while a miss forces a multi-level page-table walk costing up to ~400 ns.
The TLB (Translation Lookaside Buffer) is a hardware cache of recent VPN→PFN translations, and it is hierarchical on modern x86-64: a small highly-associative L1 dTLB (64–100 entries) backed by a set-associative L2 STLB (1,500–3,000+ entries). On every memory access, the MMU checks the TLB first. TLB hit: translation found in ~1 cycle. TLB miss: walk the multi-level page table in memory — up to 4 dependent DRAM accesses on x86-64 (~400 ns for a fully cold walk; page-walk caches for the upper levels usually make it much cheaper). Spatial and temporal locality keep TLB hit rates high (>99% for typical programs). Large working sets (hundreds of MB with random access) cause TLB thrashing — hit rate drops, every access pays 400 ns. Huge pages (2 MB each) reduce TLB entry consumption by 512×, mitigating this.

**Q4: What is the Clock page-replacement algorithm and how does it approximate LRU?**
**Short:** Clock scans a circular buffer of frames with per-frame use-bits, giving a recently accessed page a second chance instead of evicting it immediately.
The Clock algorithm maintains a circular buffer of physical frames, each with a use-bit. When a page is accessed, its use-bit is set. When a page must be evicted: the clock hand advances from its current position; if a frame's use-bit is 0, evict it; if the use-bit is 1, clear it (second chance) and advance. This approximates LRU: recently accessed pages have use-bit=1 (protected for one full revolution); pages not accessed in a full revolution are evicted. Linux uses a two-list variant (active/inactive lists) with similar second-chance semantics.

**Q5: What is Bélády's anomaly and which algorithm exhibits it?**
**Short:** It is more page faults after adding more frames, seen with FIFO (and its Clock derivative), but never with LRU, OPT, or LFU stack algorithms.
Bélády's anomaly: adding more physical frames causes more page faults, which is counterintuitive. It is observed with FIFO page replacement. Intuition: FIFO evicts the "oldest" loaded page, which may be a frequently-used page. Adding a frame changes the eviction pattern in a way that evicts pages needed sooner. LRU, OPT and LFU do not exhibit Bélády's anomaly — they are "stack algorithms" (the set of pages in memory for n frames is always a subset of the pages for n+1 frames). The trap in this question is Clock: Clock/Second-Chance is a FIFO derivative, **not** a stack algorithm, so it can exhibit the anomaly too — just far more rarely than plain FIFO, because the use-bit rescues the hot pages FIFO would have thrown away.

**Q6: How does copy-on-write (COW) make fork() efficient?**
**Short:** `fork()` marks shared pages read-only in both processes, and the kernel only copies a page into a new frame when either side actually writes to it.
After `fork()`, the kernel marks all parent's writable pages as read-only in both parent and child page tables but still pointing to the same physical frames. If neither process writes, no copying occurs — ideal for fork+exec (child immediately replaces its address space with exec). When either process writes to a shared page, the write causes a write-protection fault; the OS copies the page into a new physical frame and updates the faulting process's page table. Only actually-modified pages are copied. For a 2 GB process that fork-execs, only the few modified pages (environment, arguments) are copied — typically <1 MB.

**Q7: What is thrashing and how do you prevent it?**
**Short:** Thrashing is when combined process working sets exceed RAM, so the OS spends more time swapping than computing; fix by admitting fewer processes or adding RAM.
Thrashing occurs when the combined working sets of all runnable processes exceed physical RAM. The OS spends more time loading pages from swap and evicting pages than running processes. Prevention: (1) reduce the number of concurrent processes (working set model: only admit processes whose total working set fits in RAM); (2) add RAM; (3) swap to SSD instead of HDD (100 µs vs 10 ms latency reduces thrashing severity); (4) reduce process memory footprints (smaller JVM heaps, fewer concurrent connections per process); (5) use Linux's PSI (Pressure Stall Information) monitoring to detect memory pressure before thrashing begins.

**Q8: What is memory overcommit and what are its risks?**
**Short:** Overcommit lets processes reserve more virtual memory than physical RAM plus swap, risking OOM-killer terminations if usage is ever fully realized.
Linux's default overcommit policy (vm.overcommit_memory=0) allows processes to allocate more virtual memory than available RAM + swap, because most allocations are never fully used. Risk: if processes actually access their full allocations, the OOM killer terminates processes to reclaim memory — possibly killing critical services. Mitigation: (1) vm.overcommit_memory=2 (strict mode — refuse allocations that would exceed swap + RAM × `vm.overcommit_ratio`, 50% by default); (2) set OOM score adjustments (oom_score_adj) to protect critical processes; (3) use container memory limits to bound individual processes.

**Q9: Explain the difference between RSS and VSZ and which one actually matters.**
**Short:** VSZ is the total virtual address space reserved; RSS is the physical memory actually resident, and RSS is the number that matters for capacity planning.
VSZ (Virtual Size): total virtual address space reserved by the process — includes all mmap regions, stack reservations, JVM heap reservations, even pages not yet physically mapped. VSZ can be gigabytes for JVM processes that reserve heap upfront. RSS (Resident Set Size): physical memory actually mapped to the process's virtual address space right now — the number that actually consumes RAM. RSS matters for capacity planning; VSZ is usually misleading. `cat /proc/<pid>/status` shows VmRSS (RSS) and VmSize (VSZ). `VmSwap` shows how much of the process is in swap. Those pages are no longer part of the RSS, so add the two to see what the process holds in total.

**Q10: How does the OS manage memory for multiple processes with limited RAM?**
**Short:** The OS evicts clean pages by simply unmapping them and dirty anonymous pages by writing to swap first, choosing victims via a Clock/LRU approximation.
The OS maintains a global physical frame allocator (buddy system). When a process allocates a page and there are no free frames, the OS must evict an existing page. For a clean page (not modified since last loaded from file/disk), simply unmap it. For a dirty page (modified anonymous page), write it to swap first, then unmap. The page-replacement algorithm (Clock/LRU approximation) selects the victim. Modern Linux uses a two-list (active/inactive) scheme with second-chance promotion/demotion between lists.

**Q11: What is NUMA and how does it affect memory allocation?**
**Short:** NUMA gives each CPU socket its own local RAM bank; local access (~100 ns) is faster than remote access (~200-300 ns) over the interconnect.
NUMA (Non-Uniform Memory Access) applies to multi-socket servers where each CPU socket has its own RAM bank. Accessing local memory takes ~100 ns; accessing remote memory (via QPI/UPI interconnect) takes ~200–300 ns. The OS NUMA allocator (`numactl --localalloc`) tries to allocate memory on the NUMA node local to the CPU running the process. For latency-sensitive services, pin the process to a NUMA node and allocate from that node. `numactl --hardware` shows NUMA topology. NUMA-unaware JVMs may allocate objects on a remote node, adding latency to every GC and allocation.

**Q12: How do anonymous pages differ from file-backed pages?**
**Short:** File-backed pages can be discarded and re-read from disk cheaply, while anonymous pages have no backing file and must be written to swap when dirty.
File-backed pages are backed by a file on disk — reads are initially page faults that load from the file; writes are dirty pages that can be flushed back to the file. They can be evicted without going to swap (just discard — re-read from the file on next access). Anonymous pages have no file backing (heap, stack) — reads may be zero-filled on first access; dirty anonymous pages must go to swap if evicted. The OS prefers evicting file-backed pages (especially clean ones) before anonymous pages because file eviction has no write cost.

**Q13: What is the working set model and how does it guide OS memory policy?**
**Short:** It only lets a process run once its referenced-page set fits in RAM, preventing thrashing by suspending any process whose working set does not fit.
The working set W(t, Δ) is the set of pages referenced by a process in the time interval [t-Δ, t]. The working-set model says: a process should only be admitted to run when its working set fits in available RAM. If not enough RAM is available, a process is suspended (swapped out entirely). This prevents thrashing by ensuring no process runs without sufficient memory. Linux's page reclaim uses a recency-based approximation: pages in the "active" list are assumed to be in the working set; pages in the "inactive" list are candidates for eviction.

**Q14: What is the difference between paging and segmentation?**
**Short:** Paging uses fixed-size pages with only internal fragmentation; segmentation uses variable-size segments with no internal but real external fragmentation.
Paging: memory divided into fixed-size pages (4 KB). No external fragmentation; internal fragmentation in the last page. Address = virtual page number + offset. Supported by hardware MMU. Segmentation: memory divided into variable-size segments (code, data, stack). No internal fragmentation; external fragmentation creates holes. Address = segment number + offset. x86 originally used segmentation (CS, DS, SS, ES registers); modern 64-bit Linux uses flat segments (base=0, limit=max) effectively disabling segmentation in favour of paging. Segmentation is largely a legacy concept.

**Q15: How does the Linux OOM killer decide which process to kill?**
**Short:** It scores each process on RSS plus swap usage plus page-table size, adjusted by `oom_score_adj`, and kills whichever process scores highest.
The OOM killer selects the process with the highest `oom_score`. The kernel's `oom_badness()` is deliberately simple: points = RSS + swap entries + page-table bytes, expressed as a fraction of total memory, plus `oom_score_adj` scaled into the same units. `oom_score_adj` (-1000 to +1000) lets you tune it: -1000 makes a task unkillable, +1000 kills it first. So in practice the biggest memory consumer dies, and only three things are exempt — kernel threads, PID 1, and anything at `oom_score_adj = -1000`. (The old pre-2.6.36 heuristic that also weighed process age, `nice` value and child count is long gone; do not quote it.) To protect a service: set `OOMScoreAdjust=-900` in its systemd unit file.

**Q16: Why does a native library that runs on every 4 KB-page phone fail on an Android 16 KB-page device?**
**Short:** Its ELF LOAD segments are aligned to 4 KB, or its code assumes a 4096-byte page in mmap/mprotect arithmetic; both break when the kernel page is 16 KB.
The kernel can map memory only in whole pages, so on a 16 KB kernel every `mmap()` file offset, `mprotect()` address and ELF segment boundary must be a multiple of 16384. A library linked with 4 KB `LOAD` alignment cannot be mapped by the dynamic linker, and code that rounds offsets with a 4096 constant gets `EINVAL` from `mmap()` on any offset like 12288. Android 15 added 16 KB page support, and Google Play has required apps targeting Android 15+ to support it since November 1, 2025. The fix is NDK r28+ (16 KB alignment by default) or `-Wl,-z,max-page-size=16384`, plus `sysconf(_SC_PAGESIZE)` wherever code needs the page size. Pure Java or Kotlin apps need no change.

**Q17: How does Linux use CXL-attached memory without slowing down hot data?**
**Short:** It treats CXL DRAM as a slower, CPU-less NUMA tier: reclaim demotes cold pages there before swapping, and NUMA-balancing faults promote hot pages back to local DRAM.
A CXL memory expander shows up as a NUMA node with memory but no CPUs, with higher latency than local DRAM. With `/sys/kernel/mm/numa/demotion_enabled` set, page reclaim on the fast node migrates cold pages to the CXL node instead of writing them to swap. With `kernel.numa_balancing = 2` (memory-tiering mode), the kernel periodically unmaps pages, and a fault on a page sitting in the slow tier marks it hot and migrates it up. This is Meta's TPP design, mostly merged in Linux 5.18, which measured within 1% of an all-local-memory baseline on Meta's fleet. The trade-off is migration traffic: if the hot set is larger than local DRAM, pages bounce between tiers, so size local DRAM for the hot working set and use CXL for capacity.

---

## 13. Best Practices

**Monitor RSS and swap usage, not just virtual size**: Use `free -h` (system-wide), `vmstat 1` (swap in/out rates), and `/proc/<pid>/status` (per-process). Alert on RSS > 80% of container memory limit and on any swap I/O (si/so > 0).

**Disable THP for latency-sensitive databases that ask for it**: Redis and MySQL deployments use `echo never > /sys/kernel/mm/transparent_hugepage/enabled`; MongoDB 8.0+ on Linux (except PPC64LE and s390x) needs THP `always` instead, so check the database version before copying the setting. THP compaction stalls cause multi-millisecond latency spikes at unpredictable intervals.

**Enable huge pages for predictable high-throughput workloads**: PostgreSQL with `huge_pages=on`, Java with `-XX:+UseLargePages` (HotSpot's flag; `-XX:+UseHugePages` does not exist), and Oracle DB with hugepage configurations consistently show 5–20% performance improvements for memory-intensive workloads.

**Set container memory limits equal to memory requests**: A pod that uses more than its request can be killed when the node runs out of memory. For services with SLAs, measure the peak RSS, add 20% headroom, and use that value for both the request and the limit.

**Pre-fault large allocations for latency-critical paths**: If a service must respond within 1 ms, pre-fault its data structures at startup (touch every page) rather than paying for page faults on the first request. Use `mlock()` to prevent swap eviction of critical pages.

---

## 14. Case Study

### Scenario: JVM Memory Tuning for a High-Throughput API

A Java service running in a container with 8 GB memory limit is experiencing intermittent latency spikes >100 ms every few minutes, and OOM kills under peak load.

**Diagnosis**:

```bash
# Check if swap is active (bad for latency)
vmstat 1 10 | awk '{print $7, $8}'   # si (swap in), so (swap out)
# si > 0 or so > 0 -> pages being swapped -> latency spikes

# Check RSS vs container limit (cgroup v2 — the unified default on all current distros)
cat /sys/fs/cgroup/memory.current   # current usage
cat /sys/fs/cgroup/memory.max       # limit
cat /sys/fs/cgroup/memory.pressure  # PSI: how long tasks stalled on memory
# On a legacy cgroup v1 host the equivalents are
#   /sys/fs/cgroup/memory/memory.usage_in_bytes and memory.limit_in_bytes

# Check GC and page fault events
# Java: add -Xlog:gc* to JVM flags
# Also: perf stat -e page-faults java ...
```

**BROKEN JVM configuration (causing OOM and latency)**:

```bash
# BROKEN: no heap limits set; JVM uses default (25% of physical RAM)
# In 8GB container: default heap ~2GB, too small for this load -> GC runs all the time
# On top: up to 2GB of direct buffers (the default cap is the max heap size), metaspace
# with no cap, and a stack for each thread. Nothing keeps the sum below 8GB at peak load.

java -jar service.jar
# Result: container OOM kill at peak load; no heap tuning; random GC pauses
```

```bash
# FIX: size heap explicitly; cap off-heap; enable G1GC; use huge pages
#   -Xms4g -Xmx4g               fixed heap (avoids resize pauses)
#   -XX:MaxMetaspaceSize        cap metaspace
#   -XX:MaxDirectMemorySize     cap direct buffers
#   -XX:+UseG1GC                G1: predictable pause targets
#   -XX:MaxGCPauseMillis=50     target max GC pause < 50ms
#   -XX:+UseLargePages          2MB pages -> fewer TLB misses
#                               (-XX:+UseTransparentHugePages if no hugetlbfs pool)
#   -XX:+AlwaysPreTouch         pre-fault all heap pages at startup
java \
  -Xms4g -Xmx4g \
  -XX:MaxMetaspaceSize=512m \
  -XX:MaxDirectMemorySize=512m \
  -XX:+UseG1GC \
  -XX:MaxGCPauseMillis=50 \
  -XX:+UseLargePages \
  -XX:+AlwaysPreTouch \
  -jar service.jar
# Total memory: 4GB heap + 512MB metaspace + 512MB direct buffers + ~0.5GB stacks and
# JVM internals = ~5.5GB RSS
# Container limit 8GB: sufficient headroom
```

**Latency improvement**:

| Metric | Before | After |
|--------|--------|-------|
| p50 latency | 2 ms | 1.5 ms |
| p99 latency | 150 ms (GC pause) | 55 ms (G1 bounded) |
| p999 latency | 500 ms (OOM + restart) | 90 ms |
| OOM kills / day | 2–3 | 0 |
| TLB miss rate | High (4KB pages) | Reduced (2MB huge pages) |

**Discussion questions**:
1. Why does `-XX:+AlwaysPreTouch` improve p99 latency for the first few minutes of service life?
2. What is the risk of setting `-Xms = -Xmx` (equal initial and max heap)?
3. How does G1GC's region-based heap relate to the OS's page-level memory management?

---

## See Also

- [`java/jvm_internals`](../../java/jvm_internals/jvm_internals.md) — JVM heap regions, G1/ZGC garbage collectors, TLAB, JVM memory flags
- [`python/cpython_memory_model`](../../python/cpython_memory_model/cpython_memory_model.md) — CPython refcounting, cyclic GC, pymalloc arenas
- [processes_threads_and_context_switching](../processes_threads_and_context_switching/processes_threads_and_context_switching.md) — virtual address space per process, fork + COW
- [computer_architecture_and_memory_hierarchy](../computer_architecture_and_memory_hierarchy/computer_architecture_and_memory_hierarchy.md) — cache hierarchy, cache lines, NUMA
- [`devops/linux_and_os_fundamentals`](../../devops/linux_and_os_fundamentals/linux_and_os_fundamentals.md) — OOM killer, cgroups memory limits, vmstat, /proc/meminfo
- [`rust/ownership_borrowing_and_raii`](../../rust/ownership_borrowing_and_raii/ownership_borrowing_and_raii.md): ownership instead of a collector
- [file_systems_and_persistent_storage](../file_systems_and_persistent_storage/file_systems_and_persistent_storage.md) — the page cache, mmap-backed files, dirty-page writeback and fsync
- [virtualization_and_containers_from_first_principles](../virtualization_and_containers_from_first_principles/virtualization_and_containers_from_first_principles.md) — nested paging (EPT/NPT) doubles the page walk; cgroup memory limits
