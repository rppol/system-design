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
  edges: [{ from: "a", to: "b", label: "reads", cards: ["1", "*"], line: "dotted", start: "none", end: "arrow" }],
  groups: [{ id: "g", label: "Core", group: null }],
};
const drawn = `<g data-g="g"><rect x="5" y="5" width="90" height="90" fill="#0c1322"/><text x="10" y="20">Core</text></g>
  <path data-e="0" data-s="none" data-t="arrow" d="M80 50L120 50" stroke="#fff" stroke-width="1.5" stroke-dasharray="2 6"/>
  <text data-e="0" x="100" y="40">reads</text><text data-e="0" x="85" y="48">1</text><text data-e="0" x="112" y="48">*</text>
  <g data-n="a"><rect x="20" y="40" width="60" height="30" fill="#58b368"/><text><tspan x="25" y="50">Order</tspan><tspan x="25" y="65">&lt;T&gt;</tspan></text></g>
  <g data-n="b"><rect x="120" y="40" width="60" height="30" fill="#58b368"/><text x="125" y="60">Store</text></g>`;
const parity = (html, m) => app.page.evaluate((html, m) => {
  const box = document.createElement("div");
  box.innerHTML = `<svg viewBox="0 0 200 100" width="400">${html}</svg>`;
  document.body.prepend(box);
  try { return DIA_parity(box.firstChild, m); } finally { box.remove(); }
}, html, m);
test("a drawing equal to its model has no difference", async () => {
  assert.deepEqual(await parity(drawn, model), []);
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
  ["a node inside a foreign group", /x="120" y="40"(.*)x="125"/, 'x="30" y="60"$1x="35"', /node b.*group g/],
]) test(`parity finds ${name}`, async () => {
  const got = await parity(drawn.replace(from, to), model);
  assert.ok(got.some((d) => want.test(d)), JSON.stringify(got));
});

// Nodes a, b and more with a mark of 20 x 20 at the given places, and links between them.
const graph = (places, links, extra = "") => {
  const nodes = Object.entries(places).map(([id, p]) => ({ id, label: p[2] || id, group: null }));
  const html = nodes.map(({ id, label }) => { const [x, y] = places[id]; return `<g data-n="${id}"><rect data-p="" x="${x - 10}" y="${y - 10}" width="20" height="20" fill="#58c987"/><text x="${x - 8}" y="${y + 24}" font-size="12">${label}</text></g>`; });
  const edges = links.map(([from, to, d, label = "", at, stroke = "#66748f"], i) => { html.push(`<path data-e="${i}" data-s="none" data-t="none" d="${d}" stroke="${stroke}" fill="none"/>${label && `<text data-e="${i}" x="${at[0]}" y="${at[1]}" font-size="12">${label}</text>`}`); return { from, to, label, cards: [], line: "solid", start: "none", end: "none" }; });
  return parity(html.join("") + extra, { nodes, edges, groups: [] });
};
const FAN = { s: [100, 10], a: [40, 60], b: [100, 60], c: [160, 60] };
const bus = (x, y = 48) => `M100 22L100 26Q100 30 ${x < 100 ? 96 : 104} 30L${x} 30Q${x} 30 ${x} 34L${x} ${y}`;

