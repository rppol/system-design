# CuTe Layout Algebra

> **Version anchor (section pins of 2026-11-25, CUTLASS docs read 2026-12-06):** CuTe arrived as
> the core library of CUTLASS 3.0. CuTe DSL, the Python front end, first shipped in CUTLASS 4.0 and
> supports every architecture from Ampere on. CUTLASS 4.8.1 (2026-10-21) is the stable release.
> The 4.8.0 notes label CuTe DSL a public beta. The pip package is `nvidia-cutlass-dsl`.

## 1. Concept Overview

CuTe is the layout and tensor library at the center of CUTLASS 3.x and 4.x. Every Hopper and
Blackwell GEMM, attention, and convolution kernel that CUTLASS ships is written with it. Its core
idea fits in one sentence: **a layout is a function from a coordinate to an integer offset**, and
that function is defined by two integer tuples of the same shape, a *shape* and a *stride*.

```
Layout (4,8):(1,4)        shape (4,8), stride (1,4)
offset(i, j) = i*1 + j*4  a 4x8 column-major matrix
```

That definition sounds like the `row * ld + col` arithmetic every CUDA programmer already writes.
The difference is what CuTe does with it. Shapes and strides can nest (`(4,(2,4)):(2,(1,8))`), so
one layout can describe a tiled, interleaved, or blocked arrangement that plain row-major indexing
cannot. And because layouts are functions, CuTe defines an **algebra** on them:

| Operation | What it answers |
|-----------|-----------------|
| Composition `A o B` | "Read layout A through the coordinate pattern of B." The one primitive the others are built on |
| Complement | "Which offsets does A miss, laid out so that A plus the complement covers a range exactly once?" |
| Logical divide | "Split A into tiles of shape B, and give me (inside-tile, which-tile) coordinates" |
| Logical product | "Repeat A in the pattern of B" |
| Swizzle | "Permute address bits so a warp's shared-memory accesses hit 32 different banks" |

The same algebra describes data *and* threads. A thread-block of 128 threads is a layout from
thread index to a coordinate. A Tensor Core instruction is a layout from (thread, value) to a
coordinate in its M x N x K tile. Partitioning a 128 x 128 tile across 128 threads is a composition
of one layout with another. CuTe's two kernel-level building blocks, **TiledCopy** and
**TiledMMA**, are nothing more than an instruction atom plus layouts that tile it across threads
and data.

This module teaches the algebra from the kernel author's side: what each operation computes, how to
evaluate it by hand, and how it turns into partitions, swizzles, and Tensor Core calls. It assumes
the async data movement module,
[Async Data Movement & Warp Specialization](../async_data_movement_and_warp_specialization/async_data_movement_and_warp_specialization.md),
for TMA, `mbarrier` pipelines, and warp roles. CuTe is the language those mechanisms are written in.
The instruction lineage (`mma.sync` to `wgmma` to `tcgen05`) lives in
[Tensor Cores & Mixed Precision](../tensor_cores_and_mixed_precision/tensor_cores_and_mixed_precision.md),
and the full Blackwell kernel built from these pieces is the case study
[Write a Blackwell GEMM with CuTe DSL](../case_studies/write_a_blackwell_gemm_with_cute_dsl.md).

---

## 2. Intuition

> **One-line analogy**: A CuTe layout is a seating chart. The shape says how many rows and seats
> there are, the stride says how far apart the seats are in the hall, and the algebra is a set of
> rules for regrouping the audience (into tiles, into warps, into threads) without anybody moving.

