# Internationalization and Intl

---

## 1. Concept Overview

**Internationalization (i18n)** is the engineering work that lets one codebase serve many
languages and regions. **Localization (l10n)** is the per-locale work on top: translated
messages, local formats, local content. Engineers own i18n. If i18n is wrong, no translator can
fix the output: a sentence built by string concatenation cannot be translated into Polish, a
price formatted with `toFixed(2)` is wrong in Japan, and a date parsed from `"2026-03-08"` shows
the wrong day in New York.

| Concern | Browser mechanism | The usual defect |
|---------|-------------------|------------------|
| Which locale | URL, saved preference, `Accept-Language`, `navigator.languages` | Guessing from IP, or ignoring the user's explicit choice |
| Numbers, dates, lists | The `Intl` formatter family | Hand-written formats, `split(' ')` on formatted output |
| Sentences with variables | ICU MessageFormat, MessageFormat 2 | Concatenation that breaks under plurals, gender and word order |
| Delivery | One message chunk per locale | Every locale in the entry bundle, or a computed import that globs all of them |
| Direction and language | `lang`, `dir`, `<bdi>`, isolates | Numbers jumping to the wrong side of a right-to-left name |
| Money and time | `Intl.NumberFormat` currency style, `Temporal` | Floats for money, offsets stored as if they were time zones |

This module owns the client half of i18n. Logical properties (`margin-inline-start`) and
mirroring layouts for right-to-left scripts belong to
[CSS Layout and the Cascade](../css_layout_and_the_cascade/css_layout_and_the_cascade.md)
section 6.7. Chunk boundaries and why a computed `import()` defeats them belong to
[Modules, Bundling and the Build Pipeline](../modules_bundling_and_the_build_pipeline/modules_bundling_and_the_build_pipeline.md).
WCAG's language criteria are in
[Accessibility and WCAG](../accessibility_and_wcag/accessibility_and_wcag.md).

---

## 2. Intuition

> **One-line analogy**: a translator gets your sentence templates the way a printer gets a mold.
> If you hand over half-sentences and glue them together in code, every language with a
> different word order or plural system prints a broken page.

**Mental model**: separate three layers. **Locale** is a tag such as `pl-PL` that the app
negotiates once per request. **Formatting** turns a number, date or list into text for that
locale, and the `Intl` objects own it. **Messages** are whole sentences with named slots and
plural or gender branches, written in a message format so translators can reorder and branch
them. Code passes values in. It never assembles the sentence.

**Why it matters**: English has two cardinal plural forms. Polish and Russian have four, Arabic
and Welsh have six, and Japanese has one. A codebase that writes `count === 1 ? "item" : "items"`
has encoded English grammar into logic that every other language must fight.

**Key insight**: **formatted text is output, never data.** The moment code parses, splits or
compares a string that `Intl` produced, it depends on CLDR data that changes between browser
releases. ICU 72 changed the space before "PM" in US English to a narrow no-break space, and
sites that split on `" "` broke in production.

---

## 3. Core Principles

- **The user's explicit choice wins.** A locale in the URL or a saved setting overrides
  `Accept-Language`, which overrides the default. IP geolocation picks a region for content,
  never a language.
- **Whole messages, named arguments.** Translators receive full sentences with `{name}`
  placeholders and plural branches, never fragments.
- **Formatters do the formatting.** `Intl.NumberFormat`, `DateTimeFormat`, `PluralRules`,
  `RelativeTimeFormat`, `ListFormat` and `DisplayNames` carry CLDR data for every locale the
  browser ships. Do not hand-write separators or month names.
- **Formatted strings are for display only.** Never parse, split or snapshot-test them without
  normalizing the spaces CLDR uses.
- **Money is an integer of minor units plus a currency code.** The currency comes from the
  order, not from the locale.
- **A time zone is an IANA name, not an offset.** `-05:00` is a fact about one instant.
  `America/New_York` is a rule that changes twice a year.
- **Ship one locale's messages per page load.** Split messages per locale, and never use a
  computed import path that globs every locale.
- **Mark language and direction in markup.** `lang` drives screen-reader voices, hyphenation
  and font glyph choice. `dir` and isolation keep mixed-direction text in order.

---

## 4. Types / Architectures / Strategies

### 4.1 Locale negotiation sources

| Source | Who sets it | Trust | Use for |
|--------|-------------|-------|---------|
| URL path or subdomain (`/de/`, `de.example.com`) | The user's click or a search result | Highest: explicit and crawlable | The canonical locale of a page |
| Saved preference (cookie, account setting) | The user | High | Returning visitors |
| `Accept-Language` header | The browser | Medium: Chrome 139+ sends only the most preferred language | First visit, server-side |
| `navigator.languages` | The browser | Medium | First visit, client-side |
| IP geolocation | A database lookup | Low for language | Region defaults such as currency or shipping, never language |

### 4.2 The `Intl` family

| Object | Formats | Example output | Availability |
|--------|---------|----------------|--------------|
| `Intl.NumberFormat` | Numbers, currency, units, percent, compact | `1.234,50 €` in `de-DE` | Every current browser |
| `Intl.DateTimeFormat` | Dates and times in a time zone | `Sonntag, 6. Dezember 2026` | Every current browser |
| `Intl.PluralRules` | Plural category for a number | `few` for 2 in `pl` | Every current browser |
| `Intl.RelativeTimeFormat` | "yesterday", "in 3 days" | `5 minut temu` in `pl` | Every current browser |
| `Intl.ListFormat` | "a, b, and c" | `a, b and c` in `en-GB` | Every current browser |
| `Intl.DisplayNames` | Names of languages, regions, currencies | `Japanisch` for `ja` in `de` | Every current browser |
| `Intl.Collator` | Locale-aware sorting | `ä` before `z` in `de`, after `z` in `sv` | Every current browser |
| `Intl.Segmenter` | Graphemes, words, sentences | Japanese split into words | Baseline Widely available since 2026-10-16 |
| `Intl.DurationFormat` | "1 hour, 5 minutes" | `1 hour, 5 minutes` | Baseline Newly available since 2025-03-04 |
| `Intl.Locale` | Parse, maximize, text direction | `getTextInfo()` gives `{ direction: "rtl" }` for `ar` | `getTextInfo()` is Baseline 2026 |

