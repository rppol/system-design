# Images, Media and Fonts

---

## 1. Concept Overview

Images, video and web fonts are the heaviest bytes on most pages, and one of them is usually the
LCP element. The browser cannot pick the right image file, the right video bitrate or the right
font file by itself. It picks from the candidates and hints that the markup gives it, and most
media defects are a wrong hint: a `sizes` value that does not match the CSS, a lazy hero, a
font face with no `unicode-range`, a fallback font with different metrics.

| Asset | What the author controls | What goes wrong when the hint is wrong |
|-------|--------------------------|----------------------------------------|
| Responsive image | `srcset`, `sizes`, `<picture>` sources, `width`/`height` | 4x the pixels downloaded, or a blurry image, or a layout shift |
| Image format | AVIF, WebP, JPEG, JPEG XL, PNG, SVG per `<source type>` | 25-50% more bytes than needed, or a slow decode on a low-end phone |
| Load timing | `loading`, `decoding`, `fetchpriority`, preload | LCP image requested late and at Low priority |
| Video | `preload`, `poster`, codec list, HLS bitrate ladder | Megabytes fetched for a video nobody plays, or a stall on a slow link |
| Web font | `@font-face` descriptors, subsets, `font-display`, metric overrides | Invisible text for up to 3s, a font file per unused script, a reflow on swap |

This module owns the asset mechanics. Measurement (LCP sub-parts, CLS session windows, CrUX
p75) belongs to
[Web Performance and Core Web Vitals](../web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md).
Request priority and the HTTP cache belong to
[HTTP in the Browser and Fetch](../http_in_the_browser_and_fetch/http_in_the_browser_and_fetch.md).
Immutable hashed asset URLs and CDN invalidation belong to
[Frontend Delivery and Observability](../frontend_delivery_and_observability/frontend_delivery_and_observability.md).

---

## 2. Intuition

> **One-line analogy**: `srcset` is a menu, `sizes` is the size of the plate you tell the waiter
> about before the kitchen sees the table, and the browser orders from the menu using only what
> you said about the plate.

**Mental model**: the browser selects an image candidate **before layout**, while the preload
scanner is still reading raw HTML. At that moment it knows the viewport width and the device
pixel ratio, and nothing about your CSS. `sizes` is the only way to tell it how wide the slot
will be. Every image byte decision follows from that timing.

**Why it matters**: media is where a single attribute moves the most bytes. A missing `sizes`
on a card grid image can multiply the pixel count by 4. A Latin subset of a font can be a
fraction of the full file. A GIF converted to video went from 3.7 MB to 551 KB as MP4 in
web.dev's published example.

**Key insight**: **bytes, decode time and layout stability are three separate budgets.** AVIF
wins on bytes and can lose on decode time on a low-end phone. A late font swap costs zero bytes
and can still fail CLS. Optimize for the budget the page is failing.

---

## 3. Core Principles

- **Selection happens before layout.** `sizes` must describe the CSS slot width, because the
  browser chooses the `srcset` candidate before it has computed any CSS.
- **Pixels drive bytes, format is second.** Halving the width cuts the pixel count by 4. A
  format switch saves a fraction. Right-size first, then change format.
- **Decoded size is width x height x 4 bytes.** A 4000x3000 photo is 48 MB of decoded RGBA
  memory no matter how small the file is. On a phone that is a memory problem, not a network one.
- **Reserve every box.** `width` and `height` attributes on every `img` and `video` give the
  browser an aspect ratio before the bytes arrive, so the layout does not move.
- **Never lazy-load what is in the first viewport.** Lazy loading waits for layout, so the
  request starts late and at Low priority.
- **A font is a set of files, not one file.** Split by script with `unicode-range` so a page in
  English never downloads Cyrillic or Vietnamese glyphs.
- **The fallback font is part of the design.** Tune its metrics with `size-adjust` and the
  override descriptors so the swap does not move text.
- **Measure on the device that sets your p75.** Decode cost and memory pressure show on a
  mid-range Android phone, not on a laptop.

---

## 4. Types / Architectures / Strategies

### 4.1 Resolution switching versus art direction

| | Resolution switching | Art direction |
|---|---|---|
| Problem | Same image, different pixel counts for different slot widths and DPRs | Different crop or composition at different breakpoints |
| Markup | `<img srcset="... 400w, ... 800w" sizes="...">` | `<picture><source media="..." srcset="..."><img></picture>` |
| Who chooses | The browser, from `srcset` and `sizes`, and it may choose a smaller file on a slow link | The author, through `media`: the first matching `source` wins, no browser discretion |
| Typical use | Product photos, article images, avatars | A wide hero on desktop and a tight portrait crop on mobile |
| Common error | `sizes` missing or wrong | Using `media` for resolution, which forces a choice the browser could make better |

Format switching is a third use of `<picture>`: `<source type="image/avif">` then
`<source type="image/webp">` then the `img` fallback. The browser takes the first `source`
whose `type` it supports, so the order is the preference order.

### 4.2 Image formats

| Format | Best for | Size against JPEG | Support (web-features) | Watch out for |
|--------|----------|-------------------|------------------------|---------------|
| JPEG | Photos, the universal fallback | baseline | everywhere | No alpha. Use a modern encoder such as MozJPEG or Jpegli |
| WebP | Photos and alpha graphics | Google: lossy 25-34% smaller at equal SSIM | everywhere | Lossless WebP is 26% smaller than PNG per Google |
| AVIF | Photos, HDR, alpha | web.dev: often more than 50% smaller, content dependent | Baseline Widely available since 2026-07-25 | Slow encode, and decode can cost more CPU than JPEG |
| JPEG XL | Lossless, high fidelity, progressive | Meta's 2021 test: 5-15% smaller | Safari 17, Firefox 158, Chrome 155, not Edge | Limited availability, so always behind a fallback `source` |
| PNG | Lossless UI graphics, screenshots | larger | everywhere | Never for photos |
| SVG | Icons, logos, line art | tiny for simple shapes | everywhere | Sanitize user-supplied SVG. It can carry script |

### 4.3 Font loading strategies