**Mental model**: Stop thinking of a tensor as "a pointer plus row-major indexing." Think of it as
a pointer plus a function. All of the hard work in a fast kernel (tiling, thread partitioning,
vectorization, bank-conflict avoidance, matching a Tensor Core's register fragment) is a change to
that function, never a change to the data. CuTe gives you operations that compute the new function
for you, and checks at compile time that the result is legal.

**Why it matters**: A Hopper or Blackwell kernel juggles at least five coordinate systems at once:
the global matrix, the CTA tile, the shared-memory buffer (swizzled, staged), the per-thread or
per-warpgroup fragment, and the instruction's own operand layout. Hand-written index arithmetic
across five systems is where off-by-a-stride bugs live. CuTe makes each system a named layout and
each conversion an algebra call, so a bug becomes a compile error or a wrong printed shape instead
of a silent wrong answer.

**Key insight**: Composition is the only operation you need to understand deeply. Logical divide is
composition with a layout and its complement. Partitioning across threads is composition with a
thread layout. Retiling a fragment for `ldmatrix` is composition with the copy atom's layout. If you
can evaluate `A o B` by hand on a small example, every other operation in CuTe reduces to that.

---

## 3. Core Principles

**1. A layout is a pair (Shape, Stride) of congruent integer tuples.** Congruent means the same
nesting profile: `(4,(2,4))` pairs with `(2,(1,8))`, never with `(2,1,8)`. The offset of a
coordinate is the inner product of the coordinate with the stride, mode by mode, recursively.

**2. Coordinates are colexicographic.** A layout of shape `(4,8)` accepts a 1-D index `i` in
`[0, 32)` and splits it with the **leftmost mode fastest**: `i -> (i % 4, i / 4)`. This is why every
layout is also a 1-D function, and why `make_layout((4,8))` defaults to the column-major stride
`(1,4)`, called `LayoutLeft` in CuTe C++. A PyTorch tensor is row-major. Forgetting this is the most
common first bug.

**3. Size and cosize differ.** `size(L)` is the number of coordinates (the product of the shape).
`cosize(L)` is one past the largest offset, the amount of memory the layout touches. For
`(4,8):(1,4)` both are 32. For `(4,8):(1,8)` size is 32 and cosize is 60, because the layout leaves
gaps. For `(4,8):(0,1)` cosize is 8, because stride 0 broadcasts.

**4. Static and dynamic values mix freely.** A shape or stride entry can be a compile-time constant
(`Int<4>{}` or `_4` in C++, a plain Python `int` in CuTe DSL) or a runtime value (`int`, or
`cutlass.Int32` in the DSL). Static values let the compiler fold index math to constants and check
divisibility at compile time. Tile shapes should be static. Problem sizes are dynamic.

**5. A Tensor is an engine plus a layout.** The engine is an iterator: a global pointer, a shared
pointer, a register array, a Tensor Memory address, or a counting iterator that returns coordinates.
Slicing, tiling, and partitioning a tensor change only its layout.

**6. Threads are data.** A thread layout maps thread index to a coordinate in a tile. A TV layout
maps `(thread, value)` to a coordinate. CuTe treats these exactly like data layouts, so partitioning
a tile across threads is the same algebra as tiling a matrix.

**7. Composition is the primitive, and it has preconditions.** `A o B` is defined when B's
strides and shape divide cleanly into A's modes (the stride and shape divisibility conditions). When
they do not, CuTe C++ fails a `static_assert` and the DSL raises a compile error. That error is a
real bug report about your tiling, not an obstacle.

**8. Every instruction is an atom with its own layout.** An MMA atom says which thread holds which
element of A, B, and C for one Tensor Core instruction. A copy atom says which thread moves which
bytes for one `cp.async`, `ldmatrix`, TMA, or `tcgen05.ld`. The kernel author never hard-codes those
maps. CuTe tiles the atom and partitions tensors to match it.

---

## 4. Types / Architectures / Strategies

### 4.1 The core layout operations

| Operation | C++ / DSL name | Result | Typical use |
|-----------|----------------|--------|-------------|
| Coalesce | `coalesce` | The same function with the fewest modes | Simplify a layout before comparing or vectorizing |
| Composition | `composition(A, B)` | `R(c) = A(B(c))`, shape compatible with B | Reshape, reindex, apply a tiler, apply a swizzle |
| Complement | `complement(A, M)` | Layout of the offsets A misses inside `[0, M)` | Building block of divide and product |
| Logical divide | `logical_divide(A, B)` | `A o (B, complement(B, size(A)))` | Tiling: split a mode into (tile, rest) |
| Logical product | `logical_product(A, B)` | `(A, complement(A, size(A)*cosize(B)) o B)` | Replicating a tile pattern |
| Right inverse | `right_inverse(A)` | `R` with `A(R(i)) = i` | Find the contiguous direction for vector copies |

### 4.2 The divide family

All four compute the same function as `logical_divide`. They only regroup the result modes. For
a layout of shape `(M, N, L)` and a tiler `<TileM, TileN>`:

| Variant | Result shape | Pick it when |
|---------|--------------|--------------|
| `logical_divide` | `((TileM,RestM), (TileN,RestN), L)` | You want each original mode split in place |
| `zipped_divide` | `((TileM,TileN), (RestM,RestN,L))` | You index "which tile" with one coordinate, as in `gA[(None,None), bidx]` |
| `tiled_divide` | `((TileM,TileN), RestM, RestN, L)` | You index the tile grid with separate M and N coordinates |
| `flat_divide` | `(TileM, TileN, RestM, RestN, L)` | You want every mode at the top level |

### 4.3 The product family

| Variant | Result shape (input `(M,N)`, tiler `(TileM,TileN)`) | Effect |
|---------|------------------------------------------------------|--------|
| `logical_product` | `((M,TileM), (N,TileN))` | Pairs each input mode with a tile mode |
| `blocked_product` | `((M,TileM), (N,TileN))`, input inner | Copies of the input sit in contiguous blocks |
| `raked_product` | `((TileM,M), (TileN,N))`, tile inner | Copies interleave cyclically, one element of each copy in turn |
| `zipped_product`, `tiled_product`, `flat_product` | Regrouped as in the divide family | Indexing convenience |

`blocked_product` versus `raked_product` is the classic choice for a thread layout: blocked gives
each thread a contiguous chunk, raked gives each thread every k-th element.

### 4.4 Partitioning strategies

| Function | Also called | What one caller gets | Typical use |
|----------|-------------|----------------------|-------------|
| `local_tile(T, tiler, coord, proj)` | inner partition | One whole tile, picked by `coord` | A CTA takes its `(BM, BK)` slice of A |
| `local_partition(T, thr_layout, idx)` | outer partition | Every element at this thread's position in each repeat of the thread layout | Thread `t` of 256 takes its strided elements of a tile |
| `ThrCopy.partition_S / partition_D` | TiledCopy slice | This thread's source and destination elements for one copy atom, repeated | `cp.async`, `ldmatrix`, TMA, `tcgen05.ld` |
| `ThrMMA.partition_A / B / C` | TiledMMA slice | This thread's operand and accumulator elements for one MMA atom, repeated | `mma.sync`, `wgmma`, `tcgen05.mma` |

### 4.5 Swizzle families

A `Swizzle<B, M, S>` XORs a `B`-bit field into the bits starting at position `M`, taken from `S`
positions higher. On byte addresses, the shared-memory swizzles that TMA and the Tensor Core
descriptors understand are:

| Mode | Contiguous span | Swizzle on byte offsets | Rows before the pattern repeats |
|------|-----------------|-------------------------|---------------------------------|
| Interleave (none) | 16 B | identity | 1 |
| SW32 | 32 B | `Swizzle<1,4,3>` | 2 |
| SW64 | 64 B | `Swizzle<2,4,3>` | 4 |
| SW128 | 128 B | `Swizzle<3,4,3>` | 8 |

The `M = 4` keeps each 16-byte chunk intact (16 B is one `ldmatrix` row and one `cp.async` vector).
The `S = 3` with `M + S = 7` takes the XOR source from bit 7, the 128-byte row index. CUTLASS's
Blackwell helper picks the widest mode whose span divides the tile's contiguous dimension.

### 4.6 Atoms by architecture

| Generation | MMA atom (C++) | Threads per atom | Operand source | Copy atoms that feed it |
|------------|----------------|------------------|----------------|-------------------------|
| Ampere sm_80 | `SM80_16x8x16_F32F16F16F32_TN` (`mma.sync`) | 32 (a warp) | Registers | `SM80_CP_ASYNC_CACHEALWAYS<uint128_t>` to shared, `SM75_U32x4_LDSM_N` (`ldmatrix`) to registers |
| Hopper sm_90 | `SM90_64xNx16_F32F16F16_SS` family (`wgmma`) | 128 (a warpgroup) | Shared memory through a descriptor (A may come from registers) | `SM90_TMA_LOAD`, shared layouts from `GMMA::Layout_K_SW128_Atom<T>` and siblings |
| Blackwell sm_100 | `tcgen05.mma` atoms (DSL: `tcgen05.MmaF16BF16Op`) | Issued by one thread for the CTA or a CTA pair | Shared memory descriptors, accumulator in Tensor Memory | TMA atoms, then `tcgen05.ld` (`tcgen05.Ld32x32bOp` in the DSL) from Tensor Memory to registers |

The algebra does not change across these rows. What changes is the atom's layout, the number of
threads it spans, and the memory space of its operands. That is why one CuTe vocabulary covers
Ampere through Blackwell.

### 4.7 Two front ends

| | CuTe C++ | CuTe DSL (Python) |
|---|---|---|
| Shipped in | CUTLASS 3.0 and later | CUTLASS 4.0 and later |
| Static values | `Int<N>{}`, `_N` template constants | Python `int` and `cutlass.Constexpr` |
| Dynamic values | `int`, `int64_t` | `cutlass.Int32` and tensor shapes from `from_dlpack` |
| Compile cost | Template instantiation, minutes for a large kernel | JIT through MLIR, seconds |
| Kernel entry | `__global__` function | `@cute.kernel`, launched from a `@cute.jit` host function |
| Debug print | `print(layout)` (host or device) | `print()` at trace time, `cute.printf()` at run time |

CUTLASS's own FAQ calls CuTe DSL "fully isomorphic in its programming model and performance with
CuTe C++ for Blackwell." The layouts print identically in both, so a layout worked out in one front
end carries over to the other unchanged.

---

## 5. Architecture Diagrams

### 5.1 The CuTe stack

```mermaid
flowchart LR
    L(["Layout<br/>shape : stride"]):::base --> T(["Tensor<br/>engine + layout"]):::io
    A(["Atom<br/>one instruction"]):::mathOp --> TC(["TiledCopy /<br/>TiledMMA"]):::train
    L --> TC
    TC --> S(["ThrCopy / ThrMMA<br/>get_slice(tid)"]):::req
    T --> P(["partition_S/D<br/>partition_A/B/C"]):::frozen
    S --> P
    P --> K(["cute.copy<br/>cute.gemm"]):::mathOp

    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
```

Layouts feed both tensors and tiled atoms. A thread takes its slice of the tiled atom, the slice
partitions a tensor, and `cute.copy` or `cute.gemm` runs the instruction on the partition.

### 5.2 Three layouts of the same 4 x 8 shape

```
(4,8):(1,4)  column-major         (4,8):(8,1)  row-major
     j=0  1  2  3  4  5  6  7          j=0  1  2  3  4  5  6  7
i=0:   0  4  8 12 16 20 24 28     i=0:   0  1  2  3  4  5  6  7
i=1:   1  5  9 13 17 21 25 29     i=1:   8  9 10 11 12 13 14 15
i=2:   2  6 10 14 18 22 26 30     i=2:  16 17 18 19 20 21 22 23
i=3:   3  7 11 15 19 23 27 31     i=3:  24 25 26 27 28 29 30 31

(4,(2,4)):(2,(1,8))  4x2 row-major blocks, blocks placed left to right
     j=0  1 |  2  3 |  4  5 |  6  7
i=0:   0  1 |  8  9 | 16 17 | 24 25
i=1:   2  3 | 10 11 | 18 19 | 26 27
i=2:   4  5 | 12 13 | 20 21 | 28 29
i=3:   6  7 | 14 15 | 22 23 | 30 31
```

Each cell is the offset of logical coordinate `(i, j)`. In the third layout, column `j` splits into
`(j % 2, j / 2)` because coordinates are colexicographic. That gives stride 1 inside a block and
stride 8 between blocks. All three have size 32 and cosize 32. Only the function differs.

### 5.3 Logical divide as (inside tile, which tile)

```
A = 16:1   (offsets 0..15)       B = 4:1  (tile of 4)
logical_divide(A, B) = (4,4):(1,4)
                       ^     ^
                       |     +-- mode 1: which tile (stride 4 between tiles)
                       +-------- mode 0: inside tile (stride 1)

        tile 0     tile 1      tile 2       tile 3
       [0 1 2 3] [4 5 6 7] [8 9 10 11] [12 13 14 15]

B = 4:4  (every 4th element)
logical_divide(A, B) = (4,4):(4,1)
       "tile" 0      "tile" 1     "tile" 2      "tile" 3
       [0 4 8 12]   [1 5 9 13]   [2 6 10 14]   [3 7 11 15]
```

The tiler does not have to be contiguous. A strided tiler gathers a strided "tile", and the
complement supplies the rest mode automatically. The same rule tiles threads cyclically.

### 5.4 SW128 swizzle on an 8-row by 128-byte shared tile

```
Physical 16-byte chunk slot that holds logical chunk c of row r  (slot = c XOR r)

         logical chunk c:  0  1  2  3  4  5  6  7
row 0 (bytes    0..127):   0  1  2  3  4  5  6  7
row 1 (bytes  128..255):   1  0  3  2  5  4  7  6
row 2 (bytes  256..383):   2  3  0  1  6  7  4  5
row 3 (bytes  384..511):   3  2  1  0  7  6  5  4
row 4 (bytes  512..639):   4  5  6  7  0  1  2  3
row 5 (bytes  640..767):   5  4  7  6  1  0  3  2
row 6 (bytes  768..895):   6  7  4  5  2  3  0  1
row 7 (bytes  896..1023):  7  6  5  4  3  2  1  0

Read logical chunk 0 of rows 0..7 (one ldmatrix 8x8 matrix):
  unswizzled: slots 0,0,0,0,0,0,0,0 -> banks 0-3 eight times -> 8-way conflict
  SW128     : slots 0,1,2,3,4,5,6,7 -> banks 0-31 once each  -> conflict-free
```

Each row is 128 bytes, exactly the 32 banks x 4 bytes, so an unswizzled column of chunks stacks on
the same four banks. `Swizzle<3,4,3>` XORs the row index (byte-address bits 7-9) into the chunk
index (bits 4-6). Every column then hits every bank once, and no byte of memory is wasted.

### 5.5 A TV layout for a 128-bit copy

```
thr_layout (4,32) row-major, val_layout (4,8) row-major, FP16, 16 B per thread per row
Tile = (4*4, 32*8) = (16, 256)

               cols 0-7   cols 8-15   cols 16-23  ...  cols 248-255
rows  0-3  :   T0         T1          T2          ...  T31
rows  4-7  :   T32        T33         T34         ...  T63
rows  8-11 :   T64        T65         T66         ...  T95
rows 12-15 :   T96        T97         T98         ...  T127

Each Tn owns a 4 x 8 block: 4 rows, 8 contiguous halves (16 B) per row.
Threads 0..31 cover one 512-byte row segment: one coalesced warp access per row.
```

Consecutive threads take consecutive 16-byte chunks along the contiguous dimension. A warp therefore
reads 32 x 16 B = 512 contiguous bytes per row, which is four full 128-byte cache lines.

### 5.6 GEMM data path in CuTe terms

```mermaid
flowchart LR
    G(["mA (M,K)<br/>global"]):::io -->|"local_tile"| GA(["gA (BM,BK,k)"]):::base
    GA -->|"TiledCopy<br/>TMA or cp.async"| SA(["sA (BM,BK,PIPE)<br/>swizzled smem"]):::req
    SA -->|"partition_A<br/>or ldmatrix retile"| RA(["tCrA fragment"]):::train
    RA -->|"cute.gemm"| ACC(["tCrC accumulator<br/>regs or TMEM"]):::mathOp
    ACC -->|"partition_C<br/>epilogue copy"| GC(["gC (BM,BN)"]):::mathOp

    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
```

Every arrow is a layout operation or an atom. On Hopper and Blackwell the fragment step disappears
for B (and often A): `wgmma` and `tcgen05.mma` read shared memory directly through a descriptor, so
the swizzled shared layout must match the Tensor Core's expected atom exactly.

---

## 6. How It Works - Detailed Mechanics

### 6.1 Evaluating a layout by hand, and a checker you can run

To evaluate `L = (4,(2,4)):(2,(1,8))` at 1-D index 13:

1. Split 13 colexicographically by the top-level shape `(4, 8)`: `13 % 4 = 1`, `13 / 4 = 3`. The
   coordinate is `(1, 3)`.
2. Split the second mode by its own shape `(2,4)`: `3 % 2 = 1`, `3 / 2 = 1`. The coordinate is
   `(1, (1, 1))`.
3. Take the inner product with the stride `(2, (1, 8))`: `1*2 + 1*1 + 1*8 = 11`.

So `L(13) = 11`, which matches row 1, column 3 of the third grid in §5.2. The script below
implements exactly these rules in plain Python, with no GPU and no CUTLASS install. Every worked
example in this section is asserted in it.

```python
from math import prod

def flat(t):
    return [x for e in t for x in flat(e)] if isinstance(t, tuple) else [t]

def size(shape):
    return prod(flat(shape))

def idx2crd(i, shape):                      # colexicographic: leftmost mode fastest
    if isinstance(shape, tuple):
        out = []
        for s in shape:
            out.append(idx2crd(i % size(s), s))
            i //= size(s)
        return tuple(out)
    return i

def crd2off(c, shape, stride):              # inner product, recursively
    if isinstance(shape, tuple):
        return sum(crd2off(ci, s, d) for ci, s, d in zip(c, shape, stride))
    return c * stride

def layout(shape, stride):
    return lambda i: crd2off(idx2crd(i, shape), shape, stride)

def table(shape, stride):
    f = layout(shape, stride)
    return [f(i) for i in range(size(shape))]

def swizzle(b, m, s):                       # Swizzle<B,M,S> on an integer offset
    mask = ((1 << b) - 1) << (m + s)
    return lambda x: x ^ ((x & mask) >> s)

if __name__ == "__main__":
    assert layout((4, (2, 4)), (2, (1, 8)))(13) == 11                     # 6.1
    A, B = layout((6, 2), (8, 2)), layout((4, 3), (3, 1))                  # 6.2
    assert [A(B(i)) for i in range(12)] == table(((2, 2), 3), ((24, 2), 8))
    a, c = set(table((2, 2), (4, 1))), table((2, 3), (2, 8))               # 6.3
    assert sorted(x + y for y in c for x in a) == list(range(24))
    A = layout((4, 2, 3), (2, 1, 8))                                       # 6.4
    BB = layout((4, (2, 3)), (2, (1, 8)))       # (B, complement(B, 24))
    assert [A(BB(i)) for i in range(24)] == table(((2, 2), (2, 3)), ((4, 1), (2, 8)))
    sw = swizzle(3, 4, 3)                                                  # 6.9
    assert len({(sw(r * 128) % 128) // 4 for r in range(8)}) == 8          # 8 distinct banks
    print("all layout checks pass")
```

Run it after you change any example. It fails the moment a hand-computed result is wrong.

### 6.2 Composition

`R = A o B` means `R(c) = A(B(c))` for every coordinate `c` of B. The result has B's coordinate
space and A's codomain. CuTe computes `R` as a closed-form layout, not as a lookup table.

Worked example (from CUTLASS's own layout-algebra notebook):

```
A = (6,2):(8,2)       B = (4,3):(3,1)
R = A o B = ((2,2),3):((24,2),8)
```

<!-- clip composition-walk-splits-at-the-mode-edge -->

Check one value by hand. `B(1,0) = 3`. `A(3)`: split 3 by `(6,2)` to `(3,0)`, offset `3*8 = 24`.
In `R`, B's first mode of size 4 became `(2,2)`, and coordinate 1 maps to `(1,0)`, which has offset
24. The split happened because B's stride 3 walks A's first mode (size 6) in steps of 3: two steps
fit inside the mode, then the walk crosses into A's second mode. CuTe expresses that crossing as a
new sub-mode. This is the general mechanism: composition splits B's modes wherever they cross A's
mode boundaries.

In CuTe DSL the same call is:

```python
import cutlass
import cutlass.cute as cute

@cute.jit
def composition_example():
    A = cute.make_layout((6, 2), stride=(cutlass.Int32(8), 2))   # dynamic stride
    B = cute.make_layout((4, 3), stride=(3, 1))
    R = cute.composition(A, B)
    print("trace time:", R)        # ((2,2),3):((?{div=3},2),?)
    cute.printf("run time: {}", R) # ((2,2),3):((24,2),8)

composition_example()
```

The trace-time `print` shows `?` for every value that depends on the dynamic stride 8. It still
records what it knows, here that the first stride is divisible by 3. `cute.printf` runs on the
device and prints the resolved values. Mixing up the two is a common source of "my layout is
wrong" reports that are not bugs.

### 6.3 Complement

`complement(A, M)` returns the layout `A*` that walks the offsets A skips, so that `(A, A*)` covers
`[0, M)` exactly once.

```
A = (2,2):(4,1)    covers {0, 1, 4, 5}
complement(A, 24) = (2,3):(2,8)    covers {0, 2, 8, 10, 16, 18}

{0,1,4,5} + {0,2,8,10,16,18} = {0..23}, each exactly once
```

Read it as "A fills a 2 x 2 patch with gaps. Step by 2 to fill the gap inside an 8-wide row
segment, then step by 8 to fill the rest of 24." Two smaller results from the CUTLASS dialect docs
build the habit: `complement(3:2, 6) = 2:1` and `complement(3:1, 3) = 1:3` (nothing is missing, so
the complement has size 1).

### 6.4 Logical divide

```
logical_divide(A, B) = composition(A, make_layout(B, complement(B, size(A))))
```

Mode 0 of the result is B pushed through A: the elements of one tile. Mode 1 is the complement
pushed through A: where each tile starts. Worked example:

```
A = (4,2,3):(2,1,8)      size 24
B = 4:2                  "every second element, four of them"

complement(4:2, 24) = (2,3):(1,8)
logical_divide(A, B) = A o (4:2, (2,3):(1,8)) = ((2,2),(2,3)):((4,1),(2,8))
```

Mode 0, `(2,2):(4,1)`, gives offsets `{0, 4, 1, 5}`: the first tile. Mode 1, `(2,3):(2,8)`, gives
tile origins `{0, 2, 8, 10, 16, 18}`. The 2-D form applies a tuple of tilers, one per mode:

```python
@cute.jit
def logical_divide_2d():
    layout = cute.make_layout((9, (4, 8)), stride=(59, (13, 1)))
    tiler = (cute.make_layout(3, stride=3),                    # tile mode 0 with 3:3
             cute.make_layout((2, 4), stride=(1, 8)))          # tile mode 1 with (2,4):(1,8)
    print(cute.logical_divide(layout, tiler=tiler))
    # ((3,3),((2,4),(2,2))):((177,59),((13,2),(26,1)))
    print(cute.zipped_divide(layout, tiler=tiler))
    # ((3,(2,4)),(3,(2,2))):((177,(13,2)),(59,(26,1)))
    print(cute.tiled_divide(layout, tiler=tiler))
    # ((3,(2,4)),3,(2,2)):((177,(13,2)),59,(26,1))
```

The three results hold the same function with different grouping (§4.2). In real kernels the
tiler is almost always a plain shape such as `(128, 64)`. CuTe treats a shape as the tuple of
contiguous tilers `(128:1, 64:1)`.

### 6.5 Logical product, blocked and raked

```
logical_product(A, B) = make_layout(A, composition(complement(A, size(A)*cosize(B)), B))

A = (2,2):(4,1)    B = 6:1
logical_product(A, B) = ((2,2),(2,3)):((4,1),(2,8))
```

The product keeps A as mode 0 and lays out six copies of it where the complement says there is
room. `blocked_product` and `raked_product` regroup that for 2-D tiles. From CUTLASS's notebook:

```
layout = (2,5):(5,1)       tiler = (3,4):(1,3)
blocked_product = ((2,3),(5,4)):((5,10),(1,30))    each copy is a contiguous 2x5 block
raked_product   = ((3,2),(4,5)):((10,5),(30,1))    copies interleave one element at a time
```

Raked products build thread-value layouts where neighboring threads must touch neighboring
addresses. Blocked products build per-thread register tiles.

### 6.6 Tensors and CTA tiling

A CuTe tensor pairs an engine with a layout. The GEMM tiling of the CuTe tutorial is three lines of
C++:

```cpp
using namespace cute;
// mA: (M,K) global tensor, mB: (N,K), mC: (M,N); dynamic sizes, static tile
auto cta_tiler = make_shape(Int<128>{}, Int<128>{}, Int<64>{});     // (BM, BN, BK)
auto cta_coord = make_coord(blockIdx.x, blockIdx.y, _);             // _ keeps every k-tile
Tensor gA = local_tile(mA, cta_tiler, cta_coord, Step<_1,  X, _1>{}); // (BM,BK,k)
Tensor gB = local_tile(mB, cta_tiler, cta_coord, Step< X, _1, _1>{}); // (BN,BK,k)
Tensor gC = local_tile(mC, cta_tiler, cta_coord, Step<_1, _1,  X>{}); // (BM,BN)
```

`Step<_1, X, _1>` projects the 3-D tiler onto A's `(M, K)` modes and drops N. The trailing `k` mode
is the K-loop: `gA(_, _, k)` is k-tile number `k`. The DSL spells the projection `proj=(1, None, 1)`:

```python
gA = cute.local_tile(mA, cta_tiler, (bidx, bidy, None), proj=(1, None, 1))  # (BM,BK,k)
gB = cute.local_tile(mB, cta_tiler, (bidx, bidy, None), proj=(None, 1, 1))  # (BN,BK,k)
gC = cute.local_tile(mC, cta_tiler, (bidx, bidy, None), proj=(1, 1, None))  # (BM,BN)
```

The shape comments are not decoration. CUTLASS code annotates every tensor with its mode list, and
reading them is how you follow a CuTe kernel. A mismatch between the comment and `print(t.layout)`
is the first thing to check when a kernel produces garbage.

### 6.7 TV layouts and TiledCopy

A TiledCopy is a copy atom plus a TV layout, a map from `(thread, value)` to a coordinate in the
tile it covers. The DSL builds one from a thread layout and a value layout:

```python
import torch
import cutlass
import cutlass.cute as cute
from cutlass.cute.runtime import from_dlpack

@cute.kernel
def add_kernel(gA: cute.Tensor, gB: cute.Tensor, gC: cute.Tensor, cC: cute.Tensor,
               shape: cute.Shape, thr_layout: cute.Layout, val_layout: cute.Layout):
    tidx, _, _ = cute.arch.thread_idx()
    bidx, _, _ = cute.arch.block_idx()
    blk = ((None, None), bidx)                       # this CTA's tile
    atom = cute.make_copy_atom(cute.nvgpu.CopyUniversalOp(), gA.element_type)
    tiled = cute.make_tiled_copy_tv(atom, thr_layout, val_layout)
    thr = tiled.get_slice(tidx)

    tA, tB, tC = thr.partition_S(gA[blk]), thr.partition_S(gB[blk]), thr.partition_S(gC[blk])
    fA, fB, fC = cute.make_fragment_like(tA), cute.make_fragment_like(tB), cute.make_fragment_like(tC)

    crd = thr.partition_S(cC[blk])                   # coordinates, for bounds checks
    pred = cute.make_rmem_tensor(crd.shape, cutlass.Boolean)
    for i in range(cute.size(pred)):
        pred[i] = cute.elem_less(crd[i], shape)

    cute.copy(atom, tA, fA, pred=pred)
    cute.copy(atom, tB, fB, pred=pred)
    fC.store(fA.load() + fB.load())
    cute.copy(atom, fC, tC, pred=pred)

@cute.jit
def add(mA: cute.Tensor, mB: cute.Tensor, mC: cute.Tensor):
    vec = 128 // mA.element_type.width                                # 8 halves = 16 B
    thr_layout = cute.make_ordered_layout((4, 32), order=(1, 0))      # row-major threads
    val_layout = cute.make_ordered_layout((4, vec), order=(1, 0))     # row-major values
    tiler_mn, tv_layout = cute.make_layout_tv(thr_layout, val_layout) # tile (16, 256)

    gA = cute.zipped_divide(mA, tiler_mn)            # ((TileM,TileN),(RestM,RestN))
    gB = cute.zipped_divide(mB, tiler_mn)
    gC = cute.zipped_divide(mC, tiler_mn)
    cC = cute.zipped_divide(cute.make_identity_tensor(mC.shape), tiler=tiler_mn)
    add_kernel(gA, gB, gC, cC, mC.shape, thr_layout, val_layout).launch(
        grid=[cute.size(gC, mode=[1]), 1, 1],
        block=[cute.size(tv_layout, mode=[0]), 1, 1],
    )

M, N = 4001, 4096                                    # M not a multiple of 16: tail tiles
a, b = (torch.randn(M, N, device="cuda", dtype=torch.float16) for _ in range(2))
c = torch.empty_like(a)
args = [from_dlpack(t, assumed_align=16) for t in (a, b, c)]
compiled = cute.compile(add, *args)
compiled(*args)
torch.testing.assert_close(c, a + b)
```

Four ideas carry over to every CuTe kernel:

| Line | Idea |
|------|------|
| `make_ordered_layout((4, 32), order=(1, 0))` | Mode 1 is fastest, so thread 0, 1, 2 walk the contiguous dimension of a row-major tensor. This is the coalescing decision, written as a layout |
| `make_layout_tv` | Combines the two layouts into the tile shape `(16, 256)` and the TV map of §5.5 |
| `zipped_divide` then `[(None, None), bidx]` | Mode 1 is "which tile", so one block index picks a CTA's tile |
| `make_identity_tensor` | A tensor whose "values" are coordinates. Partitioned with the same TiledCopy, it gives each thread the coordinates of its elements, so predication is one comparison |

### 6.8 TiledMMA

A TiledMMA repeats an MMA atom across threads (atom layout) and optionally across values
(permutation). In C++ for Ampere:

```cpp
using namespace cute;
TiledMMA mma = make_tiled_mma(SM80_16x8x16_F32F16F16F32_TN{},
                              Layout<Shape<_2, _2, _1>>{});   // 2x2 warps = 128 threads
// One "MMA step" now covers M = 2*16 = 32, N = 2*8 = 16, K = 16.

ThrMMA thr_mma = mma.get_slice(threadIdx.x);
Tensor tCsA = thr_mma.partition_A(sA);          // (MMA,MMA_M,MMA_K)
Tensor tCsB = thr_mma.partition_B(sB);          // (MMA,MMA_N,MMA_K)
Tensor tCgC = thr_mma.partition_C(gC);          // (MMA,MMA_M,MMA_N)
Tensor tCrA = thr_mma.make_fragment_A(tCsA);    // registers, same shape as tCsA
Tensor tCrB = thr_mma.make_fragment_B(tCsB);
Tensor tCrC = thr_mma.make_fragment_C(tCgC);
clear(tCrC);
// ... copy sA/sB into tCrA/tCrB, then:
gemm(mma, tCrA, tCrB, tCrC);                    // tCrC += tCrA * tCrB over every MMA_M,MMA_N,MMA_K
```

The first mode, `MMA`, is the set of values one thread holds for one instruction. `MMA_M` and
`MMA_N` count how many times the tiled atom repeats to cover a 128 x 128 CTA tile:
`128 / 32 = 4` along M and `128 / 16 = 8` along N. So each thread runs 32 `mma.sync` instructions
per `MMA_K` step. `cute.gemm` unrolls them. The DSL version is the same call graph:

```python
op = cute.nvgpu.warp.MmaF16BF16Op(cutlass.Float16, cutlass.Float32, (16, 8, 16))
tiled_mma = cute.make_tiled_mma(op, cute.make_layout((2, 2, 1)),
                                permutation_mnk=(2 * 16, 2 * 8 * 2, 16))
thr_mma = tiled_mma.get_slice(tidx)
tCsA = thr_mma.partition_A(sA)        # (MMA, MMA_M, MMA_K, PIPE)
```

The `permutation_mnk` doubles the N extent to 32 so each warp runs two N-adjacent atoms per step.
That is a value-level tiling choice, and it is the CUTLASS DSL guide's own setting for this atom.

To feed `tCrA` from shared memory with `ldmatrix`, build a copy that matches the MMA's register
layout instead of inventing one:

```cpp
auto s2r_atom_A = Copy_Atom<SM75_U32x4_LDSM_N, half_t>{};
TiledCopy s2r_A = make_tiled_copy_A(s2r_atom_A, mma);   // TV layout derived from the MMA
ThrCopy   s2r_thr_A = s2r_A.get_slice(threadIdx.x);
Tensor    tXsA = s2r_thr_A.partition_S(sA);             // smem view, ldmatrix-shaped
Tensor    tXrA = s2r_thr_A.retile_D(tCrA);              // same registers, copy-shaped view
copy(s2r_A, tXsA(_, _, k_block), tXrA(_, _, k_block));
```

`retile_D` does not move data. It recomputes the layout of the registers `tCrA` already owns so that
the copy and the MMA agree on which register holds which element. This is composition at work: the
MMA's TV layout composed with the inverse of the copy's TV layout.

### 6.9 Swizzles, bit by bit

`Swizzle<B, M, S>` maps an offset `x` to:

```
mask = ((1 << B) - 1) << (M + S)
x'   = x XOR ((x AND mask) >> S)
```

For `Swizzle<3,4,3>` on byte offsets, the mask covers bits 7-9 (the 128-byte row index modulo 8),
and the shift moves them onto bits 4-6 (the 16-byte chunk index inside the row). Bits 0-3, the
bytes inside one chunk, never change, so a 16-byte vector stays contiguous. §5.4 is this function
drawn as a grid.

Units are the trap. CuTe can apply a swizzle to a layout's **element** offsets
(`composition(Swizzle<...>{}, layout)`) or to the **byte** address of a swizzled shared pointer,
depending on how the tensor is built. The same physical SW128 pattern is `Swizzle<3,4,3>` on bytes
and `Swizzle<3,3,3>` on 2-byte FP16 elements, because a 16-byte chunk is 8 halves (3 bits) and a
128-byte row is 64 halves (6 bits). In C++, an FP16 shared-memory atom for an Ampere `ldmatrix`
path is:

```cpp
// 8 rows x 64 halves (128 B per row), K-major, SW128 in element units
auto sA_atom = composition(Swizzle<3, 3, 3>{},
                           Layout<Shape<_8, _64>, Stride<_64, _1>>{});
auto sA_layout = tile_to_shape(sA_atom, make_shape(Int<128>{}, Int<64>{}, Int<3>{})); // (BM,BK,PIPE)
```

`tile_to_shape` repeats the 8 x 64 atom to fill a 128 x 64 tile with 3 pipeline stages. For Hopper
and Blackwell, do not build the atom by hand. Use the GMMA atoms (`GMMA::Layout_K_SW128_Atom<T>`)
or the DSL helpers (`make_smem_layout_a`) because `wgmma`, `tcgen05.mma`, and TMA each encode the
swizzle mode in a descriptor, and the shared layout must match that mode bit for bit.

### 6.10 CuTe DSL: what runs when

```mermaid
sequenceDiagram
    participant Py as Python
    participant JIT as CuTe compiler
    participant GPU as GPU
    Py->>JIT: call @cute.jit function with from_dlpack tensors
    JIT->>JIT: trace Python,<br/>fold static values,<br/>print() fires
    JIT->>JIT: lower to PTX<br/>and cubin
    JIT-->>Py: compiled callable, cached
    Py->>GPU: launch @cute.kernel with dynamic shapes
    GPU-->>Py: cute.printf output, results in device tensors
```

Python control flow on static values (plain `int`, `cutlass.Constexpr`, `cutlass.const_expr(...)`)
runs once at trace time and leaves no trace in the kernel. Control flow on dynamic values becomes
device code. A `for` loop over `range` on a dynamic bound is a device loop.
`cutlass.range(n, unroll_full=True)` on a static bound is unrolled. The case study's
[§4.1](../case_studies/write_a_blackwell_gemm_with_cute_dsl.md) lists the four rules that decide
most of what you write.

### 6.11 Where the algebra meets async data movement

The async module covers TMA, `mbarrier` transaction counts, and warp-specialized producer and
consumer roles. CuTe contributes three things to that picture:

1. **The TMA descriptor is built from a layout.** `make_tma_copy(SM90_TMA_LOAD{}, gA, sA_layout)` in
   C++, or `make_tiled_tma_atom_A` in the DSL, reads the global tensor's shape and strides and the
   swizzled shared layout, and encodes both into the `CUtensorMap`. The swizzle mode of `sA_layout`
   becomes the descriptor's swizzle mode. A mismatch between the layout and what the MMA expects is
   caught when the atom is built, not at run time.
2. **The transaction byte count comes from the layout.** The `mbarrier` expect-tx value is
   `size` of one stage's shared layout times the element size. Computing it from the layout
   removes a class of hangs where the hard-coded byte count drifts from the tile shape.
3. **Partitions decide which warp issues what.** A TMA copy is issued by one thread for the whole
   tile, so its partition is the whole stage. A `tcgen05.ld` epilogue partition spreads the Tensor
   Memory accumulator over the epilogue warps. Both come from `partition_S` and `partition_D` on the
   same tensors.

See
[Async Data Movement & Warp Specialization](../async_data_movement_and_warp_specialization/async_data_movement_and_warp_specialization.md)
for the pipeline mechanics that consume these partitions.

---

## 7. Real-World Examples

- **CUTLASS 3.x and 4.x kernels.** CUTLASS 3.0 rebuilt the library on CuTe. Its Hopper and
  Blackwell collectives (mainloops and epilogues) describe every tile, swizzle, and fragment as a
  CuTe layout. The `CollectiveBuilder` picks atoms and shared layouts from the element types, the
  tile shape, and the architecture tag, so most users get CuTe kernels without writing CuTe.
- **CuTe DSL examples.** CUTLASS ships Python kernels under `examples/python/CuTeDSL/`, including an
  Ampere `tensorop_gemm.py` built on `ldmatrix` and `mma.sync`, and the persistent Blackwell dense
  GEMM that the
  [Blackwell GEMM case study](../case_studies/write_a_blackwell_gemm_with_cute_dsl.md) follows.
  The `cute/notebooks/` folder holds the layout-algebra notebook that several worked examples in §6
  come from.
- **FlashAttention-4.** Written end to end in CuTe DSL. It uses 2-CTA MMA, Tensor Memory
  accumulators, and warp specialization, all expressed through CuTe layouts and atoms. See
  [Build a FlashAttention Kernel](../case_studies/build_a_flash_attention_kernel.md) for the kernel
  and [Triton & Kernel DSLs](../triton_and_kernel_dsls/triton_and_kernel_dsls.md) for where it sits
  among the DSLs.
- **PyTorch Inductor.** PyTorch 2.13 added a CuTeDSL backend as a second code-generation path beside
  Triton, and PyTorch 2.14 added NVGEMM, which brings CuTeDSL-generated CUTLASS GEMMs into
  Inductor's autotuning. Helion has a beta backend that lowers through CuTe DSL.
- **Triton's own layout system.** Triton solves the same problem (which thread holds which element,
  and how to move between register and shared layouts) with its internal layout encodings. The
  ideas transfer: a Triton `BLOCK_M x BLOCK_K` tile with `num_warps=4` is a TV layout that the
  compiler picks for you, where CuTe makes you write it.

---

## 8. Tradeoffs

### 8.1 Ways to express a tiled kernel

| Approach | Index control | Bug surface | Compile time | Ceiling on Hopper and Blackwell |
|----------|---------------|-------------|--------------|----------------------------------|
| Hand-indexed CUDA C++ | Total | Every stride is hand math, errors are silent | Fast | High, if you also hand-write PTX for `wgmma`, TMA, `tcgen05` |
| CuTe C++ | Total, through layouts | Layout errors fail `static_assert` | Slow, template instantiation | Peak: CUTLASS's own kernels |
| CuTe DSL | Total, through layouts | Same checks, in Python | Seconds | Peak, per CUTLASS's isomorphism claim for Blackwell |
| Triton | Tile-level, compiler picks layouts | Small | Seconds | Good for many fusions. FlashAttention-4 and CUTLASS's Blackwell GEMMs use CuTe instead |

### 8.2 Bank-conflict fixes

| Fix | Memory cost | Works with TMA and `wgmma`/`tcgen05` | Notes |
|-----|-------------|--------------------------------------|-------|
| Padding (`[BM][BK+8]`) | 8 extra halves per row, 12.5% for BK = 64 | No: TMA boxes and MMA descriptors need the canonical dense or swizzled layouts | Fine for a hand-written Ampere kernel. See [Shared Memory & Bank Conflicts](../shared_memory_and_bank_conflicts/shared_memory_and_bank_conflicts.md) |
| Swizzle | None | Yes: the swizzle mode is a descriptor field | Must match the access unit (16 B chunks) and the consumer's expected mode |

### 8.3 Divide variants

| Variant | Pro | Con |
|---------|-----|-----|
| `logical_divide` | Keeps the original mode order, best for reasoning | Tile index is split across modes |
| `zipped_divide` | One coordinate selects a tile | Tile grid is flattened, M and N lose their names |
| `tiled_divide` | Tile grid keeps separate M and N modes | One extra level to remember when slicing |
| `local_tile` | Selects the tile and projects modes in one call | Hides the divide, which makes it harder to debug a wrong shape |

### 8.4 Static versus dynamic values

| | Static | Dynamic |
|---|---|---|
| Index math | Folds to constants | Runtime multiply and add |
| Divisibility checks | Compile time | Runtime, or none |
| Binary count | One kernel per value | One kernel for all values |
| Use for | Tile shapes, atom shapes, swizzles, stage counts | Problem sizes M, N, K, batch, leading dimensions |

---

## 9. When to Use / When NOT to Use

**Use CuTe when:**

- You write a GEMM, attention, or convolution kernel for Hopper or Blackwell that needs TMA,
  `wgmma`, or `tcgen05`. These instructions have fixed operand layouts and descriptor-encoded
  swizzles, and CuTe is how CUTLASS encodes them.
- You need a fused epilogue or prologue on a CUTLASS kernel. The epilogue is a CuTe partition of
  the accumulator, so you edit layouts, not raw indices.
- You debug or extend FlashAttention-3 (CUTLASS C++) or FlashAttention-4 (CuTe DSL).
- You port a kernel between generations. The tile logic stays, and you swap atoms.

**Do not use CuTe when:**

- A library call already does the job. cuBLASLt and cuDNN select CUTLASS-lineage kernels for
  standard shapes. See [CUDA Math & DNN Libraries](../cuda_math_and_dnn_libraries/cuda_math_and_dnn_libraries.md).
- The kernel is elementwise or a simple reduction. Triton, `torch.compile`, or a plain CUDA kernel
  reaches bandwidth roofline with far less code.
- The team cannot read layouts. A CuTe kernel nobody can review is a liability, and the learning
  cost is real (budget days, not hours, to evaluate composition fluently).
- You target AMD or Apple GPUs. CuTe's atoms are NVIDIA instructions. AMD's Composable Kernel and
  rocWMMA, and Apple's MLX and Metal, are the counterparts. See
  [ROCm Libraries & Kernel DSLs](../rocm_libraries_and_kernel_dsls/rocm_libraries_and_kernel_dsls.md).

---

## 10. Common Pitfalls

### 10.1 Default column-major on a row-major tensor

**BROKEN.** A layout built from a shape alone is column-major. Applied to a row-major PyTorch
buffer, every element maps to the wrong address, and nothing fails:

```cpp
// A row-major (M,K) FP16 matrix, leading dimension K
Tensor mA = make_tensor(make_gmem_ptr(ptr_A), make_shape(M, K));   // stride (1, M): WRONG
```

**FIX.** State the stride, or use a layout tag that says it:

```cpp
Tensor mA = make_tensor(make_gmem_ptr(ptr_A), make_shape(M, K), make_stride(K, Int<1>{})); // (K,1)
// or: make_layout(make_shape(M, K), LayoutRight{})
```

In the DSL, prefer `from_dlpack(t)`, which takes the strides from the PyTorch tensor. When you build
a layout by hand, `cute.make_layout((M, K), stride=(K, 1))` is the row-major form. A `_1` (static
one) in the contiguous stride also lets CuTe prove that vector copies are legal.

### 10.2 Swizzle in the wrong unit

**BROKEN.** A team copies `Swizzle<3,4,3>` from a TMA document and composes it with an FP16 layout
counted in elements:

```cpp
auto atom = composition(Swizzle<3, 4, 3>{},                       // byte-unit parameters
                        Layout<Shape<_8, _64>, Stride<_64, _1>>{}); // element-unit layout
```

In element units, `M = 4` keeps 16-half (32-byte) groups intact, and the XOR source is bits 7-9 of
the element offset. Those bits change every two 128-byte rows, not every row. `ldmatrix` loads that read eight
16-byte rows now see a 2-way conflict on every load, and the kernel stays correct. The only
signal is in Nsight Compute: `l1tex__data_bank_conflicts_pipe_lsu_mem_shared_op_ld.sum` is far above
zero.

**FIX.** Express the swizzle in the unit of the layout it composes with:

```cpp
auto atom = composition(Swizzle<3, 3, 3>{},                       // 8 halves = 16 B chunk
                        Layout<Shape<_8, _64>, Stride<_64, _1>>{});
```

Then re-check the conflict counter. For TMA and `wgmma` paths, use the GMMA atoms or the DSL helpers
and never hand-type the parameters.

### 10.3 A copy that cannot vectorize

CuTe checks vector width at compile time. A `Copy_Atom<UniversalCopy<uint128_t>, half_t>` needs 8
contiguous halves per thread. If the thread layout walks the strided dimension, or the tensor's
contiguous stride is dynamic, CuTe cannot prove 16-byte contiguity and fails the build. Teams then
"fix" it by switching to a 32-bit atom, and the copy runs at a quarter of the instruction width. The
right fix is to align the value layout with the stride-1 mode and make that stride static.

### 10.4 Reading `print` output as wrong

The DSL's trace-time `print` shows `?` for dynamic values. Engineers report layouts as broken
because `print` showed `(?,?):(?,1)`. Use `cute.printf` inside the kernel, or make the value static,
when you need the resolved layout.

### 10.5 Tail tiles without predication

`zipped_divide` and `local_tile` round up: a 4000-row matrix with a 16-row tile has 250 tiles, but a
4001-row matrix has 251, and the last tile is 1 row deep. Without predication the last CTA reads and
writes 15 rows past the end. TMA handles out-of-bounds boxes in hardware (loads fill zeros, stores
skip the elements), so a TMA kernel can hide the bug until someone adds a `cp.async` or
register-to-global path. Build an identity tensor, partition it with the same
TiledCopy, and predicate with `elem_less` (§6.7).

### 10.6 A tiled MMA that does not cover the tile

If the CTA tile is not a multiple of the TiledMMA's coverage (for example BN = 120 with a 2 x 8 x 2
= 32-wide N extent), `partition_C` produces a layout with a rest mode that does not divide, and
the build fails on a divisibility assertion deep inside CuTe. The message names a template, not your
tile. Check `tile_size<1>(mma)` against BN before you read the error.