### 4.3 Message formats

| Format | Syntax for a plural | Where it lives |
|--------|---------------------|----------------|
| ICU MessageFormat (MF1) | `{count, plural, one {# item} other {# items}}` | FormatJS, many TMS tools, ICU in Java and C++ |
| Unicode MessageFormat 2 (MF2) | `.input {$count :number}` then `.match $count` with variant keys | Stable since CLDR 47 (March 2025). JS: `messageformat` 4. `Intl.MessageFormat` is a TC39 proposal, not in browsers |
| Fluent | `{ $count -> [one] ... *[other] ... }` | Mozilla's system, used by Firefox |
| i18next JSON v4 | Separate keys `cart_one`, `cart_other`, `cart_few` | i18next, chosen by `Intl.PluralRules` |
| gettext PO | `msgid_plural` with `Plural-Forms` header | Server-side stacks, older tooling |

---

## 5. Architecture Diagrams

### 5.1 Locale negotiation on a request

```mermaid
flowchart LR
    classDef io fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef q fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef good fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef bad fill:#e06c75,stroke:#c0392b,color:#fff
    r(["Request<br/>GET /checkout"]) --> u{"Locale in<br/>URL path?"}
    u -->|"yes"| m(["Match with<br/>supported list"])
    u -->|"no"| c{"Saved<br/>preference?"}
    c -->|"yes"| m
    c -->|"no"| h(["Accept-Language<br/>one tag,<br/>Chrome 139+"])
    h --> m
    m --> f(["Fallback chain<br/>pt-BR, pt, en"])
    f --> red(["Redirect to<br/>/pt-BR/checkout"])
    ip(["IP geolocation"]) -.->|"region<br/>defaults only"| f
    class r io
    class u,c q
    class m,f,h step
    class red good
    class ip step
```

The redirect puts the locale in the URL, which makes the page shareable, cacheable per locale
and crawlable with `hreflang`. IP location may set a default currency or shipping region, never
the language.

### 5.2 Plural categories per language (CLDR, cardinal)

```mermaid
xychart-beta
    title "Number of cardinal plural categories"
    x-axis ["ja", "en", "fr", "pl", "ru", "ar", "cy"]
    y-axis "Categories" 0 --> 7
    bar [1, 2, 3, 4, 4, 6, 6]
```

Japanese has only `other`. English has `one` and `other`. French adds `many` for large round
numbers. Polish and Russian have `one`, `few`, `many` and `other`. Arabic and Welsh use all six:
`zero`, `one`, `two`, `few`, `many` and `other`. A ternary on `count === 1` covers one bar.

### 5.3 Why concatenation breaks

```mermaid
flowchart LR
    classDef bad fill:#e06c75,stroke:#c0392b,color:#fff
    classDef good fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef step fill:#2c313a,stroke:#56b6c2,color:#abb2bf
    a(["t('You have') + n +<br/>(n===1 ? 'item' : 'items')"]) --> b(["Polish needs 4 forms<br/>2 produkty, 5 produktów"])
    a --> c(["German puts the<br/>verb at the end"])
    a --> d(["Fragments have<br/>no context for translators"])
    b --> x(["Untranslatable"])
    c --> x
    d --> x
    w(["One message<br/>{count, plural, ...}"]) --> y(["Translator writes<br/>every form and order"])
    y --> z(["Correct in<br/>every locale"])
    class a,b,c,d,x bad
    class w,y step
    class z good
```

### 5.4 Messages from source to per-locale chunk

```mermaid
flowchart LR
    classDef io fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef store fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef good fill:#98c379,stroke:#27ae60,color:#1a1a1a
    s(["Source code<br/>message ids"]) --> e(["Extract<br/>en catalog"])
    e --> t(["TMS<br/>translators"])
    t --> v(["Validate<br/>plural forms, args"])
    v --> k(["Compile per locale<br/>messages.pl.js"])
    k --> b(["Bundler<br/>one chunk per locale"])
    b --> l(["Browser loads<br/>only pl chunk"])
    class s io
    class e,v,k step
    class t,b store
    class l good
```

The validate step catches a missing `few` branch for Polish or a renamed placeholder before
release. Compiling messages to functions removes the parser from the runtime.

### 5.5 Bidirectional text and isolation

```
Convention: UPPERCASE stands for Arabic or Hebrew letters, which run right to left.

Logical order (what the string stores):
    User: SAMIR 5 points

Visual order WITHOUT isolation (LTR page):
    User: 5 RIMAS points          <- the digit joined the RTL run and moved left

Visual order WITH <bdi>SAMIR</bdi> or U+2068 ... U+2069 around the name:
    User: RIMAS 5 points          <- the name is reversed inside its box, the 5 stays put
```

Caption: the Unicode bidi algorithm attaches a number that follows right-to-left letters to the
right-to-left run. Isolation makes the inserted name one opaque unit, so the surrounding
sentence keeps its order.

### 5.6 A DST gap in `America/New_York`

```mermaid
sequenceDiagram
    participant App
    participant Date as Date (local)
    participant T as Temporal
    App->>T: ZonedDateTime from 2026-03-08 02:30 in America/New_York
    T-->>App: 03:30-04:00, the 02:00 to 03:00 hour does not exist
    App->>T: 01:30-05:00 add 1 day
    T-->>App: 2026-03-09 01:30-04:00, same wall time
    App->>Date: new Date(2026, 2, 8, 2, 30) on a New York machine
    Date-->>App: shifted by the host zone rules, result depends on the device
```

On 2026-03-08 US clocks jump from 02:00 to 03:00. `Temporal` makes the rule explicit and
reproducible. `Date` applies whatever zone the device is in.