| Strategy | Mechanism | Cost | When |
|----------|-----------|------|------|
| System font stack | `font-family: system-ui, ...` | 0 bytes, no swap | Apps and dashboards where brand type is optional |
| Self-hosted WOFF2 with `font-display: swap` and a tuned fallback | Text paints in the fallback, swaps later with no shift | One request per face per subset | Body text on content sites |
| `font-display: optional` | Uses the font only if it is ready within about 100ms | The first visit may never see the brand font | Headings, or any face where a reflow is worse than the fallback |
| Preload the one critical face | `<link rel="preload" as="font" crossorigin>` | Competes with the LCP image for bandwidth | Only the face used above the fold |
| Variable font | One file holds a weight (and other) axis range | One larger file instead of several static files | Three or more weights or styles of one family |

---

## 5. Architecture Diagrams

### 5.1 How the browser picks a `srcset` candidate

```mermaid
flowchart LR
    classDef io fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef math fill:#d19a66,stroke:#e67e22,color:#1a1a1a
    classDef bad fill:#e06c75,stroke:#c0392b,color:#fff
    classDef good fill:#98c379,stroke:#27ae60,color:#1a1a1a
    a(["Preload scanner<br/>reads img tag"]) --> b(["Match sizes<br/>media conditions"])
    b --> c(["Slot width<br/>in CSS px"])
    c --> d(["Density per candidate<br/>= w / slot"])
    d --> e(["Pick a candidate<br/>with density near DPR"])
    e --> f(["Fetch before<br/>CSS is applied"])
    b -.-> g(["No sizes at all<br/>slot = 100vw"])
    g --> h(["Wide viewport<br/>picks largest file"])
    e --> i(["Right size<br/>for the slot"])
    class a io
    class b,c,f step
    class d,e math
    class g,h bad
    class i good
```

An explicit `sizes` list gives the browser the slot width before layout. A lazy image with `sizes="auto"` can use its laid-out width. If `sizes` is absent the slot is
assumed to be the full viewport width, which is right for a hero and wrong for every card.

### 5.2 How `loading`, `fetchpriority` and `decoding` act on one image

```mermaid
flowchart LR
    classDef io fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef q fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef bad fill:#e06c75,stroke:#c0392b,color:#fff
    classDef good fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef step fill:#2c313a,stroke:#56b6c2,color:#abb2bf
    s(["img in raw HTML"]) --> l{"loading=lazy?"}
    l -->|"yes"| w(["Wait for layout<br/>and distance check"])
    w --> lo(["Fetch late"])
    l -->|"no"| p{"fetchpriority?"}
    p -->|"high"| hi(["Fetch at High<br/>at discovery"])
    p -->|"auto"| md(["Start Low, first 5 large<br/>images get Medium"])
    md --> vp(["Raised to High<br/>after layout if in view"])
    p -->|"low"| lw(["Fetch at Low"])
    hi --> dec(["decoding=async<br/>decode off the paint path"])
    vp --> dec
    class s io
    class l,p q
    class w,lo bad
    class hi,dec good
    class md,vp,lw step
```

`loading` decides **whether** to fetch now, `fetchpriority` decides **how urgently**, and
`decoding` decides **whether the decode may delay the frame**. Chrome starts images at Low,
gives the first five images larger than 10,000 px squared Medium (since Chrome 117), and raises
in-viewport images to High only after layout. `fetchpriority="high"` skips that wait.

### 5.3 Bytes are not the only cost: decode time in Meta's 2021 tests

```mermaid
xychart-beta
    title "Average client decode time in ms, Meta Story Viewer tests"
    x-axis ["JPEG (iOS)", "AVIF (iOS)", "JPEG (Android)", "JPEG XL (Android)"]
    y-axis "Decode ms" 0 --> 160
    bar [43, 141, 53, 96]
```

Meta engineers reported these figures at ICIP 2024. AVIF on iOS saved about 30% of file size
and increased average decode time by 328%, so images loaded slower end to end. JPEG XL on
Android saved 5-15% and regressed decode by 60-80%. The lesson is to measure time to display,
not file size.

### 5.4 The `font-display` timeline

```
time ms     0        100                         3000
            |---------|---------------------------|--------------------->
block       [=========================== invisible text ===]  then swap any time
swap        [=]  fallback paints at ~100ms, swaps whenever the font arrives
fallback    [=]  fallback paints, swap allowed only until ~3s, then fallback stays
optional    [=]  fallback paints, font used only if ready within ~100ms
            ^ block period          ^ swap period ends (fallback)
```

Caption: the block period is when text is invisible. `swap` is the only value that both shows
text early and always shows the web font, which is why it needs a metric-matched fallback.

### 5.5 HLS adaptive bitrate in the browser

```mermaid
flowchart LR
    classDef io fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef store fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef step fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef good fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef q fill:#d19a66,stroke:#e67e22,color:#1a1a1a
    m(["master.m3u8<br/>bitrate ladder"]) --> pick{"Native HLS<br/>or MSE?"}
    pick -->|"Safari, newer Chrome"| nat(["video src=<br/>master.m3u8"])
    pick -->|"Firefox, older Chrome"| mse(["hls.js feeds<br/>MediaSource"])
    nat --> var(["Variant playlist<br/>e.g. 720p 3 Mbps"])
    mse --> var
    var --> seg(["6s segments<br/>from the CDN"])
    seg --> buf(["Buffer health<br/>and throughput"])
    buf -->|"switch up or down"| var
    seg --> play(["Playback"])
    class m io
    class pick q
    class nat,mse step
    class var,seg store
    class buf step
    class play good
```

The player measures throughput per segment and moves between variants. Apple recommends 6-second
segments. Shorter segments react faster and cost more requests.

### 5.6 Where media-caused layout shift comes from

```mermaid
flowchart LR
    classDef bad fill:#e06c75,stroke:#c0392b,color:#fff
    classDef good fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mid fill:#2c313a,stroke:#56b6c2,color:#abb2bf
    a(["img with no<br/>width and height"]) --> fa(["width and height<br/>attributes"])
    b(["Embedded video<br/>iframe at 0 height"]) --> fb(["aspect-ratio<br/>on the wrapper"])
    c(["Art-directed source<br/>with a new ratio"]) --> fc(["width and height<br/>on each source"])
    d(["Web font swap<br/>with other metrics"]) --> fd(["size-adjust and<br/>override descriptors"])
    e(["Lazy image above<br/>a reading position"]) --> fe(["Reserved box<br/>before load"])
    fa --> r(["Media CLS near 0"])
    fb --> r
    fc --> r
    fd --> r
    fe --> r
    class a,b,c,d,e bad
    class fa,fb,fc,fd,fe good
    class r mid
```