### 10.7 Shape comments that drift

A refactor changes a tile from `(BM,BK,PIPE)` to `(BM,BK,k)` and leaves the comment. The next
reader slices mode 2 as a pipeline stage. Keep every tensor's mode comment true, and print layouts
once when you change a tiler.

---

## 11. Technologies & Tools

| Tool | Role |
|------|------|
| CUTLASS (C++) | CUTLASS 4.8.1 CuTe headers under `include/cute/`: `Layout`, `Tensor`, layout algebra, MMA and copy atoms for sm_80 to sm_100 |
| `nvidia-cutlass-dsl` (pip) | CuTe DSL: `cutlass.cute`, `cutlass.cute.nvgpu` (warp, `cpasync`, `tcgen05`), `cutlass.pipeline`, `cutlass.utils` |
| `cute::print` / `cute::print_layout` / `cute::print_latex` | Print a layout as text, as a 2-D table, or as LaTeX for a TV-layout picture |
| `cute.printf` | Device-side print of resolved DSL values |
| `cute.compile` | Inspect the PTX and SASS a DSL kernel produced |
| Nsight Compute (`ncu`) | Bank-conflict counters, memory throughput, Tensor Core utilization. See [Profiling & Performance Analysis](../profiling_and_performance_analysis/profiling_and_performance_analysis.md) |
| `compute-sanitizer` | Out-of-bounds tail tiles and shared-memory races |
| CUTLASS `examples/cute/tutorial/` and `examples/python/CuTeDSL/cute/notebooks/` | The SGEMM tutorial series and the layout-algebra notebooks |
| Triton / cuTile / ThunderKittens / TileLang | Alternative tile languages. See [Triton & Kernel DSLs](../triton_and_kernel_dsls/triton_and_kernel_dsls.md) |

