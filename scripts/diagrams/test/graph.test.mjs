import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { appPage } from "./harness.mjs";

let page, close;
before(async () => {
  ({ page, close } = await appPage());
});
after(() => close?.());

const draw = (src, dir = "DOWN", width = 358, pictures = undefined) => page.evaluate((s, o) => DIA_draw(s, o), src, { dir, width, pictures, id: "k9" });
const model = (src) => page.evaluate((s) => DIA_model(s), src);
const inPage = (svg, fn, arg) => page.evaluate(([s, f, a]) => {
  const d = document.createElement("div"); d.innerHTML = s; document.body.append(d);
  const o = new Function("root", "arg", `return (${f})(root, arg)`)(d, a);
  d.remove(); return o;
}, [svg, String(fn), arg]);
const boxes = (svg, pick) => inPage(svg, (root, q) => [...root.querySelectorAll(q)].map((n) => {
  const b = n.getBBox(); return { ...n.dataset, x: b.x, y: b.y, w: b.width, h: b.height };
}), pick);
const edges = (svg) => inPage(svg, (root) => [...root.querySelectorAll("path[data-e]")].map((n) => `${n.dataset.e} ${n.dataset.s} ${n.dataset.t}`));
// The faults of a drawing, and what it says different from its source.
const wrong = async (svg, src) => { const m = await model(src); return page.evaluate((s, m) => { const d = document.createElement("div"); d.innerHTML = s; document.body.prepend(d); const out = [...DIA_check(d.firstChild).why, ...DIA_parity(d.firstChild, m)]; d.remove(); return out; }, svg, m); };
const marks = async (svg) => Object.fromEntries((await inPage(svg, (root) => [...root.querySelectorAll("[data-p]")].map((el) => { const b = el.getBBox(); return [el.closest("[data-n]").dataset.n, { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }]; }))));
const faults = (svg) => inPage(svg, (root) => { const { cut, overlap, through, fo, why } = DIA_check(root.firstChild); return { n: cut + overlap + through + fo, why }; });

test("a drawing marks its nodes, edges and groups and uses SVG text only", async () => {
  const r = await draw('flowchart LR\nsubgraph S["Group"]\nA[One] -->|go| B(Two)\nend\nB --> C([Three])');
  assert.deepEqual((await boxes(r.svg, "[data-n]")).map((n) => n.n).sort(), ["A", "B", "C"]);
  assert.deepEqual(await edges(r.svg), ["0 none arrow", "1 none arrow"]);
  assert.equal((await boxes(r.svg, "[data-g]"))[0].g, "S");
  assert.doesNotMatch(r.svg, /foreignObject|<style/);
  assert.equal(r.t, 13);
  assert.deepEqual(await faults(r.svg), { n: 0, why: [] });
});

test("a long group title stays inside its group", async () => {
  const { svg } = await draw('flowchart LR\nsubgraph S["Leveled compaction, grouped by the key range of each level"]\nA[x] --> B[y]\nend');
  const [g] = await boxes(svg, "[data-g] > rect"), [t] = await boxes(svg, "[data-g] > text");
  assert.ok(t.x >= g.x && t.x + t.w <= g.x + g.w, JSON.stringify([g, t]));
});

test("unconnected groups keep the source order", async () => {
  const src = "flowchart LR\n" + ["P", "Q", "R"].map((g, i) => `subgraph ${g}\n${g}1 --> ${g}2${i ? "" : ` --> ${g}3`}\nend`).join("\n");
  const b = await boxes((await draw(src)).svg, "[data-g]"), at = (g) => { const n = b.find((x) => x.g === g); return Math.round(n.y) * 1000 + n.x; };
  assert.ok(at("P") < at("Q") && at("Q") < at("R"));
});

test("a group direction holds when no edge crosses its border", async () => {
  const inner = async (tail) => {
    const b = await boxes((await draw(`flowchart TB\nsubgraph S\ndirection LR\nA --> B\nend\n${tail}`)).svg, "[data-n]");
    const [a, z] = ["A", "B"].map((n) => b.find((x) => x.n === n));
    return z.x > a.x + a.w ? "across" : "down";
  };
  assert.equal(await inner("S --> C"), "across");
  assert.equal(await inner("B --> C"), "down");
});

test("line styles and heads follow the source", async () => {
  const { svg } = await draw("flowchart LR\nA -.-> B\nA ==> C\nA --- D\nA <--> E\nA --x F\nA --o G");
  assert.deepEqual(await edges(svg), ["0 none arrow", "1 none arrow", "2 none none", "3 arrow arrow", "4 none cross", "5 none circle"]);
  const path = (i) => svg.match(new RegExp(`<path data-e="${i}"[^>]*>`))[0];
  assert.match(path(0), /stroke-dasharray/);
  assert.match(path(1), /stroke-width="3.4"/);
});

test("an edge can end on a group, or start and end on one node", async () => {
  const { svg } = await draw("flowchart TB\nA --> S\nsubgraph S\nB --> B\nend");
  assert.equal((await edges(svg)).length, 2);
});