Every source on the left is a box whose size the browser learned late. Every fix tells the
browser the size early.

---

## 6. How It Works - Detailed Mechanics

### 6.1 `srcset` and `sizes` arithmetic

With `w` descriptors, the browser computes an effective density for each candidate: candidate
width divided by the slot width from `sizes`. It then picks a candidate whose density is close
to the device pixel ratio (DPR). The spec leaves the final choice to the browser, which may take
a smaller file on a slow connection or reuse a larger file already in the cache.

Worked example. A product card is 336 CSS px wide in the 1440px desktop viewport, and the candidates are 400w,
800w, 1200w and 1600w.

| Case | Slot width | DPR | Device px needed | Densities (400/800/1200/1600) | Pick |
|------|-----------|-----|------------------|-------------------------------|------|
| Correct `sizes`, 1440 px viewport | 336 | 2 | 672 | 1.2 / 2.4 / 3.6 / 4.8 | 800w |
| Correct `sizes`, phone at full width 390 px | 390 | 3 | 1170 | 1.0 / 2.1 / 3.1 / 4.1 | 1200w |
| **No `sizes`**, 1440 px viewport | 1440 (100vw) | 2 | 2880 | 0.3 / 0.6 / 0.8 / 1.1 | 1600w |

The third row downloads a 1600x900 file for a 672 px need: 1,440,000 pixels instead of 360,000,
which is **4x the pixels** and roughly 4x the bytes in the same format. On a 24-card grid that is
24 oversized files.

```html
<!-- BROKEN: no sizes, so the slot is assumed to be 100vw on every viewport -->
<img src="/p/123-800.jpg"
     srcset="/p/123-400.jpg 400w, /p/123-800.jpg 800w, /p/123-1200.jpg 1200w, /p/123-1600.jpg 1600w"
     alt="Trail runner, side view" width="1600" height="900">

<!-- FIX: sizes mirrors the CSS grid. 4 columns of (100vw - 96px) / 4 above 1200px,
     2 columns above 600px, full width below. Media conditions are read left to right. -->
<img src="/p/123-800.jpg"
     srcset="/p/123-400.jpg 400w, /p/123-800.jpg 800w, /p/123-1200.jpg 1200w, /p/123-1600.jpg 1600w"
     sizes="(min-width: 1200px) calc((100vw - 96px) / 4), (min-width: 600px) 50vw, 100vw"
     alt="Trail runner, side view" width="1600" height="900">
```

The specific ways `sizes` goes wrong:

1. **Missing.** The default is `100vw`, which oversizes every image narrower than the viewport.
2. **Stale.** The grid changed from 3 columns to 4 and nobody updated `sizes`. The browser now
   picks one step too large on every card. Nothing visible breaks, so nothing gets fixed.
3. **Wrong order.** The browser uses the first media condition that matches. Writing
   `(min-width: 600px) 50vw, (min-width: 1200px) 25vw` means the 1200px rule never matches.
4. **`x` descriptors on a fluid image.** `1x, 2x` assumes a fixed CSS width. On a fluid slot it
   picks by DPR alone and ignores the slot.
5. **Container-relative layouts.** `sizes` understands viewport units, not container queries.
   For a component that lives in containers of different widths, write the worst case, or use
   `sizes="auto"` on lazy images (see 6.4).

### 6.2 Art direction

```html
<picture>
  <!-- First matching source wins. Each source carries its own width and height so the
       browser reserves the right box when the ratio changes at the breakpoint. -->
  <source media="(max-width: 599px)" type="image/avif"
          srcset="/h/portrait-600.avif 600w, /h/portrait-1200.avif 1200w"
          sizes="100vw" width="1200" height="1500">
  <source media="(max-width: 599px)"
          srcset="/h/portrait-600.jpg 600w, /h/portrait-1200.jpg 1200w"
          sizes="100vw" width="1200" height="1500">
  <source type="image/avif"
          srcset="/h/wide-1200.avif 1200w, /h/wide-2400.avif 2400w"
          sizes="100vw" width="2400" height="1000">
  <img src="/h/wide-1200.jpg" srcset="/h/wide-1200.jpg 1200w, /h/wide-2400.jpg 2400w"
       sizes="100vw" width="2400" height="1000" alt="Ridge at sunrise"
       fetchpriority="high">
</picture>
```

Attributes that change loading (`fetchpriority`, `loading`, `decoding`, `alt`) go on the `img`
only. The `img` is the element that renders, and `source` elements only feed it candidates.

### 6.3 Format byte math

Start from pixels, because pixels set the floor for every format.

| Variant | Pixels | Decoded RGBA memory |
|---------|--------|---------------------|
| 4000x3000 camera original | 12,000,000 | 48 MB |
| 1600x900 hero | 1,440,000 | 5.76 MB |
| 800x450 card at 2x | 360,000 | 1.44 MB |
| 400x225 thumbnail | 90,000 | 0.36 MB |

```mermaid
xychart-beta
    title "Decoded RGBA memory per variant, MB (width x height x 4 bytes)"
    x-axis ["400x225", "800x450", "1600x900", "4000x3000"]
    y-axis "MB" 0 --> 50
    bar [0.36, 1.44, 5.76, 48]
```

Each doubling of width and height multiplies pixels, decoded memory and, roughly, file bytes by
4. The camera original is about 8x the hero and 133x the thumbnail, which is why a thumbnail that points at the original
file is the most expensive image on a page.

Then apply the published format ratios, which depend on content and quality target:

- **WebP lossy:** 25-34% smaller than JPEG at equal SSIM (Google). **WebP lossless:** 26%
  smaller than PNG.
- **AVIF:** web.dev reports "greater than 50% savings vs. JPEG" seen by its authors and others.
  The same article's own sample image was only about 6% smaller, which is the honest range:
  the gain is large on smooth photographic content at moderate quality, small at high quality.
- **JPEG XL:** 5-15% smaller in Meta's 2021 Android test, with a strong lossless mode.