---

## 12. Interview Questions with Answers

**Q: What is a CuTe layout, and how does it turn a coordinate into an offset?**
**Short:** A layout is a pair of congruent shape and stride tuples. The offset is the inner product of the coordinate with the stride, applied mode by mode and recursively through nested modes.

A: A CuTe layout is a function defined by a shape and a stride with the same nesting, written
`shape:stride`. `(4,8):(8,1)` is a 4 x 8 row-major matrix: offset `(i, j) = 8i + j`. Nesting lets one
layout describe tiled storage: `(4,(2,4)):(2,(1,8))` stores 4 x 2 row-major blocks placed left to
right. A layout also accepts a 1-D index, which it splits colexicographically (leftmost mode
fastest) into a coordinate before the inner product. In practice, every tensor in a CuTe kernel is a
pointer plus one of these functions, and every tiling step is an operation on the function.

**Q: Why does make_layout((4,8)) give stride (1,4), and what bug does that cause?**
**Short:** CuTe defaults to column-major (LayoutLeft) because coordinates are colexicographic, so a shape-only layout on a row-major PyTorch tensor silently addresses the wrong elements.

A: CuTe's default stride is the compact column-major one, `LayoutLeft`, which matches its
colexicographic coordinate order. PyTorch, NumPy, and most C code store row-major. A tensor built
from a row-major pointer and a bare shape therefore reads element `(i, j)` from offset `i + 4j`
instead of `8i + j`. Nothing crashes, the result is just wrong. Pass the stride explicitly
(`make_stride(K, _1{})`, `LayoutRight{}`, or `stride=(K, 1)` in the DSL), or build the DSL tensor
with `from_dlpack`, which carries the real strides.

