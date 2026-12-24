# Strings and Text in Java

## 1. Concept Overview

Java strings are immutable, interned objects backed by a `byte[]` array (Java 9+, Compact Strings). The `String` class participates in a JVM-level string table (the constant pool / string table), `invokedynamic`-based concatenation at the bytecode level, and a rich set of text-manipulation APIs added through Java 15 (text blocks). String templates were previewed in Java 21 and 22 and then withdrawn, so `String.format`/`formatted` and `StringBuilder` remain the interpolation story.

Key capabilities:
- String immutability + constant pool sharing
- `String.intern()` and JVM string table (heap-resident since Java 7u40)
- Compact Strings (JEP 254, Java 9): `LATIN1` vs `UTF16` coder
- `StringBuilder` vs `StringBuffer` vs `+` operator (invokedynamic / `StringConcatFactory`)
- Text blocks (JEP 378, Java 15 GA)
- `String.format` vs `formatted()` vs `MessageFormat`
- `String.chars()` / `codePoints()` and Unicode correctness
- Pattern matching and regular expressions
- Immutable value semantics as a design pattern

---

## 2. Intuition

> A `String` is like a sealed, laminated label: once printed you never erase it — you print a new one and the old goes to the recycling bin (GC). The JVM keeps a dictionary of these labels (`String` table) so two pieces of code asking for the same label get the exact same physical object.

**Key insight:** Immutability is not a limitation — it is a *guarantee* that makes Strings safe for use as map keys, cache keys, thread-shared constants, and class-loader paths without any synchronisation. Every mutating operation (concatenation, replace, trim) returns a new object; that is the design, not a bug.

**Why this matters in interviews:** String immutability, constant pool, and memory layout are perennial senior-level questions. Understanding *why* `+` in a loop is acceptable in Java 9+ (but still suboptimal), why `intern()` moved from PermGen to heap, and how much Compact Strings actually saves once fixed object overhead is counted, directly impacts production memory sizing decisions.

---

## 3. Core Principles

1. **Immutability** — `String` is `final`; its `byte[] value` is `final` and `private`; every "modification" creates a new `String` instance.
2. **String constant pool** — string literals are automatically interned; two literals with the same content share one object (`"a" == "a"` is `true`; `new String("a") == "a"` is `false`).
3. **Compact Strings (JEP 254)** — uses `byte[]` + a 1-byte `coder` field (`LATIN1=0`, `UTF16=1`). Strings that fit in ISO-8859-1 use 1 byte/char instead of 2 bytes/char (UTF-16). This halves the *character data* of a Latin-1 string; the saving on the whole object is smaller because the two object headers and the cached hash do not shrink (see the worked example in Section 5).
4. **String table is on the heap** — since Java 7u40, interned strings reside in the main heap (not PermGen / Metaspace). They are GC-eligible; string table size is tunable via `-XX:StringTableSize`.
5. **Concatenation via `invokedynamic`** — since Java 9, the compiler emits a single `invokedynamic` call-site instead of a `new StringBuilder` chain. `StringConcatFactory.makeConcatWithConstants()` generates the actual strategy at link time.
6. **`StringBuilder` is for explicit multi-step mutation in a single thread**; `StringBuffer` is synchronized (rarely needed since Java 5; prefer `StringBuilder` + explicit locks).

---

## 4. Types / Architectures / Strategies

### 4.1 String Representation (Java 9+ Compact Strings)

```
                String object
       ┌────────────────────────────┐
       │ byte[] value               │  ← 1 byte/char (LATIN1) or 2 bytes/char (UTF16)
       │ byte   coder  (0 or 1)     │  ← LATIN1=0, UTF16=1
       │ int    hash   (cached)     │
       │ boolean hashIsZero         │
       └────────────────────────────┘
```

Java 8 and earlier used `char[] value` (always 2 bytes/char, even for pure-ASCII strings). The switch to `byte[]` in JEP 254 (Java 9) halves the backing array for Latin-1 content; measured end to end, a five-character string shrinks 14% and a forty-character one 33%, because the fixed per-object overhead does not compact.

### 4.2 String Constant Pool vs Heap

```
       Source                  Storage                  Lifecycle
  ─────────────────────────────────────────────────────────────────
  String literal "abc"    →  string table (heap)      GC-eligible (Java 7u40+)
  String.intern()         →  string table (heap)      GC-eligible
  new String("abc")       →  ordinary heap object     GC-eligible
  String.valueOf(42)      →  ordinary heap object      never interned; Integer.toString(int)
                                                        allocates a fresh String every call
```

### 4.3 Concatenation Strategies

| Strategy | When Compiler Generates It | Notes |
|---|---|---|
| `invokedynamic` + `StringConcatFactory` | Java 9+, any `+` in source | Exact-size `MethodHandle` path up to 20 arguments; a generated `StringBuilder` class above that |
| `new StringBuilder().append()...toString()` | Java 8 and below | Still valid to write explicitly |
| `StringBuilder` in a loop | Any version, explicit loop | Best for unknown N iterations |
| `String.join` / `Collectors.joining` | Stream/array join | Overhead: creates a `StringJoiner` internally |
| `String.format` / `formatted()` | Formatted output | 3–5x slower than `+` due to printf parsing |

### 4.4 Text Blocks (JEP 378, Java 15 GA)

```java
// Before Java 15
String json = "{\n" +
              "  \"id\": 1,\n" +
              "  \"name\": \"Alice\"\n" +
              "}";

// Java 15+
String json = """
              {
                "id": 1,
                "name": "Alice"
              }
              """;
```

Incidental whitespace is stripped based on the position of the closing `"""`. The result is a regular `String`; text blocks are a compile-time transformation.

---

## 5. Architecture Diagrams

### String Interning Flow

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    LIT(["#quot;hello#quot; literal"]) --> LDC["LDC #2\nload constant"]
    LDC --> LOOKUP{"string table\nlookup"}
    LOOKUP -->|found| RET(["return existing ref"])
    LOOKUP -->|missing| ALLOC["allocate on heap,\nadd to table"]
    ALLOC --> RET2(["return ref"])

    NEWSTR(["new String(#quot;hello#quot;)"]) --> HEAP["new heap allocation\nalways a separate object"]

    class LIT,RET,RET2,NEWSTR io
    class LDC,ALLOC mathOp
    class LOOKUP req
    class HEAP frozen
```
Even though `"hello"` is already interned, `new String("hello")` always allocates a fresh heap object — the two paths never share a reference unless you explicitly call `.intern()`.

### Concatenation Bytecode (Java 9+)

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    SRC(["String result = a + #quot; #quot; + b;"])

    subgraph J8["Java 8 bytecode"]
        NSB["new StringBuilder"] --> INIT["invokespecial &lt;init&gt;"]
        INIT --> AP1["aload a → invokevirtual append"]
        AP1 --> AP2["ldc #quot; #quot; → invokevirtual append"]
        AP2 --> AP3["aload b → invokevirtual append"]
        AP3 --> TOS["invokevirtual toString"]
    end

    subgraph J9["Java 9+ bytecode"]
        LA["aload a"] --> LB["aload b"]
        LB --> IDY["invokedynamic\nmakeConcatWithConstants()\none call site, the JVM picks\nthe strategy at link time"]
    end

    SRC --> NSB
    SRC --> LA

    class SRC io
    class NSB,INIT,AP1,AP2,AP3 frozen
    class TOS mathOp
    class LA,LB frozen
    class IDY train
```

### Compact String Memory Layout