So a 1600x900 hero that is 300 KB as a good JPEG becomes very roughly 200-225 KB as WebP and
150 KB or less as AVIF. Serving the 800 px variant to a 720 px slot instead cuts the pixels by 4
before any format change. **Right-size first.**

The costs that bytes hide:

- **Decode CPU.** See 5.3. On a low-end phone an AVIF can take longer to decode than its
  smaller download saves.
- **Encode time.** `avifenc` speed runs 0-10 with 6 as default. Lower speeds compress better
  and take much longer, which matters for on-the-fly image CDNs and for build pipelines that
  encode thousands of images.
- **Memory.** A product gallery of twenty 1600x900 images holds about 115 MB of decoded pixels
  if all of them stay decoded. Thumbnails that reference the full file make this worse.

### 6.4 `loading`, `decoding` and `fetchpriority` together

```html
<!-- LCP hero: eager is the default, fetchpriority lifts it to High at discovery -->
<img src="/h/wide-1200.avif" alt="Ridge at sunrise" width="2400" height="1000"
     fetchpriority="high">

<!-- Carousel slides 2..N: in the DOM but hidden, they compete with slide 1 -->
<img src="/h/slide-2.avif" alt="Lake trail" width="1200" height="800" fetchpriority="low">

<!-- Below the fold: lazy, and sizes="auto" lets the browser use the laid-out width -->
<img src="/p/9-800.avif" srcset="/p/9-400.avif 400w, /p/9-800.avif 800w"
     sizes="auto" loading="lazy" decoding="async" alt="Rain shell" width="800" height="450">
```

- **`loading="lazy"`** defers the fetch until the image is within a distance of the viewport.
  Chrome uses 1250px on fast connections and 2500px on 3G or slower. It needs layout first, so
  it always starts after CSS.
- **`fetchpriority`** is Baseline Newly available since 2024-10-29 (Chrome 103, Safari 17.2,
  Firefox 132). `high` moves the request to the front of the queue. A preload alone fetches at
  the default priority, so a preloaded CSS background image still needs
  `fetchpriority="high"` on the `link`.
- **`decoding="async"`** lets the browser present other content without waiting for this image
  to decode. It is a hint. `img.decode()` returns a promise for code that must wait.
- **`sizes="auto"`** is valid only with `loading="lazy"`, because only a lazy image is fetched
  after layout. It shipped in Chrome 126 and Firefox 150, and Safari does not support it. Keep a
  real `sizes` list after `auto` so Safari still gets a correct slot:
  `sizes="auto, (min-width: 600px) 50vw, 100vw"`.

### 6.5 Video basics and HLS

An animated GIF is the worst video format on the web. web.dev's example GIF was 3.7 MB, the MP4
551 KB and the WebM 341 KB. Replace it:

```html
<!-- GIF-like: autoplay requires muted, playsinline stops iOS going full screen -->
<video autoplay muted loop playsinline width="640" height="360"
       poster="/v/demo-poster.avif" preload="none">
  <source src="/v/demo.webm" type="video/webm">
  <source src="/v/demo.mp4" type="video/mp4">
</video>
```

- **`preload`** is a hint: `none` fetches nothing until play, `metadata` fetches enough for
  duration and dimensions, `auto` may fetch the whole file. Below-the-fold video should be
  `none`.
- **LCP.** A `video` is an LCP candidate. The time used is the poster load time or the first
  frame presentation time, whichever is earlier. Chrome counts the first frame since Chrome
  116, so a large muted autoplay video without a poster still sets LCP.
- **HLS** splits a video into short segments and lists them in playlists. A master playlist
  lists variants (for example 360p at 0.8 Mbps up to 1080p at 6 Mbps), and the player switches
  variant per segment based on measured throughput.

Native HLS versus Media Source Extensions (MSE):

| Browser | Native `video src="x.m3u8"` | MSE path (hls.js, Shaka Player) |
|---------|------------------------------|---------------------------------|
| Safari macOS | yes | MSE and ManagedMediaSource (Safari 17) |
| Safari iOS | yes | ManagedMediaSource since iOS 17.1 |
| Chrome desktop | rolled out in 141, default in 142 | yes |
| Firefox | no | yes |

ManagedMediaSource is an MSE variant in which the browser manages source-buffer memory and can
evict data. A player that wants MSE everywhere must feature-detect it on iPhone. The Chrome 141
native HLS rollout caused real playback errors (see section 7), so many players still prefer MSE
when it exists.

### 6.6 Variable fonts

A variable font stores one or more axes, for example weight from 100 to 900, in one file. The
`@font-face` rule declares the range so the browser knows that one file serves every weight:

```css
@font-face {
  font-family: "Inter";
  src: url("/f/inter-var-latin.woff2") format("woff2");
  font-weight: 100 900;          /* range: one file serves 400, 600 and 700 */
  font-style: normal;
  font-display: swap;
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+2000-206F, U+20AC, U+2122;
}
h1 { font-weight: 720; }         /* any value in the range, not just multiples of 100 */
.tight { font-variation-settings: "opsz" 32; }   /* custom axes, if the font has them */
```

The byte decision is arithmetic. A variable file is larger than any single static weight and
smaller than several of them, so it pays when the design uses three or more weights or styles
of one family. Measure your own files: a two-weight design can be cheaper with two static
WOFF2 files. Use registered properties (`font-weight`, `font-stretch`, `font-style`) over
`font-variation-settings` for standard axes, because the low-level property overrides
inheritance in surprising ways and resets every axis you do not name.

### 6.7 Subsetting and `unicode-range`

Subsetting removes glyphs a page will never render. `unicode-range` tells the browser which code
points a face covers, and **the browser downloads that face only if the page text uses at least
one code point in the range**. Google Fonts serves Inter as seven `@font-face` blocks for one
family: cyrillic-ext, cyrillic, greek-ext, greek, vietnamese, latin-ext and latin. An English
page downloads only the latin file.

```css
/* BROKEN: one 300+ KB file with every script, downloaded by every page */
@font-face { font-family: "Brand"; src: url("/f/brand-full.woff2") format("woff2"); }

/* FIX: split by script. A page in English fetches only the first file. A product name
   with a Polish character (U+0142) also fetches the second, and only that one. */
@font-face {
  font-family: "Brand"; src: url("/f/brand-latin.woff2") format("woff2");
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+2000-206F, U+20AC, U+2122;
}
@font-face {
  font-family: "Brand"; src: url("/f/brand-latin-ext.woff2") format("woff2");
  unicode-range: U+0100-02AF, U+1E00-1EFF, U+2C60-2C7F, U+A720-A7FF;
}
```

