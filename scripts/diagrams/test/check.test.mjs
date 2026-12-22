import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { appPage } from "./harness.mjs";

let app;
before(async () => { app = await appPage(); });
after(() => app?.close());

// Mounts a 200 x 100 drawing at twice its size, so a screen pixel is not a viewBox unit.
const check = (body) => app.page.evaluate((html) => {
  const box = document.createElement("div");
  box.innerHTML = `<svg viewBox="0 0 200 100" width="400" font-family="Archivo" font-size="15" fill="#fff">${html}</svg>`;
  document.body.prepend(box);
  try { return DIA_check(box.firstChild); } finally { box.remove(); }
}, body);
const found = async (body) => { const { cut, overlap, through, fo } = await check(body); return { cut, overlap, through, fo }; };
const none = { cut: 0, overlap: 0, through: 0, fo: 0 };

const node = (w, label) => `<g transform="translate(20 20)"><rect width="${w}" height="40" fill="#58b368"/><text x="${w / 2}" y="25" text-anchor="middle">${label}</text></g>`;
const label = `<text x="100" y="55" text-anchor="middle">Edge label</text>`;
const line = `<path d="M10 50H190" stroke="#8d9ab4" fill="none"/>`;

test("the harness loads the parser, the layout library and the font", async () => {
  const got = await app.page.evaluate(() => ({ parser: typeof mermaid.parse, elk: typeof ELK, font: document.fonts.check("500 16px Archivo") }));
  assert.deepEqual(got, { parser: "function", elk: "function", font: true });
});

test("a clean drawing has no finding", async () => {
  const got = await check(`${node(120, "Gateway")}<path d="M140 40H190" stroke="#fff" fill="none"/><text x="20" y="90" font-size="12">note</text>`);
  assert.deepEqual(got, { ...none, t: 12, why: [] });
});

test("text wider than its shape is cut", async () => {
  const got = await check(node(40, "Gateway service"));
  assert.equal(got.cut, 1);
  assert.match(got.why[0], /cut.*Gateway service/);
});

test("text past the corner of a diamond is cut", async () => {
  assert.equal((await found(`<path d="M20 50L100 20L180 50L100 80z" fill="#58b368"/><text x="100" y="55" text-anchor="middle">Is the cache warm?</text>`)).cut, 1);
});

test("text past the viewBox is cut", async () => {
  assert.equal((await found(`<text x="150" y="50">Gateway service</text>`)).cut, 1);
});

test("a group title wider than its group is cut", async () => {
  assert.equal((await found(`<g data-g="a"><rect x="20" y="10" width="60" height="80" rx="16" fill="#0c1322"/><text x="30" y="30">Control plane group</text></g>`)).cut, 1);
});

test("text under a later opaque shape is cut", async () => {
  assert.equal((await found(`${label}<rect x="60" y="30" width="40" height="40" fill="#58b368"/>`)).cut, 1);
});

test("two labels on one place overlap", async () => {
  assert.deepEqual(await found(`${label}<text x="110" y="60">Other</text>`), { ...none, overlap: 1 });
});

test("the lines of one label do not overlap each other", async () => {
  assert.deepEqual(await found(`<text y="40"><tspan x="60">First</tspan><tspan x="60" dy="8">Second</tspan></text>`), none);
});

test("two slanted labels side by side do not overlap", async () => {
  assert.deepEqual(await found(`<text transform="translate(40 80) rotate(-45)">Slanted</text><text transform="translate(65 80) rotate(-45)">Slanted</text>`), none);
});

test("a line through a label is found, before or after it", async () => {
  assert.deepEqual(await found(line + label), { ...none, through: 1 });
  assert.deepEqual(await found(label + line), { ...none, through: 1 });
});

test("a line beside the short row of a label is clear", async () => {
  assert.deepEqual(await found(`<text y="40" text-anchor="middle"><tspan x="100">A much longer row</tspan><tspan x="100" dy="21">ab</tspan></text><path d="M60 55V90" stroke="#fff"/>`), none);
});