test("an invisible link shapes the layout and is not drawn", async () => {
  const { svg } = await draw("flowchart TB\nA ~~~ B\nB --> C");
  assert.deepEqual(await edges(svg), ["0 none arrow"]);
});

test("an icon node shows its logo and its label", async () => {
  const { svg } = await draw('flowchart LR\nk@{ icon: "logos:kafka-icon", form: "square", label: "Kafka", pos: "b", h: 44 } --> B[Next]');
  assert.match(svg, /data-n="k"[\s\S]*<svg /);
  assert.match(svg, />Kafka</);
});

test("the wide layout wraps a long chain", async () => {
  const r = await draw("flowchart LR\n" + Array.from({ length: 9 }, (_, i) => `n${i}[Stage number ${i}]`).join(" --> "), "RIGHT", 588);
  assert.ok(r.w * 0.93 <= 588, `${r.w}`);
});

test("an unknown shape and a bad source throw", async () => {
  await assert.rejects(draw('flowchart LR\nA@{ shape: bolt, label: "x" } --> B'), /shape bolt/);
  await assert.rejects(draw("flowchart LR\nA -->"));
});

test("every id in a drawing carries the given prefix", async () => {
  const { svg } = await draw('flowchart LR\nk@{ icon: "logos:python", form: "square", label: "Python", pos: "b" } --> B');
  const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length);
  for (const id of ids) assert.match(id, /^k9/);
});

test("the model lists nodes, edges and groups with their labels", async () => {
  const m = await model('flowchart LR\nsubgraph S["The group"]\nA["One<br/>two"] -.->|go| B\nend');
  assert.deepEqual(m.nodes.map((n) => [n.id, n.label, n.group]), [["A", "One\ntwo", "S"], ["B", "B", "S"]]);
  assert.deepEqual(m.edges.map((e) => [e.from, e.to, e.label, e.line, e.start, e.end]), [["A", "B", "go", "dotted", "none", "arrow"]]);
  assert.deepEqual(m.groups.map((g) => [g.id, g.label, g.group]), [["S", "The group", null]]);
});

test("a wide tree becomes an indented list on a phone, at full size", async () => {
  const r = await draw("flowchart TD\nA[your situation] --> " + ["B", "C", "D", "E"].map((n) => `${n}{is ${n} the case?}`).join(" & ") + "\n" + ["B", "C", "D", "E"].map((n) => `${n} -->|yes| ${n}1[take ${n}]\n${n} -->|no| ${n}2[leave ${n}]`).join("\n"));
  assert.ok(r.w <= 358, `${r.w}`);
  assert.deepEqual(await faults(r.svg), { n: 0, why: [] });
});

test("a group title moves aside for a line that enters the group", async () => {
  const { svg } = await draw('flowchart TB\nA --> B --> C\nsubgraph S["A title that is wider than its only box"]\nB\nend');
  assert.deepEqual(await faults(svg), { n: 0, why: [] });
  assert.doesNotMatch(svg, /data-e="0"[^>]* d="M[^"]*M/, "the line has no gap");
});

test("equal choices share one colour, a yes and a no keep theirs", async () => {
  const css = "\nclassDef good fill:#98c379\nclassDef bad fill:#e06c75\nclass B good\nclass C bad";
  const green = async (labels) => (await draw(`flowchart TB\nA{"which one?"} -->|${labels[0]}| B["one"]\nA -->|${labels[1]}| C["two"]\nA -->|${labels[2]}| D["three"]${css}`)).svg.includes("#58c987");
  assert.equal(await green(["latency", "cost", "size"]), false);
  assert.equal(await green(["yes", "no", "later"]), true);
});

test("unlinked boxes fill the width in even rows", async () => {
  const r = await draw("flowchart LR\n" + ["a", "b", "c", "d", "e", "f"].map((n) => `${n}[Service ${n}]`).join("\n"));
  assert.ok(r.w <= 358 && r.h < 160, `${r.w}x${r.h}`);
});

const STATE = `stateDiagram-v2
  classDef bad fill:#e06c75
  [*] --> Open
  Open --> Closed: probe passed
  Closed --> [*]
  note right of Open
    requests fail fast
  end note
  class Open bad`;

test("a state diagram draws its discs, its states and its notes", async () => {
  const m = await model(STATE);
  assert.deepEqual(m.nodes.map((n) => [n.label, n.shape, n.group]).sort(), [["", "end", null], ["", "start", null], ["Closed", "state", null], ["Open", "state", null], ["requests fail fast", "note", null]]);
  assert.deepEqual(m.groups, []);
  assert.equal(m.nodes.find((n) => n.label === "Open").hue, "red");
  assert.deepEqual(m.edges.map((e) => [e.label, e.line, e.end]).sort(), [["", "dotted", "none"], ["", "solid", "arrow"], ["", "solid", "arrow"], ["probe passed", "solid", "arrow"]]);
  const { svg } = await draw(STATE);
  assert.deepEqual(await faults(svg), { n: 0, why: [] });
  assert.doesNotMatch(svg, />root_(start|end)</);
});