Three traps:

1. **A stray character pulls in a whole file.** A curly quote, an em space or a currency sign
   outside the latin range triggers the download of whichever face covers it. Put the common
   punctuation block U+2000-206F in the base subset.
2. **Subsetting without `unicode-range`.** If the subset file has no `unicode-range`, the browser
   uses it for every character, and characters missing from the subset render in the fallback
   font in the middle of a word.
3. **Licensing.** Many commercial font licenses restrict modification. Subsetting is a
   modification, so check the license first.

Tools: `pyftsubset` from fontTools for precise control, glyphhanger to crawl pages and list the
code points they use.

### 6.8 `size-adjust` and the override descriptors

When `swap` replaces the fallback with the web font, every line reflows if the two fonts have
different widths, ascents or descents. The fix is a second `@font-face` that points at a local
font and rescales it to match:

```css
@font-face {
  font-family: "Brand Fallback";
  src: local("Arial");
  size-adjust: 104%;        /* scales glyph widths: average width ratio, brand / Arial */
  ascent-override: 91%;     /* (brand ascender / unitsPerEm) / size-adjust */
  descent-override: 23%;    /* (brand |descender| / unitsPerEm) / size-adjust */
  line-gap-override: 0%;
}
body { font-family: "Brand", "Brand Fallback", sans-serif; }
```

Worked arithmetic with example metrics: a brand font with `unitsPerEm` 1000, ascender 950 and
descender -240, whose average character is 4% wider than Arial's. Then `size-adjust` is 104%,
`ascent-override` is 0.95 / 1.04 = 91%, and `descent-override` is 0.24 / 1.04 = 23%. Tools such
as Capsize and Fontaine read the font files and compute these numbers, and `next/font` emits
them automatically.

Support is uneven, and the uneven part is the trap. `size-adjust` works in Chrome 92, Firefox 92
and Safari 17. `ascent-override`, `descent-override` and `line-gap-override` work in Chrome 87 and
Firefox 89 and **are not supported in Safari**. On Safari the fallback gets the width fix and
not the vertical fix, so some shift remains. Test the swap in Safari separately.

### 6.9 The CLS that media causes

Modern browsers map the `width` and `height` attributes to an `aspect-ratio` before the image
loads, so the box is reserved even with `width: 100%; height: auto` in CSS. The attributes do
not set the display size. They set the ratio.

```html
<!-- BROKEN: the third-party embed is 0px tall until its script runs, then 405px -->
<div class="embed"><iframe src="https://video.example/embed/42"></iframe></div>

<!-- FIX: the wrapper owns the ratio, the iframe fills it -->
<style>
  .embed { aspect-ratio: 16 / 9; }
  .embed iframe { inline-size: 100%; block-size: 100%; border: 0; }
</style>
<div class="embed"><iframe src="https://video.example/embed/42" loading="lazy"
     title="Product demo"></iframe></div>
```

To attribute CLS to media in the field, read `entry.sources` on each `layout-shift` entry, or the
`largestShiftTarget` in the web-vitals attribution build, and group by element type. On most
content pages the leading sources are images without dimensions, embeds, ad slots and font
swaps. The first three are reservation problems. The last is a metric problem.

---

## 7. Real-World Examples

**Meta, image codecs at scale.** Meta engineers presented their codec experiments at ICIP 2024.
In a 2021 test of AVIF in the Facebook iOS Story Viewer, AVIF saved about 30% of file size, but
average client decode time rose 328% (141 ms against 43 ms), and their summary was "Images Load
Slower". A JPEG XL test in the Facebook for Android Story Viewer saved 5-15% with a 60-80% decode
regression (96 ms against 53 ms). The same deck covers Jpegli, an improved JPEG encoder. The
engineering point: file size is one term in time to display.

**Google Fonts, `unicode-range` at scale.** The Google Fonts CSS API answers a request for Inter
with seven `@font-face` blocks, one per script subset, each with its own `unicode-range`. The
browser downloads only the subsets the page text uses. Self-hosted fonts get the same benefit
only if you reproduce the split.

**Chrome native HLS and the Mux incident.** Chrome started rolling out native HLS playback in
version 141. Mux opened an incident on 2025-10-23 for elevated playback errors on Chrome
141.0.7390.123 and later, caused by a bug in the native implementation that affected HLS content
in general. MSE playback was unaffected. Mux advised hls.js users to prefer MSE, shipped Mux
Player releases with better Chrome 142 detection, and resolved the incident on 2025-11-05. The
lesson is to feature-detect and keep the MSE path even when the native path exists.

**JPEG XL in Chrome.** Chrome removed JPEG XL in 2022 and shipped decoding again in Chrome 155,
using `jxl-rs`, a decoder written in Rust for memory safety. Safari has supported JPEG XL since
version 17 and Firefox since 158. Edge does not, so JPEG XL is Limited availability and
must sit behind an AVIF or JPEG fallback in `<picture>`.

---

## 8. Tradeoffs

### 8.1 Format choice per content type

| Content | First choice | Fallback | Reason |
|---------|--------------|----------|--------|
| Photo, LCP hero | AVIF at moderate quality | WebP, then JPEG | Fewest bytes for the element that sets LCP. Check decode time on a low-end device |
| Photo, long gallery on low-end devices | WebP or a good JPEG | JPEG | Decode cost times many images can exceed the byte saving |
| Lossless archive or high-fidelity zoom | JPEG XL | PNG or AVIF lossless | Progressive and lossless strengths, behind a fallback |
| UI screenshot | WebP lossless or PNG | PNG | Text edges stay sharp |
| Icon, logo | SVG | PNG | Scales to any DPR in a few hundred bytes |
| Animation | MP4 or WebM video | none | 3.7 MB GIF against 551 KB MP4 in web.dev's example |

### 8.2 Font delivery

