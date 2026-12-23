# Command Pattern
## 1. Pattern Name & Category

**Pattern:** Command
**Category:** Behavioral (Gang of Four)
**Also Known As:** Action, Transaction, Request Object

---

## 2. Intent

Encapsulate a request as an object, thereby allowing parameterization of clients with different requests, queuing or logging of requests, and support for undoable operations.

---

## Intuition

> **One-line analogy**: Command is like a restaurant order — instead of the waiter (invoker) directly telling the kitchen (receiver) what to cook, they hand over a written order (Command object). The order can be queued, handed to a different chef, canceled, or replayed.

**Mental model**: Normally, "client calls method directly on receiver" — tight coupling, no history, no undo. Command wraps the request as an object with `execute()` and optionally `undo()`. The Invoker holds the Command; the Receiver implements the actual logic. Now requests are first-class objects: queue them, log them, replay them, undo them, serialize them for distributed processing.

**Why it matters**: Command enables undo/redo (text editors, Photoshop), transactional operations (rollback on failure), job queues (thread pool workers execute queued Commands), macro recording (record sequence of Commands), and remote procedure calls (send Command objects over network). Java's Runnable is essentially a Command without undo.

**Key insight**: The crucial enabler of undo is storing pre-execution state in the Command object (or as a Memento). Without state capture, `undo()` can't reverse the operation. This is why Command and [Memento](../memento/memento.md) often appear together in text editors and document applications.

---

## 3. Problem Statement

### The Problem
You have objects that need to issue requests to other objects without knowing anything about the operation being requested or the receiver. You also need to:
- Support undo/redo operations
- Queue operations for deferred execution
- Log operations for audit trails or replay
- Support transactional behavior (all-or-nothing)
- Parameterize UI components (buttons, menu items) with actions

Without the Command pattern, UI elements directly call business logic methods. A "Save" button would call `document.save()` directly. This tightly couples the button to the document class. Supporting undo requires the button to know the inverse operation. Supporting macros requires the button to know about sequencing. All of this is unmanageable.

### Scenario: Text Editor
Consider a text editor with Bold, Italic, Undo, Redo, and Macro recording:
- Toolbar button "Bold" should execute the same action as menu item "Format > Bold" and keyboard shortcut Ctrl+B.
- Undo must reverse the last operation.
- Macro recording captures a sequence of operations to replay.

Without Command, each of these three UI elements would have to know the bold operation's implementation, how to reverse it, and how to log it. Triplicating this knowledge across the codebase is a maintenance nightmare.

### Scenario: Task Scheduling
A job queue that executes tasks at different times, potentially on different threads, needs a way to store "what to do" without immediately executing it. Without Command, you can't store method calls — you need Command objects.

---

## 4. Solution

Wrap each operation in a `Command` object with an `execute()` method (and optionally `undo()`). The invoker holds a Command reference and calls `execute()` without knowing what happens. The receiver contains the actual business logic. The client creates commands, links them to receivers, and hands them to invokers.

This separates:
- **When** an operation is triggered (Invoker)
- **What** operation is executed (Command)
- **How** it's executed (Receiver)

---

## 5. UML Structure

The `Command` interface decouples `Invoker` from `Receiver`: `Client` creates a `ConcreteCommand` and wires it to a `Receiver`, `ConcreteCommand1`/`ConcreteCommand2` implement `execute()`/`undo()` by delegating to that `Receiver`, and `Invoker` only ever holds a `Command` reference — it never sees `Receiver` at all.

```mermaid
classDiagram
    direction LR

    class Client

    class Command {
        <<interface>>
        +execute() void
        +undo() void
    }

    class ConcreteCommand1 {
        -receiver Receiver
        +execute() void
        +undo() void
    }

    class ConcreteCommand2 {
        -receiver Receiver
        +execute() void
        +undo() void
    }

    class Receiver {
        +action() void
    }

    class Invoker {
        -command Command
        +setCommand(cmd Command) void
        +invoke() void
    }

    Client --> Command : creates
    Command <|.. ConcreteCommand1 : implements
    Command <|.. ConcreteCommand2 : implements
    ConcreteCommand1 --> Receiver : delegates to
    ConcreteCommand2 --> Receiver : delegates to
    Invoker --> Command : holds
```

Undo/redo rides on a simple stack of executed commands — the `Invoker` (or a dedicated history object) keeps a `Stack<Command>`; undoing pops the most recent entry and calls its `undo()`:

```
Command history (for undo/redo):
  Stack<Command> history = [cmd1, cmd2, cmd3] <- top
  undo() pops cmd3 and calls cmd3.undo()
```

---

## 6. How It Works