**Q: What is the difference between size and cosize?**
**Short:** Size counts the coordinates a layout accepts, the product of its shape. Cosize is one past its largest offset, the span of memory it touches, which grows with gaps and shrinks with stride-0 broadcast.

A: `size((4,8):(1,8))` is 32, but its cosize is `3*1 + 7*8 + 1 = 60`, because the layout leaves gaps
between columns. `(4,8):(0,1)` has size 32 and cosize 8, because stride 0 maps every row to the same
memory. Use cosize to size a shared-memory buffer: size under-allocates any layout with gaps. Use
size times the element width for the bytes a copy delivers, such as an `mbarrier` transaction
count, because the gaps carry no data.

**Q: What does composition A o B compute, and why is it the core operation?**
**Short:** Composition gives the layout R with R(c) = A(B(c)), reading A through B's coordinate pattern. Divide, partition, retile, and swizzle are all compositions, so it underlies every CuTe operation.

A: B picks which 1-D indices of A to visit and in what shape, and A turns those indices into
offsets. CuTe computes R in closed form and splits B's modes where they cross A's mode boundaries.
CUTLASS's own example: `(6,2):(8,2) o (4,3):(3,1) = ((2,2),3):((24,2),8)`. B's stride 3 walks A's
first mode, which has size 6, so two steps fit, and the walk then crosses into A's second mode. That
crossing becomes the inner `(2,2)`. A tiler applied to a tensor, a thread layout applied to a tile,
and a swizzle applied to a shared layout are all this one operation.

