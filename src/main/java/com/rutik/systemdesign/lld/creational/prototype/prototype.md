# Prototype Pattern

## 1. Pattern Name & Category

**Name:** Prototype
**Category:** Creational (GoF)
**GoF Classification:** Gang of Four — Creational Design Pattern
**Book Reference:** "Design Patterns: Elements of Reusable Object-Oriented Software" (Gamma et al., 1994)

---

## 2. Intent

Specify the kinds of objects to create using a prototypical instance, and create new objects by copying (cloning) this prototype — avoiding the cost of constructing from scratch and decoupling client code from concrete classes.

---

## Intuition

> **One-line analogy**: Prototype is like a Xerox machine — instead of hand-crafting a new document from scratch, you copy an existing one and make modifications. The original stays intact.

**Mental model**: When object creation is expensive (database queries, complex initialization) or you want to decouple client code from concrete classes, you clone an existing "prototype" object instead of creating from scratch. The prototype knows how to clone itself (implements `clone()`). The client just asks for a copy without knowing the object's class.

**Why it matters**: Prototype shines for objects with expensive initialization (game entities, UI configurations). Instead of re-running expensive setup, you create one prototype and clone it for each new instance. It's also used in prototype registries where you register named prototypes and clone them by name.

**Key insight**: The key distinction is deep vs. shallow copy — shallow copy shares nested object references (changes to one affect others); deep copy creates independent copies of everything. Always clarify which semantics you need before implementing clone().

---

## 3. Problem Statement

### The Core Problem
Creating objects is sometimes expensive — not just in CPU time, but in the sense of complexity: loading from a database, running computation, connecting to a remote service, or resolving a deeply configured object graph. If you need many objects that are largely similar (differing only in a few fields), constructing each one from scratch is wasteful.

Additionally, in some systems the client code should not need to know the concrete class of the object it is working with. Using `new ConcreteClass()` ties the client to a specific type. If the client only knows the interface, it cannot call `new`.

### The Scenario
You are building a 2D game with hundreds of enemy units. Each enemy has:
- A sprite loaded from disk (expensive: 50ms per load)
- A physics body initialized from configuration (expensive: database lookup)
- A behavior tree compiled from a script (expensive: parsing + compilation)
- A handful of runtime fields: position, health, id (cheap to vary)

Creating 500 enemy units by constructing each from scratch = 25 seconds of loading. Instead, you create one fully-initialized `EnemyPrototype` (load once = 50ms), then clone it 500 times (each clone: copy fields = microseconds), adjusting position and health per clone. Total: 50ms + negligible.

### What We Need
1. A way to copy a pre-built, expensive object cheaply.
2. The copy must be independent of the original — mutating the copy must not affect the original (and vice versa).
3. Client code should clone without knowing the concrete class.
4. A registry to hold named prototypes that clients can clone by name.

---

## 4. Solution

Define a `Prototype` interface with a `clone()` method. Each concrete class implements `clone()` to return a copy of itself. Clients call `prototype.clone()` instead of `new ConcreteClass()`. An optional `PrototypeRegistry` stores pre-configured named prototypes; clients request a clone by name without knowing the underlying type.

---

## 5. UML Structure

```mermaid
classDiagram
    class Prototype {
        <<interface>>
        +clone() Prototype
    }
    class ConcretePrototypeA {
        -fieldA
        -nested Config
        +clone() ConcretePrototypeA
    }
    class ConcretePrototypeB {
        -fieldX
        -items List
        +clone() ConcretePrototypeB
    }
    class PrototypeRegistry {
        -registry Map~String, Prototype~
        +register(key, proto)
        +getClone(key) Prototype
    }
    class Client {
        +main()
    }
    Prototype <|.. ConcretePrototypeA : implements
    Prototype <|.. ConcretePrototypeB : implements
    PrototypeRegistry "1" o-- "*" Prototype : stores originals
    Client ..> PrototypeRegistry : getClone(key)
```

**Relationships:**
- `ConcretePrototype` implements `Prototype` and returns a copy of itself from `clone()`.
- `PrototypeRegistry` stores prototypes keyed by name; returns clones, not the originals.
- `Client` codes to the `Prototype` interface — it never calls `new ConcretePrototype()`.

---

## 6. Shallow Copy vs Deep Copy

This is the most important concept in the Prototype pattern and the most common source of bugs.

### Shallow Copy
Copies all field values as-is. For primitive types and immutable objects (e.g., `String`, `Integer`), this is safe. For mutable reference types (e.g., `List`, `HashMap`, custom objects), the copy and the original share the same nested object reference.

```
Original:   [ name="Enemy" | health=100 | config ──────────> Config{speed=5} ]
Shallow:    [ name="Enemy" | health=100 | config ──────────> Config{speed=5} ]
                                                              (SAME OBJECT)
```

**Consequence:** If the clone mutates `config.speed`, the original also sees the change.

### Deep Copy
Recursively copies all nested objects. Each level of the object graph produces a fresh, independent copy.

```
Original:   [ name="Enemy" | health=100 | config ──────────> Config{speed=5} ]
Deep:       [ name="Enemy" | health=100 | config ──────────> Config{speed=5} ]
                                                              (DIFFERENT OBJECT, same values)
```

**Consequence:** Mutations to the clone's `config` are fully isolated from the original.

### Summary Table

| Aspect | Shallow Copy | Deep Copy |
|--------|-------------|-----------|
| Primitives / immutables | Copied by value — safe | Copied by value — same |
| Mutable nested objects | Shared reference — DANGEROUS | New independent copy — safe |
| Performance | Fast — no recursion | Slower — allocates new objects at each level |
| Implementation | Copy each field directly | Copy constructor / recursive clone at every level |
| When to use | No mutable nested state, or nested objects are intentionally shared | Nested objects must be independent between clone and original |

---

## 7. Key Components

| Component | Role |
|-----------|------|
| **Prototype** | Interface (or abstract class) declaring `clone()`. Clients depend on this interface — never on concrete types. |
| **ConcretePrototype** | Implements `clone()`. Decides whether to do a shallow or deep copy. Keeps intrinsic expensive state; lets client vary extrinsic state after cloning. |
| **PrototypeRegistry** | Optional map of name → prototype. Provides `getClone(key)` — clients request copies by name without knowing the concrete class. Stores the originals and always returns clones, never the originals themselves. |
| **Client** | Calls `clone()` on a Prototype (obtained from the registry or directly) instead of `new ConcreteClass()`. Customizes the clone after creation. |

---

## 8. Pros

- **Performance**: Cloning a pre-initialized object is orders of magnitude cheaper than re-constructing from scratch when construction involves I/O, computation, or network calls.
- **Decouples client from concrete classes**: The client calls `prototype.clone()` and gets back a `Prototype`. It never needs to import or reference the concrete class.
- **Reduces subclassing**: Without Prototype, adding a new object configuration requires a new subclass or a new factory. With Prototype, you just register a new pre-configured instance.
- **Runtime object composition**: New "types" can be added to the registry at runtime by registering new prototypes — no recompilation.
- **Preserves complex initialization**: The prototype carries the result of expensive setup. Clones inherit this fully-initialized state.

---

## 9. Cons

- **Deep copy complexity**: Implementing a correct deep clone for a deeply nested, circular, or polymorphic object graph is non-trivial and error-prone.
- **Cloning breaks encapsulation**: The `clone()` method must access all private fields of its own class (and nested classes). This couples the implementation to its own internals.
- **Circular references require careful handling**: If object A references object B and B references A, a naive recursive deep clone loops infinitely. You need a visited-set to break cycles.
- **`java.lang.Cloneable` is broken in Java**: `Cloneable` is a marker interface that doesn't declare `clone()`. The `protected Object.clone()` it enables does a field-by-field shallow copy, and throws the checked `CloneNotSupportedException` when the class does *not* implement `Cloneable`. This is a notorious Java design mistake — prefer a custom `Prototype` interface with explicit copy constructors.
- **Hidden shared state**: A shallow clone looks independent but isn't. Bugs from accidentally shared nested objects can be subtle and hard to trace.

---

## 10. Tradeoffs