---

## 6. How It Works - Detailed Mechanics

### 6.1 Locale tags

A locale is a BCP 47 tag: language, then optional script, region and extensions.

```js
Intl.getCanonicalLocales(["EN-us", "zh-hant-tw"]);   // ["en-US", "zh-Hant-TW"]
new Intl.Locale("sr").maximize().toString();         // "sr-Cyrl-RS": script and region filled in
new Intl.Locale("ar").getTextInfo();                 // { direction: "rtl" }
```

Region codes are ISO 3166-1. The United Kingdom is `GB`, so `en-UK` is a valid-looking tag that
matches nothing. Chinese needs the script more than the region: `zh-Hant` is Traditional and
`zh-Hans` is Simplified, and a Hong Kong user and a Taiwan user both read Traditional.

### 6.2 Negotiation

```ts
const SUPPORTED = ["en", "en-GB", "de", "pl", "ar", "ja", "pt-BR"] as const;

// Lookup with fallback: pt-BR -> pt -> default. Exact match first, then the language alone.
export function negotiate(
  requested: readonly string[],
  fallback = "en",
  supported: readonly string[] = SUPPORTED,
): string {
  for (const tag of requested) {
    let loc: Intl.Locale;
    try { loc = new Intl.Locale(tag); } catch { continue; }   // ignore malformed tags
    const exact = supported.find((s) => s.toLowerCase() === loc.baseName.toLowerCase());
    if (exact) return exact;
    const lang = supported.find((s) => s === loc.language);
    if (lang) return lang;
  }
  return fallback;
}

// Client side, first visit only. A saved choice or the URL wins over this.
negotiate(navigator.languages);   // ["pl-PL", "en-US"] -> "pl"
```

Two platform facts shape this:

- **Chrome 139 sends only the user's most preferred language** in `Accept-Language`. A server
  that relied on the second or third entry for its fallback now sees one tag. Keep a language
  switcher on every page, and store the choice.
- **`Intl` itself negotiates against the browser's data.** `Intl.DateTimeFormat.supportedLocalesOf(["tlh", "de"])`
  returns `["de"]`. A formatter built with an unsupported tag silently falls back to the
  browser's default locale, so pass the negotiated tag, not the raw header.

### 6.3 The formatter family in practice

```js
// Build once, reuse. Construction loads locale data, formatting is cheap.
const price = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
price.format(1234.5);                                   // "1.234,50 €"

new Intl.NumberFormat("en-IN").format(12345678.9);      // "1,23,45,678.9": lakh grouping
new Intl.NumberFormat("de", { notation: "compact" }).format(1234567);   // "1,2 Mio."
new Intl.NumberFormat("en-US", { style: "unit", unit: "kilometer-per-hour" }).format(88);

new Intl.DateTimeFormat("en-US", { dateStyle: "short" }).format(new Date(2026, 2, 4)); // "3/4/26"
new Intl.DateTimeFormat("en-GB", { dateStyle: "short" }).format(new Date(2026, 2, 4)); // "04/03/2026"

new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(-1, "day");   // "yesterday"
new Intl.ListFormat("en", { type: "conjunction" }).format(["a", "b", "c"]); // "a, b, and c"
new Intl.DisplayNames(["de"], { type: "language" }).of("ja");               // "Japanisch"
["z", "ä", "a"].sort(new Intl.Collator("de").compare);                       // ["a", "ä", "z"]
```

**Cache formatters.** In a loop of 20,000 calls on Node 26, building a new
`Intl.NumberFormat` per call took about 570 ms and reusing one took about 10 ms.
`Number.prototype.toLocaleString` with options builds a formatter each time, so it cost about
the same as the slow path. In a table with thousands of cells, keep one formatter per locale and
option set.

**Use `formatToParts` when you need structure.** It returns typed pieces (`integer`, `group`,
`decimal`, `currency`) so you can style the currency sign without parsing the string.

**The space trap.** CLDR uses U+202F (narrow no-break space) as the group separator in French
and U+00A0 before the euro sign. A test that expects `"1 234,50 €"` with ASCII spaces fails. For
en-US times, ICU 72 began emitting U+202F before "AM" and "PM". Browsers then replaced it with
a normal space in date output to protect fragile sites, but the number separators stay. Compare
formatted strings only after `s.replace(/[  ]/g, " ")`, or assert on
`formatToParts`.

### 6.4 ICU message format and why concatenation breaks

```js
// BROKEN: English grammar is hard-coded into logic, and translators get fragments
const label = t("cart.youHave") + " " + n + " " + (n === 1 ? t("cart.item") : t("cart.items"));
// Polish needs: 1 produkt, 2 produkty, 5 produktów, 22 produkty, 1,5 produktu
// German needs the verb at the end of a subordinate clause. Fragments cannot move.

// FIX (ICU MessageFormat, FormatJS): one message, the translator writes every branch
import IntlMessageFormat from "intl-messageformat";
const en = new IntlMessageFormat(
  "{count, plural, =0 {No items in your cart} one {# item in your cart} other {# items in your cart}}",
  "en");
en.format({ count: 1234 });   // "1,234 items in your cart": # is locale-formatted
```

The Polish translation of the same message id has four branches, chosen by
`Intl.PluralRules("pl")`: 1 is `one`, 2 and 22 are `few`, 5, 12 and 25 are `many`, and 1.5 is
`other`. Gender works the same way with `select`:

```text
{gender, select,
  female {{name} updated her profile}
  male   {{name} updated his profile}
  other  {{name} updated their profile}}
```

MessageFormat 2 is the Unicode successor, Stable since CLDR 47 in March 2025. Its syntax makes
declarations and selection explicit:

```text
.input {$count :number}
.match $count
0   {{No items in your cart}}
one {{{$count} item in your cart}}
*   {{{$count} items in your cart}}
```

The `messageformat` 4 package formats MF2 in JavaScript today. A native `Intl.MessageFormat` is
a TC39 proposal and is not in any browser. Pick one format for the whole codebase, because the
translation management system (TMS) must understand it to show translators the branches.