```
  Java 8  ("Hello"):   [ 'H','e','l','l','o' ]   → 5 chars × 2 bytes = 10 bytes for value
  Java 9+ ("Hello"):   [ 72, 101,108,108,111 ]   → 5 bytes for value (LATIN1 coder)
  Java 9+ ("Hεllo"):   [ 72,0, 181,3, ... ]      → 10 bytes for value (UTF16 coder, 2 bytes/char)
                                                    (Greek epsilon is U+03B5 > 255; "Héllo"
                                                     stays LATIN1 because é is U+00E9 <= 255)
```

**In plain terms.** "Compact Strings halve the *character data*, not the whole object — the header, the array header and the cached hash are the same size either way, so the real saving depends on how long your strings are."

That distinction is why the reported saving varies between roughly 40 and 50 percent. For long strings the array dominates and you approach the full 50; for a five-character string the fixed overhead dominates and one non-Latin1 character wipes the saving out entirely.

| Symbol | What it is |
|--------|------------|
| `coder` | 1 byte: `LATIN1 = 0` (1 byte/char) or `UTF16 = 1` (2 bytes/char) |
| `byte[] value` | The character data. Its own object, with its own 16-byte array header |
| array header | 12-byte object header + 4-byte length field, then the data, padded to 8 |
| `String` object | Header 12 + `value` reference 4 + `coder` 1 + `hash` 4 + `hashIsZero` 1, padded |
| whole-object size | `String` object + `byte[]` object — two allocations per string |
| the trigger | One code point above 255 flips the whole string to UTF16; there is no mixing |

**Walk one example.** `"Hello"` as two objects, Java 8 versus Java 9+:

```
  Java 9+ (LATIN1)
    String object   12 + 4 + 1 + 4 + 1 = 22  -> padded to 24 bytes
    byte[5]         12 + 4 + 5 = 21          -> padded to 24 bytes
    total                                     = 48 bytes

  Java 8 (char[])
    String object                             = 24 bytes (no coder field, same size after pad)
    char[5]         12 + 4 + 10 = 26          -> padded to 32 bytes
    total                                     = 56 bytes
                                                saving = 8 of 56 = 14 percent

  A realistic 40-character log token
    Java 8: 24 + (12 + 4 + 80 -> 96)          = 120 bytes
    Java 9: 24 + (12 + 4 + 40 -> 56)          =  80 bytes
                                                saving = 40 of 120 = 33 percent

  One million such strings: 114.4 MB -> 76.3 MB, i.e. 38.1 MB reclaimed.
```

The value array itself does halve exactly — 80 bytes to 40 — which is the number the JEP quotes. Everything below 50 percent in the totals above is fixed overhead you cannot compact away, so the practical lesson is that Compact Strings pay best on long strings and barely register on a heap full of two-character keys. And because the coder is per-string, a single emoji in a field promotes that entire string back to 2 bytes per character, including all its ASCII.

---

## 6. How It Works — Detailed Mechanics

### 6.1 String Immutability Contract

```java
public final class String implements Serializable, Comparable<String>, CharSequence {
    @Stable private final byte[] value;   // @Stable = trusted final by JIT
    private final byte coder;             // LATIN1 = 0, UTF16 = 1
    private int hash;                     // lazily computed, benign data race (JMM §17.5)
    private boolean hashIsZero;
}
```

The `@Stable` annotation on `value` tells the JIT compiler to trust it as effectively constant, enabling aggressive scalar replacement and loop optimisations. `String` is the JDK's canonical worked example of [Effective Java Item 17: "Minimize mutability"] — final class, all fields private and final, no mutator, and no way for a caller to reach the backing array — and the payoff list in that item is exactly what this class gets: free thread safety, safe sharing via the constant pool, and a hash code that can be cached because it can never go stale.

### 6.2 String.intern() Mechanics

```java
// intern() returns the canonical representation from the string table.
// Two strings with identical content yield the same reference after interning.

String s1 = new String("abc");
String s2 = new String("abc");

System.out.println(s1 == s2);           // false — two heap objects
System.out.println(s1.intern() == s2.intern()); // true — both return the table entry

// String table size default: 65536 buckets (power-of-2 hash table)
// Tune with: -XX:StringTableSize=1048576  (1M buckets for intern-heavy apps)
// Inspect: jcmd <pid> VM.stringtable statistics
```

**When intern() helps:** deduplicate millions of short, repeating strings (IP addresses, HTTP headers, enum-like constants from database). Not for arbitrary user input — unbounded growth fills the table.

**String Deduplication** (`-XX:+UseStringDeduplication`): the collector automatically deduplicates the `byte[]` backing arrays of equal `String`s without programmer involvement. Introduced for G1 in Java 8u20 and extended to Serial, Parallel, ZGC and Shenandoah in Java 18, so it is no longer a G1-only lever. Different from interning (separate `String` references, one shared array).

### 6.3 StringBuilder Performance

```java
// BROKEN: O(n^2) due to quadratic string copies
String result = "";
for (String word : words) {
    result += word + " ";   // creates a new String each iteration
}

// FIX: O(n) — one buffer, one final toString()
StringBuilder sb = new StringBuilder(words.size() * 16); // pre-size the buffer
for (String word : words) {
    sb.append(word).append(' ');
}
String result = sb.toString();
```

**Capacity matters:** `StringBuilder` defaults to 16 characters. Each resize grows the buffer to `2 * old + 2` characters and copies — note this is *not* `ArrayList`'s 1.5x growth; `StringBuilder` roughly doubles. Pre-sizing to approximate final length avoids 3–5 resize + copy cycles for large outputs.

### 6.4 StringConcatFactory Strategies (Java 9+)

Early JDK 9 builds shipped a menu of six selectable strategies behind a `-Djava.lang.invoke.stringConcat` system property. That menu is gone; the surviving code picks between exactly two paths on **arity**, with no user-facing switch:

- **`generateMHInlineCopy`** — the normal path, taken when the call site has 20 or fewer arguments (`HIGH_ARITY_THRESHOLD`). It composes `MethodHandle`s that first *mix* every argument to compute the exact final length and coder, allocate one `byte[]` of precisely that size, then *prepend* each argument into it back to front. No intermediate `StringBuilder`, no resize, no copy.
- **`SimpleStringBuilderStrategy`** — the fallback above 20 arguments, where composing that many method handles costs more than it saves. It spins a hidden class that does the obvious `StringBuilder` sequence.

A call site whose arguments exceed 200 JVM slots (`MAX_INDY_CONCAT_ARG_SLOTS`) is rejected outright and javac falls back to emitting `StringBuilder` code itself.

The exact-size path is why `+` beats Java 8's `StringBuilder` chain for short fixed-arity concatenations such as `"id=" + id + " name=" + name`: `StringBuilder` starts at 16 characters and may resize and copy, while the concat call site allocates the final array once and never grows it.

### 6.5 String.format vs formatted() vs MessageFormat

```java
// String.format — static, uses printf-style format string, ~3–5x slower than +
String s1 = String.format("Hello, %s! You are %d years old.", name, age);

// .formatted() — Java 15+, instance method, identical semantics, more readable in fluent chains
String s2 = "Hello, %s! You are %d years old.".formatted(name, age);

// MessageFormat — for localised, indexed placeholders; supports plural rules
String s3 = MessageFormat.format("Hello, {0}! You are {1,number,integer} years old.", name, age);

// Performance hierarchy (fastest to slowest for single invocation):
//   + (invokedynamic) > StringBuilder.append > String.format ≈ formatted() > MessageFormat
```