for (const [name, places, links, want] of [
  ["a fan in source order", FAN, [["s", "a", bus(40)], ["s", "b", "M100 22L100 48"], ["s", "c", bus(160)]], null],
  ["a fan in another order", { ...FAN, a: FAN.c, c: FAN.a }, [["s", "a", bus(160)], ["s", "b", "M100 22L100 48"], ["s", "c", bus(40)]], /s a, b, c: not in source order/],
  ["a fan in the order of the links, when the nodes have another one", { ...FAN, a: FAN.c, c: FAN.a }, [["s", "c", bus(40)], ["s", "b", "M100 22L100 48"], ["s", "a", bus(160)]], null],
  ["a left and a right loop on one node", FAN, [["s", "s", "M88 6L80 6L80 14L88 14", "left", [50, 8]], ["s", "s", "M112 6L120 6L120 14L112 14", "right", [124, 8]]], null],
  ["a list in two columns whose pictures do not stand in line", { s: [20, 10], a: [120, 60], b: [60, 110], c: [260, 60] }, [["s", "a", "M20 22L20 50Q20 60 30 60L106 60"], ["s", "b", "M20 22L20 100Q20 110 30 110L46 110"], ["s", "c", "M20 22L20 26Q20 36 30 36L180 36Q190 36 190 46L190 50Q190 60 200 60L246 60"]], null],
  ["a list whose first two nodes changed places", { s: [20, 10], a: [60, 110], b: [120, 60], c: [260, 60] }, [["s", "a", "M20 22L20 100Q20 110 30 110L46 110"], ["s", "b", "M20 22L20 50Q20 60 30 60L106 60"], ["s", "c", "M20 22L20 26Q20 36 30 36L180 36Q190 36 190 46L190 50Q190 60 200 60L246 60"]], /not in source order/],
  ["two rows whose links leave in another order", { ...FAN, a: [40, 60], b: [160, 60], c: [70, 130] }, [["s", "a", bus(40)], ["s", "b", bus(160)], ["s", "c", bus(70, 118)]], /not in source order/],
  ["a link that ends in an empty place", FAN, [["s", "a", "M100 22L100 48"]], /edge 0: ends \d+ away from a/],
  ["a sloping link", FAN, [["s", "a", "M96 22L44 48"]], /edge 0: slopes/],
  ["a no in the colour of a yes", FAN, [["s", "b", "M100 22L100 48", "no", [90, 40], "#58c987"]], /edge 0: "no" in the colour/],
  ["the text of a link far from it", FAN, [["s", "b", "M100 22L100 48", "retry", [150, 20]]], /edge 0: its text "retry" stands \d+ away/],
  ["the larger value at the left", { s: [100, 10, "5"], a: [40, 60, "8"], c: [160, 60, "3"] }, [["s", "a", bus(40)], ["s", "c", bus(160)]], /node c: not at the left of a/],
  ["two names that stand close", { ...FAN, a: [40, 60, "a long name"] }, [["s", "a", bus(40)], ["s", "b", "M100 22L100 48"], ["s", "c", bus(160)]], /nodes a and b: -?\d+ apart/],
  ["two link texts that stand close", FAN, [["s", "b", "M100 22L100 48", "read", [98, 40]], ["s", "c", bus(160), "write", [128, 40]]], /edges 0 and 1: -?\d+ apart/],
]) test(`parity ${want ? "finds" : "accepts"} ${name}`, async () => {
  const got = await graph(places, links);
  assert.ok(want ? got.some((d) => want.test(d)) : !got.length, JSON.stringify(got));
});

test("a dot of a label can be missing where the line breaks, and only there", async () => {
  const two = (rows) => parity(`<g data-n="a"><text>${rows.map((r, i) => `<tspan x="5" y="${20 + i * 16}">${r}</tspan>`).join("")}</text></g>`, { nodes: [{ id: "a", label: "loss · metrics", group: null }], edges: [], groups: [] });
  assert.deepEqual(await two(["loss", "metrics"]), []);
  assert.deepEqual(await two(["loss · metrics"]), []);
  assert.equal((await two(["loss metrics"])).length, 1);
});

const chat = {
  actors: [{ id: "A", label: "App" }, { id: "B", label: "DB" }],
  messages: [{ from: "A", to: "B", label: "read 1.25", number: "1", line: "solid", start: "none", end: "arrow" }, { from: "B", to: "A", label: "", number: null, line: "dotted", start: "none", end: "open" }],
  notes: [{ label: "cache is warm", place: "over", actors: ["A"] }],
  frames: [{ kind: "alt", labels: ["hit", "", "miss"], first: 1, last: 1 }],
};
const chatDrawn = `<g data-a="A"><rect width="40" height="10"/><text>App</text></g><g data-a="B"><rect x="100" width="40" height="10"/><text>DB</text></g>
  <g data-f="0"><rect y="60" width="150" height="30"/><text data-w>alt</text><text data-l="0">hit</text><text data-l="1">miss</text></g>
  <path data-m="0" data-s="none" data-t="arrow" d="M20 40H112" stroke="#fff"/><text data-m="0">read 1.25</text><text data-k="0">1</text>
  <path data-m="1" data-s="none" data-t="open" d="M120 80H28" stroke="#fff" stroke-dasharray="2 6"/>
  <g data-note="0"><rect width="40" height="20"/><text>cache is</text><text>warm</text></g>`;