Rules that keep messages translatable:

1. **One message per sentence**, with named arguments (`{name}`), never positional ones.
2. **Plural on the number that appears in the sentence.** The selector and the displayed number
   must be the same value, formatted by the message, not pre-formatted by code.
3. **Give context.** A description per message id ("button label, 20 characters max") stops
   "Book" being translated as a noun when it is a verb.
4. **No markup split across messages.** Use rich-text tags inside the message
   (`<link>terms</link>`) and map them to components in code.

### 6.5 Per-locale bundle splitting

The bundling module's case study shows the broken pattern without explaining the i18n side:

```ts
// BROKEN: a computed specifier. The bundler cannot know which files you mean, so it
// includes every JSON under ./locales (38 in that case study) as possible targets.
const messages = await import(`./locales/${navigator.language}.json`);
// Also broken at runtime: navigator.language is "pl-PL", the file is "pl.json".

// FIX: an explicit map. Each locale is its own chunk, and only the negotiated one loads.
const LOADERS = {
  en: () => import("./locales/en.json"),
  pl: () => import("./locales/pl.json"),
  ar: () => import("./locales/ar.json"),
  ja: () => import("./locales/ja.json"),
} as const;
type Supported = keyof typeof LOADERS;
const locale = negotiate(navigator.languages, "en", Object.keys(LOADERS)) as Supported;
const messages = (await LOADERS[locale]()).default;
```

Three more rules:

- **Load messages before the first render.** Rendering keys and then swapping in text causes a
  flash of `cart.title` and a layout shift. Server-render the locale's messages into the HTML,
  or await the chunk before mounting.
- **Split by route as well as by locale** for large apps: `checkout.pl.json` loads on the
  checkout route only.
- **Let `Intl` replace date-library locale data.** A date library that bundles 60+ locale
  files adds bytes that the browser's `Intl.DateTimeFormat` already has for free.

Compiler-based libraries such as Paraglide JS turn each message into its own exported function,
so the bundler drops messages a route never calls.

### 6.6 `lang`, `dir` and bidi isolation

```html
<html lang="ar" dir="rtl">
  <!-- A product name in English inside an Arabic page: mark both language and direction -->
  <p>اشتريت <span lang="en" dir="ltr">Trail Runner 2</span> أمس</p>

  <!-- User-supplied text of unknown direction: bdi isolates it and detects direction -->
  <li><bdi>{{username}}</bdi>: {{points}} نقاط</li>

  <!-- A form field for user-generated text: direction follows the first strong character -->
  <input name="display_name" dir="auto">
</html>
```

`lang` does more than most teams expect:

- **Screen readers** choose the voice and pronunciation from `lang`. WCAG 3.1.1 (Language of
  Page, Level A) requires it on the page and 3.1.2 (Language of Parts, Level AA) on passages in
  another language.
- **`hyphens: auto`** works only when `lang` is set, because hyphenation dictionaries are per
  language.
- **CJK glyphs.** Japanese and Chinese share many Unicode code points with different preferred
  glyph shapes. A font that supports both regions picks the shape from `lang`, so a Japanese
  page marked `lang="zh"` shows Chinese forms.

For text that is not HTML (a document title, a notification, a `<title>`, an `aria-label`), use
the Unicode isolates: U+2068 FIRST STRONG ISOLATE before the inserted value and U+2069 POP
DIRECTIONAL ISOLATE after it. In CSS, `unicode-bidi: isolate` gives the same effect on an
element. Mirroring the layout itself (`margin-inline-start`, `:dir(rtl)`) is in the CSS module.

**hreflang.** Each localized URL lists every alternate, including itself, and every alternate
must link back:

```html
<link rel="alternate" hreflang="en" href="https://example.com/en/trail-runner">
<link rel="alternate" hreflang="de" href="https://example.com/de/trail-runner">
<link rel="alternate" hreflang="pt-BR" href="https://example.com/pt-BR/trail-runner">
<link rel="alternate" hreflang="x-default" href="https://example.com/trail-runner">
```

A one-way link is ignored. `x-default` names the page for users who match no listed locale,
usually the language picker.

### 6.7 Currency traps

```js
// BROKEN: floats, a hard-coded symbol, two decimals for every currency
const total = items.reduce((s, i) => s + i.price, 0);       // 0.1 + 0.2 = 0.30000000000000004
const label = "$" + total.toFixed(2);                        // wrong for JPY, KWD, and for de-DE

// FIX: integer minor units from the server, the currency from the order, Intl for display
const MINOR = { USD: 2, EUR: 2, JPY: 0, KWD: 3 };            // ISO 4217 minor units
function money(minor, currency, locale) {
  const value = minor / 10 ** MINOR[currency];               // display conversion only
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(value);
}
money(123450, "EUR", "de-DE");   // "1.234,50 €"
money(1235, "JPY", "ja-JP");     // "￥1,235"
money(1234500, "KWD", "en-US");  // "KWD 1,234.500"
money(500, "USD", "de-DE");      // "5,00 $": the locale sets format, the order sets currency
```

```mermaid
flowchart LR
    classDef io fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef store fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef good fill:#98c379,stroke:#27ae60,color:#1a1a1a
    o(["Order on server<br/>123450 minor units<br/>currency EUR"]) --> j(["JSON to client<br/>integers and codes"])
    n(["Negotiated locale<br/>de-DE"]) --> f(["Intl.NumberFormat<br/>style currency"])
    j --> f
    f --> d(["1.234,50 €<br/>display only"])
    class o store
    class j,n io
    class f step
    class d good
```

The order owns the amount and the currency. The locale owns only the format. The two inputs
meet in the formatter and nowhere else.

The traps:

1. **Locale is not currency.** A German user buying from a US store pays in USD. Derive the
   currency from the order or the price list, and the format from the locale.
