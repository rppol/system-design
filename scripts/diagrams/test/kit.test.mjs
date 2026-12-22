import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { appPage } from "./harness.mjs";

let page, close;
before(async () => {
  ({ page, close } = await appPage());
});
after(() => close?.());
const kit = (name, ...args) => page.evaluate((n, a) => DIA_kit[n](...a), name, args);

test("hueOf keeps the hue of the fill, or of the stroke on a dark fill", async () => {
  const cases = {
    "#61afef": "blue", "#98c379": "green", "#d19a66": "orange", "#e5c07b": "gold",
    "#c678dd": "purple", "#e06c75": "red", "#56b6c2": "teal", "#eb7099": "red", "#3d4451": "neutral", "#abb2bf": "neutral",
  };
  for (const [fill, hue] of Object.entries(cases)) assert.equal(await kit("hueOf", [`fill:${fill}`]), hue, fill);
  assert.equal(await kit("hueOf", ["fill:#2c313a", "stroke:#98c379"]), "green");
  assert.equal(await kit("hueOf", []), "neutral");
});

test("plain turns a parsed label into text with line breaks", async () => {
  assert.equal(await kit("plain", "a<br/>b \\n c"), "a\nb\nc");
  assert.equal(await kit("plain", "say ﬂ°quot¶ßhiﬂ°quot¶ß ﬂ°°35¶ß1 &amp; List&lt;T&gt;"), 'say "hi" #1 & List<T>');
  assert.equal(await kit("plain", "func f&ﬂ°°40¶ß&ﬂ°°41¶ß"), "func f()");
  assert.equal(await kit("plain", "p99 < 3ms and <b>bold</b>"), "p99 < 3ms and bold");
});

test("measure matches the drawn SVG text", async () => {
  const [want, got] = await page.evaluate(() => {
    const s = "Redis caches the session token", d = document.createElement("div");
    d.innerHTML = DIA_kit.svg(300, 90, DIA_kit.text([s], 0, 20, 15, "#fff", { weight: 500 }) + DIA_kit.text([s], 0, 50, 13, "#fff"));
    document.body.append(d);
    const w = [...d.querySelectorAll("text")].map((t) => t.getComputedTextLength()); d.remove();
    return [w, [DIA_kit.measure(s, 15, 500), DIA_kit.measure(s, 13)]];
  });
  want.forEach((w, i) => assert.ok(Math.abs(w - got[i]) < 0.6, `${want} against ${got}`));
});

test("measure budgets 1.05em for a glyph that no app font has", async () => {
  assert.equal(Math.round((await kit("measure", "中", 20)) * 10) / 10, 21);
});

test("measure knows every sign of the symbol font", async () => {
  const wrong = await page.evaluate(() => {
    const face = [...document.fonts].find((f) => f.family === "Archivo" && f.unicodeRange !== "U+0-10FFFF"), pen = document.createElement("canvas").getContext("2d"), wrong = [];
    pen.font = "500 20px Archivo";
    for (const part of face.unicodeRange.split(",")) {
      const [a, b = a] = part.trim().slice(2).split("-").map((x) => parseInt(x, 16));
      for (let c = a; c <= b; c++) { const s = String.fromCodePoint(c); if (Math.abs(pen.measureText(s).width - DIA_kit.measure(s, 20, 500)) > 0.1) wrong.push(s); }
    }
    return wrong;
  });
  assert.deepEqual(wrong, []);
});

test("wrap balances the lines, keeps every word and splits a long identifier", async () => {
  const lines = await kit("wrap", "DISJOINT - one table per key", 15, 170);
  assert.equal(lines.length, 2);
  assert.notEqual(lines[1], "key");
  assert.equal(lines.join(" "), "DISJOINT - one table per key");
  const long = "org.springframework.transaction.interceptor.TransactionInterceptor";
  const parts = await kit("wrap", long, 15, 150);
  assert.ok(parts.length > 2);
  assert.equal(parts.join(""), long);
});

test("wrap drops a dot at a line break, but not in a formula", async () => {
  assert.deepEqual([...await kit("wrap", "training loss · eval metrics", 13, 90)], ["training loss", "eval metrics"]);
  assert.match([...await kit("wrap", "score = weight · value + the bias term", 13, 90)].join("|"), /·/);
});