test("a composite state is a group", async () => {
  const src = "stateDiagram-v2\n[*] --> Active\nstate Active {\n  [*] --> Idle\n  Idle --> Busy\n}\nActive --> [*]";
  assert.deepEqual((await model(src)).groups.map((g) => g.label), ["Active"]);
  assert.deepEqual(await faults((await draw(src)).svg), { n: 0, why: [] });
});

test("choice, fork and join states have their own shapes", async () => {
  const src = "stateDiagram-v2\nstate c <<choice>>\nstate f <<fork>>\nstate j <<join>>\nA --> c\nc --> f: yes\nf --> B\nf --> C\nB --> j\nC --> j";
  assert.deepEqual((await model(src)).nodes.map((n) => n.shape).filter((s) => s !== "state").sort(), ["bar", "bar", "choice"]);
  assert.deepEqual(await faults((await draw(src)).svg), { n: 0, why: [] });
});

const CLASS = `classDiagram
  class Shape {
    <<interface>>
    -tags List~String~
    +area() double
  }
  class Circle
  class Group
  Shape <|.. Circle
  Group "1" *-- "many" Shape : contains
  Group o-- Circle
  Circle ..> Group : uses
  note for Circle "keeps its radius"`;

test("a class box keeps all its rows, and generics are written as code", async () => {
  const m = await model(CLASS);
  assert.equal(m.nodes.find((n) => n.id === "Shape").label, "«interface»\nShape\n-tags List<String>\n+area() : double");
  const { svg } = await draw(CLASS, "DOWN", 588);
  assert.match(svg, /-tags List&lt;String&gt;/);
  assert.deepEqual(await faults(svg), { n: 0, why: [] });
});

test("class relations keep their heads, line styles and cardinalities", async () => {
  const m = await model(CLASS);
  assert.deepEqual(m.edges.map((e) => [e.start, e.end, e.line, e.label, e.cards.join()]), [
    ["none", "none", "dotted", "", ""], ["triangle-open", "none", "dotted", "", ""], ["diamond", "none", "solid", "contains", "1,many"],
    ["diamond-open", "none", "solid", "", ""], ["none", "arrow", "dotted", "uses", ""],
  ]);
  const { svg } = await draw(CLASS, "DOWN", 588);
  assert.deepEqual((await edges(svg)).sort(), ["0 none none", "1 triangle-open none", "2 diamond none", "3 diamond-open none", "4 none arrow"]);
  assert.equal((svg.match(/<text data-e="2"/g) || []).length, 3);
});

test("lines below a title are detail, a sentence or a list over several lines is not", async () => {
  const dim = async (label) => inPage((await draw(`flowchart TD\na["${label}"]`)).svg, (root) => [...root.querySelectorAll('text[fill="#9aa7bf"]')].reduce((n, t) => n + (t.childElementCount || 1), 0));
  assert.equal(await dim("Policy Check<br/>refunds over 500, legal threats"), 1);
  assert.equal(await dim("Phase 2<br/>Lifecycle and artifacts"), 1);
  assert.equal(await dim("Team A<br/>150 conns"), 1);
  for (const label of ["immutable<br/>memtable", "segment definitely<br/>lacks key: SKIP", "all four: eventual<br/>uniqueness only", "Checkpoint<br/>to S3", "Did the call<br/>fail, or time out?"]) assert.equal(await dim(label), 0, label);
  assert.equal(await dim("Upload Handler<br/>Format Validator<br/>PII Scanner"), 2);
  assert.equal(await dim("Graph Construction: Neo4j<br/>Nodes and descriptions<br/>Edges with source refs"), 2);
  const beside = async (other) => /fill="#9aa7bf">compare only/.test((await draw(`flowchart TD\na["Shadow read<br/>compare only"]\nb["${other}"]\nc["${other}"]`)).svg);
  assert.equal(await beside("Policy Check<br/>refunds, legal threats"), true);
  assert.equal(await beside("all four: eventual<br/>uniqueness only"), false);
});

test("a mark has the colour of its node, and its title is white", async () => {
  const { svg } = await draw('flowchart LR\na["Box<br/>one, two"] --> b[Next]\nstyle a fill:#98c379');
  assert.match(svg, /<g data-n="a"><rect data-p="" [^>]*fill="#58c987"/);
  assert.match(svg, /data-n="a".*?<text[^>]*fill="#fff"[^>]*>Box</);
  assert.doesNotMatch(svg, /data-n="b"><rect data-p="" [^>]*fill="#58c987"/);
});

test("a cardinality stands beside its line, with no patch that could hide a head", async () => {
  const src = 'classDiagram\nA "1" *-- "many" C\nB "many" --> "many" C\nB "many" --> "1" D\nB "many" --> E';
  const { svg } = await draw(src, "DOWN", 588);
  assert.equal((svg.match(/<rect/g) || []).length, 5);
  assert.deepEqual(await faults(svg), { n: 0, why: [] });
});