| Choice | Bytes | CLS risk | Brand fidelity | Use for |
|--------|-------|----------|----------------|---------|
| System fonts | 0 | none | none | Internal tools, dashboards |
| `swap` + tuned fallback | one file per face and subset | low in Chromium and Firefox, some in Safari | full | Body text |
| `optional` | may skip the file on a cold load | none | partial on first visit | Headings |
| Preload + `swap` | same, earlier | low | full | The one face above the fold |
| Full unsubsetted file | largest | same as above | full | Never on a public page |

### 8.3 Video delivery

| Approach | Startup | Adapts to network | Cost to run |
|----------|---------|-------------------|-------------|
| Progressive MP4 | fast for short clips | no | one file, any CDN |
| HLS with native playback | fast | yes | packaging, a bitrate ladder, segment storage |
| HLS through hls.js on MSE | adds the player script | yes, with more control | the same plus the player JavaScript bundle |
| Third-party embed | depends on the vendor | yes | vendor script and its INP cost |

---

## 9. When to Use / When NOT to Use

**Use `srcset` with `w` descriptors and an accurate `sizes`** for every content image wider
than an icon. Use `x` descriptors only for a fixed-size image such as a 48px avatar.

**Use `<picture>` with `media`** only when the crop changes. Do not use `media` to pick
resolutions, because it removes the browser's freedom to pick a smaller file on a slow link.

**Use `fetchpriority="high"`** on exactly one image per page, the LCP candidate. Two high
priority images compete with each other and the gain disappears.

**Use AVIF** for photographic heroes and large content images. **Do not** make it the only
format for a long gallery aimed at low-end devices until you have measured decode time there.

**Use HLS** when videos are longer than about a minute or viewers are on variable networks.
**Do not** use HLS for a 6-second muted loop: a single small MP4 starts faster and needs no
player script.

**Use a variable font** when the design uses three or more weights or styles of one family.
**Do not** ship a variable font for a design that uses one weight.

**Do not preload fonts by habit.** A preload is a promise that this file is needed now. Preload
the face above the fold, not the whole family.

---

## 10. Common Pitfalls

**The CMS adds `loading="lazy"` to every image, including the hero.** The hero request now waits
for layout, starts at Low and arrives hundreds of milliseconds late. Fix it at the component:
the first image in the page body renders eager with `fetchpriority="high"`.

**`sizes` copied from a template that assumed full width.** A team migrated a blog template to a
three-column grid and kept `sizes="100vw"`. Every card image fetched the 1600w file on desktop.
Nothing looked wrong, so it surfaced only when someone opened the network panel and saw 24
files of more than 200 KB each.

```html
<!-- BROKEN: thumbnail slot is 120 CSS px, but sizes says the full viewport -->
<img srcset="/a/1-240.webp 240w, /a/1-480.webp 480w, /a/1-1600.webp 1600w"
     sizes="100vw" src="/a/1-480.webp" alt="" width="1600" height="900">

<!-- FIX: the thumbnail is always 120px wide, so a fixed slot is exact -->
<img srcset="/a/1-240.webp 240w, /a/1-480.webp 480w, /a/1-1600.webp 1600w"
     sizes="120px" src="/a/1-240.webp" alt="" width="1600" height="900">
```

**The font preload without `crossorigin`.** Font requests always use CORS mode. A preload without
`crossorigin` is a no-cors request, so it does not match, and the font downloads twice.

**`unicode-range` with no punctuation block.** A site split its font into latin and latin-ext
and put curly quotes in latin-ext. Every article with a quotation fetched both files.

**Server-side resize from the original on every request.** An image CDN without a cache in front
re-encoded a 12-megapixel original into AVIF on each cache miss. AVIF encode at a slow speed
setting took long enough to push TTFB for the hero image past a second. Pre-generate the common
widths, or cache the transformed output at the edge with a long TTL.

**A poster image heavier than the video's first second.** Teams export the poster as a
full-quality PNG. The poster is an LCP candidate, so encode it like a hero image.

**Testing font swap only in Chrome.** Safari ignores `ascent-override`, so the swap that is
invisible in Chrome moves lines in Safari. The CLS appears only in the Safari slice of the RUM
data.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| sharp | Node image resizing and AVIF, WebP and JPEG encoding |
| libavif | Reference AVIF library and the `avifenc` encoder |
| Squoosh | Browser app to compare codecs and quality visually |
| Jpegli | JPEG encoder from Google with better compression than older encoders |
| FFmpeg | Video transcoding and HLS segmenting |
| Shaka Packager | HLS and DASH packaging |
| hls.js | HLS playback over MSE |
| Shaka Player | HLS and DASH playback over MSE |
| fontTools | `pyftsubset` font subsetting and inspection |
| glyphhanger | Crawls pages and subsets fonts to the code points used |
| Capsize | Computes font metric overrides |
| Fontaine | Generates fallback `@font-face` rules with metric overrides |
| Lighthouse | Flags oversized, unoptimized and lazy LCP images |

---

## 12. Interview Questions with Answers

**Q: Why does an image with a correct `srcset` still download a file far larger than its slot?**
**Short:** Because `sizes` is missing or wrong, so the browser assumes the slot is 100vw and picks the candidate for the whole viewport width.

With explicit `sizes`, the browser can estimate display density from the slot width and pixel ratio before layout. Lazy images with `sizes="auto"` can use the laid-out width. Without `sizes`, a 336px card on a 1440px screen at 2x looks like it needs 2880 device pixels. The 1600w file has four times the pixels of the 800w candidate at the same aspect ratio.

**Q: Is `loading="lazy"` on the LCP image ever correct?**
**Short:** No, because lazy loading waits for layout before it fetches, so the LCP image starts late and at Low priority.

A lazy image cannot be fetched until the browser knows its position, which needs CSS and layout.
For the LCP image that adds hundreds of milliseconds of resource load delay. Render the first
image eager with `fetchpriority="high"`, and keep `loading="lazy"` for images below the fold.
The usual cause is a component or CMS default that applies lazy to every image.

**Q: What is the difference between resolution switching and art direction?**
**Short:** Resolution switching serves the same image at different pixel counts and lets the browser choose, while art direction serves different crops and the author's `media` rules choose.

Resolution switching uses `srcset` with `w` descriptors and `sizes`, and the browser may choose a
smaller file on a slow network. Art direction uses `<picture>` with `source media="..."`, and the
first matching source wins with no browser discretion. Using `media` for plain resolution
choices removes that freedom and usually ships more bytes than needed.