**Q: How is logical_divide defined, and what do the two result modes mean?**
**Short:** logical_divide(A, B) is A composed with the pair of B and its complement, where mode 0 holds the elements of one tile and mode 1 holds where each tile starts.

A: The definition is `A o (B, complement(B, size(A)))`. B selects one tile's worth of A's
indices. The complement selects the starting index of every tile, so the two together visit all of
A once. For `A = 16:1` and `B = 4:1` the result is `(4,4):(1,4)`: four contiguous elements per tile,
four tiles. With `B = 4:4` the result is `(4,4):(4,1)`: each "tile" gathers every fourth element. A
strided tiler is how CuTe distributes data cyclically across threads with the same call that tiles
a matrix.

**Q: When do you use logical_divide, zipped_divide, and tiled_divide?**
**Short:** All three compute the same function with different mode grouping: logical keeps each mode split in place, zipped groups tile and rest into two modes, and tiled keeps the tile grid's modes separate.

A: For an `(M, N)` tensor and a `(TileM, TileN)` tiler, `logical_divide` gives
`((TileM,RestM),(TileN,RestN))`, `zipped_divide` gives `((TileM,TileN),(RestM,RestN))`, and
`tiled_divide` gives `((TileM,TileN),RestM,RestN)`. Pick by how you index afterwards. A 1-D grid that
picks a tile with one block index wants `zipped_divide` and `gA[(None,None), bidx]`. A 2-D grid
wants `tiled_divide` or `local_tile`. Use `logical_divide` when you are reasoning about a layout and
want each original mode visible.