### 6.6 Text Blocks — Incidental Whitespace and Escape Sequences

```java
// The closing """ position determines how much leading whitespace is stripped.
String sql = """
        SELECT id, name
        FROM users
        WHERE active = true
        """;
// Strips 8 spaces of leading whitespace from each line (position of "SELECT").
// Trailing newline IS included (closing """ is on its own line).

// No trailing newline:
String inline = """
        SELECT *""";  // closing """ on same line as content = no trailing newline

// Escape sequences in text blocks:
String noNewline = """
        line1 \
        line2
        """;   // \<newline> continuation → "line1 line2\n"

String noTrailing = """
        trailing spaces here   \s
        """;   // \s anchor prevents trailing whitespace stripping
```

### 6.7 Unicode Correctness: chars() vs codePoints()

```java
String emoji = "Hello 😀";  // emoji is a surrogate pair (2 char values, 1 code point)

// BROKEN: iterates char values, surrogate pairs appear as 2 separate chars
emoji.chars()
     .forEach(c -> System.out.print((char) c));   // prints garbage for the emoji

// FIX: iterate code points — Unicode scalar values
emoji.codePoints()
     .forEach(cp -> System.out.print(new String(Character.toChars(cp))));

// String length vs code point count
emoji.length();           // 8 (6 chars for "Hello " + 2 chars for surrogate pair)
emoji.codePointCount(0, emoji.length()); // 7 (6 + 1 emoji)
```

### 6.8 Grapheme clusters: what a user calls one character