2. **Minor units differ.** JPY has 0 decimals, KWD and BHD have 3. `toFixed(2)` is wrong for
   both. `Intl.NumberFormat` applies the right count by default.
3. **`$` is ambiguous.** `en-US` shows CAD as `CA$5.00`, and `en-CA` shows USD as `US$5.00`. Do
   not strip the prefix to save space.
4. **Sum, then round, then format.** Round each line on minor-unit integers on the server, and
   display what the server computed. Rounding each formatted line in the client can make the
   lines disagree with the total by a cent.
5. **Never parse a formatted price.** `"1.234,50 €"` is 1234.5 in German and 1.2345 in a parser
   that assumes `.` is the decimal point.

For very large or exact decimals, `Intl.NumberFormat` accepts a decimal string and formats it
without converting to a binary float: `format("12345678901234567890.12")` keeps every digit,
while the same value as a number prints `12,345,678,901,234,567,000`.

### 6.8 Time zone traps

```js
// BROKEN: a date-only ISO string is parsed as UTC midnight
new Date("2026-03-08");          // 2026-03-08T00:00Z, which is March 7 at 19:00 in New York
new Date("2026-03-08T00:00");    // no offset: parsed as LOCAL midnight. Same string family,
                                 // opposite rules.

// FIX: keep a calendar date as a calendar date
const due = Temporal.PlainDate.from("2026-03-08");          // no time, no zone
const meeting = Temporal.ZonedDateTime.from("2026-03-08T09:00[Europe/Berlin]");
meeting.withTimeZone("America/New_York").toString();        // the same instant in New York
```

- **Store instants in UTC, and store the IANA zone name when intent matters.** "Every Monday at
  09:00 Berlin time" needs `Europe/Berlin`. A stored `+01:00` is wrong for half the year.
- **A day is not 24 hours.** On 2026-03-08 in New York, adding 1 day to 01:30 gives 01:30 the next
  day, and adding 24 hours gives 02:30. `Temporal` keeps the two operations apart. `Date`
  arithmetic in milliseconds does not.
- **Non-existent and repeated local times.** 02:30 on 2026-03-08 does not exist in New York.
  `Temporal.ZonedDateTime.from` resolves it to 03:30 by default and accepts a `disambiguation`
  option. In November, 01:30 happens twice.
- **Server and browser zones differ.** A server-rendered page formats dates in the server zone
  (often UTC), and client hydration (SSR hydration) formats them again in the user's zone. The
  texts differ, the framework reports a client hydration mismatch, and the user sees the date
  change. Pass an explicit `timeZone` to `Intl.DateTimeFormat` on both sides, or render dates
  on the client only.
- **The user's zone** is `Intl.DateTimeFormat().resolvedOptions().timeZone`. It can return a
  legacy alias such as `Asia/Calcutta`, so compare zones through `Temporal` or a canonical map,
  not by string equality.

**Temporal availability.** `Temporal` ships in Chrome 144 (2026-01-13), Edge 144 and Firefox 139
(2025-05-27). Safari does not support it, so it is Limited availability. Load a polyfill when
`globalThis.Temporal` is missing, and keep the polyfill out of the bundle for browsers that do
not need it.

---

## 7. Real-World Examples

**ICU 72 and the narrow no-break space.** When Firefox updated to ICU 72, en-US date and time
output began to use U+202F before "AM" and "PM" and U+2009 in date ranges. Mozilla's bug 1806042,
"Sites affected by the new date-time format change", records the breakage. Home Depot store
pages failed because a regular expression expected a normal space and returned `null`. Meetup
group pages went blank because `toLocaleTimeString(...).split(' ')[2]` returned `undefined`.
Firefox backed the update out of the 109 beta and, for Firefox 110, post-processed ICU output to
replace both characters with a normal space. WebKit took the same approach. Every one of these
sites parsed display text.

**Chrome reduces `Accept-Language`.** Chrome 139 sends only the user's most preferred language
in the `Accept-Language` header instead of the full list, to reduce fingerprinting. Servers that
picked the second language as a fallback now receive one tag. The fix is the order this module
recommends: URL, then saved preference, then the header, with a visible language switcher.

**Mozilla Fluent in Firefox.** Firefox's interface strings use Fluent, a message format Mozilla
designed so that each locale's translators control plurals, gender and grammatical case
themselves. The design idea is the same as ICU's: code passes variables, the message owns the
grammar.

**MediaWiki plural and gender.** MediaWiki messages use `{{PLURAL:}}` and `{{GENDER:}}` inside
the message text, and its localization guidance asks for whole words inside each branch so
translators can search and adjust them. translatewiki.net notes that a new language starts with
two plural forms, like English, and that languages on the platform have needed up to six.

---

## 8. Tradeoffs

### 8.1 Library approach

| Approach | Runtime cost | Translator experience | Plurals and gender | Fits |
|----------|--------------|----------------------|--------------------|------|
| ICU MessageFormat at runtime (FormatJS) | Message parser in the bundle, or precompiled messages | ICU is supported by most TMS tools | Full | Apps with many locales and complex grammar |
| i18next with JSON v4 | Small core, plugins | Key-per-form JSON is easy to edit | Plural keys per category, context keys for gender | Apps that want a plugin system and simple files |
| Compiler-based (Paraglide JS, Lingui with compiled catalogs) | Messages become functions, unused ones are dropped | Depends on the editor and TMS integration | Full | Bundle-size-sensitive apps |
| MessageFormat 2 (`messageformat` 4) | A formatter library | MF2 tool support is still growing | Full, with explicit selectors | New codebases planning for the Unicode standard |
| Hand-rolled `t(key)` with string interpolation | None | Fragments, no plurals | None | Never past one language |

### 8.2 Where the locale lives

| Choice | SEO | Caching | Sharing a link | Cost |
|--------|-----|---------|----------------|------|
| Path prefix `/de/` | Best, with hreflang | Simple, per path | Recipient sees the same language | Routing and redirects |
| Subdomain `de.example.com` | Good | Per host | Same | Certificates, cookies per host |
| Cookie only | Poor: crawlers see one language | `Vary: Cookie` hurts the CDN cache | Recipient sees their own language | Low |
| `Accept-Language` only | Poor | `Vary: Accept-Language` fragments the cache | Unpredictable | Low |