test("an opaque patch between line and label hides the line", async () => {
  const patch = (o) => `<rect x="50" y="38" width="100" height="24" fill="#000" fill-opacity="${o}"/>`;
  assert.deepEqual(await found(line + patch(1) + label), none);
  assert.equal((await found(line + patch(0.3) + label)).through, 1);
});

test("invisible lines and definitions do not count", async () => {
  assert.deepEqual(await found(`<defs><path d="M10 50H190" stroke="#fff"/></defs><marker><path d="M10 50H190" stroke="#fff"/></marker><clipPath><rect x="80" y="40" width="10" height="20"/></clipPath><path d="M10 50H190" stroke="none"/><g opacity="0">${line}</g>${label}`), none);
});

test("a chart bar is not a label box", async () => {
  assert.deepEqual(await found(`<g class="plot"><g class="bar-plot-0"><rect x="90" y="30" width="20" height="60" fill="#58b368"/></g></g>${label}`), none);
});

test("HTML labels are counted and measured", async () => {
  const got = await check(`<rect x="20" y="20" width="40" height="40" fill="#58b368"/><foreignObject x="20" y="25" width="150" height="30"><div xmlns="http://www.w3.org/1999/xhtml" style="font-size:10px;white-space:nowrap">Gateway service host</div></foreignObject>`);
  assert.deepEqual([got.fo, got.t], [1, 10]);
});

test("the smallest text size includes the scale of its group", async () => {
  assert.equal((await check(`<g transform="scale(0.5)">${label}</g>`)).t, 7.5);
});

const model = {
  nodes: [{ id: "a", label: "Order <T>", group: "g" }, { id: "b", label: "Store", group: null }],
  edges: [{ label: "reads", cards: ["1", "*"], line: "dotted", start: "none", end: "arrow" }],
  groups: [{ id: "g", label: "Core", group: null }],
};
const drawn = `<g data-g="g"><rect x="5" y="5" width="90" height="90" fill="#0c1322"/><text x="10" y="20">Core</text></g>
  <path data-e="0" data-s="none" data-t="arrow" d="M80 50H120" stroke="#fff" stroke-width="1.5" stroke-dasharray="2 6"/>
  <text data-e="0" x="100" y="40">reads</text><text data-e="0" x="85" y="48">1</text><text data-e="0" x="112" y="48">*</text>
  <g data-n="a"><rect x="20" y="40" width="60" height="30" fill="#58b368"/><text><tspan x="25" y="50">Order</tspan><tspan x="25" y="65">&lt;T&gt;</tspan></text></g>
  <g data-n="b"><rect x="120" y="40" width="60" height="30" fill="#58b368"/><text x="125" y="60">Store</text></g>`;
const parity = (from, to) => app.page.evaluate((html, m) => {
  const box = document.createElement("div");
  box.innerHTML = `<svg viewBox="0 0 200 100" width="400">${html}</svg>`;
  document.body.prepend(box);
  try { return DIA_parity(box.firstChild, m); } finally { box.remove(); }
}, drawn.replace(from, to), model);

test("a drawing equal to its model has no difference", async () => {
  assert.deepEqual(await parity("", ""), []);
});

for (const [name, from, to, want] of [
  ["a lost node", 'data-n="b"', "", /node b/],
  ["a node drawn twice", 'data-n="b"', 'data-n="a"', /node a/],
  ["a changed node label", "Store", "Stor", /node b.*Stor/],
  ["a lost edge", 'path data-e="0"', "path", /edge 0/],
  ["another line style", ' stroke-dasharray="2 6"', "", /edge 0.*solid/],
  ["another arrow head", 'data-t="arrow"', 'data-t="none"', /edge 0.*none/],
  ["a lost edge label", ">reads<", "><", /edge 0.*reads/],
  ["a lost cardinality", ">*<", "><", /edge 0/],
  ["a node outside its group", 'x="20" y="40"', 'x="60" y="40"', /node a.*group g/],
  ["a node inside a foreign group", 'x="120" y="40"', 'x="30" y="60"', /node b.*group g/],
]) test(`parity finds ${name}`, async () => {
  const got = await parity(from, to);
  assert.ok(got.some((d) => want.test(d)), JSON.stringify(got));
});
