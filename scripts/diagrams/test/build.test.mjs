import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { appPage } from "./harness.mjs";
import { chooseViews, drawAll, measure, pick, shrink, strays, typeOf } from "../../build_diagrams.mjs";

test("shrink shortens coordinates", () => {
  assert.equal(shrink('<path d="M1.23456 7.891L-3.14159 2"/>'), '<path d="M1.2 7.9L-3.1 2"/>');
});

test("shrink keeps the digits of labels", () => {
  assert.equal(shrink('<text x="1.2345">169.254.169.254 at 99.99%</text>'), '<text x="1.2">169.254.169.254 at 99.99%</text>');
});

test("shrink keeps the digits of a scale and a matrix", () => {
  const svg = '<g transform="scale(0.1712)"><g transform="matrix(0.0123,0,0,1.0456,0,0)"></g></g>';
  assert.equal(shrink(svg), svg);
});

test("shrink keeps the art of a logo, whose numbers can stand without a space", () => {
  const logo = '<svg x="1.5" y="2" width="40" height="40" viewBox="0 0 24 24"><path d="M3.21 13.16c.28.96.64.053.98.08"/></svg>';
  assert.equal(shrink(`<g><path d="M1.23456 2"/>${logo}</g>`), `<g><path d="M1.2 2"/>${logo}</g>`);
});

test("shrink keeps the digits of names and references", () => {
  const svg = '<a href="#v1.234" xlink:href="#v1.234" id="v1.234" class="p99.95 x" aria-label="99.95% > 99.90%" data-n="v1.234" marker-end="url(#v1.234)"></a>';
  assert.equal(shrink(svg), svg);
});

test("typeOf reads past front matter, init blocks and comments", () => {
  assert.equal(typeOf("graph TD\nA-->B"), "flowchart");
  assert.equal(typeOf("---\ntitle: x\n---\n%%{init: {\n'theme':'dark'}}%%\n%% note\nstateDiagram-v2\n"), "stateDiagram");
  assert.equal(typeOf("xychart-beta\n"), "xychart");
});

// Each source reads well and is is broken: the list in the root CLAUDE.md, and one that only the renderer finds.
const TRAPS = {
  "a semicolon in a message": "sequenceDiagram\n  A->>B: read; then write",
  "a node named call": "flowchart LR\n  a --> call\n  call --> b",
  "spaces after an edge label": 'flowchart LR\n  a -->|"x"|   b',
  "an escaped quote": 'flowchart LR\n  a["say \\"hi\\" (x)"] --> b',
  "a colon in a quadrant name": "quadrantChart\n  quadrant-1 Ideal: fast\n  P: [0.2, 0.8]",
  "a point without brackets": 'quadrantChart\n  quadrant-1 Ideal\n  "P": 0.2, 0.8',
  "a group inside itself": "flowchart LR\n  subgraph a\n    a --> b\n  end",
  "a coordinate of 1.0": "quadrantChart\n  quadrant-1 Ideal\n  P: [1.0, 0.8]",
};
const view = (w, h, dir = null, t = 13) => ({ w, h, t, dir, svg: `${w}x${h}` });
const names = (views) => views.map((v) => v.svg);

test("pick takes the shortest view with full-size text, else the largest text", () => {
  const wide = view(880, 200), mid = view(580, 400), tall = view(350, 900);
  assert.equal(pick([tall, mid, wide], 830), wide);
  assert.equal(pick([tall, mid, wide], 900), wide);
  assert.equal(pick([tall, mid, wide], 600), mid);
  assert.equal(pick([tall, mid, wide], 300), tall);
});

test("a folded view costs more than its height", () => {
  const folded = { ...view(580, 300, "across"), cost: 450 }, plain = view(560, 400, "down");
  assert.equal(pick([folded, plain], 588), plain);
});

test("one view is kept when it serves every width", () => {
  assert.deepEqual(names(chooseViews([view(340, 200), view(340, 200), view(340, 200)])), ["340x200"]);
});

test("a view is dropped when another is at most 10% taller", () => {
  assert.deepEqual(names(chooseViews([view(350, 210), view(580, 200), view(880, 100)])), ["350x210", "880x100"]);
});

test("each width keeps its text size and both directions stay", () => {
  const got = chooseViews([view(350, 300, "down"), view(700, 280, "across"), view(360, 300, "down"), view(700, 290, "across")]);
  assert.deepEqual(got.map((v) => v.dir).sort(), ["across", "down"]);
});

let app;
before(async () => { app = await appPage(); });
after(() => app?.close());

for (const [name, src] of Object.entries(TRAPS)) test(`the build fails on ${name}`, async (t) => {
  const log = t.mock.method(console, "error", () => {});
  assert.equal(await drawAll([app.page], [{ src, type: typeOf(src), key: "trap", file: "x.md", line: 3 }], () => {}), 1);
  assert.match(log.mock.calls[0].arguments[0], /x\.md:3/);
});

test("the build and the reader pick the same view", async () => {
  const sets = [[view(350, 900), view(580, 400), view(880, 200)], [view(700, 300, "across"), view(560, 320, "down")], [{ ...view(580, 300, "across"), cost: 450 }, view(560, 400, "down")]];
  for (const views of sets) for (const width of [358, 520, 588, 830, 900]) {
    assert.equal(await app.page.evaluate((v, w) => mmPick(v, w), views, width), views.indexOf(pick(views, width)), `${names(views)} at ${width}`);
  }
});

test("a diagram is drawn for three widths, measured, and has no fault", async () => {
  const kept = [], block = { src: "flowchart LR\n  a[One 1.25] --> b[Two]", key: "k", file: "x.md", line: 1, type: "flowchart" };
  assert.equal(await drawAll([app.page], [block], (b, asset) => kept.push(asset)), 0);
  assert.equal(kept[0].v, 2);
  assert.deepEqual([...new Set(kept[0].views.map((v) => v.dir))].sort(), ["across", "down"]);
  const [row] = await measure([app.page], [block], () => ({ asset: kept[0], bytes: 1 }));
  for (const w of ["w358", "w588", "w900"]) assert.ok(row[w].px >= 11 && row[w].h > 20 && row[w].empty > 0, JSON.stringify(row));
  assert.deepEqual([row.boxes, row.cut, row.overlap, row.through, row.fo, row.why], [2, 0, 0, 0, 0, []]);
});

test("a picture entry without a block, a node or a picture is found", async () => {
  const blocks = [{ key: "k1", src: "flowchart LR\n  a[One] --> b[Two]" }];
  assert.deepEqual(await strays([app.page], blocks, { k1: { a: "scene:cache", b: "-" } }), []);
  assert.deepEqual(await strays([app.page], blocks, { k1: { a: "=scene:cache", b: "gear" } }), []);
  assert.deepEqual(await strays([app.page], blocks, { k1: { z: "gear", a: "no-such-icon", b: "scene:none" }, k2: {} }), ["k2: no such block", "k1: no node z", "k1: no picture no-such-icon", "k1: no picture scene:none"]);
});

test("an asset keeps the digest of its pictures", async () => {
  const kept = [], block = (pictures) => ({ src: "flowchart LR\n  a[One] --> b[Two]", key: "k", file: "x.md", line: 1, type: "flowchart", pictures });
  await drawAll([app.page], [block({ a: "gear" }), block({ a: "scene:cache" }), block()], (b, asset) => kept.push(asset.p));
  assert.equal(new Set(kept).size, 3);
  assert.equal(kept[2], undefined);
});