test("class boxes are never folded into rows", async () => {
  const { svg } = await draw("classDiagram\n" + ["A", "B", "C", "D", "E"].map((n) => `class ${n}LongEnoughName {\n +doSomethingUseful(argument) void\n}`).join("\n") + "\nALongEnoughName --> BLongEnoughName\nBLongEnoughName --> CLongEnoughName\nCLongEnoughName --> DLongEnoughName\nDLongEnoughName --> ELongEnoughName", "RIGHT", 588);
  const tops = await page.evaluate((s) => { document.body.innerHTML = s; return [...document.querySelectorAll("[data-n]")].map((n) => Math.round(n.getBBox().y)); }, svg);
  assert.equal(new Set(tops).size, 1);
});

test("a logo stands on the ground, without a tile", async () => {
  const { svg } = await draw('flowchart LR\nk@{ icon: "logos:redis", form: "square", label: "Store", pos: "b" }\nstyle k fill:#61afef');
  assert.match(svg, /<g data-p=""><svg[^>]*viewBox/);
  assert.doesNotMatch(svg, /<rect/);
});

test("a box named after a product shows its logo beside the label, a state does not", async () => {
  const { svg } = await draw("flowchart LR\nA[Redis<br/>sessions] --> B[Redis pool]");
  assert.match(svg, /data-n="A"(?:(?!data-n).)*<svg /);
  assert.doesNotMatch(svg, /data-n="B".*<svg /);
  assert.deepEqual(await faults(svg), { n: 0, why: [] });
  assert.doesNotMatch((await draw("stateDiagram-v2\n[*] --> Redis")).svg, /<svg .*<svg /);
});

test("a drawing does not depend on the sizes drawn before it", async () => {
  const src = 'flowchart LR\nsubgraph S["Group"]\nA[Read the request] --> B{Is it cached?}\nend\nB -->|yes| C[Answer] --> D[Log the call]\nB -->|no| E[Ask the store] --> D';
  const alone = await draw(src, "RIGHT", 588);
  await draw("flowchart LR\nX --> Y");
  await draw(src, "DOWN", 358); await draw(src, "RIGHT", 900);
  assert.deepEqual(await draw(src, "RIGHT", 588), alone);
});

test("a long list of children stands in columns when the width allows it", async () => {
  const src = "flowchart TD\nE[Exception]\n" + Array.from({ length: 16 }, (_, i) => `E --> K${i}[Error number ${i}]\nK${i} --> L${i}[Its cause ${i}]`).join("\n");
  const phone = await draw(src, "DOWN", 358), wide = await draw(src, "DOWN", 588);
  assert.ok(wide.w * 0.93 <= 588 && wide.h < phone.h * 0.7, `${wide.w}x${wide.h}, phone ${phone.h}`);
  assert.deepEqual(await faults(wide.svg), { n: 0, why: [] });
});

test("groups that hang from one box form a list on a phone", async () => {
  const src = "flowchart TD\nR[The book]\n" + ["P", "Q", "S"].map((g) => `subgraph ${g}["Part ${g}"]\n${g}1[Chapter one of ${g}] --> ${g}2[Chapter two of ${g}]\nend\nR --> ${g}`).join("\n");
  const r = await draw(src);
  assert.ok(r.w * 0.93 <= 358, `${r.w}`);
  const at = (await boxes(r.svg, "[data-g]")).map((g) => g.y);
  assert.deepEqual(at, at.toSorted((a, b) => a - b));
  assert.deepEqual(await faults(r.svg), { n: 0, why: [] });
});

test("a chain with labels folds into rows, a chain with a loop does not", async () => {
  const chain = "stateDiagram-v2\n" + Array.from({ length: 8 }, (_, i) => `State${i} --> State${i + 1}: after step ${i}`).join("\n");
  const r = await draw(chain, "RIGHT", 900);
  assert.ok(r.w * 0.86 <= 900, `${r.w}`);
  assert.deepEqual(await faults(r.svg), { n: 0, why: [] });
  assert.deepEqual((await edges(r.svg)).length, 8);
  assert.ok((await draw(chain + "\nState8 --> State0: again", "RIGHT", 900)).w > 1000);
});

const LIST = ["parallel_patterns_reduction_and_scan", "shared_memory", "warp_level_primitives_and_groups"];
const rows = (svg) => inPage(svg, (root) => [...root.querySelectorAll("[data-n=a] tspan")].map((t) => ({ s: t.textContent, y: +t.getAttribute("y") })));

test("an authored line stays whole when the view still fits", async () => {
  const src = `flowchart TD\na["${LIST.join("<br/>")}"] --> b[Next]`, r = await draw(src);
  assert.deepEqual((await rows(r.svg)).map((t) => t.s), LIST);
  assert.ok(r.w * 0.93 <= 358, `${r.w}`);
});