1. **Client creates** a `ConcreteCommand`, injecting the `Receiver` it needs.
2. **Client hands** the command to the `Invoker` (e.g., sets it as a button's action).
3. **Invoker triggers** `command.execute()` when the user clicks/schedules/etc.
4. `execute()` delegates to the `Receiver`'s actual method (e.g., `receiver.action()`).
5. For undo: the command stores state before execution (or knows how to reverse), then `undo()` reverses it.
6. For macro/queue: commands are stored in a list and executed in order.
7. For logging: executed commands are serialized and stored; can be replayed on recovery.

The class diagram above shows *who* is decoupled from *whom*; the sequence below shows those same steps playing out at runtime — the `Invoker` never learns what `execute()` actually does, only that the `Receiver` eventually gets called:

```mermaid
sequenceDiagram
    participant C as Client
    participant Inv as Invoker
    participant Cmd as ConcreteCommand
    participant R as Receiver

    C->>Cmd: new ConcreteCommand(receiver)
    C->>Inv: setCommand(cmd)
    Note over Inv: user clicks / event fires
    Inv->>Cmd: execute()
    Cmd->>Cmd: capture pre-state
    Cmd->>R: action()
    R-->>Cmd: result
    Cmd-->>Inv: done

    Note over Inv,Cmd: later, user requests Undo
    Inv->>Cmd: undo()
    Cmd->>R: reverse(preState)
    R-->>Cmd: reversed
```

**Undo/Redo mechanics:**
```
Execute: push to historyStack, clear redoStack
Undo:    pop from historyStack, call cmd.undo(), push to redoStack
Redo:    pop from redoStack, call cmd.execute(), push to historyStack
```

<!-- clip undo-redo-two-stacks -->

The same push/pop choreography, as a runtime sequence across the two stacks — `execute()` clears the redo stack (a fresh action invalidates any "future" the user had undone into), while `undo()`/`redo()` simply ferry the same command back and forth between stacks:

```mermaid
sequenceDiagram
    participant Inv as Invoker
    participant U as UndoStack
    participant Rd as RedoStack
    participant Cmd as Command

    Note over Inv,Rd: execute(cmd)
    Inv->>Cmd: execute()
    Inv->>U: push(cmd)
    Inv->>Rd: clear()

    Note over Inv,Rd: undo()
    Inv->>U: pop() returns cmd
    Inv->>Cmd: undo()
    Inv->>Rd: push(cmd)

    Note over Inv,Rd: redo()
    Inv->>Rd: pop() returns cmd
    Inv->>Cmd: execute()
    Inv->>U: push(cmd)
```

---

## 7. Key Components

| Component | Role |
|-----------|------|
| **Command** | Interface with `execute()` and optionally `undo()` |
| **ConcreteCommand** | Implements Command; holds receiver reference; stores pre-execution state for undo |
| **Receiver** | The object that performs the actual work when `execute()` is called |
| **Invoker** | Triggers the command; may queue, log, or sequence commands |
| **Client** | Creates and configures commands; links commands to receivers and invokers |
| **Command History** | Stack used by invoker to support undo/redo |

---

## 8. When to Use

- **Undo/Redo functionality** — text editors, drawing tools, IDEs.
- **Transaction management** — database operations that must be atomic and reversible.
- **Task queues and schedulers** — commands are queued for deferred or async execution.
- **Macro recording** — record user actions and replay them.
- **Audit logging** — store every command executed for later review or replay.
- **Parameterizable UI** — toolbar buttons, menu items, keyboard shortcuts all need the same operation.
- **Remote execution** — serialize commands and send over a network; the remote system deserializes and executes.
- **Wizard/multi-step workflows** — each step is a command; "Back" undoes the previous step.
- **Progress tracking** — track which operations have been executed and their results.

**Concrete examples:**
- Java's `Runnable`/`Callable` interfaces are Commands.
- Java's `java.awt.event.ActionListener` is a Command.
- Spring Batch `ItemProcessor` steps.
- Database migration tools (Flyway, Liquibase) — each migration is a Command with up/down.

---

## 9. When NOT to Use

- **Simple one-shot operations** — if there's no need for undo, queueing, or parameterization, direct method calls are cleaner.
- **Performance-critical code** — the extra object allocation per operation adds overhead.
- **When undo is trivial** — if the operation is naturally reversible without storing state, Command adds overhead.
- **Stateless operations** — if the operation has no side effects and doesn't need logging/queuing, use a simple lambda.
- **When the receiver IS the command** — if the invoker already knows the receiver, the pattern adds no value.

---

## 10. Pros

- **Decouples invoker from receiver** — UI elements don't know what they're invoking or on whom.
- **Supports undo/redo** — history stack enables unlimited undo with clean semantics.
- **Enables queuing and scheduling** — commands can be stored and executed later, in order or on a schedule.
- **Supports logging and audit trails** — commands can be serialized before execution.
- **Enables macro/composite commands** — a MacroCommand contains a list of commands and executes them all.
- **Single Responsibility Principle** — operation logic lives in the command, not in the invoker.
- **Open/Closed Principle** — adding a new operation is a new Command class, no changes to invoker.
- **Testability** — commands can be tested independently from invoker and receiver.

---

## 11. Cons

- **Class explosion** — every operation becomes a class; complex applications may have hundreds of command classes.
- **Complexity overhead** — for simple operations without undo/queue needs, the pattern is overkill.
- **State management for undo is tricky** — commands must capture enough state before executing to reverse the operation correctly.
- **Memory usage** — a long history stack with large state snapshots consumes memory.
- **Command ordering issues** — if commands have dependencies, the invoker must manage ordering.
- **Not always reversible** — some operations (like external API calls, emails sent) cannot be truly undone.
- **Temporal coupling risk** — if a command's receiver state changes between creation and execution, the command may be stale.

---

## 12. Tradeoffs

| You Gain | You Lose |
|----------|----------|
| Undo/redo support | Extra classes per operation |
| Decoupled invoker/receiver | Higher memory usage (history stack) |
| Queuing and scheduling | Complexity in state capture for undo |
| Audit logging capability | Performance overhead per operation |
| Macro/composite commands | Potential for stale command state |
| Testable, isolated operations | Harder to see the full flow at a glance |

---

## 13. Common Pitfalls

1. **Not capturing pre-execution state** — `undo()` is useless if the command didn't save the original state before `execute()` mutated it.

2. **Confusing Command with Strategy** — Strategy replaces an algorithm. Command encapsulates an operation. A command has `execute()` + `undo()`; a strategy just has one method.

3. **Receiver doing too much** — commands should be thin wrappers; the receiver holds business logic. If commands are fat with logic, they become untestable.

4. **Unlimited undo history** — cap the history stack size to avoid memory leaks in long-running applications.

5. **Not clearing redo stack on new execute** — after a new command executes, the redo stack must be cleared. Otherwise, redoing a "future" that no longer applies creates inconsistency.

6. **Forgetting thread safety on the history stack** — if commands are executed on multiple threads, the history stack needs synchronization.

7. **Irreversible side effects** — commands that send emails or charge credit cards cannot be undone. The `undo()` method must compensate (send cancellation email, issue refund) rather than truly reverse.

8. **Composite command partial failure** — if a MacroCommand fails halfway, you need to undo the already-executed sub-commands. This is essentially a transaction — handle it explicitly.

---

## 14. Real-World Usage

### Production Scenario: Collaborative Document Editor — Undo/Redo Command Log (100k ops/hour)

A collaborative document editor processes 100,000 edit operations per hour from concurrent users.
Every operation — insert text, delete text, apply bold, change font size — is a Command object
persisted to an append-only command log. Undo replays the log in reverse (calling `undo()` on
each command); redo replays forward (calling `execute()` again). Commands are compacted after
1,000 entries per document to prevent unbounded memory growth.

At 100k ops/hour across 10,000 active documents, average 10 ops/hour per document. Each Command
object is ~200 bytes in memory (text snapshot + metadata); a 1,000-command log per document costs
~200 KB. Compaction reduces this to the net document state (typically < 10 KB).

**Scale numbers:**
- 100,000 edit operations/hour = ~28 ops/sec sustained
- Command object size: ~200 bytes (text delta + position + userId + timestamp)
- Undo/redo response time: < 5 ms (local log replay, no network)
- Command log compaction trigger: every 1,000 commands (reduces 200 KB to < 10 KB net state)
- Spring `@Async` task executor: `Callable` commands submitted to `ThreadPoolTaskExecutor`
  achieve 10,000 concurrent background tasks at < 2 ms dispatch latency

**Collaborative Editor — Command Log Architecture.** A keystroke becomes a Command via the factory; the Invoker drives `execute()`/`undo()` against the `DocumentEditor` while holding the bounded undo/redo stacks (ring buffer, max 1,000); every applied command is appended to a Redis-backed log compacted every 1,000 entries:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    K(["User Keystroke"]) --> F("CommandFactory<br/>creates Insert / Delete / Format Command")
    F --> I("CommandInvoker<br/>executeStack + redoStack<br/>ring buffer, max 1000")
    I -->|"execute(cmd)"| E("cmd.execute triggers<br/>DocumentEditor.applyDelta")
    I -->|"undo()"| U("cmd.undo triggers<br/>DocumentEditor.revertDelta")
    I --> L
    L@{ icon: "logos:redis", form: "square", label: "CommandLog (Redis)<br/>append-only, score = seq#", pos: "b", h: 44 }

    class K io
    class F mathOp
    class I base
    class E train
    class U train
```

```java
// Java 25 LTS — Command interface and concrete implementations
// Collaborative document editor undo/redo

public interface DocumentCommand {
    void execute(DocumentEditor editor);
    void undo(DocumentEditor editor);
    String commandId();    // UUID for log deduplication
}

public final class InsertTextCommand implements DocumentCommand {

    private final int position;
    private final String text;
    private final String commandId;
    private final String userId;

    public InsertTextCommand(int position, String text, String userId) {
        this.position = position;
        this.text = text;
        this.commandId = UUID.randomUUID().toString();
        this.userId = userId;
    }

    @Override
    public void execute(DocumentEditor editor) {
        editor.insert(position, text);
    }

    @Override
    public void undo(DocumentEditor editor) {
        editor.delete(position, text.length());
        // right only while this is the newest edit: when another user has inserted text
        // before `position`, shift it first (operational transformation)
    }

    @Override public String commandId() { return commandId; }
}

// CommandInvoker — manages execute/undo/redo stacks
public class DocumentCommandInvoker {

    private static final int MAX_HISTORY = 1_000;

    // ArrayDeque as a bounded ring buffer. push() == addFirst(), so the NEWEST
    // command is at the head and the OLDEST is at the tail -- evict with pollLast().
    // (The constructor arg is only an initial capacity; the size check below is what bounds it.)
    private final Deque<DocumentCommand> undoStack = new ArrayDeque<>(MAX_HISTORY);
    private final Deque<DocumentCommand> redoStack = new ArrayDeque<>();
    private final DocumentEditor editor;

    public DocumentCommandInvoker(DocumentEditor editor) {
        this.editor = editor;
    }

    public void execute(DocumentCommand cmd) {
        if (undoStack.size() == MAX_HISTORY) {
            undoStack.pollLast();   // compact: discard OLDEST (tail), not the newest
        }
        cmd.execute(editor);
        undoStack.push(cmd);
        redoStack.clear();  // new command invalidates redo future
    }

    public void undo() {
        if (undoStack.isEmpty()) return;
        DocumentCommand cmd = undoStack.pop();
        cmd.undo(editor);
        redoStack.push(cmd);
    }

    public void redo() {
        if (redoStack.isEmpty()) return;
        DocumentCommand cmd = redoStack.pop();
        cmd.execute(editor);
        undoStack.push(cmd);
    }
}
```

```java
// Java 25 LTS — Spring @Async + Callable as Command pattern
// Background export job using Callable (Command with return value)

@Service
public class DocumentExportService {

    private final ThreadPoolTaskExecutor executor;

    public DocumentExportService(ThreadPoolTaskExecutor executor) {
        this.executor = executor;
    }

    // Callable<ExportResult> IS a Command — encapsulates the "export document" request
    public Future<ExportResult> submitExport(String documentId, ExportFormat format) {
        Callable<ExportResult> exportCommand = () -> {
            byte[] bytes = renderDocument(documentId, format);
            return new ExportResult(documentId, bytes, format);
        };
        return executor.submit(exportCommand);  // Callable dispatched as a task command
    }
}
```

### Famous Codebase Usages

- **`java.lang.Runnable`**: the minimal Command interface — `run()` is `execute()`. Used by
  `Thread`, `ExecutorService.execute(Runnable)`, `CompletableFuture.runAsync()`.
- **`java.util.concurrent.Callable<V>`**: Command with a return value and checked exception.
  `ExecutorService.submit(Callable)` returns a `Future<V>` — queuing and async execution of commands.
- **`javax.swing.Action`** (`javax.swing`): extends `ActionListener`; carries name, icon,
  enabled/disabled state — a full Command object wired to a menu item or toolbar button.
- **Spring Batch `Step`**: each `Step` (comprising `ItemReader`, `ItemProcessor`, `ItemWriter`)
  is a Command object composed into a `Job`; supports restart, skip, retry — built-in undo analogue.
- **Spring Integration `MessageHandler`**: `handleMessage(Message<?>)` is a Command that processes
  a queued message; handlers compose into integration flows.
- **Flyway / Liquibase migrations**: each migration is a Command with a forward step and an
  inverse — Liquibase `rollback` blocks, and Flyway's `U`-prefixed undo migrations (a paid
  Redgate Flyway feature, hand-written per `V` migration) — the canonical enterprise undo pattern.

---

### Anti-Pattern 1: Command Without Pre-State — Undo Impossible

```java
// BROKEN — DeleteTextCommand does not record what text was deleted.
// After execute(), the deleted text is gone from the editor; undo() cannot restore it.

public class DeleteTextCommand implements DocumentCommand {
    private final int position;
    private final int length;
    private final String commandId = UUID.randomUUID().toString();

    public DeleteTextCommand(int position, int length) {
        this.position = position;
        this.length = length;
    }

    @Override public String commandId() { return commandId; }

    @Override
    public void execute(DocumentEditor editor) {
        editor.delete(position, length);  // text is gone — not stored anywhere
    }

    @Override
    public void undo(DocumentEditor editor) {
        // IMPOSSIBLE — we do not know what text to re-insert
        throw new UnsupportedOperationException("undo not implemented");
    }
}
```

```java
// FIX — capture the deleted text (pre-state) inside the command before executing.
// Command is now a self-contained snapshot: execute + undo are fully symmetric.

public final class DeleteTextCommand implements DocumentCommand {
    private final int position;
    private final int length;
    private final String commandId = UUID.randomUUID().toString();
    private String deletedText;  // captured during execute(), used in undo()

    public DeleteTextCommand(int position, int length) {
        this.position = position;
        this.length = length;
    }

    @Override
    public void execute(DocumentEditor editor) {
        deletedText = editor.getText(position, length);  // snapshot pre-state first
        editor.delete(position, length);
    }

    @Override
    public void undo(DocumentEditor editor) {
        editor.insert(position, deletedText);   // restore using captured pre-state
    }

    @Override public String commandId() { return commandId; }
}
```

---

### Anti-Pattern 2: Fat Command with Business Logic (500-line execute())

```java
// BROKEN — Command implements 500 lines of business logic inline.
// Unit-testing requires constructing the entire command with all its dependencies.
// The Command layer now owns domain rules that belong in a domain service.

public class ProcessOrderCommand implements DocumentCommand {
    private final Order order;
    private final InventoryService inventory;
    private final BillingService billing;
    private final NotificationService notifications;
    // ...

    @Override
    public void execute(DocumentEditor ignored) {
        // 500 lines: validate order, check inventory, reserve stock, charge card,
        // send email, update analytics, trigger fulfillment...
        // This is a domain service disguised as a Command.
    }
}
```

```java
// FIX — Command is a thin dispatcher that delegates to a domain service.
// Business logic lives in OrderFulfillmentService (unit-testable without Command).
// Command's job: record intent, capture pre-state for undo, delegate to service.

public final class ProcessOrderCommand implements DocumentCommand {
    private final String orderId;
    private final String commandId = UUID.randomUUID().toString();
    private OrderSnapshot preState;  // for undo

    // Injected via constructor, not created inside Command
    private final OrderFulfillmentService fulfillmentService;

    public ProcessOrderCommand(String orderId, OrderFulfillmentService fulfillmentService) {
        this.orderId = orderId;
        this.fulfillmentService = fulfillmentService;
    }

    @Override
    public void execute(DocumentEditor editor) {
        preState = fulfillmentService.snapshot(orderId);  // capture before mutation
        fulfillmentService.fulfill(orderId);              // delegate — 1 line
    }

    @Override
    public void undo(DocumentEditor editor) {
        fulfillmentService.restore(orderId, preState);
    }

    @Override public String commandId() { return commandId; }
}
```

---

### Anti-Pattern 3: Command Log Growing Unbounded in Memory

```java
// BROKEN — ArrayList accumulates all commands ever executed.
// A long-lived session with 10,000 edits holds 10,000 Command objects (~2 MB).
// Nothing is ever evicted, so an invoker that sees the full 100k ops/hour stream
// holds 2.4M commands (~480 MB) after one day and keeps growing until OOM.

public class DocumentCommandInvoker {
    private final List<DocumentCommand> history = new ArrayList<>();  // unbounded

    public void execute(DocumentCommand cmd) {
        cmd.execute(editor);
        history.add(cmd);  // grows forever — OOM risk in long sessions
    }
}
```

```java
// FIX — ring buffer capped at MAX_HISTORY; compact to a snapshot when full.
// Users rarely need more than 50 undo steps; 1000 is a generous upper bound.

public class DocumentCommandInvoker {
    private static final int MAX_HISTORY = 1_000;
    private final Deque<DocumentCommand> undoStack = new ArrayDeque<>(MAX_HISTORY);
    private final SnapshotService snapshotService;

    public void execute(DocumentCommand cmd) {
        if (undoStack.size() == MAX_HISTORY) {
            undoStack.pollLast();   // evict oldest command (tail; push() adds at the head)
            // Optionally: trigger async snapshot so oldest state is still recoverable from DB
            snapshotService.persistSnapshotAsync(documentId, currentState());
        }
        cmd.execute(editor);
        undoStack.push(cmd);
    }
}
```

---

### Performance and Correctness Numbers

| Metric | Value |
|---|---|
| Command object allocation | ~200 bytes (text delta + 2 String fields + UUID) |
| Undo/redo latency (in-memory) | < 5 ms for 1,000-command log |
| Command log compaction (1,000 cmds) | 200 KB -> < 10 KB net document state |
| Spring Callable dispatch latency | < 2 ms to `ThreadPoolTaskExecutor` queue |
| Flyway undo migrations | hand-written `U`-prefixed scripts; a paid Redgate Flyway Teams or Enterprise feature |

### Migration Story

**Move TO Command when:**
- You need undo/redo — Command is the canonical pattern for reversible operations.
- You need deferred execution, queuing, or scheduling of operations.
- You want to log all user actions for audit trails or replay (event sourcing).

**Move AWAY FROM Command when:**
- Operations are fire-and-forget with no undo requirement — `Runnable` suffices.
- The "undo" requirement is actually database rollback — use `@Transactional` instead.
- Command objects become large because they capture too much pre-state — consider
  Memento as a separate pattern to handle state snapshots, and keep Commands thin.

---

## 15. Comparison with Similar Patterns

Side-by-side comparison: [Chain of Responsibility vs Command](../../pattern_comparisons/ChainOfResponsibility_vs_Command.md) and [Command vs Strategy](../../pattern_comparisons/Command_vs_Strategy.md).

| Pattern | Key Difference |
|---------|---------------|
| **Strategy** | Strategy replaces an interchangeable algorithm (how to do something). Command encapsulates a complete request (what to do, to whom, and how to undo). |
| **Chain of Responsibility** | CoR routes a request to the right handler. Command encapsulates the request itself. They are complementary: CoR can route Command objects. |
| **[Memento](../memento/memento.md)** | Memento captures state for undo. Command captures the operation for undo. They work together — Command triggers an action, Memento saves state to reverse it. |
| **Observer** | Observer notifies multiple listeners reactively. Command is a proactive, parameterizable action request. |
| **Template Method** | Template Method defines algorithm steps in a base class. Command encapsulates a single operation without constraining its internal structure. |
| **Composite** | MacroCommand is a Composite applied to the Command pattern — a Command composed of other Commands. |

---

## 16. Interview Questions with Answers

### Common interview questions

**Q: What is the Command pattern? When would you use it?**
**Short:** Command encapsulates an operation as an object, enabling undo/redo, queuing, and macro recording.
A: Command encapsulates an operation as an object. Use it when you need undo/redo, operation queuing, macro recording, or to decouple invokers from receivers.

**Q: How does Command support undo/redo?**
**Short:** A history stack of executed commands enables undo by calling undo() and redo by re-executing.
A: The command stores pre-execution state (or the inverse operation). A history stack tracks executed commands. Undo pops the stack and calls `undo()`; redo re-executes.

**Q: What's the difference between Command and Strategy?**
**Short:** Strategy swaps a single interchangeable algorithm, while Command is a complete, reversible request object.
A: Strategy replaces a single interchangeable algorithm. Command is a complete request object — it knows the receiver, the operation, and how to reverse it. A Strategy changes how; a Command records what happened.

**Q: Is `Runnable` a Command?**
**Short:** Yes, `Runnable` is the simplest Command, with no return value and no undo support.
A: Yes — `Runnable` is the simplest possible Command with no return value and no undo. It decouples the executor (thread pool) from the operation.

**Q: How do you handle commands that can't be undone?**
**Short:** Irreversible commands use a compensating transaction, like sending a cancellation instead of unsending the original.
A: Use compensating transactions. The `undo()` method issues a compensating action (e.g., send a cancellation email instead of unsending the original). Document which commands are irreversible.

**Q: How do Command and Memento work together for undo?**
**Short:** Command captures what action happened while Memento captures the state needed to reverse it.
A: Command encapsulates the operation (what was done and to whom); Memento captures the state needed to reverse it. A typical flow: before `execute()` mutates the receiver, the command asks the receiver for a `Memento` (or builds one from the receiver's current fields) and stores it internally; `undo()` then calls `receiver.restore(memento)`. This split keeps the command focused on "what action happened" while the memento focuses on "what state existed before" — for example, `DeleteTextCommand` in a text editor stores the deleted substring (a memento-like snapshot) so `undo()` can re-insert it. Use this combination when the inverse of an operation isn't a simple algebraic inverse (e.g., "delete" has no obvious inverse without remembering what was deleted).

**Q: How would you implement a macro/composite command?**
**Short:** A MacroCommand holds a list of commands, executing them forward and undoing them in reverse order.
A: A `MacroCommand` implements the same `Command` interface but holds a `List<Command>`; its `execute()` iterates and calls `execute()` on each sub-command in order, and its `undo()` iterates in *reverse* order calling `undo()` on each — this is the Composite pattern applied to Command. The tricky part is partial failure: if sub-command 3 of 5 throws during `execute()`, the macro must undo sub-commands 1-2 (which already succeeded) before propagating the error, otherwise the receiver is left in an inconsistent half-applied state. Treat a macro command's `execute()` like a mini-transaction — either all sub-commands apply or none do, from the caller's perspective.

**Q: How is Command used for task queues and job scheduling?**
**Short:** Each queued job is a Command object that a thread pool or message queue executes as the Invoker.
A: Each queued job is a Command object (often a `Runnable` or `Callable`) holding everything needed to perform the work — parameters, target resource references — without the producer needing to know how or when it will run. A `ThreadPoolExecutor` or `BlockingQueue<Runnable>` is the Invoker: producers call `queue.put(command)`, worker threads call `queue.take()` then `command.run()`. This is exactly how `ExecutorService.submit()` works under the hood, and it generalizes to distributed systems — a message on a Kafka topic or SQS queue is a serialized Command that some consumer will eventually execute.

**Q: Is a shared command queue thread-safe? What do you need to watch for?**
**Short:** The queue mechanics are thread-safe, but a shared mutable Command instance reused across submissions is not.
A: A `BlockingQueue` (e.g., `LinkedBlockingQueue`, `ArrayBlockingQueue`) is thread-safe for the queue mechanics itself — `put()`/`take()` handle synchronization and blocking when full/empty — but that does NOT make the Command objects themselves thread-safe. If a command holds mutable shared state (e.g., a reference to a receiver that multiple commands mutate concurrently), you still need synchronization or immutable receivers per command. A common bug is reusing a single mutable `Command` instance across multiple `submit()` calls with different parameters — each submission should get its own immutable command instance, or the queue can hand the same logical operation to two threads with stale/overwritten fields.

**Q: How do you serialize a Command for remote execution, and what breaks if the receiver changes?**
**Short:** A serializable Command carries only primitive data, not live receiver references, and must revalidate preconditions at execution.
A: A serializable Command must capture everything needed to execute remotely as primitive/serializable data — operation type, parameters, target identifiers — *not* live references to receivers, since `Receiver` objects (database connections, services) typically aren't serializable and wouldn't make sense on a different machine anyway. On the receiving side, a `CommandHandler` deserializes the payload, looks up the appropriate local `Receiver` by ID, and invokes the operation — this is exactly the shape of a Kafka/SQS message: `{"type": "ChargeCardCommand", "orderId": "123", "amount": 49.99}`. The danger is temporal coupling: if the command was created against `orderId: 123` when it was in state "PENDING," but by the time a consumer processes it the order has moved to "CANCELLED," blindly executing the command produces an inconsistent result — handlers must re-validate preconditions at execution time, not just at creation time, because serialized commands can sit in a queue for an arbitrarily long time before execution.

**Q: When is Command the wrong pattern, and what does it cost to unwind once it is in a codebase?**
**Short:** Command is wrong when nothing ever needs to defer, queue, undo, or log the call, and unwinding it means inlining every class back into its caller.
A: Command is the wrong choice when the operation is invoked immediately, exactly once, from one place, and nobody needs to store, replay, or reverse it — then a plain method call says the same thing with one class instead of three. The tell that you over-applied it is a command class whose `execute()` body is a single delegating line and whose only caller constructs it and immediately runs it; you have added an allocation, an indirection, and a file for no capability. Unwinding is genuinely expensive because the pattern is viral: every call site now speaks in command objects, any persisted queue or undo history holds serialized commands, and the invoker's logging, retry, and metrics are all keyed on the command type. Adopt Command when you can name the second capability it buys — a queue, an undo stack, an audit log, a retry — and stay with direct calls until then.

**Q: How is a Command object different from an event in event sourcing or CQRS?**
**Short:** A command is an imperative request that can still be rejected, while an event is an immutable past-tense fact that already happened.
A: A command is a request in the imperative mood — `PlaceOrder`, `CancelShipment` — addressed to one handler, validated on arrival, and legitimately refusable; an event is a statement in the past tense — `OrderPlaced`, `ShipmentCancelled` — that records something already true, is broadcast to any number of subscribers, and cannot be rejected because it is history. The practical consequences differ sharply: a command may be retried and so needs idempotency keys, whereas an event is appended once and replayed forever, which means an event's schema must stay readable by future code while a command's can change with its single handler. Mixing the two is a common design error — persisting commands as the source of truth means a replay re-runs validation against today's rules and can produce a different history. Use Command for the in-process invoker/undo machinery this pattern is about, and use events when the record itself is the system of record.

**Q: What invalidates a redo stack, and why must executing a new command clear it?**
**Short:** Any new command executed after an undo clears the redo stack, because the redone states no longer follow from the current one.
A: Executing a fresh command after one or more undos must discard the redo stack, because redo entries are only meaningful as a continuation of the state they were undone from, and the new command has moved the document to a different state. Skipping this is the classic undo bug: the user undoes a paragraph delete, types something new, presses redo, and the editor replays a deletion against text whose offsets no longer exist, corrupting the document or throwing an index exception. The standard implementation keeps two stacks — `execute` pushes to undo and clears redo, `undo` pops undo and pushes redo, `redo` pops redo and pushes undo — and the clear is the line people forget. The other invalidator is state changed behind the invoker's back, such as a background job editing the same document, so route every mutation through the invoker or accept that undo is unsound.

**Q: What stops an undo history from becoming a memory leak?**
**Short:** Bound the history and store deltas rather than snapshots, since each command pins its receiver and captured state for as long as it is retained.
A: Nothing, unless you bound it, because every retained command holds strong references to its receiver and to whatever state it captured for reversal, so an unbounded history keeps the entire edit history of the session reachable. The cost is dominated by what you capture: a command that snapshots a whole document per keystroke grows linearly in document size times edit count, while one that stores a delta — the inserted text and its offset — stores bytes. Standard mitigations are a fixed-depth deque that discards the oldest entry, coalescing consecutive small commands of the same type into one, and clearing the history at a natural boundary such as save or document close. Choose the depth deliberately and store deltas, and where a full snapshot is unavoidable use a Memento holding an immutable, structurally shared copy rather than a deep clone.

**Q: What happens if the third command inside a macro command fails halfway through?**
**Short:** The macro must undo the commands it already executed in reverse order, or it leaves the system in a partially applied state.
A: The macro is left partially applied unless it explicitly rolls back, so `MacroCommand.execute()` must track which children succeeded and call `undo()` on them in reverse order when a later child throws. This is a compensating rollback, not a transaction, and it has two holes worth naming in an interview: an irreversible child, such as one that already charged a card or sent an email, cannot be undone and needs its own compensating action, and the rollback itself can fail, which you must log and surface rather than swallow inside the catch block. Ordering matters too — put the reversible, cheap children first and the irreversible ones last, so the most likely failures happen while rollback is still possible. If genuine all-or-nothing semantics are required across a database, use the database's transaction rather than a macro command's best-effort unwind.

---

### Follow-up traps
- Be ready to implement a simple undo/redo stack.
- Know the difference between Command (operation-focused) and Memento (state-focused) for undo.

---

## Cross-Perspective: HLD Connections

**HLD View — Where Command Appears in Distributed Systems**

- **Message queue payloads** — Every message in a queue (Kafka, SQS, RabbitMQ) is a serialized Command: it encapsulates an action, parameters, and metadata (correlation ID, timestamp, retry count). Consumers execute the command; dead-letter queues hold failed commands for inspection.
- **CQRS write side** — Command Query Responsibility Segregation: write operations are explicit Command objects (`PlaceOrderCommand`, `CancelOrderCommand`). The command handler validates, executes, and emits domain events. This separates write intent from query intent cleanly.
- **Saga pattern** — Distributed transactions use Command with compensating commands for rollback. Each saga step is a Command; on failure, compensating Commands (the undo stack) restore consistency across services.
- **Audit log / event sourcing** — Event sourcing stores the complete history of Commands applied to an entity. Replaying the command log from any point reconstructs current state — Command as immutable persistent record.

**Worked in an LLD problem:** [Payment Processor](../../system_design_problems/PaymentProcessor.md) models each partial refund as a `RefundCommand` with its own id, and a command log runs each id at most once, so a retried refund is never paid twice.

---

## 17. Best Practices

1. **Capture state before mutation in `execute()`** — save everything needed to reverse the operation before changing receiver state.
2. **Clear redo stack on new execute** — a new operation invalidates the redo history.
3. **Cap history stack size** — prevent memory leaks with a bounded deque (e.g., max 100 entries).
4. **Keep commands thin** — delegate actual work to the receiver; commands are coordinators, not implementors.
5. **Use `Runnable`/`Callable` for simple cases** — don't create a custom `Command` interface when Java's built-in interfaces suffice.
6. **Make commands serializable for persistence** — if you need crash recovery, commands must be serializable to disk before execution.
7. **Separate Command from MacroCommand** — use the Composite pattern for macro commands rather than nesting command logic.
8. **Thread safety** — if commands are shared across threads, make them immutable after creation.
9. **Log commands before execution** — for audit trails, log before `execute()`, not after (in case execute fails).
10. **Design `undo()` defensively** — `undo()` can be called when the system is in an unexpected state; validate before reversing.

---

## 18. Technologies and Tools

| Technology | What it gives you | When to reach for it |
|-----------|-------------------|---------------------|
| `java.lang.Runnable` / `java.util.concurrent.Callable<V>` | The JDK's Command interface — a parameterless unit of work, with `Callable` adding a return value and checked exceptions | Any in-process deferred execution; the default choice before writing a custom `Command` interface |
| `ExecutorService` (including `Executors.newVirtualThreadPerTaskExecutor()`, Java 21+) | The Invoker: queues Commands, runs them on a pool, returns a `Future` handle | Asynchronous or throttled command execution inside one JVM |
| `javax.swing.undo.UndoManager` + `UndoableEdit` | A ready-made undo/redo stack with edit coalescing (`addEdit` / `replaceEdit`) | Desktop editors — do not hand-roll the caretaker |
| Quartz `Job` + `JobDetail` + `JobDataMap` | A Command with serializable parameters, durable storage, and cron/misfire scheduling | Scheduled or persisted commands that must survive a restart |
| Spring `@Async` + `ApplicationEventPublisher` | Method-level command dispatch onto a `TaskExecutor` without a Command class per operation | Fire-and-forget side effects inside a Spring application |
| Kafka / RabbitMQ / AWS SQS | The Command serialized and sent across a process boundary; the broker is the queue, the consumer is the receiver | Commands that must be durable, retried, or handled by another service |
| Axon Framework | An explicit command bus with `@CommandHandler`, routing, and an event-sourced aggregate model | CQRS systems where commands, events, and aggregates are first-class |
| Spring Batch `Tasklet` / `Step` | A restartable Command with transaction boundaries and execution metadata in the job repository | Batch operations that need checkpointing and rerun-from-failure |
| `java.util.function.Consumer` / `Supplier` | A lambda as a Command when there is no undo and no metadata to carry | Small, stateless commands — avoids a class per operation |

Two practical notes. Undo is the feature that forces a real `Command` interface: a `Runnable` has nowhere to store the inverse operation or the pre-execution state, so once you need `undo()` you need your own type. And the moment a command crosses a process boundary it becomes a message contract — version it, keep it serializable, and never put a live object reference in it.