**Q: What is a TV layout, and why do TiledCopy and TiledMMA use one?**
**Short:** A TV layout maps a (thread, value) pair to a coordinate in a tile, so one object says which thread owns which element, and tiled atoms use it so partitions match each instruction's operand layout.

A: An instruction such as `mma.sync.m16n8k16` fixes which of 32 lanes holds which element of A, B,
and C. CuTe records that as the atom's TV layout. `make_tiled_mma` and `make_tiled_copy_tv` tile it
across more threads and values, giving a TV layout for the whole CTA. `get_slice(tid)` fixes the
thread coordinate, and `partition_*` composes the tensor with the result, leaving that thread's
values. The kernel author never writes "lane 5 holds rows 1 and 9". The atom says it once and the
algebra carries it.

**Q: What is the difference between local_tile and local_partition?**
**Short:** local_tile gives one caller a whole tile chosen by a coordinate (an inner partition), while local_partition gives each thread its strided elements across every repeat of a thread layout.

A: `local_tile(mA, (128,64), (bx, _), proj)` is how a CTA takes its block of a matrix: the result is
one tile, plus a mode for any coordinate left as `_`, such as the K-loop. `local_partition(gA,
make_layout((32,8)), tid)` is how a thread takes its share of that tile: with 256 threads on a
128 x 64 tile, each thread gets a `(4, 8)` set of elements, one per repeat of the thread layout. In
modern kernels, `ThrCopy.partition_S` and `ThrMMA.partition_A` replace bare `local_partition`
because they also respect the instruction's layout.

**Q: How does Swizzle<B,M,S> work, and what does Swizzle<3,4,3> do?**
**Short:** It XORs a B-bit field taken S bits higher into the bits starting at M, so Swizzle<3,4,3> on byte addresses XORs the 128-byte row index into the 16-byte chunk index, the SW128 pattern.

A: The function is `x XOR ((x AND mask) >> S)` with `mask = ((1<<B)-1) << (M+S)`. For `<3,4,3>` the
mask is bits 7-9, and they land on bits 4-6. Bits 0-3 stay fixed, so each 16-byte chunk stays whole
for a vector load. Logical chunk `c` of row `r` lands in slot `c XOR (r mod 8)`. Eight rows that each
read chunk 0 therefore hit eight different 16-byte slots, which cover all 32 banks once, instead of
stacking eight times on banks 0-3. The same pattern is `Swizzle<3,3,3>` when the layout counts FP16
elements instead of bytes.

**Q: Why do Hopper and Blackwell kernels swizzle shared memory instead of padding it?**
**Short:** TMA and the wgmma and tcgen05 descriptors only understand dense or swizzled shared layouts, and padding breaks those encodings and wastes capacity, while a swizzle removes conflicts at zero memory cost.

A: A padded row (`BK + 8`) changes the stride to a value no TMA box or MMA descriptor can express.
The hardware wants one of the canonical layouts (interleaved, SW32, SW64, SW128), and the swizzle
mode is a field in both the `CUtensorMap` and the shared-memory matrix descriptor. A swizzle
also costs no bytes, where padding a 64-half row by 8 halves costs 12.5% of a buffer that is already
the tightest resource on the SM. Padding stays a valid fix for a hand-written Ampere kernel that
loads with plain `ld.shared`.

**Q: Why should tile shapes be static and problem sizes dynamic?**
**Short:** Static tile shapes let CuTe fold index math to constants and prove divisibility and vector width at compile time, while dynamic problem sizes keep one binary for every M, N, and K.

A: With `Int<128>{}` (or a Python `int` in the DSL), `partition_A` resolves at compile time to a
fixed register count and fixed offsets, and CuTe can prove that a 128-bit copy is contiguous. A
dynamic tile would push all of that to run time and lose the checks. A static M, N, K would compile a
new kernel for every input size. CUTLASS kernels follow the split: tile, atom, swizzle, and stage
count are static, and the global tensor shapes are dynamic. The DSL's trace-time `print` shows
dynamic values as `?`, which tells you which side of the line each value is on.

**Q: Why does CuTe fail to compile when a 128-bit copy atom cannot vectorize?**
**Short:** A UniversalCopy of uint128_t requires each thread's values to be 16 contiguous bytes, and CuTe raises a static error when the layouts do not prove that instead of silently emitting narrower loads.

A: The copy atom's value layout must map onto a stride-1 run of 8 FP16 elements, and the address
must be 16-byte aligned. If the thread layout walks the strided mode, or the contiguous stride is a
runtime `int` rather than `_1`, CuTe cannot prove the run and stops the build. Swapping to a 32-bit
atom compiles and quarters the instruction width. The right fix is to order the thread and value
layouts along the contiguous mode, make that stride static, and pass `assumed_align=16` to
`from_dlpack` in the DSL.

**Q: How does a TiledMMA differ across Ampere, Hopper, and Blackwell?**
**Short:** The algebra is identical while the atom changes from a 32-thread register mma.sync, to a 128-thread wgmma reading shared memory by descriptor, to a single-thread-issued tcgen05 with a Tensor Memory accumulator.

A: On Ampere, `SM80_16x8x16_F32F16F16F32_TN` spans one warp and all operands live in registers,
so the kernel needs an `ldmatrix` TiledCopy built with `make_tiled_copy_A`. On Hopper, the
`SM90_64xNx16` atoms span a 128-thread warpgroup and read B (and often A) from shared memory
through a descriptor, so the shared layout must be a GMMA layout atom. On Blackwell, one thread
issues `tcgen05.mma` for the CTA or a CTA pair, and the accumulator lives in Tensor Memory, which
needs a `tcgen05.ld` copy atom in the epilogue. `partition_A/B/C` and `cute.gemm` read the same in
all three. See [Tensor Cores & Mixed Precision](../tensor_cores_and_mixed_precision/tensor_cores_and_mixed_precision.md).

**Q: What does retile_D do in an ldmatrix-to-MMA path?**
**Short:** retile_D moves no data but recomputes the layout of registers the MMA fragment already owns so the ldmatrix copy and the MMA agree on which register holds which element.

A: `make_tiled_copy_A(ldmatrix_atom, mma)` derives a copy whose TV layout produces exactly the
register distribution the MMA consumes. The MMA fragment `tCrA` is shaped for the MMA,
`(MMA, MMA_M, MMA_K)`, and the copy wants a view shaped for the copy. `retile_D(tCrA)` gives that view
of the same registers. Writing through it fills `tCrA` in MMA order. Building the `ldmatrix` copy
independently of the MMA is the usual way to get a correct-looking kernel that multiplies
permuted operands.

**Q: What is CuTe DSL, and how does it relate to CuTe C++?**
**Short:** CuTe DSL is CUTLASS's Python front end for CuTe, shipped since CUTLASS 4.0, that exposes the same layouts, tensors, and atoms, JIT-compiles through MLIR in seconds, and targets Ampere onward.