test("a list with a wrapped line keeps its authored lines apart", async () => {
  const list = [...LIST, "one_very_long_module_name_that_cannot_stand_on_a_single_line_of_a_phone"];
  const r = await draw(`flowchart TD\na["${list.join("<br/>")}"] --> b[Next]`), t = await rows(r.svg);
  assert.ok(t.length > list.length);
  assert.ok(LIST.every((s) => t.some((x) => x.s === s)));
  const starts = list.map((s) => t.findIndex((x) => s.startsWith(x.s)));
  t.slice(1).forEach((x, i) => assert.equal(Math.round(x.y - t[i].y), starts.includes(i + 1) ? 25 : 20, x.s));
  assert.deepEqual(await faults(r.svg), { n: 0, why: [] });
});

test("a name without spaces stays whole when the view still fits", async () => {
  const name = "cross_vendor_gpu_concept_map", r = await draw(`flowchart TD\na[${name}] --> b[Next]`);
  assert.match(r.svg, new RegExp(`>${name}<`));
});

test("a chain of decisions is one straight column with its exits beside it", async () => {
  const steps = [0, 1, 2, 3, 4], src = "flowchart TD\n" + steps.map((i) => `Q${i}{Is it case ${i}?} -->|yes| R${i}[Answer for case ${i}]\nQ${i} -->|no| Q${i + 1}${i === 4 ? "[None of them]" : ""}`).join("\n");
  const { svg, w } = await draw(src, "DOWN", 588), at = await marks(svg);
  assert.ok(w <= 588);
  for (const i of steps) {
    assert.ok(Math.abs(at[`Q${i}`].x - at[`Q${i + 1}`].x) < 1, "one column");
    assert.ok(Math.abs(at[`Q${i}`].y - at[`R${i}`].y) < 1 && at[`R${i}`].x > at[`Q${i}`].x + 60, "beside");
  }
  assert.equal((await edges(svg)).length, 10);
  assert.deepEqual(await faults(svg), { n: 0, why: [] });
});

const chosen = 'flowchart LR\na[Redis<br/>sessions] -->|reads| b[Worker]\nb --> c[Worker two]\nc --> d[Plain step]';