| You Gain | You Lose |
|----------|----------|
| Fast creation of similar objects | Deep copy implementation complexity |
| Decoupling from concrete classes | Risk of accidental shared state (shallow copy) |
| Dynamic "types" via registry | `clone()` breaks encapsulation |
| Preservation of expensive initialization | Circular reference handling burden |
| Runtime extensibility via registration | `java.lang.Cloneable` API is awkward |

---

## 11. Common Pitfalls

1. **Shallow copy when deep copy is needed**: The most common Prototype bug. If any mutable nested object is shared between the clone and the original, mutations in one unexpectedly affect the other. Always audit every field type when implementing `clone()`.

2. **Using `java.lang.Cloneable` and `Object.clone()`**: Java's built-in mechanism is notorious: the interface declares no methods, `Object.clone()` does a shallow copy, and calling it on a non-`Cloneable` class throws a checked exception. Prefer a custom `Prototype` interface with a copy constructor at each level.

3. **Cloning mutable collections without copying their contents**: `new ArrayList<>(original.list)` copies the list structure but not the elements inside it. If list elements are mutable objects, mutating them in the clone still affects the original.

4. **Registry returns the original instead of a clone**: If `PrototypeRegistry.getClone()` accidentally returns `registry.get(key)` instead of `registry.get(key).clone()`, all callers share the same object — the registry defeats itself.

5. **Circular references in deep clone**: Object A → Object B → Object A. A naive deep clone recurses infinitely. Use an `IdentityHashMap` to track already-cloned objects.

6. **Not implementing `clone()` in every subclass**: If a subclass adds a mutable field and forgets to override `clone()`, the base class `clone()` runs. The result still has the correct runtime type and the field is still populated — `Object.clone()` allocates an object of the runtime class and copies every field — but the new field is copied *by reference*, so original and clone silently share it.

---

## 12. When to Use / When NOT to Use

### When to Use

- **Object creation is expensive**: Loading from DB, disk, network; complex computation; large initialization graphs.
- **Many similar objects needed**: Game units, document templates, UI component configurations — where objects share most state but vary in a few fields.
- **Client should be decoupled from concrete types**: The client only knows the `Prototype` interface; a registry provides the actual objects.
- **Dynamic type configuration at runtime**: New object "variants" are added by registering new prototypes — no new classes needed.
- **Copying state at a point in time**: Snapshot patterns — capture the current state of an object and clone it for undo/redo or comparison.

### When NOT to Use

- **Construction is cheap**: if `new` plus a few setters costs microseconds, a clone saves nothing and adds a copy method that must track every field the class gains. Use a constructor or a Builder.
- **The object is immutable**: a Java `record` or an object with only `final` immutable fields can be shared as-is. Copying it wastes memory; derive variants with a `with`-style method or `toBuilder()` instead.
- **The object graph holds external resources**: a clone of an object that owns a socket, file handle, JDBC `Connection`, or thread cannot duplicate that resource. Two copies end up sharing or double-closing it. Rebuild those objects from configuration.
- **Identity matters**: entities keyed by a database id or a UUID must not be copied with the same identity. If every clone must reset the id, version, and audit fields, a factory that builds a fresh entity is clearer.
- **The graph is deep and cyclic and changes often**: every new mutable field is a new place to forget a deep copy. If the class changes every sprint, the copy method rots faster than the construction cost it saves.

---

## 13. Real-World Examples

### Production Scenario: Game Engine Entity Prefab System (Java Game Server, 500 enemy spawns/sec)