test("a call breaks after its dot, and inside its brackets only when it must", async () => {
  assert.deepEqual([...await kit("wrap", "addressClient.getDefault(userId)", 15, 130, 500)], ["addressClient.", "getDefault(userId)"]);
  assert.deepEqual([...await kit("wrap", "addressClient.getDefault(userId)", 15, 100, 500)], ["addressClient.", "getDefault(", "userId)"]);
  assert.deepEqual([...await kit("wrap", ".atZone(zoneId)", 13, 60)], [".atZone(", "zoneId)"]);
});

test("links that share a line leave it in the order of the list", async () => {
  const down = (id, x, y = 100) => ({ id, at: [x, y], path: x === 50 ? [[50, 0], [50, y]] : [[50, 0], [50, 10], [x, 10], [x, y]] });
  assert.equal(await kit("branched", [down("a", 10), down("b", 50), down("c", 90)]), true);
  assert.equal(await kit("branched", [down("a", 90), down("b", 50), down("c", 10)]), false);
  assert.equal(await kit("branched", [down("a", 10), down("b", 90), down("c", 70, 200)]), false);
  assert.equal(await kit("branched", [down("a", 10), down("b", 90), down("c", 50, 200)]), true, "the line goes straight on to the next row");
  const low = (id, x) => ({ id, at: [x, 200], path: [[50, 0], [50, 150], [x, 150], [x, 200]] });
  assert.equal(await kit("branched", [down("a", 10), down("b", 90), low("c", 20), low("d", 80)]), true, "a second row on one line of its own");
});

test("icon resolves an alias, prefixes its ids and rejects an unknown name", async () => {
  const svg = await kit("icon", "logos:python", 0, 0, 28, "k1", "#ffffff");
  assert.match(svg, /^<svg /);
  const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length);
  for (const id of ids) assert.match(id, /^k1/);
  for (const [, id] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.match(id, /^k1/);
  assert.equal(await kit("icon", "logos:no-such-logo", 0, 0, 28, "k1", "#ffffff"), null);
});

test("DIA_draw and DIA_model pick the drawer by type", async () => {
  const picked = await page.evaluate(async () => {
    const real = { ...window }, out = [];
    for (const k of ["graph", "sequence", "chart"]) { window[`DIA_${k}`] = () => k; window[`DIA_${k}Model`] = () => `${k} model`; }
    for (const src of ["flowchart LR\nA-->B", "stateDiagram-v2\na --> b", "classDiagram\nclass A", "sequenceDiagram\nA->>B: x", "pie\n\"a\": 1"]) out.push(await DIA_draw(src, {}), await DIA_model(src));
    for (const k of ["graph", "sequence", "chart"]) { window[`DIA_${k}`] = real[`DIA_${k}`]; window[`DIA_${k}Model`] = real[`DIA_${k}Model`]; }
    return out;
  });
  assert.deepEqual(picked, ["graph", "graph model", "graph", "graph model", "graph", "graph model", "sequence", "sequence model", "chart", "chart model"]);
});

test("text writes only what differs from the root", async () => {
  assert.equal(await kit("text", ["Go"], 10, 20, 15, "#fff", { weight: 500 }), '<text x="10" y="25.3" fill="#fff">Go</text>');
  assert.match(await kit("text", ["a", "b"], 10, 20, 13, "#fff", { anchor: "start" }), /^<text font-size="13" font-weight="400" text-anchor="start" fill="#fff"><tspan x="10" y="[\d.]+">a<\/tspan><tspan/);
});

test("logos of different proportions cover the same area and are never black", async () => {
  for (const [name, ground] of [["logos:python", "#ffffff"], ["simple-icons:apachekafka", "#1b2947"], ["logos:cloudflare-icon", "#1b2947"]]) {
    const svg = await kit("icon", name, 50, 50, 28, "k1", ground), [w, h] = ["width", "height"].map((k) => +svg.match(new RegExp(`${k}="([^"]+)"`))[1]);
    assert.ok(Math.max(w, h) <= 34 && w * h > 28 * 28 * 0.6 && w * h < 28 * 28 * 1.01, `${name} ${w}x${h}`);
    assert.doesNotMatch(svg, /#000000|currentColor/);
  }
});

test("a number stays with its unit, and a bracket with its word", async () => {
  assert.deepEqual([...await kit("wrap", "wait at most 180 ms", 13, 78)].map((l) => l.trim()), ["wait at most", "180 ms"]);
  assert.deepEqual(await kit("wrap", "5. @PostConstruct runs", 13, 130), ["5. @PostConstruct", "runs"]);
  assert.ok((await kit("wrap", "event v2 (currency=USD)", 13, 70)).every((l) => l !== "(" && !l.endsWith(" (")));
});
