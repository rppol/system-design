# Processes, Threads, and Context Switching

> A process is a sealed container with its own world; a thread is a worker sharing the container with siblings.

---

## 1. Concept Overview

An operating system multiplexes a finite number of CPU cores across potentially thousands of concurrent activities. It does this through the abstractions of **processes** and **threads**, and the mechanism of **context switching**.

A **process** is a running program with its own isolated virtual address space, file descriptor table, and security context. Processes are the OS's unit of isolation — a crash or memory corruption in one process cannot directly affect another.

A **thread** is the OS's unit of execution. Every process has at least one thread. Multiple threads within a process share the same virtual address space (code, heap, file descriptors) but each has its own stack, register state, and thread-local storage. Threads are lighter to create and switch than processes, but the shared address space means a buggy thread can corrupt memory used by sibling threads.

**Context switching** is the act of saving one task's CPU state (registers, program counter, stack pointer) and restoring another task's state. The OS scheduler triggers context switches on time-slice expiry, blocking system calls, or higher-priority thread wake-ups.

---

## 2. Intuition

> **One-line analogy**: A process is a separate house with its own mailbox and utilities; a thread is a person living inside the house — multiple people share the same kitchen and utilities but each has their own bedroom (stack).

**Mental model**: The CPU holds one register file — one "brain" at a time. To create the illusion of concurrency, the OS freezes one task (saves its registers to the PCB/TCB in memory), loads another task's registers, and resumes it. Context switch cost: ~1–10 µs including the cold caches and cold TLB entries after it.

**Why it matters**: The distinction between process and thread is at the heart of every concurrency question. Web servers choose between multi-process (isolation, no shared state bugs) and multi-thread (lower overhead, shared memory). Go goroutines, Java virtual threads, and Python's asyncio all reduce context-switch overhead by multiplexing many "lightweight tasks" onto few OS threads — because OS-level context switches are expensive.

**Key insight**: With one OS thread for each connection, every wait and every wake-up costs a kernel context switch, and every thread keeps its own stack. A sleeping thread uses no CPU, but 10,000 threads that wait and wake many times a second spend a significant fraction of CPU time on switching. This is why event-driven I/O (one thread, non-blocking), goroutines (M:N scheduling), and virtual threads (JEP 444) exist — they avoid OS-level context switches for I/O-bound work.

---

## 3. Core Principles

**Process isolation**: Each process sees a private virtual address space (0 to ~128 TiB on x86-64 user space). The MMU enforces isolation at the hardware level. Inter-process communication (IPC) requires explicit OS mechanisms: pipes, sockets, shared memory regions (mmap with MAP_SHARED), message queues.

**Threads share address space**: All threads within a process share the code segment, data segment, heap, and file descriptor table. They do NOT share: stack (each thread has its own, default 1–8 MB on Linux), register state, thread-local storage (TLS).

**PCB / TCB (Process/Thread Control Block)**: The OS maintains a PCB for each process and a TCB for each thread. Key fields in PCB: PID, virtual memory mappings (page table pointer), open file descriptors, signal handlers, parent PID, exit status. Key fields in TCB: thread ID, saved register state (all CPU registers), stack pointer, program counter, scheduling state (ready/running/blocked/zombie).

**User mode vs kernel mode**: The CPU has at least two privilege levels. User-mode code cannot directly access hardware or OS data structures. A **syscall** transitions from user mode to kernel mode: saves user-mode registers, switches to kernel stack, executes kernel code, returns to user mode. Syscall overhead: ~50–200 ns on Linux without page-table isolation, rising to ~200–1000 ns with KPTI plus the Spectre retpoline/IBPB mitigations. KPTI is the *Meltdown* mitigation specifically, and the kernel switches it off automatically on hardware that reports itself unaffected — all AMD parts and Intel from Ice Lake onward — so on current server CPUs a syscall is back near the low end of that band.

**Thread states**: New → Ready → Running → Blocked (waiting for I/O, lock, sleep) → Ready (unblocked) → Terminated. A "runnable" thread is in the Ready or Running state. A blocked thread consumes no CPU.

---

## 4. Types / Architectures / Strategies

### Process vs Thread Comparison