**Q: How do `loading`, `fetchpriority` and `decoding` differ on an `img`?**
**Short:** `loading` decides whether to fetch now, `fetchpriority` decides how urgently, and `decoding` decides whether the decode may hold up the next frame.

Chrome starts images at Low, lifts the first five large images to Medium, and raises in-viewport
images to High only after layout. `fetchpriority="high"` gives High at discovery. `loading="lazy"`
defers the fetch until the image is near the viewport. `decoding="async"` is a hint that lets
other content paint before this image decodes. Use high on one LCP image, low on hidden carousel
slides, and lazy below the fold.

**Q: AVIF files are smaller than JPEG, so why might AVIF make images load slower?**
**Short:** AVIF decode can cost much more CPU than JPEG, and on a slow phone the extra decode time can be larger than the download time saved.

Meta reported at ICIP 2024 that in a 2021 iOS test AVIF saved about 30% of file size but raised
average decode time from 43 ms to 141 ms, and images loaded slower. Time to display is network
plus decode plus render. Measure that on your p75 device class. AVIF still wins for a single
large hero on most devices, but a long gallery of small images can favor WebP or JPEG.

**Q: Why does a font preload sometimes download the font twice?**
**Short:** Font requests always use CORS mode, so a preload without the `crossorigin` attribute does not match the real request and the browser fetches again.

The preload cache matches on URL and request mode. A `link rel="preload" as="font"` without
`crossorigin` makes a no-cors request, while the `@font-face` fetch is a CORS request. The two
do not match, so the preloaded bytes are wasted. Add `crossorigin` even for same-origin fonts.

**Q: How does `unicode-range` reduce font bytes?**
**Short:** The browser downloads a font face only when the page text contains a code point inside that face's `unicode-range`, so script subsets nobody uses are never fetched.

Split one family into faces per script (latin, latin-ext, cyrillic, greek, vietnamese) with the
same `font-family` name and different `unicode-range` values. An English page fetches only the
latin file. Put common punctuation and currency signs in the base subset, or a single curly
quote fetches a second file.

**Q: What happens if you subset a font but do not declare `unicode-range`?**
**Short:** The browser treats the subset as covering every character, so characters missing from it render in the fallback font, sometimes in the middle of a word.

Without `unicode-range`, the browser assumes the face can draw anything and uses it for all text
in that family. When a glyph is missing it falls back per character, which looks like a broken
font. Declaring the range lets the browser choose another face, or another subset file, for
characters outside it.

**Q: What do `size-adjust` and `ascent-override` do, and why do they matter for CLS?**
**Short:** They rescale a local fallback font to match the web font's width and vertical metrics, so the swap from fallback to web font does not reflow text.

`size-adjust` scales glyph widths, and the override descriptors set ascent, descent and line gap
as a percentage of the font size. With matched metrics, text laid out in the fallback occupies
the same lines as the web font. Safari supports `size-adjust` from version 17 but not the
override descriptors, so check the swap in Safari separately.

**Q: How do `width` and `height` attributes prevent layout shift when CSS sets `width: 100%`?**
**Short:** Browsers map the two attributes to an `aspect-ratio` before the image loads, so the box is reserved at the right height even when CSS controls the width.

The attributes act as a ratio, not a display size. With `height: auto` in CSS, the browser
computes the height from the width and the attribute ratio at layout time. Without the
attributes, the box is 0 tall until the image header arrives, and everything below it moves.
For art direction, put `width` and `height` on each `source` whose ratio differs.

**Q: When does a variable font save bytes, and when does it cost more?**
**Short:** It saves bytes when a design uses three or more weights or styles of one family, and costs more when a design uses only one or two.

A variable file contains the axis data for a full range, so it is larger than one static weight
and smaller than several. Declare the range with `font-weight: 100 900` in `@font-face`. Compare
your real WOFF2 files before you decide. Use `font-weight` rather than `font-variation-settings`
for the weight axis, so inheritance works.

**Q: Why replace an animated GIF with a video element?**
**Short:** Video codecs compress animation far better than GIF, for example 3.7 MB as GIF against 551 KB as MP4 and 341 KB as WebM in web.dev's example.

GIF stores each frame with weak compression and a 256-color palette. Use `video autoplay muted
loop playsinline` with WebM and MP4 sources and a poster. Autoplay needs `muted`, and
`playsinline` stops iOS from going full screen. Add `width` and `height` so the box is reserved.

**Q: What is HLS and how does the player choose a quality?**
**Short:** HLS splits video into short segments listed in playlists at several bitrates, and the player measures throughput per segment and moves between those variants.

The master playlist lists variants, for example 360p to 1080p. Each variant playlist lists
segments, and Apple recommends 6-second segments. The player picks a variant from measured
throughput and buffer level, and can switch at each segment boundary. Shorter segments react
faster to network changes and cost more requests.

**Q: Should you use native HLS playback or hls.js on MSE?**
**Short:** Feature-detect both, prefer MSE where you need control or where a native path is new, and use native HLS where MSE is missing or limited.

Safari plays HLS natively, and Chrome desktop rolled out native HLS in versions 141 and 142.
Firefox needs MSE. iPhone Safari offers ManagedMediaSource from iOS 17.1. The early Chrome native
rollout caused playback errors that Mux tracked in October 2025, while MSE playback was
unaffected. Keep the MSE path and choose per browser.

**Q: How can a video become the LCP element?**
**Short:** A video element is an LCP candidate, and its time is the poster load time or the first frame presentation time, whichever comes first.

Chrome counts a video's first frame since Chrome 116, so a large muted autoplay video without a
poster still sets LCP. Treat the poster as a hero image: right-size it, use a modern format, and
give it high priority if the video is the largest element. Videos with sound need a user gesture
to start, so they rarely set LCP through the first frame.

**Q: Is JPEG XL safe to serve as the only format?**
**Short:** No, because JPEG XL is Limited availability: Safari 17, Firefox 158 and Chrome 155 support it, but Edge does not.

Serve it as the first `source` in a `<picture>` with an AVIF or JPEG fallback. The browser takes
the first `type` it supports, so unsupported browsers fall through. Its strengths are lossless
compression and progressive decoding. Meta's 2021 Android test also showed a decode regression,
so measure before you switch a large catalog.