### 8.3 Date and time APIs

| API | Time zone rules | Calendar dates | Availability |
|-----|-----------------|----------------|--------------|
| `Date` | Host zone only, UTC methods for the rest | None: always an instant | Everywhere |
| `Intl.DateTimeFormat` | Any IANA zone, for display | Display only | Everywhere |
| `Temporal` | Explicit zones, DST disambiguation | `PlainDate`, `PlainTime`, `PlainYearMonth` | Chrome 144, Firefox 139, not Safari: polyfill |

---

## 9. When to Use / When NOT to Use

**Use a message format from the first translated string.** Retrofitting plural branches into
hundreds of concatenated strings costs far more than starting with ICU or MF2.

**Use `Intl` for every number, date, list and relative time the user reads**, even in a
single-language app. It gets grouping, decimal marks and month names right for free when the
second locale arrives.

**Use a path prefix for public, indexable pages.** Use a saved preference for signed-in app
screens where SEO does not matter.

**Use `Temporal` with a polyfill** for scheduling, recurrence, and anything that crosses a DST
boundary. Plain display of an instant needs only `Intl.DateTimeFormat` with a `timeZone`.

**Do NOT translate with machine translation at runtime in the browser** for interface strings.
Plural branches and context need a reviewed catalog.

**Do NOT format on the server and parse on the client.** Send numbers, ISO instants and currency
codes as data, and format at the edge of display.

**Do NOT use IP geolocation to choose a language.** A traveler, a Swiss user who reads French,
and a VPN user all get the wrong page.

---

## 10. Common Pitfalls

**Splitting formatted output.** Code that does `time.split(" ")` or matches `/\d+:\d+ (AM|PM)/`
broke on Home Depot and Meetup when ICU 72 changed the space. Treat formatted text as opaque, use
`formatToParts`, or format the pieces separately.

**Plurals as a ternary.**

```js
// BROKEN: English only, and translators cannot add forms
`${n} ${n === 1 ? t("file") : t("files")} deleted`

// FIX: one message, branches per locale, the number formatted inside the message
t("files.deleted", { count: n })
// en: {count, plural, one {# file deleted} other {# files deleted}}
// pl: {count, plural, one {# plik usunięty} few {# pliki usunięte} many {# plików usuniętych} other {# pliku usuniętego}}
```

**Snapshot tests that pin formatted output.** A Jest or Vitest snapshot of `"1 234,50 €"` fails on
the next browser or Node ICU update, or when a teammate's machine has a different default
locale. Pass an explicit locale and time zone in tests, normalize U+202F and U+00A0, and assert
on the parts that matter.

**`toLocaleString()` with no locale argument.** The output depends on the device, so a server in
`en-US` and a browser in `de-DE` render different text and the client hydration step reports a
mismatch. Always pass the negotiated locale.

**`en-UK` and other invalid tags.** The tag parses, matches no supported locale, and falls back
silently to the default. Validate the supported list with `Intl.getCanonicalLocales` in a test.

**Truncating translated text with a fixed width.** German strings run longer than English and
Japanese strings shorter, so a button sized to the English label overflows or clips. Test layouts
with a pseudo-locale that lengthens every string by 30-40% and wraps it in brackets, so
untranslated and clipped strings are visible.

**Names reordered by bidi.** A leaderboard row rendered `Reviews by {name}: {count}` with an Arabic
name, and the count appeared before the name. Wrapping `{name}` in `<bdi>` fixed it.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| FormatJS | ICU MessageFormat runtime, `react-intl`, Intl polyfills |
| intl-messageformat | The FormatJS ICU message formatter on its own |
| messageformat | Unicode MessageFormat 2 formatter for JavaScript |
| i18next | Plugin-based i18n with JSON v4 plural keys |
| Lingui | ICU messages with extraction and compiled catalogs |
| Paraglide JS | Compiles messages to tree-shakable functions |
| Fluent | Mozilla's message format and its JavaScript runtime |
| Crowdin | Translation management system |
| Lokalise | Translation management system |
| temporal-polyfill | Polyfill for `Temporal` where it is missing |
| CLDR | The Unicode locale data behind every `Intl` formatter |

---

## 12. Interview Questions with Answers

**Q: Why does building a sentence by concatenating translated fragments break in other languages?**
**Short:** Fragments fix English word order and English plural rules in code, and other languages need different orders and up to six plural forms that a translator cannot add.

Polish has four cardinal plural categories, Arabic and Welsh have six, Japanese has one. German
moves verbs to the end of subordinate clauses, so fixed fragment order produces wrong grammar.
Translators also lose context when they see "You have" on its own. Use one message per sentence
with named arguments and plural or select branches in ICU MessageFormat or MessageFormat 2.

**Q: Why is parsing or splitting the output of `toLocaleString` dangerous?**
**Short:** The output comes from CLDR data that changes between browser releases, so code that depends on its exact characters breaks when the data changes.

ICU 72 changed the space before "AM" and "PM" in en-US to U+202F. In Firefox this broke Home
Depot store pages, whose regular expression expected a normal space, and Meetup pages that did
`split(' ')[2]`. Firefox and WebKit then replaced the character in date output, but French
number groups still use U+202F. Use `formatToParts`, or keep the original value as data.

**Q: How should an app choose the user's locale?**
**Short:** Use the locale in the URL first, then the user's saved preference, then `Accept-Language` or `navigator.languages`, and match against a supported list with a fallback chain.

Put the result in the URL so the page is shareable and cacheable. IP geolocation may suggest a
region for currency or shipping, but not a language. Chrome 139 sends only the most preferred
language in `Accept-Language`, so a visible language switcher and a stored choice matter more
than header parsing. Match `pt-BR` to `pt-BR`, then `pt`, then the default.