A Java-based multiplayer game server (similar to Minecraft's server or a mobile MOBA backend) must
spawn hundreds of entity instances per second. Each entity type (Archer, Warrior, Dragon) has:
- A loaded sprite atlas (expensive: 20–80ms disk I/O per entity type)
- A behavior tree compiled from a DSL script (expensive: 5–15ms parse + compile)
- Physics body properties loaded from a configuration database (expensive: 10–30ms DB query)
- Per-instance fields: position, health, unique ID (cheap: nanosecond assignment)

Without Prototype: spawning 500 Archers = 500 × (20ms + 10ms + 10ms) = 20 seconds of loading.
With Prototype: load once (40ms total), clone 500 times (< 1 microsecond each) = 40ms total.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph SU["Startup on the Game Server JVM, one-time cost"]
        direction LR
        A("Archer<br/>sprite 20ms<br/>+ AI 10ms<br/>+ DB 10ms")
        W2("Warrior<br/>sprite 30ms<br/>+ AI 12ms<br/>+ DB 8ms")
        D("Dragon<br/>sprite 80ms<br/>+ AI 15ms<br/>+ DB 25ms")
        REG("EntityRegistry<br/>name to prototype map<br/>never mutated")
        A --> REG
        W2 --> REG
        D --> REG
    end

    subgraph RT["Wave: 500 archer spawns per sec"]
        direction LR
        GC(["Clone the archer<br/>getClone('archer')<br/>deep copy, under<br/>1 microsecond"])
        CU("setPosition / setHealth<br/>per-instance customize")
        WM(["worldMap.add(clone)<br/>independent of every other clone"])
        GC --> CU --> WM
    end

    REG --> GC

    class A,W2,D io
    class REG base
    class GC mathOp
    class CU,WM train
```

The 40 ms sprite/AI/DB cost is paid once per entity type at startup; every one of the 500 archer spawns/sec afterward is a sub-microsecond `getClone()` off the registry, never touching disk, AI compilation, or the database again.

### Famous Codebase Usages

| Library / Framework | Prototype Mechanism | Semantics | Version |
|--------------------|--------------------|-----------|---------| 
| `java.util.ArrayList` | `ArrayList.clone()` | Shallow — list structure copied, elements shared | Java 1.2+ |
| `java.util.HashMap` | `HashMap.clone()` | Shallow — map structure copied, keys/values shared | Java 1.2+ |
| `java.util.Properties` | `Properties.clone()` (inherits from Hashtable) | Shallow | Java 1.0+ |
| Spring Framework | `@Scope("prototype")` — `AbstractBeanFactory.doGetBean()` creates a new instance per lookup | Not clone() — new construction per request | Spring 6.x / 7.x |
| Spring Framework | `AbstractBeanDefinition.cloneBeanDefinition()` (abstract; `RootBeanDefinition` returns `new RootBeanDefinition(this)`) — also what `AbstractBeanDefinition.clone()` delegates to | Copy constructor — new definition plus fresh `ConstructorArgumentValues`/`MutablePropertyValues` holders; the values inside are shared, so not a full deep copy | Spring 6.x / 7.x |
| Jackson 2.x | `ObjectMapper.copy()` — new mapper with "same initial configuration"; caches of serializers/deserializers are NOT shared. (Removed in Jackson 3.x.) | Configuration copy, not an object deep-copy | Jackson 2.1+ |
| Netty 4.x | `ByteBuf.copy()` — returns independent copy of buffer data | Deep copy | Netty 4.0+ |

### Production-Grade Code: Game Entity Prototype Registry with Deep Clone (Java 17+)

```java
// Compiles unchanged on the Java 17, 21, and 25 LTS releases.
// Production-grade Prototype pattern for a game entity prefab system.
// Deep clone via copy constructor at every level — avoids java.lang.Cloneable pitfalls.

// ── Mutable nested value objects (must be deep-copied) ──────────────────────────────────────
public final class BehaviorTree {
    private final String scriptSource;
    private final Map<String, Integer> stateVariables; // mutable per-entity state

    public BehaviorTree(String scriptSource, Map<String, Integer> stateVariables) {
        this.scriptSource   = scriptSource;
        this.stateVariables = stateVariables;
    }

    // Copy constructor — deep copies the mutable state map
    public BehaviorTree(BehaviorTree other) {
        this.scriptSource   = other.scriptSource; // String is immutable — safe to share
        this.stateVariables = new HashMap<>(other.stateVariables); // mutable map — must copy
    }

    public void setState(String key, int value) { stateVariables.put(key, value); }
    public int  getState(String key)            { return stateVariables.getOrDefault(key, 0); }
    public String getScriptSource()             { return scriptSource; }
}

public final class PhysicsBody {
    private final float mass;    // immutable after initialization
    private final float width;
    private final float height;
    private float velocityX; // mutable: changes every physics tick
    private float velocityY;

    public PhysicsBody(float mass, float width, float height) {
        this.mass = mass; this.width = width; this.height = height;
    }

    // Copy constructor — copies current velocity state too
    public PhysicsBody(PhysicsBody other) {
        this.mass = other.mass; this.width = other.width; this.height = other.height;
        this.velocityX = other.velocityX; this.velocityY = other.velocityY;
    }

    public void applyVelocity(float dx, float dy) { velocityX += dx; velocityY += dy; }
    public float getVelocityX() { return velocityX; }
}

// ── Prototype interface — preferred over java.lang.Cloneable ────────────────────────────────
public interface EntityPrototype {
    EntityPrototype deepClone(); // explicit name, explicit semantics — no Cloneable ambiguity
}

// ── ConcretePrototype ────────────────────────────────────────────────────────────────────────
public class GameEntity implements EntityPrototype {
    // Intrinsic state: shared across all instances of this entity type (expensive to init)
    private final String     entityType;       // "archer", "warrior", "dragon"
    private final byte[]     spriteAtlas;      // loaded from disk once: 2–20 MB
    private final BehaviorTree behaviorTree;   // compiled AI script — deep-copyable

    // Extrinsic state: unique per instance (cheap to set)
    private       String     instanceId;       // UUID assigned per spawn
    private       int        health;
    private       float      posX;
    private       float      posY;
    private final PhysicsBody physicsBody;     // per-instance physics — deep-copyable

    // Constructor for prototype creation (called once at startup per entity type)
    public GameEntity(String entityType, byte[] spriteAtlas,
                      BehaviorTree behaviorTree, PhysicsBody physicsBody) {
        this.entityType   = entityType;
        this.spriteAtlas  = spriteAtlas;      // shared by design: byte[] IS mutable, so this is
                                              // safe only because nothing ever writes to it
        this.behaviorTree = behaviorTree;
        this.physicsBody  = physicsBody;
        this.instanceId   = "PROTOTYPE";      // prototype is never used as a live entity
        this.health       = 100;
    }

    // Private copy constructor — used only by deepClone()
    private GameEntity(GameEntity other) {
        this.entityType   = other.entityType;       // String immutable — safe to share
        this.spriteAtlas  = other.spriteAtlas;      // byte[] is mutable; shared only under a
                                                    // "never written after load" convention
        this.behaviorTree = new BehaviorTree(other.behaviorTree); // deep copy — mutable state
        this.physicsBody  = new PhysicsBody(other.physicsBody);   // deep copy — mutable velocity
        this.instanceId   = java.util.UUID.randomUUID().toString(); // new identity per clone
        this.health       = other.health;
        this.posX         = other.posX;
        this.posY         = other.posY;
    }

    @Override
    public GameEntity deepClone() {
        return new GameEntity(this); // < 1 microsecond: no I/O, no DB, just field copies
    }

    public void spawn(float x, float y, int health) {
        this.posX   = x;
        this.posY   = y;
        this.health = health;
    }

    public void takeDamage(int dmg) { this.health = Math.max(0, this.health - dmg); }

    public String getEntityType()  { return entityType; }
    public String getInstanceId()  { return instanceId; }
    public int    getHealth()      { return health; }
    public BehaviorTree getBehaviorTree() { return behaviorTree; } // per-clone instance after deepClone()

    @Override
    public String toString() {
        return "GameEntity{type='" + entityType + "', id='" + instanceId
             + "', health=" + health + ", pos=(" + posX + "," + posY + ")}";
    }
}

// ── Prototype Registry ───────────────────────────────────────────────────────────────────────
public class EntityRegistry {
    private final Map<String, EntityPrototype> registry = new ConcurrentHashMap<>();

    // Called once at startup — registers pre-initialized prototypes
    public void register(String key, EntityPrototype prototype) {
        registry.put(key, prototype);
    }

    // Returns a deep clone — caller gets a fully independent entity, never the prototype
    public GameEntity spawn(String type, float x, float y, int health) {
        EntityPrototype proto = registry.get(type);
        if (proto == null) throw new IllegalArgumentException("Unknown entity type: " + type);
        GameEntity clone = (GameEntity) proto.deepClone(); // < 1 microsecond
        clone.spawn(x, y, health);
        return clone;
    }
}

// ── Bootstrap: one-time initialization ──────────────────────────────────────────────────────
public class GameServerBootstrap {
    public EntityRegistry buildRegistry() throws Exception {
        EntityRegistry registry = new EntityRegistry();

        // Load Archer prototype once — 40ms total (disk + compile + DB)
        byte[] archerSprite = Files.readAllBytes(Path.of("sprites/archer.atlas")); // 20ms
        BehaviorTree archerAI = BehaviorTree.compile("scripts/archer.btree");       // 10ms — static factory, implementation elided
        PhysicsBody archerBody = PhysicsBody.fromDatabase("archer");                // 10ms — static factory, implementation elided
        registry.register("archer", new GameEntity("archer", archerSprite, archerAI, archerBody));

        // Load Dragon prototype once — 120ms total
        byte[] dragonSprite = Files.readAllBytes(Path.of("sprites/dragon.atlas"));  // 80ms
        BehaviorTree dragonAI = BehaviorTree.compile("scripts/dragon.btree");        // 15ms — static factory, implementation elided
        PhysicsBody dragonBody = PhysicsBody.fromDatabase("dragon");                 // 25ms — static factory, implementation elided
        registry.register("dragon", new GameEntity("dragon", dragonSprite, dragonAI, dragonBody));

        return registry;
    }
}
```

### Anti-Pattern: Broken Shallow Clone — Shared Mutable State Between Copies

```java
// BROKEN: shallow clone causes all clones to share the same BehaviorTree instance.
// When enemy A takes damage and updates its AI state, enemy B's AI state changes too.
// Classic symptom of this bug shape: every archer in a spawned wave picks the same
// attack target, because all of them share one BehaviorTree instance.

public class BrokenGameEntity implements Cloneable {
    private final String       entityType;
    private final byte[]       spriteAtlas;
    final BehaviorTree behaviorTree; // package-private so demo code can access directly; MUTABLE — must be deep copied

    private int health;

    public BrokenGameEntity(String entityType, byte[] sprite, BehaviorTree ai) {
        this.entityType   = entityType;
        this.spriteAtlas  = sprite;
        this.behaviorTree = ai;
        this.health       = 100;
    }

    @Override
    public BrokenGameEntity clone() {
        try {
            return (BrokenGameEntity) super.clone(); // shallow copy via Object.clone()
            // BUG: behaviorTree reference is copied, not the object.
            // All clones share ONE BehaviorTree — stateVariables are shared.
        } catch (CloneNotSupportedException e) {
            throw new AssertionError("Cloneable declared but clone failed", e);
        }
    }

    public BehaviorTree getBehaviorTree() { return behaviorTree; } // SHARED across all clones
}

// Demonstration of the bug:
BrokenGameEntity proto = new BrokenGameEntity("archer", sprite, new BehaviorTree("archer.bt",
    new HashMap<>(Map.of("targetId", 0, "aggroRange", 5))));

BrokenGameEntity a1 = proto.clone();
BrokenGameEntity a2 = proto.clone();

a1.behaviorTree.setState("targetId", 42); // archer a1 targets player 42
System.out.println(a2.behaviorTree.getState("targetId")); // prints 42 — BUG: a2 is affected too
```

```java
// FIX: deep copy via copy constructor — each clone gets its own independent BehaviorTree
// Mutation of a1's AI state no longer affects a2 or the prototype.
// (See the production-grade GameEntity above for the complete fix.)

GameEntity proto = new GameEntity("archer", sprite,
    new BehaviorTree("archer.bt", new HashMap<>(Map.of("targetId", 0, "aggroRange", 5))),
    new PhysicsBody(70f, 1.0f, 2.0f));

EntityRegistry registry = new EntityRegistry();
registry.register("archer", proto);

GameEntity a1 = registry.spawn("archer", 10f, 20f, 100);
GameEntity a2 = registry.spawn("archer", 15f, 20f, 100);

a1.getBehaviorTree().setState("targetId", 42);
System.out.println(a2.getBehaviorTree().getState("targetId")); // prints 0 — correct: fully independent
```

### Anti-Pattern 2: Forgetting to Override clone() in a Subclass That Adds Mutable Fields

When a subclass adds new mutable reference fields but does NOT override `clone()`, the inherited
`clone()` from the parent does a shallow copy of those fields — the new mutable fields are shared
between the original and the clone. The clone compiles and runs without any exception (unlike the
common misconception that `Cloneable` inheritance causes a runtime error — `Cloneable` is inherited
just like any interface), but the shared mutable field creates a silent data integrity bug.

This is the same root problem as Anti-Pattern 1 (shared mutable state), but harder to spot because
the subclass author sees `clone()` in the parent and assumes it handles everything. It doesn't — each
subclass must deep-copy its own new mutable fields. Josh Bloch dedicated Effective Java Item 13
("Override clone judiciously") to this exact class of mistakes: "In practice, a class implementing
Cloneable is expected to provide a properly functioning public clone method."

```java
// BROKEN: BaseDocument deep-copies its own tags list — that part is correct.
// But RichDocument adds a mutable List<Annotation> and forgets to override clone().
// The inherited clone() does a shallow copy of annotations — they are SHARED.

import java.util.*;

public class BaseDocument implements Cloneable {
    private String title;
    private List<String> tags; // mutable — BaseDocument correctly deep-copies this

    public BaseDocument(String title, List<String> tags) {
        this.title = title;
        this.tags  = new ArrayList<>(tags);
    }

    @Override
    public BaseDocument clone() {
        try {
            BaseDocument copy = (BaseDocument) super.clone();
            copy.tags = new ArrayList<>(this.tags); // correct deep copy of tags
            return copy;
        } catch (CloneNotSupportedException e) {
            throw new AssertionError("BaseDocument implements Cloneable", e);
        }
    }

    public List<String> getTags() { return tags; }
}

public class Annotation {
    String text;
    Annotation(String text) { this.text = text; }
}

// Subclass adds a new mutable field but forgets to override clone().
// Cloneable IS inherited — no CloneNotSupportedException is thrown.
// Object.clone() copies the annotations reference as-is — shallow copy.
public class RichDocument extends BaseDocument {
    private List<Annotation> annotations; // NEW mutable field — not deep-copied

    public RichDocument(String title, List<String> tags, List<Annotation> annotations) {
        super(title, tags);
        this.annotations = new ArrayList<>(annotations);
    }

    // BUG: no clone() override — inherits BaseDocument.clone().
    // BaseDocument.clone() calls super.clone() which shallow-copies ALL fields including
    // annotations. The new List<Annotation> reference is shared between original and clone.

    public List<Annotation> getAnnotations() { return annotations; }
}

// Demonstration: clone compiles and runs — no exception thrown.
// But clone.annotations and original.annotations are the SAME object.
RichDocument original = new RichDocument("Design Doc",
    List.of("architecture"), new ArrayList<>(List.of(new Annotation("review me"))));

RichDocument clone = (RichDocument) original.clone(); // succeeds — no exception

System.out.println(clone.getAnnotations() == original.getAnnotations()); // true — BUG: shared list

clone.getAnnotations().add(new Annotation("approved")); // mutating clone's list
System.out.println(original.getAnnotations().size()); // prints 2 — original is also affected
```

```java
// FIX: RichDocument overrides clone() and deep-copies its own new mutable field.
// Every subclass that adds mutable fields MUST do this — the parent's clone() cannot
// know about fields it does not declare. (Effective Java Item 13)

public class RichDocument extends BaseDocument {
    private List<Annotation> annotations;

    public RichDocument(String title, List<String> tags, List<Annotation> annotations) {
        super(title, tags);
        this.annotations = new ArrayList<>(annotations);
    }

    @Override
    public RichDocument clone() {
        RichDocument copy = (RichDocument) super.clone(); // calls BaseDocument.clone() — tags are already deep-copied
        // Deep-copy annotations — each element is mutable, so copy the list AND the elements
        copy.annotations = new ArrayList<>();
        for (Annotation a : this.annotations) {
            copy.annotations.add(new Annotation(a.text)); // copy constructor for Annotation
        }
        return copy;
    }

    public List<Annotation> getAnnotations() { return annotations; }
}

// Now mutations in clone do not affect original:
RichDocument original = new RichDocument("Design Doc",
    List.of("architecture"), new ArrayList<>(List.of(new Annotation("review me"))));
RichDocument clone = original.clone();

System.out.println(clone.getAnnotations() == original.getAnnotations()); // false — independent lists

clone.getAnnotations().add(new Annotation("approved"));
System.out.println(original.getAnnotations().size()); // prints 1 — original unaffected
```

Note: the preferred fix in greenfield code is to replace `Cloneable` entirely with a copy constructor
(`public RichDocument(RichDocument other)`) — it is explicit, compiler-checked, and inheritance-safe.
The `clone()` approach is shown here for completeness when maintaining an existing `Cloneable` contract.

### Anti-Pattern 3: Using clone() for Deep Copy When the Object Graph Has Cycles

A naive recursive deep-clone visits each nested object and recursively clones it. If the graph
contains a cycle — object A references B, and B references A, or a shared root is reachable from
multiple paths — the clone recurses infinitely and throws `StackOverflowError`. This is a real
failure mode in e-commerce engines where domain objects share pricing rules across multiple order
items.

Scenario: an order-item discount graph where each `OrderItem` holds a reference to a shared
`PriceRule`. Multiple `OrderItem` instances reference the same `PriceRule` root. If the `PriceRule`
also holds back-references to the items that use it (for audit), the graph is cyclic. A naive clone
never terminates.

```java
// BROKEN: cyclic graph — Order -> OrderItem -> PriceRule -> OrderItem (back-ref) -> ...
// DeepClone recurses infinitely → StackOverflowError.

public class PriceRule {
    private String ruleId;
    private double discountPct;
    private List<OrderItem> applicableItems; // back-reference — creates the cycle

    public PriceRule(String ruleId, double discountPct) {
        this.ruleId          = ruleId;
        this.discountPct     = discountPct;
        this.applicableItems = new ArrayList<>();
    }

    public PriceRule deepClone() {
        PriceRule copy = new PriceRule(this.ruleId, this.discountPct);
        for (OrderItem item : applicableItems) {
            copy.applicableItems.add(item.deepClone()); // recurses into OrderItem
        }
        return copy;
    }

    public void addItem(OrderItem item) { applicableItems.add(item); }
}

public class OrderItem {
    private String     sku;
    private int        quantity;
    private PriceRule  priceRule; // reference to shared rule

    public OrderItem(String sku, int quantity, PriceRule priceRule) {
        this.sku       = sku;
        this.quantity  = quantity;
        this.priceRule = priceRule;
        priceRule.addItem(this); // creates the back-reference — cycle is formed
    }

    public OrderItem deepClone() {
        // BROKEN: clones priceRule, which in turn clones this item again → infinite loop
        return new OrderItem(this.sku, this.quantity, this.priceRule.deepClone());
    }
}

// At runtime:
PriceRule rule  = new PriceRule("SUMMER20", 0.20);
OrderItem item1 = new OrderItem("SKU-001", 2, rule); // rule.applicableItems now contains item1
OrderItem item2 = new OrderItem("SKU-002", 1, rule);

OrderItem cloned = item1.deepClone(); // StackOverflowError: item1 -> rule -> item1 -> rule -> ...
```

```java
// FIX: two-phase deep clone with pre-registration.
// Phase 1: pre-allocate the clone and register it in the IdentityHashMap BEFORE any recursive call.
// Phase 2: set the deep-cloned references on the pre-allocated clone (safe — it is already in registry).
// This is the same strategy used internally by Java object serialization to handle cycles.

public class OrderItem implements DeepCloneable {
    private String    itemId;
    private int       quantity;
    private PriceRule priceRule;

    // Standard constructor used at runtime
    public OrderItem(String itemId, int quantity, PriceRule priceRule) {
        this.itemId    = itemId;
        this.quantity  = quantity;
        this.priceRule = priceRule;
        priceRule.addItem(this); // back-reference — creates the cycle
    }

    // Private constructor for pre-allocation during clone: priceRule intentionally null
    private OrderItem(String itemId, int quantity) {
        this.itemId    = itemId;
        this.quantity  = quantity;
        // priceRule intentionally null — set in second phase
    }

    @Override
    public OrderItem deepClone(IdentityHashMap<Object, Object> registry) {
        OrderItem existing = (OrderItem) registry.get(this);
        if (existing != null) return existing;

        // Phase 1: pre-allocate and register BEFORE any recursive call
        OrderItem copy = new OrderItem(this.itemId, this.quantity);
        registry.put(this, copy); // registered before recursing into priceRule

        // Phase 2: populate references (safe — copy is already in registry)
        copy.priceRule = this.priceRule.deepClone(registry);
        return copy;
    }

    // Public entry point — allocates the registry and starts the clone
    public OrderItem deepClone() {
        return deepClone(new IdentityHashMap<>());
    }

    public String    getItemId()    { return itemId; }
    public int       getQuantity()  { return quantity; }
    public PriceRule getPriceRule() { return priceRule; }
}

public class PriceRule implements DeepCloneable {
    private String          ruleId;
    private double          discountPct;
    private List<OrderItem> applicableItems;

    public PriceRule(String ruleId, double discountPct) {
        this.ruleId          = ruleId;
        this.discountPct     = discountPct;
        this.applicableItems = new ArrayList<>();
    }

    // Private constructor for pre-allocation: applicableItems initialized empty
    private PriceRule(String ruleId, double discountPct, boolean preallocate) {
        this.ruleId          = ruleId;
        this.discountPct     = discountPct;
        this.applicableItems = new ArrayList<>();
    }

    @Override
    public PriceRule deepClone(IdentityHashMap<Object, Object> registry) {
        PriceRule existing = (PriceRule) registry.get(this);
        if (existing != null) return existing;

        // Phase 1: pre-allocate and register BEFORE recursing into items
        PriceRule copy = new PriceRule(this.ruleId, this.discountPct, true);
        registry.put(this, copy);

        // Phase 2: deep clone items (each will find copy in registry if already started)
        for (OrderItem item : this.applicableItems) {
            copy.applicableItems.add(item.deepClone(registry));
        }
        return copy;
    }

    public void   addItem(OrderItem item) { applicableItems.add(item); }
    public String getRuleId()             { return ruleId; }
    public double getDiscountPct()        { return discountPct; }
}

// Interface for the two-phase contract
public interface DeepCloneable {
    Object deepClone(IdentityHashMap<Object, Object> registry);
}

// Usage — no StackOverflowError, shared PriceRule is cloned exactly once:
PriceRule rule  = new PriceRule("SUMMER20", 0.20);
OrderItem item1 = new OrderItem("SKU-001", 2, rule); // rule.applicableItems now contains item1
OrderItem item2 = new OrderItem("SKU-002", 1, rule);

OrderItem clone1 = item1.deepClone(); // terminates correctly
// clone1.getPriceRule() is a new PriceRule, independent of the original.
// The cloned PriceRule's applicableItems list contains the cloned OrderItem — graph is intact.
System.out.println(clone1.getPriceRule().getRuleId()); // prints "SUMMER20" — correct
System.out.println(clone1.getPriceRule() == rule);     // prints false — independent copy
```

```mermaid
sequenceDiagram
    participant Client
    participant Item1 as item1 (OrderItem)
    participant Reg as registry (IdentityHashMap)
    participant Rule as rule (PriceRule)

    Note over Client,Rule: Two-phase clone breaks the item1 to rule to item1 cycle

    Client->>Item1: deepClone(registry)
    Item1->>Reg: get(item1)
    Reg-->>Item1: null, not cloned yet
    Note over Item1: Phase 1: pre-allocate copy,<br/>priceRule left null, THEN register
    Item1->>Reg: put(item1, copy)
    Item1->>Rule: priceRule.deepClone(registry)
    Rule->>Reg: get(rule)
    Reg-->>Rule: null, not cloned yet
    Note over Rule: Phase 1: pre-allocate copy,<br/>empty applicableItems, THEN register
    Rule->>Reg: put(rule, copy)
    Rule->>Item1: item.deepClone(registry)
    Item1->>Reg: get(item1)
    Reg-->>Item1: existing copy found
    Item1-->>Rule: return existing copy, no recursion
    Rule-->>Item1: return cloned PriceRule
    Item1-->>Client: return cloned OrderItem
```

The registry lookup at the top of every `deepClone()` call is what breaks the cycle: because the copy is registered *before* `priceRule.deepClone()` recurses, the second call to `item1.deepClone()` finds the pre-allocated copy already in the map and returns it immediately instead of recursing forever.

### Spring Framework Prototype Scope: Framework-Level Prototype Scope (Spring Boot 4.x)

```java
// Spring Boot 4.x / Spring Framework 7 (unchanged since Boot 3.x), Java 25 LTS
// @Scope("prototype") = prototype pattern managed by the Spring container.
// Each ApplicationContext.getBean() call triggers new construction, not clone().
// Use for stateful per-request processors that must not be shared across threads.

import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Component;

@Component
@Scope("prototype") // org.springframework.context.annotation.Scope — unchanged across Spring 5/6/7
public class OrderEventProcessor {
    // Stateful: accumulates events for one request lifecycle — must not be shared
    private final List<String> processingLog = new ArrayList<>();
    private String currentOrderId;

    public void beginOrder(String orderId) {
        this.currentOrderId = orderId;
        processingLog.add("BEGIN: " + orderId);
    }

    public void recordStep(String step) {
        processingLog.add(step);
    }

    public List<String> getLog() {
        return Collections.unmodifiableList(processingLog);
    }
}

// Injection: prototype beans must be injected via ObjectProvider or ApplicationContext.
// @Autowired directly into a singleton bean gives one shared prototype instance — WRONG.
@Service
public class OrderService {
    private final ObjectProvider<OrderEventProcessor> processorProvider;

    // Constructor injection (preferred)
    public OrderService(ObjectProvider<OrderEventProcessor> processorProvider) {
        this.processorProvider = processorProvider;
    }

    public void handleOrder(String orderId) {
        // Each call to getObject() returns a NEW OrderEventProcessor instance — prototype pattern
        OrderEventProcessor processor = processorProvider.getObject();
        processor.beginOrder(orderId);
        processor.recordStep("validated");
        processor.recordStep("charged");
        // processor goes out of scope here; GC-eligible — no shared state leaks
    }
}
```

### Relative Cost of Clone Mechanisms for Large Objects

The durable, checkable fact is the *ordering*: a field-copying copy constructor is two to three
orders of magnitude cheaper than any serialize/deserialize round trip, because the round trip
allocates an intermediate byte or token stream and re-walks the whole object graph reflectively.
The absolute microsecond figures below are **illustrative** for a `GameEntity` with a 2 MB shared
`byte[]` atlas, a `BehaviorTree` holding a 20-entry `HashMap`, and a 6-float `PhysicsBody` — they
are not measured JMH results and move with JVM, hardware, and payload.

| Method | Relative cost (illustrative) | GC pressure | Correctness |
|--------|-----------------|-------------|-------------|
| `Object.clone()` shallow | cheapest (~0.05 µs) | very low | BROKEN (shared mutable state) |
| Copy constructor (deep, custom) | ~20x the shallow copy (~1 µs) | low | Correct |
| Java serialization round trip (`ObjectOutputStream` -> `ObjectInputStream`) | ~100-300x the copy constructor (hundreds of µs) | high | Correct if all `Serializable`; handles cycles via the stream's handle table |
| JSON round trip via Jackson (`writeValueAsBytes` -> `readValue`) | same order as Java serialization | high | Correct only if the type round-trips losslessly; cycles need `@JsonIdentityInfo` |

Note: `ObjectMapper.copy()` is **not** a deep-copy mechanism for your domain object — it copies the
*mapper's configuration*. Deep-copying an object with Jackson means a serialize/deserialize round trip.

Key numbers (using the illustrative figures above):
- Custom deep clone via copy constructor: ~1 µs × 500 spawns/sec ≈ 0.5 ms CPU/sec — negligible
- Serialization-based clone: ~250 µs × 500 spawns/sec ≈ 125 ms CPU/sec — roughly 12% of one core,
  plus a steady stream of short-lived byte arrays feeding young-generation GC

Recommendation: use copy constructors for production game entity cloning.
Serialization is acceptable only for infrequent deep-copy of complex object graphs
(e.g., configuration snapshots copied once per minute, not 500/sec).

### Migration Story: When to Use Prototype and When to Replace It

**Use Prototype when:**
- Object construction involves I/O (disk, network, DB) and the resulting object is
  used many times with only extrinsic state varying (position, health, ID).
- Game engines, document template systems, and config snapshot distribution all follow
  this pattern. A verifiable library example is Jackson's `ObjectMapper.copy()` (`@since 2.1`):
  building a mapper's configuration — modules, feature flags, custom (de)serializers — is
  the expensive step, so the 2.x idiom is to configure one mapper and call `copy()` to obtain
  a new mapper "that has same initial configuration as this instance," then tweak only what
  differs. (Jackson 3 removed `copy()` and made `ObjectMapper` immutable; the replacement is
  `mapper.rebuild().build()` — the same prototype-from-a-baseline idea expressed as a builder.)
  Live network connections are the classic **non**-example: a connection pool pre-warms by
  *opening* N connections eagerly, never by cloning one, because a TCP/TLS connection owns
  kernel socket state and per-connection key material that cannot be copied in the Prototype sense.

**Replace Prototype with object pooling when:**
- Clones are short-lived and recycled frequently (bullets, particles). Object pools
  reuse instances without any allocation. Prototype creates a new object per clone;
  pooling recycles. In a Java game with 10,000 bullet updates/sec, a pool of 1,000
  pre-allocated Bullet objects avoids all allocation and GC pressure.

**Replace Prototype with Spring `@Scope("prototype")` when:**
- The object is a Spring-managed bean (services, processors) that needs independent
  state per use. Spring's DI container handles construction, injection of dependencies,
  and lifecycle callbacks — removing the need for a hand-rolled registry and clone().

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    START(["Construction is expensive<br/>I/O, DB, or heavy compute"]) --> Q{"What are the clones'<br/>lifetime and ownership?"}
    Q -->|"Long-lived, varied<br/>per-instance state"| P(["Keep Prototype:<br/>clone the pre-built instance"])
    Q -->|"Short-lived, recycled<br/>at high frequency"| POOL(["Replace with Object Pooling:<br/>reuse instances, zero new alloc"])
    Q -->|"Spring-managed bean<br/>needing per-use state"| SPR(["Replace with @Scope prototype:<br/>container rebuilds per lookup"])

    class START io
    class Q mathOp
    class P train
    class POOL base
    class SPR frozen
```

This distills the migration guidance above into one decision: once construction is expensive, the clones' lifetime and ownership — not the pattern's popularity — determines whether Prototype, object pooling, or Spring's container-managed prototype scope is the right fit.

---

## 14. Java Code Snippet — Core Pattern

```java
// ── Prototype interface (preferred over java.lang.Cloneable) ────────────────
interface Prototype {
    Prototype clone(); // each implementor decides shallow vs deep
}

// ── Mutable nested object ────────────────────────────────────────────────────
class EnemyConfig {
    int speed;
    int damage;

    EnemyConfig(int speed, int damage) {
        this.speed = speed;
        this.damage = damage;
    }

    // Copy constructor — the clean Java way to deep-copy a value object
    EnemyConfig(EnemyConfig other) {
        this.speed  = other.speed;
        this.damage = other.damage;
    }
}

// ── ConcretePrototype ────────────────────────────────────────────────────────
class Enemy implements Prototype {

    private String type;       // immutable after construction
    private int health;        // mutable: each unit has its own health
    private EnemyConfig config; // mutable nested object

    Enemy(String type, int health, EnemyConfig config) {
        this.type   = type;
        this.health = health;
        this.config = config;
    }

    // Deep clone — produces a fully independent copy
    @Override
    public Enemy clone() {
        return new Enemy(
            this.type,
            this.health,
            new EnemyConfig(this.config) // deep copy via copy constructor
        );
    }

    public void setHealth(int health) { this.health = health; }
    public EnemyConfig getConfig()    { return config; }

    @Override
    public String toString() {
        return "Enemy{type='" + type + "', health=" + health
             + ", speed=" + config.speed + ", damage=" + config.damage + "}";
    }
}

// ── Prototype Registry ───────────────────────────────────────────────────────
class EnemyRegistry {
    private final Map<String, Prototype> registry = new HashMap<>();

    void register(String key, Prototype proto) {
        registry.put(key, proto);
    }

    Prototype getClone(String key) {
        Prototype proto = registry.get(key);
        if (proto == null) throw new IllegalArgumentException("Unknown prototype: " + key);
        return proto.clone(); // always returns a COPY, never the original
    }
}

// ── Client ───────────────────────────────────────────────────────────────────
public class PrototypeDemo {
    public static void main(String[] args) {
        // Create the expensive prototype once
        Enemy archerPrototype = new Enemy("Archer", 80, new EnemyConfig(6, 15));

        EnemyRegistry registry = new EnemyRegistry();
        registry.register("archer", archerPrototype);

        // Spawn 3 archers by cloning
        Enemy a1 = (Enemy) registry.getClone("archer");
        Enemy a2 = (Enemy) registry.getClone("archer");
        Enemy a3 = (Enemy) registry.getClone("archer");

        // Customize each clone independently
        a1.setHealth(60);  // a1 is wounded
        a2.getConfig().speed = 9; // a2 is fast (only affects a2, not prototype)

        System.out.println(archerPrototype); // Enemy{type='Archer', health=80, speed=6, damage=15}
        System.out.println(a1);              // Enemy{type='Archer', health=60, speed=6, damage=15}
        System.out.println(a2);              // Enemy{type='Archer', health=80, speed=9, damage=15}
        System.out.println(a3);              // Enemy{type='Archer', health=80, speed=6, damage=15}
    }
}
```

---

## 15. Interview Questions with Answers

### Common Questions

**Q: What is the Prototype pattern and when would you use it?**
**Short:** Prototype creates new objects by cloning an existing one, avoiding expensive construction from scratch.

A: Prototype creates new objects by cloning an existing one instead of constructing from scratch. Use it when object construction is expensive (DB load, network call, complex init), when you need many similar objects that differ in a few fields, or when client code should not depend on concrete types.

**Q: What is the difference between shallow copy and deep copy?**
**Short:** Shallow copy shares mutable nested references between original and copy; deep copy recursively clones them independently.

A: Shallow copy copies field values as-is. For primitive and immutable fields this is safe. For mutable nested objects, the copy and original share the same reference — mutating one affects the other. Deep copy recursively clones all nested objects, producing a fully independent copy. The choice depends on whether nested objects need to be independently mutable in the clone.

**Q: What is wrong with Java's `Cloneable`?**
**Short:** Cloneable declares no methods, yet Object.clone() throws a checked exception whenever the interface is absent.

A: `Cloneable` is a marker interface that does not declare the `clone()` method. `Object.clone()` does a shallow copy and is `protected` by default. The method throws `CloneNotSupportedException` if `Cloneable` is not implemented — a checked exception for a pattern that should be natural. The recommended Java alternative is a custom `Prototype` interface with copy constructors at each level.

**Q: How does Spring's `@Scope("prototype")` relate to the Prototype pattern?**
**Short:** Spring's prototype scope re-runs construction and injection for every request; it never clones an existing object.

A: Spring's prototype scope means the DI container creates a new instance of the bean every time it is requested, rather than returning a shared singleton. It shares the *intent* — an independent instance per use — but not the mechanism: Spring re-runs construction and injection from the bean definition, it never clones an existing object. So the bean definition, not a live prototype instance, plays the role of the template, and there is no deep-vs-shallow-copy question at all.

**Q: How do you handle circular references in a deep clone?**
**Short:** Track already-cloned objects in an identity map and return the existing clone instead of recursing to break the cycle.

A: Maintain a `Map<Object, Object>` (using `IdentityHashMap` to use reference equality) tracking already-cloned objects. Before cloning any nested object, check if it is already in the map. If so, return the existing clone instead of recursing. This breaks the cycle.

**Q: Prototype vs Factory Method — when do you choose Prototype?**
**Short:** Factory Method decides which class to instantiate from scratch; Prototype copies an existing, pre-configured blueprint.

A: Use Factory Method when you need to decide *which class* to instantiate. Use Prototype when you need a *copy* of an expensive or pre-configured object. Factory Method creates new objects from scratch; Prototype creates new objects from an existing blueprint.

**Q: Give a concrete example where a shallow copy causes a shared-mutable-state bug, and how would you spot it in code review?**
**Short:** A shallow clone copying a shared mutable Map reference lets two cloned entities silently mutate each other's state.

A: The classic example is a shallow `clone()` that copies a `BehaviorTree` *reference* instead of the object, leaving two cloned game entities pointing at one shared AI state map. Concretely, `GameEntity` holds a `BehaviorTree` whose `Map<String, Integer>` carries `targetId` and `aggroRange`, and `Object.clone()` copies only the reference, so two cloned archers (`a1` and `a2`) share it. When `a1.behaviorTree.setState("targetId", 42)` runs, `a2.getBehaviorTree().getState("targetId")` also returns 42 — both archers now target the same player, even though they're supposed to be independent units. In code review, the red flag is any field whose declared type is a mutable reference type (`List`, `Map`, `HashMap`, a custom mutable class) that is assigned directly from the source object inside `clone()` or a copy constructor — e.g., `this.stateVariables = other.stateVariables;` instead of `this.stateVariables = new HashMap<>(other.stateVariables);`. The practical guidance: for every reference-typed field in a `clone()`/copy-constructor, ask "is this type immutable (String, Integer, immutable record)?" — if not, it needs its own copy, recursively.

**Q: Why does Effective Java consider `Cloneable`/`clone()` broken, and what's the recommended alternative?**
**Short:** Cloneable's contract lives outside the type system, so Effective Java recommends a copy constructor or static copy factory instead.

A: Because `Cloneable` declares no methods at all, yet silently changes what the inherited `protected Object.clone()` does — the contract lives outside the type system. If a class implements `Cloneable`, `Object.clone()` performs a field-by-field shallow copy and returns normally; if not, it throws `CloneNotSupportedException`, a checked exception that exists purely because of this implicit contract. This means `clone()`'s correctness depends on an interface that says nothing about what `clone()` should do, every subclass must remember to override `clone()` and call `super.clone()` plus deep-copy its own new mutable fields (Effective Java Item 13's "in practice, a class implementing `Cloneable` is expected to provide a properly functioning public `clone` method" — an *expectation*, not a compiler-checked guarantee), and `final` fields can't always be re-assigned inside `clone()` because `super.clone()` returns an already-allocated object. The recommended alternative is a copy constructor or static copy factory (`public Foo(Foo other)` or `public static Foo copyOf(Foo other)`) — both are ordinary, compiler-checked Java that can freely decide deep vs. shallow per field, don't fight `final`, don't throw checked exceptions, and don't propagate `Cloneable`'s contract to every subclass.