**Q: How do you find which media elements cause CLS in the field?**
**Short:** Read the `sources` of each `layout-shift` entry, or the web-vitals attribution build's largest shift target, and group the results by element type.

The attribution data names the element that moved. Group by image, iframe embed, ad slot and
font-related text block. Images without dimensions and embeds are reservation problems, fixed
with `width`/`height` or `aspect-ratio`. Text blocks that shift after load usually point to a
font swap, fixed with metric overrides.

---

## 13. Best Practices

1. **Generate widths at build or at the edge, never per request without a cache.** A fixed set
   such as 400, 800, 1200 and 1600 covers most slots at 1x to 3x.
2. **Write `sizes` from the CSS, and test it.** A CI check can render the page at three widths
   and compare each image's `currentSrc` width with its rendered width.
3. **One `fetchpriority="high"` per page,** on the LCP candidate.
4. **AVIF, then WebP, then JPEG in `<picture>`,** and measure decode on a low-end device before
   you remove the JPEG path for galleries.
5. **`width` and `height` on every `img`, `video` and `source` with a different ratio.**
6. **Lazy-load below the fold only,** with `sizes="auto"` plus a real fallback list.
7. **Replace GIFs with muted looping video** and a poster.
8. **Use HLS with a feature-detected MSE path** for long or variable-network video.
9. **Self-host fonts as WOFF2, split by script with `unicode-range`,** and keep punctuation in
   the base subset.
10. **Pair `font-display: swap` with a metric-matched fallback,** and test the swap in Safari.

---

## 14. Case Study

### A product listing page that failed LCP and CLS on mobile

An outdoor retailer's category page showed 24 product cards in a 4-column grid on desktop and
2 columns on phones, with a full-width hero above it. RUM showed LCP at p75 of 3.9 s on mobile and
CLS at p75 of 0.18. The hero was the LCP element on 81% of mobile visits.

```html
<!-- BROKEN 1: the hero is lazy (a component default) and has no dimensions -->
<img src="/h/autumn-2400.jpg" loading="lazy" alt="Autumn collection">

<!-- BROKEN 2: card images with no sizes, so 100vw on every device -->
<img src="/p/123-800.jpg"
     srcset="/p/123-400.jpg 400w, /p/123-800.jpg 800w, /p/123-1600.jpg 1600w"
     loading="lazy" alt="Ridge shell">
```

```css
/* BROKEN 3: one 310 KB font file with five scripts, swap with an untuned fallback */
@font-face {
  font-family: "Brand"; src: url("/f/brand.woff2") format("woff2");
  font-weight: 400; font-display: swap;
}
@font-face {
  font-family: "Brand"; src: url("/f/brand-bold.woff2") format("woff2");
  font-weight: 700; font-display: swap;
}
```

**Diagnosis.** The LCP attribution showed most of the 3.9 s in resource load delay: the hero
request started after layout because of `loading="lazy"`. The card images had no `sizes`, so on
a 390 px phone at 3x each 2-column card (about 187 CSS px) asked for 1170 device pixels and got
the 1600w file. Each card needed 561 device pixels, which the 800w candidate could cover. CLS attribution named three sources:
the hero box (no dimensions), the product title text (font swap), and the review-star embed.

```html
<!-- FIX 1: eager, high priority, right-sized, modern formats, dimensions -->
<picture>
  <source type="image/avif" sizes="100vw"
          srcset="/h/autumn-800.avif 800w, /h/autumn-1200.avif 1200w, /h/autumn-2400.avif 2400w">
  <img src="/h/autumn-1200.jpg" sizes="100vw"
       srcset="/h/autumn-800.jpg 800w, /h/autumn-1200.jpg 1200w, /h/autumn-2400.jpg 2400w"
       width="2400" height="1000" fetchpriority="high" alt="Autumn collection">
</picture>

<!-- FIX 2: use the layout width for cards below the first row. -->
<img src="/p/123-800.avif"
     srcset="/p/123-400.avif 400w, /p/123-800.avif 800w, /p/123-1600.avif 1600w"
     sizes="auto, (min-width: 1200px) calc((100vw - 96px) / 4), 50vw"
     loading="lazy" decoding="async" width="1600" height="1600" alt="Ridge shell">
```

For first-row cards, use `loading="eager"` and omit `auto` from `sizes` so the browser can use the grid estimate immediately.

```css
/* FIX 3: one variable latin file, a latin-ext file only when needed, tuned fallback */
@font-face {
  font-family: "Brand"; src: url("/f/brand-var-latin.woff2") format("woff2");
  font-weight: 400 700; font-display: swap;
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+2000-206F, U+20AC, U+2122;
}
@font-face {
  font-family: "Brand"; src: url("/f/brand-var-latin-ext.woff2") format("woff2");
  font-weight: 400 700; font-display: swap;
  unicode-range: U+0100-02AF, U+1E00-1EFF;
}
@font-face {
  font-family: "Brand Fallback"; src: local("Arial");
  size-adjust: 103%; ascent-override: 92%; descent-override: 24%; line-gap-override: 0%;
}
body { font-family: "Brand", "Brand Fallback", sans-serif; }
.stars { aspect-ratio: 5 / 1; inline-size: 100px; }
```

The team also checked decode time: on their p75 Android test device the AVIF hero decoded
fast enough that the byte saving won, so AVIF stayed for the hero. For the card grid they kept
AVIF and measured again after the change, rather than assuming.

**Outcome after 28 days of field data.** Mobile LCP at p75 fell from 3.9 s to 2.2 s, almost all
of it from removing the resource load delay and right-sizing the hero. Card image bytes on a
phone fell by roughly the 4x pixel ratio between the 1600w and 800w files. Font bytes for an
English page fell from two full files to one latin variable file. CLS at p75 fell from 0.18 to
0.04. The Safari slice stayed slightly higher than Chromium, because Safari ignores
`ascent-override`.

**The lesson.** Each defect was a default: a lazy component, a `srcset` copied without `sizes`,
a font file from the foundry used as delivered. None of them looked broken in a browser on a
laptop. A CI check on `currentSrc` against rendered width, and a rule that the first image in
the page body is eager, would have caught the first two before release.