**Q: What is wrong with `"$" + total.toFixed(2)`?**
**Short:** It hard-codes the symbol, the decimal mark and two minor digits, which is wrong for most locales and for currencies such as JPY with 0 decimals and KWD with 3.

It also implies the total was summed as a float, so 0.1 + 0.2 shows up. Keep money as integer
minor units plus an ISO 4217 code from the order, and format with
`Intl.NumberFormat(locale, { style: "currency", currency })`. The locale sets the format, and the
order sets the currency, so a German user paying in USD sees `5,00 $`.

**Q: Why does `new Date("2026-03-08")` show March 7 for users in New York?**
**Short:** A date-only ISO string is parsed as UTC midnight, which is the evening of the previous day in any time zone west of UTC.

The same string with a time and no offset, `"2026-03-08T00:00"`, is parsed as local midnight, so
the two forms follow opposite rules. For a calendar date with no time, use
`Temporal.PlainDate.from("2026-03-08")`, or keep the string and format it with an explicit
`timeZone: "UTC"`. Never round-trip a birthday or a due date through an instant.

**Q: Why must a stored time zone be an IANA name and not an offset?**
**Short:** An offset such as -05:00 describes one instant, while an IANA name such as America/New_York carries the DST rules, so future and recurring times stay correct.

A meeting "every Monday at 09:00 in Berlin" is +01:00 in winter and +02:00 in summer. Storing the
offset makes half the meetings an hour off. Store instants in UTC for events that happened, and
store the zone name with the local time for intent. `Temporal.ZonedDateTime` keeps both.

**Q: How does `Intl.PluralRules` decide which plural form to use?**
**Short:** It returns a CLDR category name such as one, few, many or other for a number in a given locale, and the message picks the branch with that name.

For Polish, 1 is `one`, 2 and 22 are `few`, 5, 12 and 25 are `many`, and 1.5 is `other`. English
uses only `one` and `other`, and Japanese only `other`. `type: "ordinal"` gives the categories for
1st, 2nd, 3rd: `one`, `two`, `few` and `other` in English. Message libraries call it for you, so
pass the count as a number, not a preformatted string.

**Q: How do you split translation messages per locale with a bundler?**
**Short:** Map each supported locale to its own literal dynamic import, so the bundler makes one chunk per locale and the app loads only the negotiated one.

A computed path such as `` import(`./locales/${lang}.json`) `` makes the bundler include every
file in the folder as a possible target, and a raw `navigator.language` like `pl-PL` will not
match `pl.json` anyway. Load the chunk before the first render to avoid a flash of message keys,
and split by route too in large apps.

**Q: What does the `lang` attribute change besides translation?**
**Short:** It selects the screen-reader voice, enables hyphenation, chooses CJK glyph shapes, and satisfies WCAG 3.1.1 and 3.1.2.

A Japanese page marked `lang="zh"` renders Chinese glyph forms for shared code points in fonts
that cover both. `hyphens: auto` does nothing without a language. Screen readers pronounce French
text with an English voice when `lang` is missing. Set `lang` on `html` and on any passage in
another language.

**Q: Why do numbers jump to the wrong side of Arabic or Hebrew names?**
**Short:** The Unicode bidi algorithm attaches a number that follows right-to-left letters to the right-to-left run, so it is displayed on the other side of the name.

In "User: SAMIR 5 points" with SAMIR in Hebrew, the 5 joins the right-to-left run and shows before
the name. Wrap the inserted value in `<bdi>`, or in U+2068 and U+2069 in plain text, so the name
is isolated and the sentence keeps its order. Use `dir="auto"` on inputs for user-generated
text.

**Q: Why cache `Intl` formatter instances?**
**Short:** Construction resolves the locale and loads its data, which costs far more than formatting, so building one per call slows large lists and tables.

In a 20,000-call loop on Node 26, a new `Intl.NumberFormat` per call took about 570 ms and a
reused one about 10 ms. `toLocaleString` with options builds a formatter on each call. Keep one
formatter per locale and option set, for example in a small map keyed by both.

**Q: What causes a client hydration mismatch with dates, and how do you fix it?**
**Short:** The server formats a date in its own zone and locale, the browser formats it again in the user's, and the two strings differ during client hydration.

Servers often run in UTC with `en-US`, while the user may be in `Asia/Tokyo` with `ja-JP`. Pass the
negotiated locale and an explicit `timeZone` to `Intl.DateTimeFormat` on both sides, or send the
instant as data and format it only in the browser after mount.

**Q: How do hreflang annotations work, and what breaks them?**
**Short:** Each localized page lists every alternate URL with its language tag, including itself, and every alternate must link back, or the annotations are ignored.

Use language codes with optional regions (`de`, `pt-BR`) and an `x-default` for users who match
none. Common breakages are one-way links, invalid tags such as `en-UK` (the region code is
`GB`), and alternates that redirect. Generate the set from the same route table that builds the
language switcher.

**Q: What is MessageFormat 2 and can you use it in browsers?**
**Short:** MessageFormat 2 is the Unicode successor to ICU MessageFormat, Stable since CLDR 47, and you use it through a library because `Intl.MessageFormat` is still a TC39 proposal.

MF2 makes declarations and selection explicit: `.input {$count :number}`, `.match $count`, then
variants keyed by numbers or plural categories with `*` as the catch-all. The `messageformat` 4
package formats it in JavaScript. Choose it when your translation tools support it, since
translators must see the variants.

**Q: Why does `Intl.Segmenter` matter for truncation and cursor movement?**
**Short:** It splits text into user-perceived characters and words, so code does not cut a family emoji or an accented letter in half or fail to find word breaks in Japanese.

A family emoji built from three emoji and two zero-width joiners is 8 UTF-16 code units, 5 code
points and one grapheme.
`text.slice(0, 20)` can split it. Japanese has no spaces, so `split(" ")` finds no words, while
a word segmenter returns them. `Intl.Segmenter` is Baseline Widely available since 2026-10-16.