**Q: How would you use Prototype for objects that are expensive to construct because they require a DB or network call — what's the actual workflow?**
**Short:** Pay expensive I/O once to build a registered prototype, then clone it in-memory in under a microsecond on the hot path.

A: Pay the expensive I/O exactly once at startup to build one fully-initialized prototype per "type", register each in a registry keyed by type name, and clone from memory on the hot path. The startup step is where the cost lands — e.g., load a sprite from disk (20-80ms), compile a behavior-tree script (5-15ms), and query a physics-body configuration from the database (10-30ms). At request/spawn time, the registry's `getClone(key)` returns `registry.get(key).deepClone()`, which is a pure in-memory field-copy operation costing under 1 microsecond — no disk, network, or DB access on the hot path. The measured payoff in the module's example: spawning 500 archers by construction-from-scratch costs 500 × 40ms = 20 seconds, while spawning 500 archers by cloning costs 40ms (one-time) + 500 × ~1µs ≈ 40ms total — a roughly 500x speedup. The practical guidance: this pattern is correct only when the "intrinsic" expensive-to-build state (sprite, compiled AI, base physics config) is the same across instances and only "extrinsic" cheap state (position, health, ID) varies per clone — if every instance genuinely needs a fresh DB row, Prototype doesn't help.

**Q: What is a Prototype registry, and what's the one bug that defeats it entirely?**
**Short:** A Prototype registry defeats itself the moment getClone() returns the stored instance directly instead of a copy.