| Aspect | Process | Thread |
|--------|---------|--------|
| Address space | Private (isolated) | Shared with siblings |
| Creation cost | ~0.1–2 ms (fork copies page tables; cost scales with the parent's mapped size, and fork+exec of a real program lands near 1 ms) | ~10–100 µs (stack allocation) |
| Context switch cost | ~2–10 µs (new page table, cold TLB and caches) | ~0.5–2 µs (same page table, TLB stays valid) |
| Communication | IPC (expensive: pipe, socket, shared mem) | Shared memory (cheap but requires synchronisation) |
| Fault isolation | Crash of one process doesn't kill others | Bug in one thread can corrupt all threads' memory |
| Use case | Browser tabs (Chrome multi-process), worker processes | Web server worker threads, parallel computation |

### Thread Models

| Model | Description | Examples |
|-------|-------------|----------|
| 1:1 (kernel threads) | Each user thread maps to one OS thread | Java *platform* threads (still 1:1 today), Python threads, most languages |
| M:1 (green threads) | Many user threads on one OS thread | Original Java green threads (pre-1.3), Python stackless |
| M:N (hybrid) | M user threads on N OS threads (N < M) | Go goroutines (GOMAXPROCS), Java virtual threads (JEP 444) |

**M:N is the most powerful**: blocking one OS thread does not block all user tasks; the scheduler moves user tasks to a free OS thread. Go's goroutine scheduler does this automatically — goroutines block on I/O, the OS thread continues with another goroutine.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph User["M user-level tasks<br/>(goroutines / virtual threads)"]
        u1([Task 1])
        u2([Task 2])
        u3([Task 3])
        u4([Task 4<br/>blocks on I/O])
    end

    SCHED{"M:N scheduler<br/>(Go runtime / JVM)"}

    subgraph OS["N OS threads<br/>(carrier threads)"]
        os1(OS thread 1)
        os2(OS thread 2)
    end

    u1 --> SCHED
    u2 --> SCHED
    u3 --> SCHED
    u4 -.->|"parked, not blocked"| SCHED
    SCHED --> os1
    SCHED --> os2
    os1 --> CPU1((CPU core))
    os2 --> CPU2((CPU core))

    class u1,u2,u3 req
    class u4 req
    class SCHED mathOp
    class os1,os2 train
    class CPU1,CPU2 base
```

M user-level tasks are multiplexed onto only N OS threads by the runtime's own scheduler; when Task 4 blocks on I/O, the runtime parks that task instead of blocking an OS thread, freeing the carrier thread to run another task — the mechanism that lets Go run hundreds of thousands of goroutines and Java 21 run millions of virtual threads on a handful of OS threads.

### IPC Mechanisms

| Mechanism | Latency | Throughput | Notes |
|-----------|---------|------------|-------|
| Pipe | ~few µs | ~1 GB/s | Unidirectional; byte stream |
| Named pipe (FIFO) | ~few µs | ~1 GB/s | Between unrelated processes |
| Unix domain socket | ~few µs | ~1 GB/s | Bidirectional; same host |
| Shared memory (mmap) | <1 µs | ~RAM bandwidth | Requires synchronisation; fastest |
| Message queue | ~10 µs | ~100 MB/s | Persists messages; ordering |
| Signal | ~1 µs | Very low | Notifications only; no data |

---

## 5. Architecture Diagrams

### Process Memory Layout

```
High address (kernel space, user-invisible)
+-------------------------------+
|  Kernel (always mapped)       |   <- Not accessible from user mode
+-------------------------------+  0x7FFFFFFF FFFF (user space max on x86-64)
|  Stack (grows downward)       |   <- local variables, return addresses
|  (each thread has its own)    |   <- default 8 MB limit (ulimit -s)
+-------------------------------+
|  mmap region                  |   <- dynamic libraries, file mappings, shared mem
+-------------------------------+
|  Heap (grows upward)          |   <- malloc/free, new/delete
|  (shared by all threads)      |   <- managed by allocator (glibc, jemalloc)
+-------------------------------+
|  BSS (uninitialised statics)  |
+-------------------------------+
|  Data (initialised statics)   |
+-------------------------------+
|  Text (code, read-only)       |
+-------------------------------+  0x0000 0040 0000 (typical code start)

Note: ASLR (Address Space Layout Randomisation) randomises base addresses
      at process start to mitigate ROP/shellcode attacks.
```

### Context Switch — Register Save/Restore

<!-- clip one-core-swaps-two-tasks -->

```mermaid
sequenceDiagram
    participant A as Process A<br/>(user mode)
    participant CPU as CPU / Kernel
    participant B as Process B<br/>(user mode)

    Note over A: Running<br/>PC=0x4000, SP=0x7fff
    A->>CPU: Timer interrupt<br/>(or blocking syscall)
    CPU->>CPU: 1. Trap to kernel mode<br/>save user regs to kernel stack
    CPU->>CPU: 2. Interrupt handler calls scheduler
    CPU->>CPU: 3. Scheduler selects Process B
    CPU->>CPU: 4. Save A's registers to A's TCB
    Note right of CPU: 5. Different process: switch CR3<br/>(new page table, cold TLB)
    CPU->>CPU: 6. Load B's registers from B's TCB
    CPU-->>B: 7. Return from interrupt
    Note over B: Running<br/>PC=0x8000, SP=0x6fff (B's saved values)
    Note over A,B: Total switch ~1-10 µs (cold TLB + cold caches)<br/>Same-process thread switch ~0.5-2 µs (same page table)
```

The whole switch runs in the kernel, and its steps are the same for two threads of one process and for two processes, except step 5: the CR3 page-table switch comes only between different processes, which is why a same-process thread switch is up to about 5x cheaper (the TLB stays valid).

On a CPU without PCID (process-context identifiers) each CR3 write flushes the whole TLB. With PCID, Linux tags the TLB entries and keeps those of the last few processes on each core, so a process that comes back soon finds part of its entries again.

**The idea behind it.** "Saving and restoring registers is the cheap, fixed part; the expensive part is the cold caches and TLB entries that the next task starts with, and the TLB part comes only when the two tasks live in different address spaces."

The register save/restore is a few dozen memory writes — nanoseconds. Almost the entire microsecond-scale cost is the indirect penalty that shows up *after* the switch, in the newly-cold caches of the task you switched to.

| Symbol | What it actually is |
|--------|---------------------|
| TCB | Task Control Block — the kernel struct where a task's registers are parked |
| CR3 | The x86 register holding the page-table base. Writing it *is* the address-space switch |
| TLB | Translation Lookaside Buffer — the cache of virtual-to-physical page mappings |
| TLB miss | A lookup the TLB could not answer, forcing a page-table walk of up to 4 reads (5 with 5-level page tables): tens of ns when they are in the cache, ~200-300 ns when all come from RAM |

**Walk one example with real numbers.** Comparing the two switch flavours from the diagram:

```
  same-process thread switch (all steps but step 5):
    trap + save + schedule + restore  ~= 0.5 - 2 us    <- CR3 untouched, TLB survives

  cross-process switch (with step 5):
    the same 0.5 - 2 us of the other steps
    + new CR3, cold TLB -> the next task walks the page tables again
    total                             ~= 2 - 10 us

  ratio at the top of each band:  10 us / 2 us = 5x more expensive
  in TLB misses, that 8 us gap is  8000 ns / 250 ns  = ~32 walks that go to RAM
```

**Why this is the entire argument for threads over processes.** Only step 5 depends on whether A and B share an address space. So a runtime that multiplexes work onto *one* process (threads, goroutines, virtual threads) never pays step 5 at all, and a runtime that multiplexes across processes pays it on every single switch. The cold TLB after that CR3 write is one reason why Chrome's per-tab isolation costs real CPU. An M:N scheduler that parks a task in user space (~0.1 us, Section 8) also skips the trap and the kernel scheduler, so it beats even the same-process kernel switch by up to another order of magnitude.

### Thread States

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    [*] --> New : pthread_create()<br/>/ new Thread()
    New --> Ready
    Ready --> Running : scheduler selects
    Running --> Ready : preempt/yield
    Running --> Blocked : I/O call, lock wait,<br/>sleep()
    Blocked --> Ready : I/O complete,<br/>mutex unlocked
    Running --> Zombie : exit()
    Zombie --> [*] : parent reaps via<br/>wait()/waitpid()

    class New io
    class Ready req
    class Running train
    class Blocked frozen
    class Zombie lossN
```

Ready and Running loop back and forth under the scheduler (preemption or yield); Blocked can only re-enter through Ready, never straight back to Running; and Zombie is a dead end until the parent calls `wait()`/`waitpid()` to reap it (Q5) — an unreaped zombie is exactly the resource leak Pitfall 3 shows.

---

## 6. How It Works — Detailed Mechanics

### fork/exec Model

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    P([Parent process]) --> F{"fork()"}
    F --> COW["Shared pages<br/>marked read-only (COW)"]
    COW --> C([Child process<br/>exact duplicate])
    C --> E{"exec()"}
    E --> N(["New program image<br/>(fresh address space)"])
    F -.->|"parent continues<br/>unmodified"| P

    class P,C io
    class F,E mathOp
    class COW frozen
    class N train
```

`fork()` does not copy memory — it marks the parent's pages read-only and shares them with the child; a write from either side triggers the kernel to copy only that one page (Q7). If the child calls `exec()` immediately, as most programs do, almost no data pages are copied — the child's address space is simply replaced by the new program image, which is why fork+exec of a 4 GB process copies only its page tables (about 8 MB with 4 KB pages) and not its 4 GB.

```python
import os
import subprocess


# Python fork() example (Unix only)
def demonstrate_fork() -> None:
    pid = os.fork()
    if pid == 0:
        # Child process
        print(f"Child PID={os.getpid()}, parent={os.getppid()}")
        os._exit(0)         # use _exit in child to avoid flushing parent's buffers
    else:
        # Parent process
        print(f"Parent PID={os.getpid()}, spawned child={pid}")
        _, status = os.waitpid(pid, 0)   # reap child to avoid zombie
        print(f"Child exited with status {os.WEXITSTATUS(status)}")


# Modern approach: subprocess (fork + exec)
def run_command(cmd: list[str]) -> tuple[int, str]:
    result = subprocess.run(cmd, capture_output=True, text=True)
    return result.returncode, result.stdout
```

### Thread Creation and Join

```python
import threading
import time
from typing import List


def worker(task_id: int, results: List[int], lock: threading.Lock) -> None:
    # Simulate work
    value = task_id * task_id
    time.sleep(0.01)
    with lock:
        results.append(value)


def parallel_compute(n: int) -> List[int]:
    results: List[int] = []
    lock = threading.Lock()
    threads = [threading.Thread(target=worker, args=(i, results, lock)) for i in range(n)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()   # wait for all threads to finish
    return sorted(results)
```

### Context Switch Cost Measurement

```python
import os
import threading
import time


def measure_thread_switch(n_round_trips: int = 50_000) -> float:
    """
    Upper bound for one thread switch, in microseconds: two threads hand a byte
    back and forth, so each one must sleep until the other has run.
    """
    if hasattr(os, "sched_setaffinity"):                      # Linux: stay on one core
        os.sched_setaffinity(0, {min(os.sched_getaffinity(0))})
    b_reads, a_writes = os.pipe()
    a_reads, b_writes = os.pipe()

    def thread_b() -> None:
        for _ in range(n_round_trips):
            os.read(b_reads, 1)
            os.write(b_writes, b"x")

    partner = threading.Thread(target=thread_b)
    partner.start()
    start = time.perf_counter()
    for _ in range(n_round_trips):
        os.write(a_writes, b"x")
        os.read(a_reads, 1)                                   # sleeps until thread_b answers
    total = time.perf_counter() - start
    partner.join()
    for fd in (a_reads, a_writes, b_reads, b_writes):
        os.close(fd)
    return total / (2 * n_round_trips) * 1e6                  # two switches in each round trip
```

The result also contains one pipe write and one read, and in CPython the hand-over of the GIL, so the real switch costs less.

### Process Communication via Pipe

```python
import os


def pipe_example() -> str:
    r_fd, w_fd = os.pipe()
    pid = os.fork()
    if pid == 0:
        os.close(r_fd)
        message = b"Hello from child"
        os.write(w_fd, message)
        os.close(w_fd)
        os._exit(0)
    else:
        os.close(w_fd)
        data = os.read(r_fd, 1024)
        os.close(r_fd)
        os.waitpid(pid, 0)
        return data.decode()
```

---

## 7. Real-World Examples

**Chrome's multi-process architecture**: Each browser tab runs in a separate process (renderer process) with a separate address space. A JavaScript crash in one tab does not kill other tabs. The browser process (UI) communicates with renderer processes via IPC. The cost: each renderer process has ~50 MB overhead vs ~0.1 MB for a thread — Chrome's "oomph" on memory is partly this design choice.

**Apache prefork vs worker MPMs**: Apache's prefork MPM spawns one process per connection (isolation; no threading bugs; high memory cost). The worker MPM uses threads (lower overhead, shared memory, requires thread-safe modules). Nginx and modern web servers (Gunicorn with workers, Uvicorn) use the worker process model with async I/O within each worker.

**Go goroutines (M:N scheduling)**: Go runs typically GOMAXPROCS OS threads (default = number of CPU cores). Each OS thread runs a goroutine scheduler. When a goroutine blocks on I/O, the Go runtime parks it and runs another goroutine on the same OS thread. Goroutines have 2–8 KB stacks (vs Linux's 8 MB default per thread) — enabling hundreds of thousands of goroutines on the same hardware that would support only ~10K OS threads.

**Java virtual threads (JEP 444, Java 21)**: Mounted on a carrier (platform) thread pool. When a virtual thread blocks on a blocking I/O call, the JVM unmounts it from its carrier thread (saves the virtual thread's stack to heap), and the carrier thread is free to run another virtual thread. Stack is stored in heap (grows/shrinks), not fixed at 1 MB. Enables structured concurrency with thread-per-request coding style at millions of threads. A virtual thread cannot unmount while a native frame is on its stack, so such a call holds the carrier.

<!-- clip waiting-thread-leaves-its-carrier -->

---

## 8. Tradeoffs

### Concurrency Model Comparison

| Model | Memory per task | Context switch cost | Blocking I/O handling | Language examples |
|-------|----------------|---------------------|-----------------------|-------------------|
| OS threads (1:1) | ~1–8 MB stack | ~1–10 µs | Thread blocks, OS switches | Java (pre-21), Python |
| Green threads | ~1–4 KB stack | ~0.1 µs (cooperative) | Entire process blocks | Stackless Python; original Java green threads (pre-1.3) |
| Goroutines (M:N) | 2–8 KB initial | ~0.1 µs | Goroutine unblocks, OS thread continues | Go |
| Virtual threads (M:N) | ~1 KB (heap-stored) | ~0.1 µs | Virtual thread unmounts | Java 21+ |
| Async/await (event loop) | ~KB per task | ~0 (no switch) | Non-blocking I/O only | Python asyncio, Node.js |

### Process vs Thread: When to Choose

| Use process isolation when | Use threads when |
|---------------------------|------------------|
| Untrusted code execution (browser sandboxing) | I/O-bound parallel work (connection handlers) |
| Independent fault domains (microservices) | Shared in-memory data structures (caches) |
| Different security contexts needed | Low-latency IPC is required |
| Python GIL must be bypassed for CPU-bound work | The language has no GIL (Java, C++, Go) |

---

## 9. When to Use / When NOT to Use

**Use processes (multiprocessing) in Python for CPU-bound work**: the Global Interpreter Lock in the default CPython build prevents true parallelism of CPU-bound code in threads. Use `multiprocessing.Pool` for CPU-intensive tasks — each worker is a separate process with its own GIL. The alternative is the free-threaded build (PEP 703, officially supported since Python 3.14 under PEP 779), which removes the GIL entirely but ships as a separate opt-in interpreter and is not yet the default. See [`python/threading_and_multiprocessing`](../../python/threading_and_multiprocessing/threading_and_multiprocessing.md) for applied depth.

**Use threads for I/O-bound work in most languages**: Threads block on I/O while other threads run. In Java and Go, threads/goroutines for I/O concurrency are idiomatic. In Python, use `asyncio` or `threading` for I/O-bound work (GIL releases on I/O).

**Avoid creating thousands of OS threads**: Each OS thread has an 8 MB default stack reservation. 10,000 threads = 80 GB virtual address space reservation. Physical memory is allocated lazily, but each thread that ran keeps the stack pages it touched, and each wait and wake-up is a kernel context switch (~1–10 µs). If each of 10,000 threads causes one switch a second, that is 10–100 ms of CPU time a second, and it grows with the number of wake-ups.

```
address_space   = n_threads x stack_reservation
scheduling_cost = n_threads x switches/sec x context_switch_cost
```

**Stated plainly.** "Two independent budgets run out at once — address space, which is reserved per thread whether you touch it or not, and CPU time, which each wait and wake-up costs before the thread does any work."

The address-space number scares people first, but it is the *soft* limit (Linux only commits pages you actually touch). The scheduling number is real CPU. It follows the number of wake-ups, not the number of threads: a thread that sleeps is not switched.

| Symbol | What it actually is |
|--------|---------------------|
| 8 MB | Linux's default per-thread stack *reservation* (`ulimit -s`), not its resident size |
| virtual vs resident | Reserved address range vs pages actually backed by physical RAM |
| ~1-10 µs | Cost of one kernel context switch, from the Section 4 table |
| switches/sec | Switches per thread. One wait and wake-up makes about two: away from the thread, and back to it |

**Walk one example with real numbers.** 10,000 OS threads on one machine:

```
  address space:  10,000 x 8 MB = 80,000 MB = 78 GB reserved
                  resident RAM is far lower -- typically ~100 KB touched per thread
                  10,000 x 100 KB = ~1 GB actually resident

  scheduling cost, at ONE switch per thread per second:
    10,000 x  1 us =  10,000 us =  10 ms/s  =  1% of one core
    10,000 x 10 us = 100,000 us = 100 ms/s  = 10% of one core

  threads that wait and wake 5 times a second (10 switches each):
    10,000 x 10 x 5 us = 500,000 us = 500 ms/s = 50% of one core burned on switching
```

**Why the second budget is the one that kills you.** 78 GB of *reservation* is harmless on x86-64, where user space spans 128 TiB — the kernel never allocates a page you do not touch. But the scheduling cost is charged in real CPU cycles, it grows with the number of wake-ups, and it is spent entirely on overhead. This is the quantity M:N runtimes reduce: a goroutine or virtual thread switch is a user-space stack swap at ~0.1 µs, so the same 10,000 tasks cost `10,000 x 10 x 0.1 us = 10 ms/s` — 50x less, from the same table's numbers.

---

## 10. Common Pitfalls

### Pitfall 1 — Forgetting to join threads (resource leak)

```python
# BROKEN: creating threads but not joining -> resource leak, daemon-thread race at exit
def broken_parallel(tasks):
    for task in tasks:
        t = threading.Thread(target=process, args=(task,))
        t.start()
        # BUG: no t.join() -> if main thread exits first, non-daemon threads
        # continue running; if daemon threads, work may be cut off mid-execution
```

```python
# FIX: always join threads or use a ThreadPoolExecutor context manager
from concurrent.futures import ThreadPoolExecutor

def fixed_parallel(tasks):
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = [pool.submit(process, task) for task in tasks]
        results = [f.result() for f in futures]   # waits for all
    return results
```

### Pitfall 2 — Race condition on shared state

```python
# BROKEN: two threads increment a shared counter without synchronisation
counter = 0

def broken_increment(n):
    global counter
    for _ in range(n):
        counter += 1    # NOT atomic: read-modify-write; race condition -> undercounts

threads = [threading.Thread(target=broken_increment, args=(100_000,)) for _ in range(2)]
for t in threads: t.start()
for t in threads: t.join()
print(counter)   # 200,000 in one run or build, less in another: nothing makes += atomic
```

```python
# FIX: use a lock or atomic operation
lock = threading.Lock()
counter = 0

def fixed_increment(n):
    global counter
    for _ in range(n):
        with lock:
            counter += 1
```

### Pitfall 3 — Zombie processes from not reaping child processes

```python
# BROKEN: fork without waitpid -> child becomes zombie after exit
def broken_fork_noreap():
    pid = os.fork()
    if pid == 0:
        os._exit(0)
    # Parent continues without calling waitpid -> child is a zombie
    # Zombie holds PID and PCB entry until parent reaps or parent exits
```

```python
# FIX: always reap children; use SIGCHLD handler or explicit waitpid
def fixed_fork():
    pid = os.fork()
    if pid == 0:
        os._exit(0)
    os.waitpid(pid, 0)   # reap; the PID and the PCB entry are freed
```

<!-- clip the-child-exits-and-its-record-waits -->

### Pitfall 4 — Deep recursion hits the recursion limit or the stack size

```python
# BROKEN: one open frame for each level
# Default Python recursion limit: 1000 -> RecursionError
# A C or Java thread runs out of its fixed stack instead (8 MB or 1 MB by default)
def broken_deep_recursion(n):
    if n == 0:
        return 0
    return 1 + broken_deep_recursion(n - 1)  # RecursionError from about n=999 on
```

```python
# FIX: convert to iterative. A higher limit helps only pure Python calls: they use
# no C stack in CPython 3.12+, but recursion through C code still does
import sys
sys.setrecursionlimit(100_000)

def fixed_iterative(n):
    total = 0
    while n > 0:
        total += 1
        n -= 1
    return total
```

### Pitfall 5 — Sharing file descriptors unsafely across fork

```python
# BROKEN: forking after opening a file -> parent and child share ONE open file
# description, so they share the file offset and Python's userspace buffer too.
# Buffered data written before the fork is duplicated and flushed twice, and a
# large write can be split by the kernel and interleaved with the other process's.
# (The PIPE_BUF = 4096 atomicity guarantee applies to pipes, not to regular files.)
f = open("log.txt", "a")
pid = os.fork()
if pid == 0:
    f.write("child log\n")   # BUG: interleaved with parent's writes
    os._exit(0)
f.write("parent log\n")
```

```python
# FIX: open files after fork, or use file locks, or use a logging process
pid = os.fork()
if pid == 0:
    f_child = open("child_log.txt", "a")   # separate fd in child
    f_child.write("child log\n")
    f_child.close()
    os._exit(0)
```

---

## 11. Technologies & Tools

| Tool / Library | Use case | Notes |
|----------------|----------|-------|
| `threading` (Python) | I/O-bound concurrency | GIL limits CPU parallelism |
| `multiprocessing` (Python) | CPU-bound parallelism | Each worker = separate process |
| `concurrent.futures` (Python) | ThreadPool / ProcessPool abstraction | `as_completed`, `map`, `submit` |
| `java.lang.Thread` (platform) | OS-thread-level concurrency | 1:1 mapping to OS threads — still true in Java 21+; virtual threads are an addition, not a replacement |
| `java.lang.VirtualThread` (Java 21+) | High-concurrency I/O | M:N, ~1KB stack in heap |
| Go goroutines | Default concurrency primitive | 2–8 KB stack, M:N scheduler |
| `strace` | Trace syscalls (Linux) | Measure context switch frequency |
| `perf` | CPU performance events | Measure context-switch rate |
| `htop` / `top` | Thread/process monitoring | `H` toggle for threads in htop |

---

## 12. Interview Questions with Answers

**Q1: What is the difference between a process and a thread?**
**Short:** A process has its own isolated address space and costs 0.1-2 ms to create; a thread shares its process's memory but has its own stack, costing only 10-100 microseconds.
A process is an isolated instance of a running program with its own virtual address space, file descriptors, and security context. A thread is an execution context within a process — threads share the process's address space (code, heap, file descriptors) but each has its own stack and register state. Creating a process requires duplicating the page tables (the pages themselves are copy-on-write), costing ~0.1–2 ms depending on how much the parent has mapped; creating a thread requires only stack allocation (~10–100 µs). The key tradeoff: processes have fault isolation (one process crash doesn't kill others); threads have lower overhead and shared memory communication.

**Q2: What happens during a context switch? Walk through the steps.**
**Short:** It saves the current registers to the TCB, changes the page-table register only when switching processes, then loads the new context's registers and resumes at its PC.
(1) The running process's CPU registers (all general-purpose registers, SP, PC, flags) are saved to its TCB in kernel memory. (2) If switching to a different process, the page table register (CR3 on x86) is updated to point to the new process's page table. Without PCID this flushes the TLB. With PCID the entries are tagged, and only those of recent processes are still there. Each TLB miss costs a page-table walk (~200–300 ns when it goes to RAM). (3) The new process's registers are loaded from its TCB. (4) The CPU resumes execution at the new process's saved PC. For same-process thread switches, step 2 is skipped and the TLB stays valid, which makes it up to ~5× faster.

**Q3: What is the cost of a context switch and why does it matter for server design?**
**Short:** A context switch costs about 1-10 microseconds for register save/restore and for cold TLB entries and caches after it, which is why high-concurrency servers avoid one OS thread per connection.
Cost: ~1–10 µs (saving and restoring registers, then cold TLB entries and caches). A sleeping thread is not switched, so the cost follows the wake-ups: 10,000 threads that wait and wake 5 times a second make about 100,000 switches a second, which is 10–20% of one core at 1–2 µs each. This is why high-concurrency servers use event loops (single thread, non-blocking I/O), goroutines (M:N scheduling), or virtual threads — they avoid OS-level context switches for I/O-bound work, reducing per-connection cost from 1–10 µs to ~0.1 µs.

**Q4: What are user mode and kernel mode, and why does the distinction exist?**
**Short:** User mode blocks privileged instructions so buggy or malicious code can't corrupt the OS or other processes; a syscall uses a dedicated fast instruction to enter kernel mode.
The CPU has two privilege levels. User-mode code cannot execute privileged instructions (port I/O, modifying page tables, disabling interrupts). Kernel mode has full CPU privileges. The distinction is a security and stability boundary: malicious or buggy user code cannot corrupt OS data structures or access another process's memory directly. A syscall transitions from user to kernel mode via a dedicated fast entry instruction — `syscall` on x86-64, `svc` on ARM64 (the old `int 0x80` software interrupt is legacy) — which saves user registers, switches to the kernel stack, and runs the OS handler. KPTI, the Meltdown mitigation, unmaps most of the kernel from the user page table and so adds a page-table switch (~100–200 ns) to every syscall; Spectre mitigations (retpolines, IBPB) add their own cost. On CPUs the kernel considers Meltdown-immune — all AMD, and Intel from Ice Lake on — KPTI is off by default and that overhead disappears.

**Q5: What is a zombie process and how do you prevent it?**
**Short:** A zombie is an exited process whose exit status the parent hasn't collected yet; prevent it by always reaping children with `waitpid()` or a `SIGCHLD` handler.
A zombie process has exited but its entry in the process table has not been cleaned up — the parent has not yet called `wait()` to collect the exit status. The zombie holds no resources except a PCB entry and a PID. To prevent zombies: always call `waitpid()` after `fork()` in the parent (synchronous cleanup), or install a `SIGCHLD` handler that calls `wait()` asynchronously, or use `subprocess` / `multiprocessing` abstractions that handle reaping automatically. If the parent exits before reaping, the zombie is adopted by `init` (PID 1), which reaps it.

**Q6: What is the fork-exec model and why is exec necessary?**
**Short:** `fork()` copy-on-write duplicates the calling process, and `exec()` then replaces the child's address space with a new program image; they stay separate so setup can happen in between.
`fork()` creates a copy of the calling process (copy-on-write virtual address space). The child is an exact duplicate. `exec()` replaces the child's address space with a new program image (new code, new data, fresh stack). Together they implement "launch a new program": fork + exec. They are separate calls because: (1) some programs need to do setup between fork and exec (redirect file descriptors, set environment variables); (2) the separation allows `fork()` alone for process isolation (run code in a sandbox without replacing the image).

**Q7: What is copy-on-write (COW) in fork, and why is it important?**
**Short:** COW marks pages read-only after `fork()` and copies one into a private frame only when a process writes to it, so `fork()` copies the page tables and not the memory.
After `fork()`, the parent and child initially share the same physical pages — the kernel marks all pages read-only. When either process writes to a page, the MMU raises a write-protection fault; the kernel then creates a private copy for the writing process and remaps it. `fork()` still copies the parent's page tables, so its cost grows with the mapped memory: about 8 MB of page tables for 4 GB with 4 KB pages. If the child immediately calls `exec()`, almost no data pages are copied, because exec replaces the address space. Without COW, forking a 4 GB process would require copying 4 GB of memory — prohibitively expensive.

**Q8: How does Python's GIL affect threading?**
**Short:** The GIL lets only one thread run Python bytecode at a time, so CPU-bound threads can't parallelize; use multiprocessing, GIL-releasing C extensions, or a free-threaded build instead.
Python's CPython interpreter has a Global Interpreter Lock — a mutex that allows only one thread to execute Python bytecode at a time. I/O operations (file read, network) release the GIL, so I/O-bound threads can run concurrently. CPU-bound operations (computation) hold the GIL, so CPU-bound threads cannot parallelise. For CPU-bound parallelism in Python: use `multiprocessing` (separate processes, one GIL each), use C extensions that release the GIL (NumPy, pandas), or run a **free-threaded CPython build** — PEP 703's no-GIL interpreter, which PEP 779 promoted from experimental to officially supported in Python 3.14. It is still a separate, opt-in build (`python3.14t`), not the default, and it costs roughly 5–10% single-threaded performance in exchange for real multi-core threading. See [`python/threading_and_multiprocessing`](../../python/threading_and_multiprocessing/threading_and_multiprocessing.md) for applied depth.

**Q9: What is a thread-local storage (TLS) and when is it used?**
**Short:** TLS gives each thread its own private copy of a variable, commonly used for per-thread DB connections, RNG state, or transaction context, and must be cleaned up to avoid leaks in pools.
TLS provides per-thread storage that looks like a global variable but has a separate value for each thread. Used for: database connection pools (each thread holds its own connection), user session data in request-handling threads, per-thread random number generator state (avoid lock contention on shared rand state), transaction context in frameworks (Spring's `TransactionSynchronizationManager` uses TLS to bind the transaction to the current thread). In Python: `threading.local()`. In Java: `ThreadLocal<T>`. Caution: TLS must be explicitly cleaned up to avoid memory leaks in thread-pool scenarios.

**Q10: What is the difference between a daemon thread and a regular thread?**
**Short:** A daemon thread doesn't block process exit once all non-daemon threads finish, making it suited to background monitoring rather than work that must complete before shutdown.
When all non-daemon threads in a Java or Python program finish, the process exits — even if daemon threads are still running. Daemon threads are "background tasks" that do not prevent the JVM/interpreter from shutting down. Use daemon threads for background monitoring, GC-related tasks, or heartbeat timers that should not block process exit. Regular threads represent "units of work" that must complete before the application terminates. In Python: `thread.daemon = True` before `start()`. In Java: `thread.setDaemon(true)`.

**Q11: What is the select/epoll/kqueue model and how does it avoid thread-per-connection overhead?**
**Short:** A single thread registers many sockets with `epoll` and blocks on `epoll_wait()`, which returns only the ready file descriptors, replacing one blocked OS thread per connection.
`select`, `epoll` (Linux), and `kqueue` (macOS/BSD) are OS primitives for multiplexing I/O events. Instead of one thread per connection (blocked on `read()`), a single thread registers all socket file descriptors with `epoll` and calls `epoll_wait()`. The kernel returns only the file descriptors that are ready for I/O. The thread handles each ready socket, then loops back to `epoll_wait`. With 100,000 connections, one OS thread handles all I/O events at ~0 context-switch overhead. Python's `asyncio`, Node.js, and Nginx all use this pattern. Trade-off: only works for I/O-bound work; CPU-bound tasks block the event loop and must be offloaded to worker threads/processes.

**Q12: What are the thread states and what transitions cause them?**
**Short:** Threads move through New, Ready, Running, Blocked, and Terminated, transitioning on events like `start()`, preemption, I/O calls, and completion.
Five states: (1) New — created but not started. (2) Ready/Runnable — eligible to run, waiting for CPU. (3) Running — executing on a CPU core. (4) Blocked/Waiting — waiting for a lock, I/O, sleep, or another thread. (5) Terminated — execution complete. Transitions: New→Ready (start()); Running→Ready (preemption by scheduler or Thread.yield()); Running→Blocked (I/O call, lock acquisition, wait(), sleep()); Blocked→Ready (I/O completion, lock release, notify()); Running→Terminated (return from thread function or exit()).

**Q13: How does the OS handle the case where a thread is waiting for I/O that never completes?**
**Short:** The thread stays Blocked indefinitely, so production code should always pair blocking I/O calls with timeouts plus a watchdog or circuit breaker.
The thread stays in Blocked state indefinitely — this is a "stuck thread" or I/O hang. Prevention: always set timeouts on I/O operations — `socket.settimeout()` in Python; in Java, `Socket.connect(addr, timeoutMillis)` bounds the connect and `Socket.setSoTimeout()` (the `SO_TIMEOUT` option) bounds each subsequent read. Detection: watchdog threads, health check endpoints, or async timeouts (`asyncio.wait_for()`). Recovery: send a signal to the thread (POSIX `pthread_kill`), or interrupt the blocking syscall (Java's `Thread.interrupt()` raises `InterruptedException` in most blocking calls). Production systems always pair I/O with a timeout and a circuit breaker.

**Q14: What is the difference between concurrency and parallelism?**
**Short:** Concurrency means tasks are in progress and may interleave on one core; parallelism means they run simultaneously on multiple cores, so parallel work is always concurrent but not vice versa.
Concurrency: multiple tasks are in progress at the same time — they may interleave on a single CPU (via context switching). Parallelism: multiple tasks execute simultaneously on multiple CPUs/cores. All parallel execution is concurrent; not all concurrent execution is parallel. A single-core machine can have concurrency (via time-slicing) but not true parallelism. Python threads give concurrency (GIL prevents parallelism for CPU-bound code) but not CPU parallelism. Go goroutines on GOMAXPROCS=4 give both concurrency and parallelism.

**Q15: What is the cost of creating and destroying threads vs using a thread pool?**
**Short:** Creating an OS thread costs about 10-100 microseconds versus roughly 0-1 microsecond to submit a task to a pre-created pool, so pools amortize creation cost across many tasks.
Creating an OS thread: ~10–100 µs (stack allocation, TCB initialisation, kernel data structures). Thread pool (pre-created threads): ~0–1 µs per task submission (just enqueue a work item). For short-lived tasks (e.g., handling a 1 ms HTTP request), creating a new thread per request adds ~10% overhead and creates GC pressure from TCB objects. Thread pools recycle threads — the creation cost is paid once. Java's `Executors.newFixedThreadPool(n)`, Python's `ThreadPoolExecutor`, and Go's goroutine pool (worker pattern) all apply this principle.

---

## 13. Best Practices

**Use `concurrent.futures.ThreadPoolExecutor` or `ProcessPoolExecutor` instead of raw threads**: The high-level API handles join, exception propagation, and resource cleanup. Raw `Thread` + `join()` patterns are error-prone (unhandled exceptions in threads are silently lost without `future.result()`).

**Set timeouts on all blocking I/O**: A thread waiting forever on I/O will never release its resources. Apply OS-level timeouts (socket timeouts, `select` timeout), framework-level timeouts (JDBC connection timeout, Spring's `@Transactional(timeout=...)`), and application-level timeouts (circuit breakers).

**Prefer message passing over shared state**: Processes or threads that communicate through queues (Python's `multiprocessing.Queue`, Go channels, Java's `BlockingQueue`) are easier to reason about than shared memory with locks. Shared state requires careful lock ordering to avoid deadlock.

**Size thread pools based on workload type**: For I/O-bound work: pool size ≈ expected concurrent I/O operations (often 50–500). For CPU-bound work: pool size ≈ number of CPU cores (going above adds context-switch overhead with no throughput gain). Amdahl's law: if S% of work is serial, max speedup with N cores ≈ 1 / (S + (1-S)/N).

---

## 14. Case Study

### Scenario: Web Server Threading Model — Thread-per-Request vs Event Loop

A Python web service handles 5,000 concurrent long-polling requests (each request blocks for ~5 seconds waiting for a data update). Compare threading model (Python threading) vs async I/O (asyncio).

**Thread-per-request (BROKEN for 5000 concurrent)**:

```python
import threading
import time
from http.server import HTTPServer, BaseHTTPRequestHandler


class ThreadedHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        # Simulate long poll: block for 5 seconds
        time.sleep(5)          # BLOCKS the OS thread
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"update available")


# BROKEN: spawn a thread per request
# 5000 concurrent -> 5000 OS threads
# 5000 threads * 8 MB stack = 40 GB virtual address space reservation
# Context switches: 5000 requests * 2 (sleep, wake) / 5 s = 2000 per second * ~5 µs = 10 ms per second
# Memory overhead: 5000 TCBs + thread stacks = 300–500 MB actual RAM

def broken_server():
    from socketserver import ThreadingMixIn
    class ThreadingHTTPServer(ThreadingMixIn, HTTPServer):
        pass
    server = ThreadingHTTPServer(("", 8080), ThreadedHandler)
    server.serve_forever()
```

**Async event loop (FIX)**:

```python
import asyncio
from aiohttp import web


async def long_poll_handler(request: web.Request) -> web.Response:
    await asyncio.sleep(5)   # suspends coroutine, frees the event loop thread
    return web.Response(text="update available")


def fixed_server() -> None:
    app = web.Application()
    app.router.add_get("/poll", long_poll_handler)
    # One OS thread handles all 5000 concurrent connections
    # asyncio.sleep(5) -> coroutine is suspended, loop handles other requests
    # No context switches between requests; epoll multiplexes I/O events
    web.run_app(app, host="0.0.0.0", port=8080)
```

**Performance comparison**:

| Metric | Thread-per-request | Async (aiohttp) |
|--------|-------------------|-----------------|
| OS threads | 5,000 | 1 (+ optional worker pool) |
| Memory for concurrency | ~500 MB | ~50 MB |
| Context switches / sec | ~2,000 (2 for each request) | at most 2 for each wake-up of the one thread |
| Max concurrency (8 GB RAM) | ~80,000 by RAM, less with the default thread limits | ~800,000 by RAM |
| CPU for switching (this load) | ~1% of one core | ~1% of one core or less |

**What the formula is telling you.** "5,000 threads that spend all their time asleep cost almost no CPU, but they keep 5,000 stacks: 40 GB of reserved address space and about 500 MB of real RAM."

The memory in the BROKEN column is driven by *concurrency* (5,000 in-flight requests), not by *work* (each request is a 5-second sleep). That mismatch is the case study: the threading model pays a stack for each request that waits.

| Symbol | What it actually is |
|--------|---------------------|
| 5,000 concurrent | Requests in flight at once, each parked for ~5 s in a long poll |
| ~5 µs | One kernel context switch — midpoint of the 1-10 µs band |
| 2,000 switches/s | Each request sleeps once and wakes once: 5,000 x 2 / 5 s |
| epoll | The kernel readiness interface letting ONE thread wait on 5,000 sockets |

**Walk one example with real numbers.** The memory and the switching of both columns:

```
  address space:  5,000 x 8 MB   = 40,000 MB = 39 GB reserved
  resident RAM:   5,000 x ~100 KB = ~500 MB          <- the table's "~500 MB"
  async path:     5,000 x ~10 KB  = ~50 MB           <- coroutine, request and socket objects

  switching, long poll (this case):
    5,000 x 2 / 5 s = 2,000 switches/s  x 5 us  =  10 ms/s  =   1% of one core

  switching, chatty connections that wake 20 times a second:
    5,000 x 20 x 2  = 200,000 switches/s x 5 us = 1,000 ms/s = 100% of one core

  useful throughput either way:  5,000 requests / 5 s block = 1,000 responses/s
```

**What the event loop saves.** For a long poll it saves memory: 5,000 suspended coroutines are heap objects, and the kernel only ever schedules one thread. The CPU gain comes with the number of wake-ups. A busy event loop gets many ready sockets from one `epoll_wait()` call, so the switches do not grow with the messages, while thread-per-connection pays about two switches for each message.

**Java virtual threads (alternative FIX)**:

```java
// Java 21 virtual threads — thread-per-request style, but M:N under the hood
import java.net.InetSocketAddress;
import java.util.concurrent.Executors;
import com.sun.net.httpserver.HttpServer;

HttpServer server = HttpServer.create(new InetSocketAddress(8080), 0);
server.createContext("/poll", exchange -> {
    try {
        Thread.sleep(5000);   // Virtual thread unmounts here; carrier thread continues
    } catch (InterruptedException e) {
        Thread.currentThread().interrupt();   // HttpHandler cannot throw it
    }
    byte[] body = "update available".getBytes();
    exchange.sendResponseHeaders(200, body.length);
    try (var out = exchange.getResponseBody()) {
        out.write(body);
    }
});
server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
server.start();   // non-blocking: do NOT wrap in try-with-resources, which would
                  // stop the server the instant start() returns
// 5000 concurrent requests = 5000 virtual threads on a few carrier threads (one per core by default)
// Preserves thread-per-request code style; avoids callback hell
```

**Discussion questions**:
1. How would you handle CPU-bound work (image resizing) within an async event loop without blocking it?
2. What is the maximum practical thread count on a Linux server with 32 GB RAM?
3. How does Go's goroutine scheduler handle a goroutine that calls a blocking C function (cgo)?

---

## See Also

- [`devops/linux_and_os_fundamentals`](../../devops/linux_and_os_fundamentals/linux_and_os_fundamentals.md) — cgroups, namespaces, OOM killer, /proc/sched, perf
- [memory_models_and_concurrency_theory](../memory_models_and_concurrency_theory/memory_models_and_concurrency_theory.md) — the memory model itself: happens-before, DRF-SC, SC/TSO/weak hardware ordering, acquire-release, linearizability
- [Async I/O and Event Loops](./async_io_and_event_loops.md) — readiness (epoll/kqueue) vs completion (io_uring/IOCP), the futex under every mutex, the vDSO, and the event loop this module's threads are the alternative to
- [`java/concurrency`](../../java/concurrency/concurrency.md) — JVM thread model, virtual threads, the Java spelling of the memory model (`volatile`, `synchronized`), AQS and `ReentrantLock`
- [`python/threading_and_multiprocessing`](../../python/threading_and_multiprocessing/threading_and_multiprocessing.md) — GIL mechanics, multiprocessing, asyncio applied depth
- [deadlocks_and_synchronization](../deadlocks_and_synchronization/deadlocks_and_synchronization.md) — mutex, semaphore, Coffman conditions
- [cpu_scheduling_algorithms](../cpu_scheduling_algorithms/cpu_scheduling_algorithms.md) — how the OS scheduler decides which thread runs next
- [virtualization_and_containers_from_first_principles](../virtualization_and_containers_from_first_principles/virtualization_and_containers_from_first_principles.md) — a container is a process with namespaces and cgroups; a VM traps privileged instructions