Code points fix surrogate pairs, but a user-perceived character can still span several code points. Unicode calls that unit an **extended grapheme cluster** (UAX #29): a base character plus combining marks, a pair of regional indicators that renders as one flag, an emoji plus a skin-tone modifier, or several emoji joined by U+200D ZERO WIDTH JOINER. Java has three units of length, and only one of them matches what the user sees:

```
  text (as code points)                  length()   codePointCount   graphemes
  e U+0301                (e + acute)        2              2              1
  U+0928 U+093F           (Hindi "ni")       2              2              1
  U+1F1EE U+1F1F3         (flag of India)    4              2              1
  U+1F44D U+1F3FD         (thumbs up, tone)  4              2              1
  U+1F468 ZWJ U+1F469 ZWJ U+1F467 (family)   8              5              1
```

Each row is one character on screen. `length()` counts UTF-16 code units and `codePointCount` counts code points; neither is the number a user sees, and for the family emoji they are 8 and 5. A "max 280 characters" rule enforced with either count rejects text the user sees as short, and a truncation at either boundary can cut a flag into one regional-indicator letter or leave a dangling ZWJ.

<!-- clip turned-round-and-torn-apart -->

Java has two grapheme-aware APIs:

```java
private static final Pattern GRAPHEME = Pattern.compile("\\X");   // [Java 9] extended grapheme cluster

static long graphemeCount(String s) {
    return GRAPHEME.matcher(s).results().count();
}

// Truncate to at most max user-visible characters without splitting one.
static String truncate(String s, int max) {
    BreakIterator it = BreakIterator.getCharacterInstance();     // grapheme rules since Java 20
    it.setText(s);
    int end = 0;
    for (int i = 0; i < max; i++) {
        int next = it.next();
        if (next == BreakIterator.DONE) return s;
        end = next;
    }
    return s.substring(0, end);
}
```

`\X` matches one extended grapheme cluster and `\b{g}` matches a grapheme boundary; both have been in `java.util.regex` since Java 9. `BreakIterator.getCharacterInstance()` follows the UAX #29 extended grapheme rules since Java 20 (JDK-8291660). Before Java 20 it keeps surrogate pairs and most combining marks together but splits ZWJ emoji sequences, so on an older runtime use `\X` or ICU4J's `BreakIterator`. The grapheme rules change with each Unicode version, and the JDK follows the Unicode version it ships with, so a count can change by one on a JDK upgrade for newly added emoji sequences. Count graphemes for user-facing limits, and count bytes in the target encoding (`s.getBytes(UTF_8).length`) for storage limits such as a `VARCHAR(255)` measured in bytes, then cut at a grapheme boundary below that byte count.

### 6.9 Normalization: why two identical-looking strings are not `equals`

Surrogate pairs are the Unicode trap people know about. Normalization is the one that
actually reaches production, because the two strings render **pixel-identically** and only
`equals()` disagrees. The character `é` has two legal encodings:

```
  NFC (composed)     e-acute  = U+00E9                       -> 1 char,  length() == 1
  NFD (decomposed)   e        = U+0065
                     + acute  = U+0301 (combining accent)    -> 2 chars, length() == 2
```

```java
String composed   = "café";        // café, NFC
String decomposed = "café";       // café, NFD

composed.equals(decomposed);            // false
composed.length();                      // 4
decomposed.length();                    // 5
composed.hashCode() == decomposed.hashCode();   // false -> different HashMap buckets
```

Both print `café`. Both are correct Unicode. Neither is a bug. `String.equals` compares
`byte[]` contents, so it says they differ — which means a `HashMap` keyed on user-supplied
text can hold **two entries that look the same in every log line and every UI**, and a
`Set` deduplication silently keeps both.

**The fix is to normalize at the trust boundary**, once, on the way in — never at
comparison time scattered through the code:

```java
import java.text.Normalizer;

String canonical = Normalizer.normalize(input, Normalizer.Form.NFC);
```

The four forms and when each is right:

| Form | What it does | Use it for |
|------|--------------|-----------|
| **NFC** | Canonical decompose, then recompose | The default. Storage, comparison, keys, network |
| **NFD** | Canonical decompose only | Stripping accents; text processing that inspects combining marks |
| **NFKC** | Compatibility decompose, then recompose | Search and identifier matching — folds `ﬁ`→`fi`, `②`→`2`, full-width→ASCII |
| **NFKD** | Compatibility decompose only | Same as NFKC where you also want marks separated |

The K forms are **lossy** — `NFKC` turns `x²` into `x2` — so they are right for a search
index and wrong for stored content you will render again. Do not reach for `NFKC` just
because it matches more; you cannot get the superscript back.

**Where this actually bites.** Text originating on macOS arrives decomposed far more often
than text from Linux or Windows, because Apple's filesystems store filenames in a
decomposed form. So a filename read from a Mac-authored archive does not `equals()` the
same name typed into a form on a Linux server, and the resulting "file not found" for a
file that is visibly right in a directory listing is a genuinely painful hour. The same
applies to usernames and email addresses pasted from different platforms.

Two more rules worth stating outright:

- **Normalize before hashing, signing, or storing** — not after. A signature over
  unnormalized text verifies only against a byte-identical copy.
- **Normalization is not case folding, and neither is a security boundary on its own.**
  For a username uniqueness check you want NFKC plus case folding plus an explicit
  confusable policy; `equalsIgnoreCase` alone lets `admin` and `аdmin` (Cyrillic а,
  U+0430) coexist.

### 6.10 String intrinsics: why Latin-1 is a performance decision

Compact Strings (§4.1) are usually taught as a memory optimization — a Latin-1 string
stores one byte per character instead of two. The half that gets left out is that the
`coder` flag also selects which **machine code** runs.

`String.equals`, `String.compareTo`, `String.indexOf`, `String.hashCode`, and
`Arrays.equals` are HotSpot **intrinsics**: the JIT replaces the Java bytecode with
hand-written assembly stubs that use the CPU's SIMD registers to compare 16 or 32 bytes per
instruction rather than one `char` per loop iteration. The Latin-1 (one byte per character)
paths get the widest of these stubs, because twice as many characters fit in a vector
register.

The consequence is a cliff, not a slope:

```java
String latin1 = "user-agent";           // coder == LATIN1, 10 bytes, vectorized path
String utf16  = "user-agentµ";     // one micro sign -> coder == UTF16, 22 bytes
```

A **single** non-Latin-1 character anywhere in the string flips `coder` for the *whole*
string. Its footprint doubles and its `indexOf`/`equals` move to the narrower UTF-16 stub.
Nothing warns you; the string simply costs more in both dimensions.

What to do with that:

- For hot-path identifiers you control — header names, enum-ish protocol tokens, cache
  keys, log field names — **keep them ASCII**. This is not micro-optimization theatre; it
  is the difference between the fast stub and the slow one on a string compared millions
  of times a second.
- `String.hashCode()` caches its result in the `hash` field, with a separate `hashIsZero`
  flag so that a string whose hash is genuinely `0` is not recomputed forever. That makes a
  repeatedly-hashed constant cheap after the first call — another reason interned protocol
  constants pay off (§6.2).
- Do not "optimize" by hand-writing a character loop. A `for` loop over `charAt()` is
  *slower* than `indexOf`, because you have opted out of the intrinsic. The JDK method is
  the fast path.

### 6.11 Zero-copy parsing: stop allocating substrings

`String.substring()` has copied since Java 7 — the shared-`char[]` version that caused the
Java 6 leak (Pitfall 4) is gone, and with it the free substring. Every `substring()` call
allocates a new object plus a new `byte[]`. A parser that splits a line into 8 fields
allocates 9 objects per line; at 100,000 lines/second that is 900,000 allocations/second
feeding straight into the young generation.

The lazy fix is to not create the strings you never look at:

```java
// ALLOCATING: 9 objects per line, 8 of them thrown away immediately
String[] parts = line.split(",");
long id = Long.parseLong(parts[0]);
if (!"OK".equals(parts[3])) return;

// ZERO-COPY: index arithmetic, 0 objects per line
int c1 = line.indexOf(',');
long id = Long.parseLong(line, 0, c1, 10);          // parses in place, no substring
int c2 = line.indexOf(',', c1 + 1);
int c3 = line.indexOf(',', c2 + 1);
int c4 = line.indexOf(',', c3 + 1);
if (!line.regionMatches(c3 + 1, "OK", 0, 2)) return;
```

The two JDK methods doing the work here are worth knowing by name:

- **`Long.parseLong(CharSequence, int begin, int end, int radix)`** and the matching
  `Integer.parseInt` overload (Java 9+) parse a *range* of an existing `CharSequence`. No
  substring, no intermediate `String`.
- **`String.regionMatches(int, String, int, int)`** compares a range against another string
  without extracting either. There is a `regionMatches(boolean ignoreCase, ...)` overload
  when you need case insensitivity, which is also much cheaper than
  `substring().equalsIgnoreCase()`.

For a read-only *view* rather than an index, `CharBuffer.wrap(seq, start, end)` gives a
`CharSequence` over the original with no copy — usable anywhere an API takes `CharSequence`,
including `Matcher`. Note the direction of the constraint: `Pattern`/`Matcher` accept
`CharSequence`, but `Matcher.group()` returns a fresh `String`, so a regex parser is
zero-copy only up to the point where you ask for a group.

**One thing not to fix.** `split()` is not always the regex engine: `String.split` has a
fast path that skips `Pattern` compilation when the argument is a single character that is
not a regex metacharacter (or a backslash-escaped non-alphanumeric). So `line.split(",")`
does not compile a pattern, while `line.split("\\s*,\\s*")` does — and if you are calling
the latter in a loop, hoist a `static final Pattern` and reuse it rather than recompiling
per call. Measure before rewriting a parser into index arithmetic; do this where the
profiler points, not everywhere.

---

## 7. Real-World Examples

### 7.1 HTTP Header Names as Shared Constants (Netty)

Netty does not lean on `String.intern()` for header names — it defines them as `AsciiString` constants (`HttpHeaderNames.CONTENT_TYPE`, `HttpHeaderNames.AUTHORIZATION`). `AsciiString` wraps a `byte[]` directly, caches its hash, and compares without decoding to UTF-16, so header handling never allocates a `String` at all on the hot path. The transferable lesson is the one interning also teaches: for a small, closed vocabulary used millions of times, hoist it into shared constants once instead of materialising it per request — but a purpose-built type beats the global string table, which you cannot bound.

### 7.2 Charset and Class Names Inside the JDK

The JDK itself relies on constant pooling for its own hot vocabularies. `StandardCharsets.UTF_8` is a single shared `Charset` instance rather than a name looked up per stream, and class and package names are interned during class loading so the loader's internal maps can compare keys by reference. Both are the same pattern: a closed, JVM-controlled set of values where sharing one instance is provably safe.

### 7.3 Log4j 2 / Logback Pattern Caching

Logging frameworks cache compiled `MessagePattern` objects keyed by the pattern `String`. They rely on `String.equals()` for map key equality — not `==` — which is why `String.intern()` is not needed here. The lesson: use `intern()` only when `==` comparison speed matters AND you control all input paths.

### 7.4 Metadata Strings Built Once at Startup

ORMs and serialization frameworks resolve entity field names, column names, and property paths once when they build their metadata model, then reuse those `String` instances for the life of the process. The saving is not the interning mechanism specifically — it is that a name resolved at bootstrap is never rebuilt per row, so a loop mapping 50,000 rows allocates no name strings at all. Applying `intern()` to values that arrive at runtime would invert this and grow the table without bound.

---

## 8. Tradeoffs

| Approach | Pros | Cons | Best For |
|---|---|---|---|
| `+` concatenation (Java 9+) | Readable; `StringConcatFactory` optimises fixed arity | Still creates objects per expression in complex loops | Short, readable one-liners outside loops |
| `StringBuilder` | Explicit control; best for N-iteration loops | Verbose; easy to forget `toString()` | Loops, dynamic content building |
| `StringBuffer` | Thread-safe without external sync | ~20–30% slower than `StringBuilder` due to synchronized; almost never needed | Only in legacy APIs requiring `StringBuffer` |
| `String.join` / `Collectors.joining` | Clean API for collections/arrays | Creates `StringJoiner` overhead; not for mixed content | Joining arrays/lists with delimiter |
| `String.format` / `formatted()` | Readable formatted output | 3–5x slower than `+`; parsing overhead each call | Debug messages, logs, human output |
| `MessageFormat` | Locale-aware, supports plurals | Slowest; verbose API | I18N / L10N requirements |
| `String.intern()` | Reduces heap for repeated strings | Risk of table overflow; moved to heap (GC-eligible) in Java 7u40+ | Controlled, finite set of known strings |
| String deduplication | Transparent; no code change needed | Only shares `byte[]` backing arrays; `String` references remain separate, so `==` is still false | GC-managed dedup without code coupling |

---

## 9. When to Use / When NOT to Use

### Use `StringBuilder` when:
- Building a `String` in a loop with unknown or large N (> ~3 concatenations)
- Constructing SQL/HTML/JSON by parts in a method
- Appending to a growing buffer in a generator or formatter class

### Use `+` (invokedynamic) when:
- 2–5 fixed-arity concatenations in one expression
- Readability is more important than micro-performance
- Java 9+ (the `StringConcatFactory` makes it safe)

### Use `String.format` / `formatted()` when:
- Output format is important and `printf`-style placeholders aid clarity
- Not in a hot path (avoid in tight loops processing >100k items/sec)

### Use `String.intern()` when:
- You have a finite, known set of strings (enum-like constants from external data)
- You are implementing a `Symbol` or `Name` type where `==` identity checks are a performance feature
- NOT for arbitrary user input — unbounded interning causes memory pressure and GC pauses

### Do NOT use `StringBuffer` unless:
- A legacy API requires it (e.g., `append(StringBuffer)` method signature you cannot change)
- You are targeting pre-Java 5 environments (irrelevant for any modern work)

---

## 10. Common Pitfalls

### Pitfall 1: `+` in a loop compiling to quadratic copies (Java 8)
```java
// Java 8 BROKEN: each += creates a new String, copying all previous content
String log = "";
for (LogEntry e : entries) {
    log += e.getMessage() + "\n";  // O(n^2) memory allocations
}
// Fix: StringBuilder. Java 9+ helps only WITHIN one expression: the loop body is a single
// fixed-arity concat, so each iteration executes its own invokedynamic call site and builds
// a whole new String from the accumulated one -- still O(n^2) copying, just a faster constant.
StringBuilder log = new StringBuilder();
for (LogEntry e : entries) {
    log.append(e.getMessage()).append('\n');
}
```

### Pitfall 2: Comparing strings with `==`
```java
// BROKEN
String input = request.getParameter("action");
if (input == "delete") {  // false — input is a new heap object, not the literal
    performDelete();
}

// FIX
if ("delete".equals(input)) {  // null-safe; uses .equals()
    performDelete();
}
```

### Pitfall 3: Interning unbounded data
```java
// BROKEN: username comes from HTTP — unbounded; attacker can flood the string table
String user = username.intern();  // denial-of-service via string table overflow

// FIX: only intern known-finite sets
private static final Map<String, String> ALLOWED_HEADERS = Map.of(
    "content-type", "content-type".intern(),
    "authorization", "authorization".intern()
);
```

### Pitfall 4: substring memory leak (Java 6 and earlier)
In Java 6 and earlier, `substring()` kept a reference to the original `char[]` backing array. Long strings in memory for the lifetime of a small substring. Fixed in Java 7u6 by making `substring()` copy the backing array.

### Pitfall 5: `charAt()` on emoji / surrogate pairs
```java
// BROKEN: emoji is 2 chars, but one code point
String s = "A😀B";
System.out.println(s.charAt(1));  // '\uD83D' — high surrogate, not printable
System.out.println(s.length());   // 4, not 3

// FIX: use codePoints() or handle surrogate pairs explicitly
s.codePoints().forEach(cp -> System.out.print(new String(Character.toChars(cp))));
```

### Pitfall 6: Truncating notification text at a code-point boundary
A push-notification service cut message previews to 100 code points with `s.offsetByCodePoints(0, 100)`, which fixed the earlier surrogate-pair bug. Previews then began ending in a lone regional-indicator letter where a flag had been cut in half, or in a different family emoji where a ZWJ sequence had been cut after its second person. The cause is that a code point is not a user-visible character. **Fix**: cut with `BreakIterator.getCharacterInstance()` (Java 20+) or the `\X` regex, and test with flag, skin-tone, ZWJ, and combining-mark inputs.

### Pitfall 7: `String.format` in hot logging paths
```java
// BROKEN: formats the string even if log level is INFO and debug is off
logger.debug("Processing record: " + record.toString());  // Java 8 style, still builds String

// FIX: use SLF4J parameterised logging (defers toString until level is enabled)
logger.debug("Processing record: {}", record);
```

---

## 11. Technologies & Tools

| Tool / Feature | Version | Purpose |
|---|---|---|
| `StringConcatFactory` | Java 9 (JEP 280) | `invokedynamic` bootstrap for `+` operator |
| Compact Strings | Java 9 (JEP 254) | `byte[]` + coder; halves memory for ASCII strings |
| Text Blocks | Java 13 preview → Java 15 GA (JEP 378) | Multi-line string literals with incidental whitespace stripping |
| String Templates | Previewed in Java 21 (JEP 430) and 22 (JEP 459), then **withdrawn**; not present in Java 23 or later | A redesign may return in a future release; there is no shipping interpolation syntax today |
| String deduplication | G1 since Java 8u20; all collectors since Java 18 | `-XX:+UseStringDeduplication`; shares equal `byte[]` backing arrays |
| `String.intern()` | All versions | Returns canonical instance; table on heap since Java 7u40 |
| `jcmd VM.stringtable` | Java 7+ | Dumps string table stats (count, table size, histogram) |
| `String.chars()` | Java 8 | Returns `IntStream` of `char` values (UTF-16 code units) |
| `String.codePoints()` | Java 8 | Returns `IntStream` of Unicode code points (correct for emoji) |
| `Pattern` `\X` / `\b{g}` | Java 9 | Match one extended grapheme cluster / a grapheme boundary |
| `BreakIterator.getCharacterInstance()` | Java 20 (grapheme rules) | Iterates user-perceived characters per UAX #29 |
| ICU4J (`com.ibm.icu`) | Library | Grapheme, word, and line breaking on any JDK, with its own Unicode version |
| `String.isBlank()` | Java 11 | Returns `true` if empty or whitespace only (`Character.isWhitespace`) |
| `String.strip()` | Java 11 | Unicode-aware trim; use over `trim()` which only handles `<= U+0020` |
| `String.repeat(n)` | Java 11 | Repeats string n times; uses `Arrays.copyOf` internally |
| `String.indent(n)` | Java 12 | Adjusts leading whitespace, normalises line endings |
| `String.formatted(args)` | Java 15 | Instance version of `String.format`; same performance |
| Apache Commons Text | Library | `StringUtils`, `WordUtils`, `StrSubstitutor` for advanced manipulation |

---

## 12. Interview Questions with Answers

**Q1: Why is `String` immutable in Java, and what would break if it were mutable?**
**Short:** String is immutable so it can be safely shared across threads, cached in hash maps, and pooled in the constant pool.
`String` is immutable so it can be safely shared across threads, used as a `HashMap` key, and placed in the string constant pool without copying. If `String` were mutable, a cached `hashCode()` would become stale after modification, map lookups would fail silently, and a class name passed to `ClassLoader.loadClass()` could be mutated mid-load to trigger privilege escalation — a well-known historical security concern. Immutability gives compile-time guarantees the JIT exploits via `@Stable` on the backing array.

**Q2: What is the difference between `new String("abc")` and `"abc"`?**
**Short:** "abc" is an interned compile-time literal, while new String("abc") allocates a separate heap object that fails == against it.
`"abc"` is a compile-time literal; the JVM automatically interns it — the first time it is loaded, one object is created in the string table and all references to `"abc"` share it. `new String("abc")` bypasses the table and allocates a fresh `String` object on the heap; `==` against the literal returns `false` even though `.equals()` returns `true`. The literal in the constructor argument is still interned, but the result of `new String(...)` is not. To force the heap object into the table, call `.intern()`.

**Q3: What changed in Java 9 regarding how String concatenation is compiled?**
**Short:** Java 9 replaced the compiler-built StringBuilder chain for concatenation with a single invokedynamic call via StringConcatFactory.
Before Java 9, the compiler translated `a + b + c` into `new StringBuilder().append(a).append(b).append(c).toString()` — fixed bytecode. In Java 9 (JEP 280), this became a single `invokedynamic` call-site bootstrapped by `StringConcatFactory.makeConcatWithConstants()`. The JVM selects the best strategy at link-time (`MH_INLINE_COPY` by default): it pre-allocates an exact-size `byte[]`, copies all parts in, and wraps it without an intermediate `StringBuilder`. This is faster for fixed-arity expressions and produces smaller bytecode. However, a `+` inside a loop still emits a `StringConcatFactory` call per iteration — `StringBuilder` is still needed for loops.

**Q4: Explain Compact Strings (JEP 254). How do they save memory, and when are they NOT active?**
**Short:** Compact Strings store content in a byte[] using one byte per character when every code point fits in Latin-1, otherwise two bytes.
Compact Strings (Java 9, JEP 254) store `String` content in a `byte[]` instead of `char[]`. When all code points fit in ISO-8859-1 (Latin-1), the `coder` byte is `LATIN1 (0)` and each character uses 1 byte. When any character requires UTF-16, `coder` is `UTF16 (1)` and each character uses 2 bytes. JEP 254's stated motivation is that in typical applications the great majority of `String` instances hold only Latin-1 content — logs, SQL, HTTP headers, JSON keys — so the backing array halves for almost all of them. Measure your own heap before assuming a figure; the share is workload-specific and the *object-level* saving is smaller than the array-level one. Compact Strings are NOT active when: (a) `-XX:-CompactStrings` is set, (b) the string contains any character outside ISO-8859-1 (code point > 255), or (c) building on Java 8 or earlier.

**Q5: When should you use `String.intern()`, and what are the risks?**
**Short:** String.intern() should only be used for a finite, controlled set of repeated strings, since flooding the table causes memory pressure.
Use `intern()` only for a finite, controlled set of repeated strings where reference-equality comparison provides a measured benefit. Typical qualifying sets are HTTP header names, column names from a fixed schema, and enum-like values from a configuration file. The risks: (1) the string table is bounded; flooding it with arbitrary user input causes memory pressure and long GC pauses; (2) interned strings were in PermGen (fixed size) before Java 7u40 — in modern Java they are heap-resident and GC-eligible, but the table itself is a hash table with modest default capacity (65,536 buckets); resize with `-XX:StringTableSize`; (3) profiling with `jcmd <pid> VM.stringtable` is essential before committing to an interning strategy.

**Q6: What is String Deduplication and how does it differ from interning?**
**Short:** String deduplication shares the backing byte[] between equal strings while their String objects and == stay distinct, unlike interning.
Deduplication shares the backing `byte[]` between equal strings; interning shares the `String` object itself. The collector transparently finds `String` objects on the heap whose backing arrays hold identical content and replaces all but one of those arrays with a shared reference. Unlike interning, the `String` object references remain separate — `==` between deduplicated strings is still `false`. Deduplication is transparent to the application and costs GC work rather than application CPU. It shipped for G1 in Java 8u20 and was extended to Serial, Parallel, ZGC and Shenandoah in Java 18, so the "G1 only" restriction people remember no longer applies. It is most effective in applications with many short, repeated strings created via `new String(...)` or deserialization.

**Q7: Show the memory layout difference between `String` in Java 8 and Java 9+.**
**Short:** Java 8 strings store a char[] at 2 bytes per character, while Java 9+ strings store a byte[] at 1 byte per character for Latin-1 content.
Java 8: `String` holds `char[] value` (each `char` = 2 bytes, regardless of actual content). `"hello"` backs to `char[5]` = 10 bytes.
Java 9+: `String` holds `byte[] value` + `byte coder`. `"hello"` (pure ASCII): `byte[5]` = 5 bytes, `coder = 0 (LATIN1)`. `"héllo"` is *also* `byte[5]` with `coder = 0`, because the trigger is ISO-8859-1, not ASCII, and `é` is U+00E9. Only a code point above U+00FF flips it: `"hεllo"` (Greek epsilon, U+03B5) becomes `byte[10]` with `coder = 1 (UTF16)`. Measured with JOL on JDK 23, `"Hello"` is a 24-byte `String` plus a 24-byte `byte[5]`; the Java 8 equivalent is 24 bytes plus a 32-byte `char[5]`. The `coder` and `hashIsZero` fields are Java 9+ and Java 13+ respectively; `hash` is present in both.

**Q8: Why is `StringBuilder` not thread-safe, and how do you handle multi-threaded string building?**
**Short:** StringBuilder.append() is not atomic, so concurrent calls from multiple threads can interleave and corrupt the buffer.
`StringBuilder` has no synchronisation — `append()` is not atomic: it checks capacity, possibly reallocates the buffer, then copies bytes. Two threads calling `append()` concurrently can interleave these steps, producing garbled output or an `ArrayIndexOutOfBoundsException`. For multi-threaded building: (1) use `StringBuffer` (all methods synchronized, ~20–30% slower), (2) use a per-thread `StringBuilder` and combine results at the end (best performance), or (3) use a `ConcurrentLinkedDeque<String>` + single-threaded join step. In practice, option (2) via thread-local or stream-style aggregation is almost always preferred over `StringBuffer`.

**Q9: What does a text block look like after the compiler processes it, and how is incidental whitespace stripped?**
**Short:** A text block is a compile-time transformation into a normal String constant, so it strips incidental whitespace and carries no runtime cost.
Text blocks are a compile-time transformation (JEP 378). The compiler: (1) line-terminates consistently (CRLF/CR → LF); (2) strips "incidental whitespace" — defined as the longest common leading-whitespace prefix across all non-blank content lines and the closing-`"""` line; (3) strips trailing whitespace from each line (use `\s` escape to preserve intentional trailing spaces); (4) interprets `\<newline>` as a line continuation. The result is a regular `String` constant — text blocks have zero runtime overhead. Two text blocks with the same content after processing are the same compile-time constant and may be interned like any literal.

**Q10: What is the difference between `String.chars()` and `String.codePoints()`, and when does it matter?**
**Short:** chars() yields UTF-16 code units that split supplementary characters into surrogate pairs, while codePoints() yields one int per character.
`chars()` returns an `IntStream` of UTF-16 code units (Java `char` values, 16-bit). For code points in the Basic Multilingual Plane (U+0000–U+FFFF), one code unit equals one code point. For supplementary characters (e.g., emoji, CJK Extension B), one code point spans two `char` values (a surrogate pair, U+D800–U+DFFF). `codePoints()` returns an `IntStream` of actual Unicode code points — it always gives one `int` per logical character. Use `codePoints()` whenever the input may contain emoji, symbols from supplementary planes, or when implementing Unicode-correct string length, reversal, or iteration.

**Q11: How would you efficiently reverse a `String` that may contain emoji?**
**Short:** Reverse by grapheme cluster (the `\X` regex), not by char or code point, so surrogate pairs, flags, skin tones, and ZWJ sequences stay intact.
Iterate code points rather than `char` values, so a surrogate pair is moved as one unit instead of being split. For user-visible text, go one step further and reverse grapheme clusters, because a code-point reversal still moves a combining accent in front of its base letter and reverses the people in a ZWJ family sequence.

```java
// BROKEN: reverses char values, splits surrogate pairs
String reversed = new StringBuilder("Hello 😀").reverse().toString();
// "reverse()" in StringBuilder IS smart about surrogates (it swaps them back)
// but a naive char-by-char approach would break them:
char[] chars = s.toCharArray();
// ... swap chars[i] with chars[n-1-i] → splits surrogate pairs

// FIX: code-point-aware reversal
public static String reverseCPAware(String s) {
    int[] cps = s.codePoints().toArray();
    StringBuilder sb = new StringBuilder(s.length());
    for (int i = cps.length - 1; i >= 0; i--) {
        sb.appendCodePoint(cps[i]);
    }
    return sb.toString();
}
// Note: StringBuilder.reverse() handles surrogate pairs correctly, but be explicit
// in an interview to show you know *why*.
```
`StringBuilder.reverse()` does handle surrogate pairs internally. Knowing this distinction is what separates correct Unicode handling from accidental correctness. For text a user will read, collect the `\X` matches (`GRAPHEME.matcher(s).results().map(MatchResult::group).toList()`), reverse that list, and join it.

**Q12: How do you count the characters a user sees in a Java string?**
**Short:** Count extended grapheme clusters with the `\X` regex or BreakIterator.getCharacterInstance() (UAX #29 rules since Java 20), not length() or code points.
Count extended grapheme clusters (UAX #29), not `char` values or code points. A family emoji built from three people and two ZERO WIDTH JOINERs is `length()` 8, `codePointCount` 5, and one character on screen; a flag is two regional-indicator code points; `e` plus U+0301 is two code points. `Pattern.compile("\\X").matcher(s).results().count()` works since Java 9, and `BreakIterator.getCharacterInstance()` follows the extended grapheme rules since Java 20 (JDK-8291660), while older versions split ZWJ sequences. Use the grapheme count for user-facing limits and a UTF-8 byte count for storage limits.

**Q13: Why does truncating at a code-point boundary still corrupt text?**
**Short:** A code-point cut can split one grapheme: half a flag, a base letter without its accent, or a ZWJ emoji sequence cut after the joiner.
A code-point boundary only avoids splitting a surrogate pair. One user-visible character can span several code points, so `s.substring(0, s.offsetByCodePoints(0, n))` can leave one regional-indicator letter of a flag, separate a letter from its combining accent, drop a skin-tone modifier, or end on a dangling ZERO WIDTH JOINER. Find the cut with `BreakIterator.getCharacterInstance()` on Java 20+ (call `next()` n times and cut at the last boundary) or with the `\X` regex, and cover the code with tests that use flags, skin tones, ZWJ families, and combining marks.

**Q14: What are the four String comparison methods and their correct use cases?**
**Short:** == compares object identity, equals() and equalsIgnoreCase() compare content, and compareTo() gives a lexicographic sort order.
`==` compares object identity (reference equality) — use only when comparing interned strings or the exact same reference. `.equals()` compares content character by character — use for all user-facing equality. `.equalsIgnoreCase()` compares character by character using `Character.toUpperCase()` then `Character.toLowerCase()` and is **locale-independent**, so `"i".equalsIgnoreCase("I")` is `true` in every locale, Turkish included. The Turkish-I trap belongs to `toLowerCase()`/`toUpperCase()` *without* an explicit `Locale` argument, which do consult the default locale: in `tr-TR`, `"i".toUpperCase()` yields `"\u0130"` (dotted capital I), so a case-normalise-then-compare idiom breaks where `equalsIgnoreCase` would not. Pass `Locale.ROOT` whenever you case-fold for protocol purposes. `.compareTo()` / `.compareToIgnoreCase()` gives a lexicographic ordering — use for sorting. For locale-correct comparison (sorting names, user input), use `java.text.Collator` which honours locale-specific ordering rules (e.g., accented characters in French, ß in German).

**Q15: How does `String.hashCode()` work, and why can a hash code be 0 for a non-empty string?**
**Short:** String.hashCode() computes a polynomial hash with base 31 and caches it, with a Java 13 hashIsZero flag avoiding recomputation of a zero hash.
`hashCode()` computes `s[0]*31^(n-1) + s[1]*31^(n-2) + ... + s[n-1]` modulo the `int` overflow boundary (31 is a small prime that reduces collisions). The result is cached in the `hash` field after first computation. Java 8 has a race (two threads compute it simultaneously) — both compute the same value, making the benign data race safe by the JMM's guarantee that `int` writes are atomic and the computation is deterministic. In Java 13+, a second field `hashIsZero` is added: if the hash computes to exactly 0, it is stored as 0 and `hashIsZero = true` prevents re-computation on every call (before Java 13 such a string re-hashed on every single call — `""` and the classic `"polygenelubricants"` are the well-known examples). Practical implication: never rely on `hash == 0` to mean "not computed."

**Q16: How does `String.strip()` differ from `String.trim()`, and why should you prefer `strip()` in Java 11+?**
**Short:** strip() removes Unicode whitespace via Character.isWhitespace(), while trim() only strips characters at or below code point U+0020.
`trim()` removes leading and trailing characters with code point ≤ U+0020 (space and ASCII control characters). `strip()` (Java 11) uses `Character.isWhitespace()`, which additionally removes Unicode whitespace like U+00A0 (no-break space), U+2009 (thin space), U+3000 (ideographic space), and others. Modern web and database content often includes these Unicode whitespace characters from copy-paste, rich-text editors, or non-English sources. `trim()` on such a string returns a string that still looks padded to the user. `stripLeading()` and `stripTrailing()` are available for asymmetric stripping. Prefer `strip()` for all new code on Java 11+.

**Q17: Describe three places in the JDK where `String` interning or constant pooling provides a concrete performance benefit.**
**Short:** Interned strings speed up class loading, Boolean.toString(), and enum name comparisons by letting == replace content equality checks.
(1) **Class loading**: class and package names are interned during class loading. `Class.getName()` returns an interned string, allowing the class loader's internal hash maps to use `==` for key comparison. (2) **`Boolean.toString()`**: returns `"true"` or `"false"`, both compile-time literals that are already interned — no allocation occurs. The contrast is instructive: `Integer.toString(int)` has *no* such cache and allocates a fresh `byte[]` and `String` on every call, even for single digits, which is why logging an int in a hot loop allocates and logging a boolean does not. (3) **Enum name constants**: every enum's `.name()` field is initialised from a string literal interned at compile time. Two references to `Status.ACTIVE.name()` return the same `String` object, so `==` comparisons in switch expressions on enum names are safe (though `.equals()` is still safer for external input).

**Q18: Two strings render identically in the UI but `equals()` returns `false`. What is going on and how do you fix it permanently?**
**Short:** They differ in Unicode normalization form; normalize with Normalizer to NFC at the trust boundary, not at comparison time.

They are the same text in two different Unicode **normalization forms** — almost always a composed (NFC) form against a decomposed (NFD) one. The character `é` is legally either the single code point U+00E9 or the pair `e` + U+0301 (a combining acute accent), so `"café"` can be 4 chars or 5. `String.equals` compares `byte[]` contents, so it reports them as different, and because `hashCode()` differs too they land in different `HashMap` buckets — which is how you end up with two "identical" entries in a `Set` and a "file not found" for a filename that is visibly right in the directory listing. Text originating on macOS arrives decomposed far more often than text from Linux or Windows, because Apple's filesystems store filenames in a decomposed form, so this reliably shows up at platform boundaries. The permanent fix is `Normalizer.normalize(input, Normalizer.Form.NFC)` applied **once at the trust boundary** — on ingestion, before storing, hashing, or signing — never scattered at each comparison site. Use NFC for storage and keys; use NFKC only for search and identifier matching, remembering it is lossy (`x²` becomes `x2`), so it is wrong for content you will render again. And do not mistake normalization for a security control: username uniqueness needs NFKC plus case folding plus an explicit confusable policy, since `admin` and `аdmin` with a Cyrillic а are distinct under every normalization form.

**Q19: Why is a single non-ASCII character in a hot-path string a performance problem, not just a memory one?**
**Short:** One non-Latin-1 char flips the whole string's coder to UTF-16, doubling its size and moving it off the widest SIMD intrinsic paths.

Because the Compact Strings `coder` flag selects the machine code, not just the storage width. `String.equals`, `compareTo`, `indexOf`, and `hashCode` are HotSpot intrinsics — the JIT replaces the bytecode with hand-written assembly that compares 16 or 32 bytes per instruction using SIMD registers — and the Latin-1 (one byte per character) paths get the widest of those stubs, because twice as many characters fit in a vector register. A `coder` is a property of the whole string, so **one** non-Latin-1 character anywhere flips it: `"user-agent"` is 10 bytes on the wide path, and `"user-agentµ"` is 22 bytes on the narrower one. Nothing warns you; the string just costs more in both dimensions. The practical rule is to keep identifiers you control and compare millions of times a second — header names, protocol tokens, cache keys, log field names — ASCII. The corollary matters just as much: do not hand-write a `charAt()` loop to "optimize" a search, because that opts out of the intrinsic and is slower than `indexOf` [Effective Java Item 67: "Optimize judiciously"]. The JDK method is the fast path.

**Q20: A CSV parser allocates 900,000 objects/second. How do you cut that without changing what it parses?**
**Short:** Parse in place with indexOf, regionMatches, and the range-taking parseLong overloads instead of materializing substrings.

Stop creating the strings you never look at. `String.substring()` has copied since Java 7 — the shared-`char[]` version is gone — so splitting a line into 8 fields allocates 9 objects, and at 100,000 lines/second that is 900,000 allocations feeding the young generation. The fix is index arithmetic over the original line: `indexOf(',', from)` to walk the delimiters, `Long.parseLong(CharSequence, begin, end, radix)` (and the matching `Integer.parseInt` overload, both Java 9+) to parse a *range* without materializing a substring, and `String.regionMatches(int, String, int, int)` to compare a field against a constant without extracting either. That takes the per-line allocation to zero for the fields you only test. Where you need a read-only view rather than an index, `CharBuffer.wrap(seq, start, end)` gives a `CharSequence` over the original with no copy, usable anywhere an API takes `CharSequence` including `Matcher` — though `Matcher.group()` returns a fresh `String`, so a regex parser is zero-copy only up to the point you ask for a group. One thing not to "fix": `String.split` has a fast path that skips `Pattern` compilation when the argument is a single non-metacharacter, so `split(",")` compiles nothing while `split("\\s*,\\s*")` does — hoist a `static final Pattern` for the latter. Measure first and rewrite where the profiler points [Effective Java Item 67: "Optimize judiciously"]; index arithmetic is harder to read than `split`, and that cost is real everywhere it does not buy anything.

---

## 13. Best Practices

1. **Prefer `+` for ≤5 fixed parts; use `StringBuilder` for loops** — the JIT optimises small fixed-arity concatenation but cannot hoist loop-body `String` allocations [Effective Java Item 63: "Beware the performance of string concatenation"].
2. **Use `"literal".equals(variable)` pattern** — avoids `NullPointerException`; `null.equals(...)` would throw, `"literal".equals(null)` returns `false`.
3. **`String.strip()` over `String.trim()`** in Java 11+ — Unicode-correct whitespace removal.
4. **`String.isBlank()` over `.isEmpty()`** when whitespace-only strings count as "empty" for your use case.
5. **Use `codePoints()` for any Unicode iteration** that must be correct for emoji and supplementary characters, and grapheme clusters (`\X`, `BreakIterator` on Java 20+) for anything user-visible: length limits, truncation, cursor movement, reversal.
6. **Limit `intern()` to finite, controlled string sets**; monitor the table with `jcmd VM.stringtable`.
7. **Enable String Deduplication** (`-XX:+UseStringDeduplication`) when heap analysis shows a meaningful share of live heap is duplicate string data (check with `jmap -histo` or JOL's `string-compress` mode); supported on every collector since Java 18.
8. **Pre-size `StringBuilder`** when the final length is predictable: `new StringBuilder(expectedLength)` avoids resize copies.
9. **Text blocks for multi-line literals** (Java 15+): no escaping of inner `"`, incidental whitespace is stripped, content is version-control friendly (no `\n` noise).
10. **For locale-sensitive string comparison** (user-facing sort, search), use `java.text.Collator.getInstance(locale)` rather than `compareTo()` / `equalsIgnoreCase()`.

---

## 14. Case Study

**Scenario: Bulk log-line builder in a high-throughput audit service**

A financial audit service processes 50,000 events per second, building a structured log line per event for an immutable audit trail. Initial code used `String.format()` inside the hot loop.

**Before (production incident — 18% CPU on string formatting):**
```java
public String buildAuditLine(AuditEvent e) {
    return String.format(
        "[%s] user=%s action=%s resource=%s result=%s duration=%dms",
        e.getTimestamp(), e.getUserId(), e.getAction(),
        e.getResource(), e.getResult(), e.getDurationMs()
    );
}
// Called 50,000 × per second → 50,000 × printf parse overhead
```

**After (profiling-driven fix):**
```java
private static final int AVG_LINE_LEN = 120;

public String buildAuditLine(AuditEvent e) {
    return new StringBuilder(AVG_LINE_LEN)
        .append('[').append(e.getTimestamp()).append("] user=")
        .append(e.getUserId()).append(" action=")
        .append(e.getAction()).append(" resource=")
        .append(e.getResource()).append(" result=")
        .append(e.getResult()).append(" duration=")
        .append(e.getDurationMs()).append("ms")
        .toString();
}
// Zero printf parsing; pre-sized buffer; single toString() allocation.
// Result: 18% CPU → 4% CPU for string building; allocation rate -60%
```

**Measurement — illustrative shape, not a published benchmark.** Re-run it on your own hardware and JDK before quoting a number; what generalises is the *ordering* and the rough ratio, not the absolute figures:
```
Benchmark                    Mode  Cnt   Score   Error  Units
StringFormat.format          avgt   10   412 ±   8  ns/op
StringFormat.sbAppend        avgt   10    78 ±   2  ns/op
StringFormat.invokedynamic   avgt   10   105 ±   3  ns/op  (+ operator, 6 parts)
```

`StringBuilder.append()` is ~5x faster than `String.format()` for fixed-arity, high-frequency log building. For low-frequency human-readable output, `String.format()` remains preferable for clarity.

**See also:**
- [Performance and Tuning](../performance_and_tuning/performance_and_tuning.md) — JMH benchmarking methodology
- [JVM Internals](../jvm_internals/jvm_internals.md) — object header layout, GC impact of allocation rate

---

## Related / See Also

- [Core Language](../core_language/core_language.md) — Java object model, immutability contract, equals/hashCode for String
- [Java 9–21 Features](../java9_to_21_features/java9_to_21_features.md) — text blocks (JEP 378, Java 15), invokedynamic string concat (JEP 280)
- [Performance & Tuning](../performance_and_tuning/performance_and_tuning.md) — String allocation cost, StringBuilder vs String.format benchmarks with JMH
- [Java Memory Model](../java_memory_model/java_memory_model.md) — `hash` field benign data race in `String.hashCode()`
- [Arrays, Strings & Hashing](../../cs_fundamentals/arrays_strings_and_hashing/arrays_strings_and_hashing.md) — language-agnostic string/hashing fundamentals underlying `String.hashCode()` and interning