A: A Prototype registry is a name-keyed map of pre-configured prototype instances, exposing `getClone(key)` so callers request a "type" by string without ever naming a concrete class. It is typically a `Map<String, Prototype>` (often a `ConcurrentHashMap` for thread-safe registration), and new types are added at runtime by calling `register("newType", somePrototype)` — no recompilation, no new factory classes. The one bug that defeats the entire pattern is `getClone()` returning `registry.get(key)` directly instead of `registry.get(key).clone()` — every caller then receives a reference to the *same* stored prototype object, so the first caller to mutate its "clone" corrupts the shared prototype for all subsequent callers, and the registry's core promise ("you always get an independent copy") silently breaks. In code review, this is the single line to scrutinize in any registry implementation — `return prototype;` vs. `return prototype.clone();` look almost identical but have completely different correctness properties.

**Q: When would you choose Prototype over Builder for constructing objects with variants?**
**Short:** Choose Prototype when the shared baseline is expensive to build; choose Builder when construction is cheap and variants differ.

A: Choose Prototype when the shared baseline is expensive to build; choose Builder when construction is cheap and variants differ mainly in which optional fields are set. Builder assembles each object from scratch via a fluent API — an `OrderEvent` with optional `currency`, `status`, and `timestampMs` costs nanoseconds to build whichever options are chosen. Prototype is preferable when the *baseline* construction is expensive and shared across variants, and variants differ only in a small number of fields tweaked *after* copying — e.g., cloning a fully-loaded `GameEntity` (sprite + compiled AI + physics config = 40ms) and then calling `.setHealth(60)` or `.spawn(x, y)` on the clone, where re-running that 40ms of setup via a Builder for every variant would be wasteful. A useful combination: a Builder can be the mechanism a Prototype's `toBuilder()` exposes — `event.toBuilder().timestampMs(now).build()` clones the immutable object into a mutable builder, applies a small change, and rebuilds, getting Prototype's "start from an expensive baseline" benefit with Builder's "named, validated field changes" ergonomics.