const chart = { texts: ["Latency", "p99"], values: [{ series: "a", label: "p99", value: 12.5 }] };
const chartDrawn = `<text data-x="0">Latency</text><text data-x="1">p99</text><rect data-v="0" data-value="12.5" width="9" height="9"/>`;

test("a sequence and a chart equal to their models have no difference", async () => {
  assert.deepEqual(await parity(chatDrawn, chat), []);
  assert.deepEqual(await parity(chartDrawn, chart), []);
});

for (const [name, html, m, from, to, want] of [
  ["a message to another actor", chatDrawn, chat, "M20 40H112", "M20 40H60", /message 0: ends .* B/],
  ["a message drawn backwards", chatDrawn, chat, "M20 40H112", "M112 40H20", /message 0: starts .* A/],
  ["messages out of order", chatDrawn, chat, "M20 40H112", "M20 85H112", /message 1: above/],
  ["a frame around a foreign message", chatDrawn, chat, 'y="60"', 'y="30"', /frame 0: .*message 0/],
  ["a lost message number", chatDrawn, chat, '<text data-k="0">1</text>', "", /number 0/],
  ["a changed note", chatDrawn, chat, ">warm<", "><", /note 0/],
  ["a lost frame title", chatDrawn, chat, ">miss<", "><", /frame 0/],
  ["a lost actor", chatDrawn, chat, 'data-a="A"', "", /actor A/],
  ["a changed value", chartDrawn, chart, "12.5", "12", /value 0.*12 for 12.5/],
  ["a lost category", chartDrawn, chart, ">p99<", "><", /text 1/],
  ["a mark that the model does not have", chartDrawn, chart, "</text>", '</text><text data-x="7">more</text>', /text 7/],
]) test(`parity finds ${name}`, async () => {
  const got = await parity(html.replace(from, to), m);
  assert.ok(got.some((d) => want.test(d)), JSON.stringify(got));
});

test("ink counts boxes and text, not the ground of a group", async () => {
  const got = await app.page.evaluate(() => {
    document.body.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 200 100" width="400"><g data-g="a"><rect width="200" height="100" fill="#111"/></g><rect x="20" y="20" width="100" height="40" fill="#58b368"/><path d="M120 40H200" stroke="#fff" fill="none"/></svg>`);
    const svg = document.body.firstChild;
    try { return DIA_ink(svg); } finally { svg.remove(); }
  });
  assert.equal(got, 4000);
});

test("a drawing without a model is a difference", async () => {
  assert.deepEqual(await parity(chartDrawn, null), ["no model"]);
});