**Q: How should the display of money handle rounding?**
**Short:** Compute and round on integer minor units on the server, then only format in the client, so each line and the total agree to the cent.

If the client rounds each formatted line from floats, the lines can sum to a different value
than the displayed total. Send minor-unit integers and the currency code. Format with
`Intl.NumberFormat`, which also applies the currency's minor-unit count. For exact large values,
pass a decimal string, which the formatter keeps without float conversion.

**Q: Is `Temporal` safe to use in production today?**
**Short:** Yes with a polyfill, because Chrome 144, Edge 144 and Firefox 139 ship it but Safari does not, so it is Limited availability.

Load the polyfill only when `globalThis.Temporal` is missing, so browsers with native support skip
the bytes. `Temporal` gives you calendar dates without zones, zone-aware arithmetic that keeps
"add one day" and "add 24 hours" apart, and explicit handling of DST gaps and overlaps.

---

## 13. Best Practices

1. **Negotiate once, in a fixed order:** URL, saved preference, header, default. Put the result
   in the URL for public pages.
2. **Write every user-facing sentence as one message** with named arguments and plural or
   select branches.
3. **Validate catalogs in CI:** every locale has every message id, every placeholder name
   matches the source, and every plural category CLDR requires for that locale is present.
4. **Format with `Intl`, and cache formatters** per locale and option set.
5. **Never parse formatted output.** Test on parts, or normalize U+202F and U+00A0.
6. **Split messages per locale with literal imports,** and load them before the first render.
7. **Keep money as minor-unit integers plus a currency code,** with the currency from the order.
8. **Keep instants in UTC and zones as IANA names.** Use `Temporal` with a polyfill for zone
   arithmetic.
9. **Set `lang` and `dir` on `html`, isolate user-generated text with `<bdi>`,** and use logical
   CSS properties.
10. **Run a pseudo-locale in CI** that lengthens strings and adds a right-to-left variant, so
    clipped text, hard-coded strings and physical CSS properties show up before translation.

---

## 14. Case Study

### Adding Polish, Arabic and Japanese to an English-only checkout

An online store sold in English with USD prices. The business added Poland (PLN), the United
Arab Emirates (AED, Arabic interface) and Japan (JPY) in one quarter. The first build passed QA in
English and failed in all three new locales.

```ts
// BROKEN 1: concatenated fragments and an English plural rule
const summary = t("cart.youHave") + " " + count + " " + (count === 1 ? t("cart.item") : t("cart.items"));

// BROKEN 2: a computed import that bundled all 40 locale files the team had prepared
const messages = await import(`./locales/${navigator.language}.json`);

// BROKEN 3: floats, a fixed symbol and two decimals
const price = "$" + (cart.total).toFixed(2);

// BROKEN 4: a delivery date parsed as UTC midnight and formatted in the device zone
const eta = new Date(order.deliveryDate).toLocaleDateString();   // deliveryDate = "2026-12-10"
```

**What failed.** The Polish cart read "Masz 5 produkty" where Polish needs "produktów" for 5. The
Arabic checkout showed customer names with the order number on the wrong side. Japanese prices
showed "$12.00" for a ¥1,200 item, because the code divided by 100 for every currency and
hard-coded the symbol. US customers west of UTC saw delivery dates one day early. And
`navigator.language` returned `ja-JP`, which matched no file, so Japanese users silently got
English.

```ts
// FIX 1: one ICU message per sentence, branches written by translators
t("cart.summary", { count });
// pl: {count, plural, one {Masz # produkt} few {Masz # produkty} many {Masz # produktów} other {Masz # produktu}}
// ar: six branches: zero, one, two, few, many, other
// ja: {count, plural, other {カートに#個の商品があります}}

// FIX 2: an explicit loader map and negotiation with fallback
const LOADERS = {
  en: () => import("./locales/en.json"),
  pl: () => import("./locales/pl.json"),
  ar: () => import("./locales/ar.json"),
  ja: () => import("./locales/ja.json"),
} as const;
const locale = negotiate(
  [urlLocale, savedLocale, ...navigator.languages].filter((tag): tag is string => Boolean(tag)),
  "en",
  Object.keys(LOADERS),
);
const messages = (await LOADERS[locale as keyof typeof LOADERS]()).default;

// FIX 3: minor units and currency from the order, format from the locale
const MINOR: Record<string, number> = { USD: 2, PLN: 2, AED: 2, JPY: 0 };
const fmt = new Intl.NumberFormat(locale, { style: "currency", currency: cart.currency });
const price = fmt.format(cart.totalMinor / 10 ** MINOR[cart.currency]);

// FIX 4: a calendar date stays a calendar date
const eta = Temporal.PlainDate.from(order.deliveryDate)
  .toLocaleString(locale, { dateStyle: "medium" });
```

```html
<!-- FIX 5: language, direction and isolation for the Arabic checkout -->
<html lang="ar" dir="rtl">
  <p>طلب رقم <bdi>{{orderNumber}}</bdi> باسم <bdi>{{customerName}}</bdi></p>
</html>
```

The team also added three CI checks: a catalog validator that fails when a Polish or Arabic
message lacks a plural category CLDR requires, a pseudo-locale run that lengthens strings by 35%
and flips direction, and a lint rule that bans `toFixed` on any value named like a price.
`Temporal` loads through a polyfill only in Safari.

**Outcome.** The entry bundle dropped the 39 locale files it did not need, and each page load now
fetches one message chunk. Japanese users reached Japanese messages on the first visit, because
negotiation matched `ja-JP` to `ja`. Support tickets about wrong delivery dates in the US stopped
after the `PlainDate` change. The Arabic checkout passed a screen-reader review once `lang` and
`dir` were set and names were isolated.

**The lesson.** Every defect came from treating English as the default shape of data: one plural
rule, one currency with two decimals, one time zone, one text direction, and file names that
happened to match `en`. The fixes were small. Finding them required a locale that was not
English in the test matrix from the first sprint.