**Q: What must you reset on a clone before saving it, and what happens if you forget?**
**Short:** Clear identity fields such as the database id, version, and creation timestamp, or persisting the copy updates the original row instead of inserting.
A: Clear every field that identifies the instance rather than describing it — the primary key, the optimistic-locking version, created-at and created-by, and any externally unique code. A JPA entity cloned with its `@Id` intact is treated as the same detached row, so `merge` updates the original instead of inserting a copy, and the user watches their "duplicate this invoice" action overwrite the invoice they were duplicating. Audit fields carry the same hazard more quietly, backdating the copy so it sorts and reports as though it were the original. Give the prototype a `copy()` that nulls the identity fields deliberately rather than relying on callers, and if the class is persisted, add a test that a clone saved to a real schema produces two rows.

**Q: Copy constructors are the recommended alternative, so what does clone() still do better?**
**Short:** Clone preserves the runtime type, so copying a subclass through a supertype reference works, whereas a copy constructor produces only its own class.
A: It copies polymorphically. `new Person(that)` always constructs a `Person`, so copying a `Manager` through a `Person` reference silently downgrades it and loses the subclass fields, while `that.clone()` on a correctly implemented hierarchy returns a `Manager` because `Object.clone` allocates by runtime class. That is the one genuine advantage, and it matters exactly when you hold a collection of a supertype and must copy each element faithfully. The usual way to keep it without inheriting the `Cloneable` design problems is an abstract `copy()` method on the base type that each subclass overrides with a covariant return, which is polymorphic, type-safe, needs no checked exception, and works with `final` fields. Reach for that idiom whenever the hierarchy is yours; the argument against `clone()` is about its contract, not about polymorphic copying being wrong.