A: Kernels are Python functions marked `@cute.kernel`, launched from `@cute.jit` host functions and
compiled with `cute.compile`. Layout calls have the same names and print the same strings as in
C++, so a layout worked out in one carries over to the other. CUTLASS describes the DSL as fully
isomorphic to CuTe C++ in programming model and performance for Blackwell, and FlashAttention-4 is
written in it. The practical gains are compile time (seconds rather than minutes of template
instantiation) and Python-side autotuning. The 4.8.0 release notes still label it a public beta.

**Q: How does a CuTe kernel handle a matrix whose size is not a multiple of the tile?**
**Short:** Build an identity tensor of coordinates, tile and partition it exactly like the data, and pass a per-element predicate from elem_less against the true shape to every copy.

A: `make_identity_tensor(mC.shape)` is a tensor whose values are its own coordinates.
`zipped_divide` and the TiledCopy partition it the same way as the data, so each thread holds the
coordinates of its elements. `elem_less(coord, shape)` gives a Boolean fragment, and
`cute.copy(..., pred=pred)` skips the out-of-range elements. TMA loads and stores clip
out-of-bounds elements in hardware, but `cp.async` and plain register stores need the predicate. Test with M one past a tile
multiple, such as 4001 for a 16-row tile.

**Q: How do CuTe layouts connect to TMA and an mbarrier pipeline?**
**Short:** The TMA descriptor is built from the global tensor and the swizzled shared layout, and the mbarrier byte count comes from one stage's size, so both stay consistent with the tile by construction.

A: `make_tma_copy` (C++) or `make_tiled_tma_atom_A` (DSL) encodes the global shape and strides,
the box, and the swizzle mode from `sA_layout` into the `CUtensorMap`. The consumer MMA uses the same
`sA_layout`, so the producer and the consumer agree on the swizzle. The expected transaction count
for each stage's `mbarrier` is the stage's size times the element size. Derived from the layout,
it cannot drift when someone changes BK. The pipeline mechanics are in
[Async Data Movement & Warp Specialization](../async_data_movement_and_warp_specialization/async_data_movement_and_warp_specialization.md).

**Q: What is complement, and what is it used for?**
**Short:** complement(A, M) is the layout of the offsets A misses inside [0, M), arranged so A and its complement together cover the range exactly once, the building block of divide and product.

A: For `A = (2,2):(4,1)`, which covers `{0,1,4,5}`, `complement(A, 24) = (2,3):(2,8)`, which covers
`{0,2,8,10,16,18}`. Every sum of one element from each set appears exactly once in `[0, 24)`. Logical
divide uses the complement of the tiler to describe "where the other tiles are". Logical product
uses the complement of the tile to describe "where the copies go". You rarely call it directly, but
reading divide and product results requires it.

---

## 13. Best Practices

- **Write the mode comment on every tensor.** `// (BM,BK,PIPE)` beside every partition. Read
  CUTLASS code by following those comments.
- **Print layouts on a toy size first.** Evaluate a tiler on `(8,8)` with `print_layout` or the
  Python checker in §6.1 before you trust it on `(128,128)`.
- **State strides explicitly at the boundary.** Never build a global tensor from a bare shape. Use
  `from_dlpack` in the DSL or give the stride in C++.
- **Keep tiles static and problem sizes dynamic.** Static tiles enable compile-time checks and
  constant-folded indexing.
- **Derive, never duplicate.** Compute buffer sizes from `cosize`, TMA byte counts from the
  stage layout's `size`, and grid sizes from `size(gC, mode=[1])`. A hard-coded number drifts.
- **Build copies from MMAs.** Use `make_tiled_copy_A/B` and `retile_D` so the register layouts agree
  by construction.
- **Use the library's swizzle atoms on Hopper and Blackwell.** `GMMA::Layout_*_Atom<T>` and the DSL
  `make_smem_layout_a/b` match the descriptor's swizzle mode. Hand-typed parameters are a unit error
  waiting to happen.
- **Predicate from an identity tensor.** Test M, N, and K at one past a tile multiple.
- **Check bank conflicts in Nsight Compute after any shared layout change.** The conflict counter
  is the only signal a wrong swizzle gives.
- **Keep the algebra in your head small.** If you can evaluate composition by hand, you can debug
  any CuTe error. Practice on the notebook examples until the results stop surprising you.

---

## 14. Case Study

**Scenario:** A team owns a hand-indexed Ampere FP16 GEMM: 128 x 128 x 64 CTA tiles, 128 threads,
3 stages of `cp.async`, `mma.sync.m16n8k16` with hand-written fragment indexing. They want to move it
to Hopper with TMA and `wgmma`, and every attempt to edit the index arithmetic has introduced a bug.
They decide to port it to CuTe on Ampere first, keep the numbers identical, and then swap atoms for
Hopper.

**Step 1: tiling.** Three `local_tile` calls replace about 40 lines of pointer math (§6.6). The
team prints `gA` for `M = K = 256` and checks the shape `(128,64,4)` against the comment
`(BM,BK,k)`.

**Step 2: the copy.** A TiledCopy with `SM80_CP_ASYNC_CACHEALWAYS<uint128_t>`, a 128-thread
`(16,8):(8,1)` thread layout, and a `(1,8)` value layout covers a 16 x 64 slab per call: each thread
moves 8 halves (16 bytes) from a K-major row. `partition_S(gA)` and `partition_D(sA)` give
`(CPY,CPY_M,CPY_K,k)` and `(CPY,CPY_M,CPY_K,PIPE)`, where `PIPE` is the stage mode of `sA`.
`CPY_M = 128 / 16 = 8` copies per stage.

**Step 3: the MMA.** `make_tiled_mma(SM80_16x8x16_F32F16F16F32_TN{}, Layout<Shape<_2,_2,_1>>{})`
with the DSL guide's N permutation, and an `ldmatrix` copy built with `make_tiled_copy_A/B` (§6.8).

**BROKEN.** The first CuTe version stores the shared tile plainly:

```cpp
using SmemLayoutA = decltype(make_layout(make_shape(Int<128>{}, Int<64>{}, Int<3>{}),
                                         make_stride(Int<64>{}, Int<1>{}, Int<128 * 64>{})));
// K-major, 64 halves = 128 bytes per row: every row starts on bank 0
```

The output matches the reference to FP16 tolerance, so the tests pass. Nsight Compute shows
`l1tex__data_bank_conflicts_pipe_lsu_mem_shared_op_ld.sum` in the millions per launch. Each
`ldmatrix` 8 x 8 matrix reads 16 bytes from eight consecutive rows. All eight rows begin at a
multiple of 128 bytes, so all eight 16-byte reads land on banks 0-3. One wavefront becomes eight,
as §5.4 shows.

**FIX.** Compose the per-stage layout with the SW128 swizzle, in element units, through an atom:

```cpp
using SmemAtomA = decltype(composition(Swizzle<3, 3, 3>{},
                                       Layout<Shape<_8, _64>, Stride<_64, _1>>{}));
using SmemLayoutA = decltype(tile_to_shape(SmemAtomA{},
                                           make_shape(Int<128>{}, Int<64>{}, Int<3>{})));
```

No other line changes. The TiledCopy writes 16-byte chunks, which the swizzle keeps whole, and the
`ldmatrix` partition is recomputed from the new layout by the same `partition_S` call. The conflict
counter drops to zero for the A and B loads. The team records the before and after values from
`ncu` in the PR rather than quoting a speedup from elsewhere, because the gain depends on how close
the kernel was to being shared-memory bound.

**Step 4: Hopper.** With the tile logic in layouts, the port changes four things:

| Ampere piece | Hopper replacement | What stays |
|--------------|--------------------|------------|
| `cp.async` TiledCopy | `make_tma_copy(SM90_TMA_LOAD{}, gA, SmemLayoutA)` issued by one producer warp | `local_tile`, the `k` loop, the shape comments |
| Hand `Swizzle<3,3,3>` atom | `GMMA::Layout_K_SW128_Atom<half_t>` tiled to `(128,64,stages)` | The SW128 pattern itself |
| `mma.sync` atom, 4 warps | `SM90_64xNx16` warpgroup atom, consumer warpgroups | `partition_C`, the epilogue copy |
| `ldmatrix` copy and `retile_D` | Removed: `wgmma` reads shared memory by descriptor | Nothing to port |

The producer and consumer split and the `mbarrier` stages come from the async module, and the
transaction byte count is computed from the size of one stage of `SmemLayoutA`. The bug class that
blocked the team, hand-edited fragment indices, no longer exists in the code, because no line of it
computes a fragment index by hand.

**Lessons:**

1. A correct result does not prove a correct shared layout. The bank-conflict counter does.
2. Express a swizzle in the unit of the layout it composes with, or use the library's atom.
3. Porting to CuTe on the old architecture first separates "did the indexing survive" from "did the
   new hardware path work."
4. On Hopper and Blackwell, the shared layout is a contract with TMA and the Tensor Core
   descriptor. CuTe holds both sides of that contract in one type.

See the [Blackwell GEMM case study](../case_studies/write_a_blackwell_gemm_with_cute_dsl.md) for the
next step: the same structure on `tcgen05` with Tensor Memory and 2-CTA MMA, written in CuTe DSL.