const values = [10, 20, 80], series = { values: values.map((value) => ({ series: "a", value })) };
const marks = (one) => values.map((v, i) => one(`data-v="${i}" data-value="${v}"`, v, i)).join("");
for (const [name, ok, html, log] of [
  ["bars as long as their values", true, marks((d, v, i) => `<rect ${d} x="${i * 30}" y="${100 - v}" width="20" height="${v}"/>`)],
  ["a bar too short for its value", false, marks((d, v, i) => `<rect ${d} x="${i * 30}" y="${100 - v}" width="20" height="${v === 80 ? 40 : v}"/>`)],
  ["horizontal bars", true, marks((d, v, i) => `<rect ${d} x="5" y="${i * 30}" width="${v}" height="20"/>`)],
  ["points of a line", true, marks((d, v, i) => `<circle ${d} cx="${i * 30}" cy="${100 - v}" r="3"/>`)],
  ["points drawn as squares", true, marks((d, v, i) => `<path ${d} d="M${i * 30} ${100 - v}h8v8h-8z"/>`)],
  ["bars with round tops", true, marks((d, v, i) => `<path ${d} d="M${i * 30} 100V${104 - v}q0 -4 4 -4h12q4 0 4 4V100z"/>`)],
  ["pie slices", true, marks((d, v, i) => { const a = v / 110 * 2 * Math.PI; return `<path ${d} d="M50 50h40A40 40 0 ${a > Math.PI ? 1 : 0} 1 ${50 + 40 * Math.cos(a)} ${50 + 40 * Math.sin(a)}z"/>`; })],
  ["bands of a sankey", true, marks((d, v, i) => `<path ${d} d="M5 ${i * 90}C40 ${i * 90} 60 ${i * 50} 90 ${i * 50}v${v}C60 ${i * 50 + v} 40 ${i * 90 + v} 5 ${i * 90 + v}z"/>`)],
  ["points down the page", true, marks((d, v, i) => `<circle ${d} cx="${v}" cy="${i * 30}" r="3"/>`)],
  ["bars with even steps and different widths", true, marks((d, v, i) => `<rect ${d} x="${i * 9}" y="${i * 30}" width="${v}" height="6"/>`)],
  ["points of different shapes", true, `<g data-mark="point">${marks((d, v, i) => `<path ${d} d="M${i * 30} ${100 - v - i}h8v${2 * i + 4}h-8z" transform="translate(0 -2)"/>`)}</g>`],
  ["bars marked as bars with one length", false, `<g data-mark="bar">${marks((d, v, i) => `<rect ${d} x="${i * 30}" y="${100 - v}" width="20" height="9"/>`)}</g>`],
  ["equal pie slices for unequal values", false, marks((d) => `<path ${d} d="M50 50h40A40 40 0 0 1 50 90z"/>`)],
  ["points upside down", false, marks((d, v, i) => `<circle ${d} cx="${i * 30}" cy="${v}" r="3"/>`)],
  ["points on a log axis", true, marks((d, v, i) => `<circle ${d} cx="${i * 30}" cy="${100 - 20 * Math.log(v)}" r="3"/>`), true],
  ["log points without a log axis", false, marks((d, v, i) => `<circle ${d} cx="${i * 30}" cy="${100 - 20 * Math.log(v)}" r="3"/>`)],
]) test(`mark sizes: ${name} ${ok ? "pass" : "fail"}`, async () => {
  const got = await parity(html, { ...series, log });
  assert.equal(got.length, ok ? 0 : 1, JSON.stringify(got));
});

const scale = (list, one) => parity(list.map((v, i) => one(`data-v="${i}" data-value="${v}"`, v, i)).join(""), { values: list.map((value) => ({ series: "a", value })) });

test("mark sizes: a bar below zero is as long as its value", async () => {
  assert.deepEqual(await scale([-20, 10, 40], (d, v, i) => `<rect ${d} x="${i * 30}" y="${v < 0 ? 50 : 50 - v}" width="20" height="${Math.abs(v)}"/>`), []);
});

test("mark sizes: short bars next to a long one of another series", async () => {
  const list = [10, 500, 100000], m = { values: list.map((value, i) => ({ series: i < 2 ? "a" : "b", value })) };
  assert.deepEqual(await parity(list.map((v, i) => `<rect data-v="${i}" data-value="${v}" x="${i * 30}" y="0" width="20" height="${Math.max(1, v / 1000)}"/>`).join(""), m), []);
});

test("mark sizes: a flat series is flat", async () => {
  const flat = Array(11).fill(0.05);
  assert.deepEqual(await scale(flat, (d, v, i) => `<circle ${d} cx="${i * 9}" cy="50" r="3"/>`), []);
  assert.equal((await scale(flat, (d, v, i) => `<circle ${d} cx="${i * 9}" cy="${i * i}" r="3"/>`)).length, 1);
});

test("mark sizes: points at even steps down the page", async () => {
  assert.deepEqual(await scale([1, 2, 3], (d, v, i) => `<circle ${d} cx="${v * 20}" cy="${i * 30}" r="3"/>`), []);
});

test("mark sizes: a quadrant point must sit at its x and y", async () => {
  const at = [[0.2, 0.3], [0.5, 0.9], [0.8, 0.4]], m = { values: at.map((p) => ({ series: "", value: p.join(",") })) };
  const draw = (flip) => at.map(([x, y], i) => `<circle data-v="${i}" data-value="${x},${y}" cx="${x * 100}" cy="${100 - (flip && i === 1 ? 0.1 : y) * 100}" r="3"/>`).join("");
  assert.deepEqual(await parity(draw(false), m), []);
  assert.equal((await parity(draw(true), m)).length, 1);
});