test("three equal last answers stand in one list", async () => {
  const { svg } = await draw('flowchart TD\nQ{"Which one do you need most?"} -->|"first long reason"| A["Answer one"]\nQ -->|"second long reason"| B["Answer two"]\nQ -->|"third long reason"| C["Answer three"]');
  const [a, b, c] = await inPage(svg, (root) => ["A", "B", "C"].map((n) => { const r = root.querySelector(`[data-n="${n}"] [data-p]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2].map(Math.round); }));
  assert.ok(Math.abs(a[0] - b[0]) < 3 && Math.abs(b[0] - c[0]) < 3 || Math.abs(a[1] - b[1]) < 3 && Math.abs(b[1] - c[1]) < 3, JSON.stringify([a, b, c]));
});

test("a node shows its picture, and equal pictures share one symbol", async () => {
  const { svg } = await draw(chosen, "RIGHT", 588, { b: "scene:worker", c: "scene:worker", d: "gear" });
  const ids = [...svg.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, 2);
  for (const id of ids) assert.match(id, /^k9/);
  assert.deepEqual([...svg.matchAll(/data-n="([bcd])"><use data-p="" href="#([^"]+)"/g)].map((m) => [m[1], m[2]]), [["b", ids[0]], ["c", ids[0]], ["d", ids[1]]]);
  assert.deepEqual(await wrong(svg, chosen), []);
});

test("a product logo wins over a picture, but not over a name with =", async () => {
  const mark = async (name) => (await draw(chosen, "RIGHT", 588, { a: name })).svg.match(/data-n="a">(<g data-p=""><svg|<use|<rect)/)[1];
  assert.equal(await mark("scene:cache"), '<g data-p=""><svg');
  assert.equal(await mark("=scene:cache"), "<use");
  assert.equal(await mark("-"), '<g data-p=""><svg');
});

test("a node with - and a node without an entry are dots", async () => {
  const { svg } = await draw(chosen, "RIGHT", 588, { b: "-" });
  for (const id of ["b", "c"]) assert.match(svg, new RegExp(`data-n="${id}"><rect data-p="" `));
});

test("a short value stands inside its mark", async () => {
  const src = "flowchart TD\na((7)) --> b((3))\na --> c((9))", { svg } = await draw(src);
  const inside = await inPage(svg, (root) => [...root.querySelectorAll("[data-n]")].map((g) => { const [m, t] = [g.querySelector("[data-p]"), g.querySelector("text")].map((el) => el.getBBox()); return t.x > m.x && t.x + t.width < m.x + m.width && t.y > m.y - 2 && t.y + t.height < m.y + m.height + 2; }));
  assert.deepEqual(inside, [true, true, true]);
  assert.deepEqual(await wrong(svg, src), []);
});

test("the smaller value and the left answer stand at the left", async () => {
  const at = await marks((await draw("flowchart TD\na((5)) --> b((8))\na --> c((3))")).svg);
  assert.ok(at.c.x < at.b.x);
  const { x, l, r } = await marks((await draw("flowchart TD\nx{Compare} -->|go right| r[Upper half]\nx -->|go left| l[Lower half]")).svg);
  assert.ok(l.x < r.x && Math.abs(l.y - r.y) < 1 && x.y < l.y);
});

test("nodes with the same neighbours keep the source order, also in two rows", async () => {
  const names = ["next", "candidate", "ring", "invitation"], src = "flowchart TD\n" + names.map((n) => `s[bully<br/>low latency] -->|${n} instead of a broadcast| ${n}[the ${n} algorithm]\n${n} --> z[a quorum]`).join("\n");
  for (const [dir, width] of [["DOWN", 358], ["DOWN", 588], ["RIGHT", 900]]) assert.deepEqual(await wrong((await draw(src, dir, width)).svg, src), [], `${dir} ${width}`);
});

test("the text of a link stands on its own line, in a gap", async () => {
  const src = "flowchart TD\na[Read the row] -->|cache miss| b[Ask the store]", { svg } = await draw(src);
  const [, d] = svg.match(/<path data-e="0"[^>]* d="([^"]+)"/), [first, second] = d.split(/(?=M)/).map((p) => p.match(/-?[\d.]+/g).map(Number)), [t] = await boxes(svg, "text[data-e]");
  assert.ok(Math.abs(t.x + t.w / 2 - first[0]) < 1.5, "on the line");
  assert.ok(first.at(-1) < t.y + 4 && second[1] > t.y + t.h - 4, "in the gap");
  assert.deepEqual(await wrong(svg, src), []);
});

test("an arrow head is brighter than its line", async () => {
  const { svg } = await draw("flowchart LR\na --> b");
  assert.match(svg, /<marker[^>]*><path[^>]*fill="#aab7d0"/);
  assert.match(svg, /stroke="#66748f"/);
});

test("a dotted and a solid link to one node end in one point", async () => {
  const { svg } = await draw("flowchart TD\na[slow shard] -.-> c[observer]\nb[fast shard] --> c");
  const ends = await inPage(svg, (root) => [...root.querySelectorAll("path[data-e]")].map((p) => { const q = p.getPointAtLength(p.getTotalLength()); return [Math.round(q.x), Math.round(q.y)]; }));
  assert.deepEqual(ends[0], ends[1]);
});

test("a chain in rows keeps the reading order, and each link reaches its picture", async () => {
  const src = "flowchart LR\n" + Array.from({ length: 9 }, (_, i) => `n${i}[Stage number ${i}]`).join(" --> "), { svg } = await draw(src, "RIGHT", 588), at = await marks(svg);
  assert.ok(new Set(Object.values(at).map((p) => Math.round(p.y))).size > 1, "more than one row");
  assert.deepEqual(await wrong(svg, src), []);
});

test("a name breaks inside a call only when the call is wider than the drawing", async () => {
  const names = ["inventoryClient.validate(items)", "paymentClient.validate(method)", "addressClient.getDefault(userId)", "Mono&lt;CheckoutResult&gt;"], src = "flowchart TD\ns[zip]\n" + names.map((n, i) => `s --> n${i}["${n}"]`).join("\n");
  const lines = await inPage((await draw(src, "DOWN", 588)).svg, (root) => [...root.querySelectorAll("[data-n] tspan, [data-n] text:not(:has(tspan))")].map((t) => t.textContent));
  assert.deepEqual(lines.filter((l) => /[(<,]$/.test(l)), []);
});

// [what it proves, direction, width, nodes with a picture, source]
for (const [name, dir, width, pictured, src] of [
  ["a node stays below the title of its group", "RIGHT", 900, "a b c d g t x y z", "flowchart LR\nsubgraph R[\"Reconciliation (continuous)\"]\na[row-count diff]\nb[chunked checksum]\nc[sampled deep compare]\nd[shadow-read diff]\nend\na --> g{\"parity = 100%?\"}\nb --> g\nc --> g\nd --> g\ng -->|\"gate fail\"| t([\"Rollback<br/>armed, under 10 min\"])\nsubgraph B[\"Rollback\"]\nx[weight target to 0] --> y[source authoritative] --> z[\"reverse-CDC catches<br/>target deltas back\"]\nend\nt --> x"],
  ["children stay on one level when only one link has a text", "DOWN", 358, "cs a b c k", "flowchart TD\ncs[Config] -->|\"served via /app/profile\"| a[svc 1]\ncs --> b[svc 2]\ncs --> c[svc 3]\na --> k[Bus]\nb --> k\nc --> k"],
  ["two loops on one state are one line with two texts", "RIGHT", 900, "", "stateDiagram-v2\n[*] --> A\nA --> A: H takes 1 of 2 H permits\nA --> A: O takes the 1 O permit\nA --> B: third thread arrives\nB --> A: barrier resets"],
  ["an arrow reaches a flat logo", "DOWN", 588, "a c d", "flowchart TD\na[Source] --> b[\"hipcc<br/>compile\"]\nb --> c[AMD GPU]\nb --> d[NVIDIA GPU]"],
  ["a tall text beside a decision stays clear of its name", "DOWN", 358, "a b c d e f g", "flowchart TD\na{\"read-heavy with<br/>tolerable staleness?\"} -->|no| b[avoid caching]\na -->|yes| c{\"can writes tolerate<br/>eventual loss?\"}\nc -->|\"yes, write-heavy e.g. counters\"| d[write-behind]\nc -->|no| e{\"cache-miss read<br/>latency unacceptable?\"}\ne -->|\"yes, e.g. must be under 50ms\"| f[write-through]\ne -->|no| g[cache-aside]"],
  ["a link back into a group leaves at the other side", "DOWN", 588, "d w S W X q r c t", "flowchart LR\nd[decode] --> w[\"write record fields<br/>into slot i\"]\nsubgraph R[\"off-heap ring buffer\"]\nS[\"65,536 slots<br/>fixed record layout\"]\nW[\"writeSeq<br/>(padded, own cache line)\"]\nX[\"readSeq<br/>(padded, own cache line)\"]\nend\nw --> S\nw --> q[\"volatile store<br/>(release)\"]\nq --> W\nW --> r[\"consumer thread<br/>(acquire)\"]\nr --> c[\"read slot i fields<br/>happens-before guaranteed\"]\nc --> X\nc --> t([\"strategy / risk engine\"])"],
  ["the last text of a list is inside the drawing", "DOWN", 900, "q a b c d e f g h i", "flowchart TD\nq[HTTP Request] --> a[DelegatingFilterProxy]\na --> b[\"FilterChainProxy<br/>(selects matching chain by request matcher)\"]\nb --> c[SecurityContextHolderFilter]\nc -->|\"loads SecurityContext from session/token store\"| d[UsernamePasswordAuthenticationFilter]\nd -->|\"or BasicAuthFilter / OAuth2Filter / custom JWT filter\"| e[RememberMeAuthenticationFilter]\ne --> f[AnonymousAuthenticationFilter]\nf -->|\"sets AnonymousAuthenticationToken if still unauthenticated\"| g[ExceptionTranslationFilter]\ng -->|\"catches AccessDeniedException / AuthenticationException\"| h[AuthorizationFilter]\nh -->|\"calls AuthorizationManager.authorize(authentication, request)\"| i[DispatcherServlet]"],
  ["children keep their order when they are moved to the middle", "DOWN", 358, "i a l x y z r k m u s p", "flowchart LR\ni([iOS]) --> l{Load Balancer}\na([Android]) --> l\nl --> x(Chat Server 1)\nl --> y(Chat Server 2)\nl --> z(Chat Server N)\nx --> r[\"Redis<br/>presence + routing\"]\ny --> k[\"Kafka<br/>message queue\"]\nz --> m[\"Media Service<br/>S3 + CDN\"]\nx --> u[\"User / Group DB<br/>Cassandra\"]\nk --> s[\"Message Store<br/>Cassandra\"]\nk --> p[\"Push Notification<br/>Service\"]"],
  ["a link reaches a node inside a group of a list", "DOWN", 358, "R a b c d e f g h i", 'flowchart TD\nR{Problem?}\nsubgraph S["Control Flow"]\na{"Who handles<br/>this request?"} -->|"one of many handlers, unknown which"| b[Chain of Responsibility]\na -->|"execute, queue, or undo an action"| c[Command]\nend\nsubgraph T["State"]\nd{"Behavior tied to<br/>current state?"} -->|"changes at runtime via transitions"| e[State]\nd -->|"snapshot state and restore later"| f[Memento]\nend\nsubgraph U["Communication"]\ng{"How do objects<br/>interact?"} -->|"one broadcasts to many subscribers"| h[Observer]\ng -->|"many talk to many (N x M)"| i[Mediator]\nend\nR --> a\nR --> d\nR --> g'],
]) test(name, async () => {
  const { svg, w } = await draw(src, dir, width, Object.fromEntries(pictured.split(" ").map((id) => [id, "gear"])));
  assert.deepEqual(await wrong(svg, src), []);
  if (name.includes("list")) assert.ok(w <= Math.max(width / 0.86, 960), `${w} wide`);
});

test("a picture entry can say how many lines are the name", async () => {
  const src = 'flowchart TD\nA["Dimensionality<br/>reduction"] --> B["Partition layer<br/>single writer, seq N"]', sizes = (svg) => inPage(svg, (root) => [...root.querySelectorAll("[data-n]")].map((n) => new Set([...n.querySelectorAll("text")].map((t) => t.getAttribute("font-size"))).size));
  assert.deepEqual(await sizes((await draw(src, "DOWN", 358, { A: "graph|2", B: "stack|1" })).svg), [1, 2]);
});

test("a name set by hand does not change the other labels", async () => {
  const bold = async (pictures) => inPage((await draw('flowchart LR\nA["Not enough<br/>hand labels"] --> B["Weak rules<br/>of thumb"]\nA --> C["Transfer it<br/>and tune"]', "DOWN", 358, pictures)).svg, (root) => [...root.querySelectorAll('[data-n="A"] text, [data-n="A"] tspan')].filter((t) => !t.children.length).map((t) => getComputedStyle(t).fontWeight));
  assert.deepEqual(await bold({ B: "-|1", C: "-|1" }), await bold({}));
});

test("a line is green or red only when its words say success or failure", async () => {
  const hues = async (src) => inPage((await draw(`flowchart LR\nclassDef g fill:#98c379\nclassDef r fill:#e06c75\n${src}`)).svg, (root) => [...root.querySelectorAll("path[data-e]")].map((n) => n.hasAttribute("stroke")));
  assert.deepEqual(await hues("A{Static?} -->|yes| B[Use a grid]\nA -->|no| C[Default grid]\nclass B g\nclass C r"), [false, false]);
  assert.deepEqual(await hues("A{Check} -->|pass| B[Deploy]\nA -->|fail| C[Page a human]\nclass B g\nclass C r"), [true, true]);
});

test("a line that crosses a group title goes on below it", async () => {
  const src = 'flowchart TD\nR[Request] --> A\nR --> B\nR --> C\nsubgraph S["Feature Assembly, below 10 ms"]\nA["Historical Features"]\nB["Session Features"]\nC["Context Features"]\nend';
  const { svg } = await draw(src);
  assert.deepEqual(await faults(svg), { n: 0, why: [] });
  const left = await inPage(svg, (root) => { const t = root.querySelector("[data-g] > text").getBBox(); return [...root.querySelectorAll("path[data-e]")].map((p) => p.getAttribute("d").split("M").at(-1)).filter((d) => !d.includes("Q")).map((d) => { const y = d.split("L").map((q) => +q.split(" ")[1]); return y.at(-1) - y[0]; }); });
  assert.ok(left.every((l) => l > 8), JSON.stringify(left));
});

test("a loop starts and ends beside the picture of its state", async () => {
  const { svg } = await draw("stateDiagram-v2\n[*] --> Browsing\nBrowsing --> Browsing: sentinel visible, append page\nBrowsing --> Leaving: reader taps");
  const { b, p } = await inPage(svg, (root) => { const b = root.querySelector('[data-n="Browsing"] rect').getBBox(), p = root.querySelector('path[data-e="1"]'), n = p.getTotalLength(); return { b: { y0: b.y, y1: b.y + b.height }, p: [p.getPointAtLength(0).y, p.getPointAtLength(n).y] }; });
  assert.ok(p.every((y) => y > b.y0 && y < b.y1), JSON.stringify({ b, p }));
});

test("a line into a group passes beside its title", async () => {
  const { svg } = await draw("flowchart TD\nA(Client) --> B\nsubgraph G[Node 1 - replica 1]\nB(GPU 0) --> C(GPU 1)\nend", 358);
  const { t, x } = await inPage(svg, (root) => { const t = root.querySelector('[data-g="G"] text').getBBox(), p = root.querySelector('path[data-e="0"]'); return { t: { x0: t.x, x1: t.x + t.width }, x: p.getPointAtLength(p.getTotalLength()).x }; });
  assert.ok(x < t.x0 - 4 || x > t.x1 + 4, JSON.stringify({ t, x }));
});

test("every way to a failure is red when one is", async () => {
  const { edges } = await model('flowchart LR\n  classDef bad fill:#e06c75\n  a{"in stock?"} -->|"low stock"| b["OUT"]\n  a -->|"yes"| c{"charged?"}\n  c -->|"charge fails"| d["ERR"]\n  c -->|"yes"| e["done"]\n  class b,d bad');
  assert.deepEqual(edges.map((e) => e.hue || ""), ["red", "", "red", ""]);
});

test("the check allows a red yes only on the way to a failure", async () => {
  const src = 'flowchart LR\n  classDef bad fill:#e06c75\n  a{"overlap?"} -->|"yes"| b["OVERLAP"]\n  a -->|"no"| c{"right place?"}\n  c -->|"wrong place"| d["ERR"]\n  c -->|"yes"| e["insert"]\n  class b,d bad';
  const { svg } = await draw(src), stroke = (i) => svg.match(new RegExp(`<path data-e="${i}"[^>]*`))[0].match(/ stroke="([^"]+)"/)?.[1];
  assert.deepEqual(await wrong(svg, src), []);
  const line = svg.match(/<path data-e="3"[^>]*/)[0], red = line.replace(/ stroke="[^"]+"/, "").replace("<path", `<path stroke="${stroke(0)}"`);
  assert.match((await wrong(svg.replace(line, red), src)).join(), /edge 3: "yes" in the colour of the other answer/);
});

test("a one-way line does not end where a two-way line ends", async () => {
  const svg = await page.evaluate(async (src) => (await DIA_graph(src, { width: 900, dir: "LR" })).svg, "flowchart LR\n  a[App] --> e[Envoy]\n  b[Other Envoy] <-->|mTLS| e");
  const tips = [...svg.matchAll(/<path data-e="\d+"[^>]* d="([^"]+)"/g)].map((m) => m[1].match(/-?[\d.]+/g).slice(-2).join());
  assert.equal(new Set(tips).size, 2, tips.join(" | "));
});