**Q: Why can't clone() deep-copy a final field, and what do you do instead?**
**Short:** Clone returns an already-constructed object whose final fields are set, and they cannot be reassigned, so deep copying requires a constructor.
A: Because `Object.clone()` produces a fully formed object with the original's field values already in place, and a `final` field cannot be assigned again afterwards — so the standard "fix up the mutable fields after super.clone()" step is impossible for exactly the fields immutability would most want protected. The usual workarounds are all bad: drop `final`, weakening the class to enable a copy mechanism, or resort to reflection, which defeats the point. A copy constructor or copy factory has no such problem, since it assigns every field once during construction and can deep-copy each one as it goes. This is one of the concrete reasons `Cloneable` is considered a design mistake, and it is a good short answer when an interviewer asks why the JDK's own newer immutable types offer factories rather than `clone`.

**Q: Is serialization round-tripping a reasonable way to deep-copy an object?**
**Short:** It is convenient and handles cycles automatically, but it is far slower than field copying and silently drops transient state.
A: It is the pragmatic escape hatch — write the object to a byte stream or JSON and read it back — and it has two real strengths: it deep-copies an arbitrary graph without writing per-class copy code, and Java serialization tracks already-written objects so shared references and cycles come back correctly rather than being duplicated or looping. The costs are why it is not the default: it is orders of magnitude slower than direct field copying because it walks reflection and allocates buffers, every class in the graph must be serializable, and `transient` fields come back as defaults, which silently drops caches, listeners, and anything deliberately excluded. A JSON round-trip adds its own losses, converting types through their textual form and flattening shared references into duplicates. Use it for cold paths such as test fixtures or a one-off snapshot, and write explicit copy constructors for anything on a hot path.

**Q: Do immutable objects need cloning at all?**
**Short:** No, an immutable object can safely return itself as its own copy, which is why prototype registries of immutable objects need no defensive copying.
A: No — if nothing can change the object, sharing a reference is indistinguishable from handing out a copy, so the correct implementation of `copy()` on an immutable type is `return this`. That removes both the cost and the entire class of bugs the pattern usually guards against, which is why a registry of immutable prototypes cannot suffer the "returns the stored instance" failure that ruins a mutable one. It also reframes the design decision: much of the effort in deep cloning exists to contain mutability, so making the nested value types immutable often eliminates more copying code than any clever clone implementation would. Where you need a modified copy, expose `withX(...)` methods that return a new instance sharing everything unchanged, which is cheap and thread-safe and is the approach records and the collection factory methods encourage.

---

### Key Phrases to Use
- "Cloning is cheaper than construction from scratch"
- "Shallow copy — shared mutable state — the main pitfall"
- "Deep copy — fully independent — requires copy constructors"
- "`java.lang.Cloneable` is broken — prefer custom `Prototype` interface"
- "Prototype Registry — decouples client from concrete types"
- "Spring `@Scope(\"prototype\")` shares the intent but rebuilds rather than clones"

---

## Cross-Perspective: HLD Connections

**HLD View — Where Prototype Appears in Distributed Systems**

- **Distributed config snapshots** — When a config service pushes an update, each subscriber clones its current config snapshot, applies the delta, and atomically replaces the old reference. Cloning is faster and safer than reconstructing from scratch.
- **Pre-configured client objects** — HTTP/serialization clients (e.g. a Jackson `ObjectMapper`, an SDK client builder) are configured once and copied per call site, so each consumer gets independent configuration without repeating the expensive setup. Connection pools are *not* an instance of this: a pool pre-warms by opening N real connections eagerly, since a live TCP/TLS connection's socket and cryptographic state cannot be cloned.
- **Deployment template cloning** — CI/CD systems clone a base environment configuration (prototype) when spinning up ephemeral preview or test environments, overriding only environment-specific values.
- **Caching pre-populated objects** — Object caches store a prototypical response and clone it per-request, preventing shared mutable state bugs while avoiding the overhead of full reconstruction.

---

## 16. Best Practices

1. **Prefer a custom `Prototype` interface over `java.lang.Cloneable`** — declare `clone()` explicitly on your interface, use copy constructors in concrete classes, and avoid the gotchas of `Object.clone()`.

2. **Use copy constructors for nested objects** — `new NestedConfig(other.config)` is explicit, clear, and does not require reflection or casting.

3. **Default to deep copy unless sharing is intentional** — shallow copy creates subtle shared-state bugs that are hard to trace. Only use shallow copy when you explicitly intend for nested objects to be shared.

4. **Registry should always return clones, never originals** — `getClone(key)` must call `proto.clone()` before returning. Returning the original defeats the pattern and introduces shared mutable state.

5. **Declare fields as `final` where possible in value objects** — this forces you to use copy constructors and makes deep copy safe.

6. **Override `toString()` in prototypes** — during debugging, knowing the exact field values of a clone vs. the original is essential for catching shallow-copy bugs.

7. **Document whether `clone()` is shallow or deep** — this is a critical contract that callers depend on. If the signature is the same for both, the Javadoc is the only signal.

8. **Use serialization for deep copy as a last resort** — serializing and deserializing an object graph produces a deep copy of any `Serializable` object. It works on arbitrary graphs (handles cycles) but is slow and requires all objects to be `Serializable`.

9. **Test clone independence explicitly** — in unit tests, always mutate a nested object in the clone and assert the original is unchanged. This is the only reliable way to catch shallow-copy bugs.

10. **Consider the Memento pattern as an alternative for snapshots** — if your goal is to capture state for undo/redo rather than to produce new working objects, Memento may be more appropriate than Prototype.

---

## 17. Technologies and Tools

| Technology | What it gives you | When to reach for it |
|-----------|-------------------|---------------------|
| Copy constructors and static copy factories (`new Foo(other)`, `Foo.copyOf(other)`) | Explicit, type-safe copying with no `Cloneable` contract, no unchecked cast, and full support for `final` fields (Effective Java Item 13 recommends these over `clone`) | The default answer for copying in Java |
| Java records (16+) with explicit "wither" methods | A one-line shallow copy-with-one-change (`return new Point(x, other.y())`) on an immutable type | Small immutable values that change one field at a time |
| Apache Commons Lang 3 `SerializationUtils.clone` | A deep copy of an entire `Serializable` object graph in one call, including cycles | Quick deep copies where the graph is already serializable and throughput is not critical |
| Jackson `ObjectMapper` (`readValue(writeValueAsBytes(x), T.class)`) | Deep copy via JSON, which doubles as a persistable and diffable snapshot | The copy also needs to be stored, logged, or sent over the wire |
| Kryo `Kryo.copy(object)` | Fast binary deep copy that does not require `Serializable` | Hot paths where reflective or JSON round trips are too slow |
| MapStruct | Compile-time generated copying and mapping, with unmapped-target warnings turned into build errors | Copying between two types (entity to DTO) rather than within one |
| Vavr / Eclipse Collections persistent collections | Structural sharing: a "copy" reuses the unchanged parts instead of duplicating them | Large structures copied often |
| Spring `@Scope("prototype")` | A **different** concept with the same name: a new bean instance per lookup, not a clone of an existing one | Knowing the distinction — this is a standard interview trap |

The trap to state before anyone asks: `Object.clone()` produces a **shallow** copy, so the original and the copy share every mutable referenced object, and `Cloneable` is a marker interface that does not even declare `clone()`. A deep copy has to be written by hand, recursively, and any cycle in the graph turns a naive recursive copy into a `StackOverflowError` — which is exactly why the serialization-based and structural-sharing options above exist.
