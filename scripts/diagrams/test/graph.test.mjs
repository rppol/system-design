import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { appPage } from "./harness.mjs";

let page, close;
before(async () => {
  ({ page, close } = await appPage());
});
after(() => close?.());

const draw = (src, dir = "DOWN", width = 358) => page.evaluate((s, o) => DIA_draw(s, o), src, { dir, width, id: "k9" });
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
  assert.match(path(1), /stroke-width="2.6"/);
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

test("a line leaves a gap at the title of a group it enters", async () => {
  const { svg } = await draw('flowchart TB\nA --> B --> C\nsubgraph S["A title that is wider than its only box"]\nB\nend');
  assert.deepEqual(await faults(svg), { n: 0, why: [] });
  assert.match(svg, /data-e="0"[^>]* d="M[^"]*M/);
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
  assert.deepEqual(m.nodes.map((n) => [n.label, n.shape, n.group]).sort(), [["", "end", null], ["", "start", null], ["Closed", "round", null], ["Open", "round", null], ["requests fail fast", "note", null]]);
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
  assert.deepEqual((await model(src)).nodes.map((n) => n.shape).filter((s) => s !== "round").sort(), ["bar", "bar", "choice"]);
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
  const dim = async (label) => (await draw(`flowchart TD\na["${label}"]`)).svg.match(/<tspan[^>]*font-weight="400"/g)?.length || 0;
  assert.equal(await dim("Policy Check<br/>refunds over 500, legal threats"), 1);
  assert.equal(await dim("Phase 2<br/>Lifecycle and artifacts"), 1);
  for (const label of ["all four: eventual<br/>uniqueness only", "Upload Handler<br/>Format Validator<br/>PII Scanner", "Checkpoint<br/>to S3", "Did the call<br/>fail, or time out?"]) assert.equal(await dim(label), 0, label);
  assert.equal(await dim("Graph Construction: Neo4j<br/>Nodes and descriptions<br/>Edges with source refs"), 2);
  const beside = async (other) => /font-weight="400">compare only/.test((await draw(`flowchart TD\na["Shadow read<br/>compare only"]\nb["${other}"]\nc["${other}"]`)).svg);
  assert.equal(await beside("Policy Check<br/>refunds, legal threats"), true);
  assert.equal(await beside("all four: eventual<br/>uniqueness only"), false);
});

test("a coloured box is a dark tint with light text that is easy to read", async () => {
  const light = (hex) => { const [r, g, b] = hex.match(/\w\w/g).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (const c of ["#61afef", "#98c379", "#d19a66", "#e5c07b", "#c678dd", "#e06c75", "#56b6c2"]) {
    const [fill, title, detail] = [...(await draw(`flowchart LR\na["Box<br/>one, two"]\nstyle a fill:${c}`)).svg.matchAll(/fill="(#\w{6})"/g)].map((m) => light(m[1]));
    assert.ok((title + 0.05) / (fill + 0.05) >= 7 && (detail + 0.05) / (fill + 0.05) >= 4.5, c);
  }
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

test("a logo stands on its coloured box without a white tile", async () => {
  const { svg } = await draw('flowchart LR\nk@{ icon: "logos:redis", form: "square", label: "Store", pos: "b" }\nstyle k fill:#61afef');
  assert.match(svg, /<svg[^>]*viewBox/);
  assert.equal((svg.match(/<rect/g) || []).length, 1);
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
  assert.ok(r.w * 0.93 <= 900, `${r.w}`);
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
  t.slice(1).forEach((x, i) => assert.equal(Math.round(x.y - t[i].y), starts.includes(i + 1) ? 26 : 21, x.s));
  assert.deepEqual(await faults(r.svg), { n: 0, why: [] });
});

test("a name without spaces stays whole when the view still fits", async () => {
  const name = "cross_vendor_gpu_concept_map", r = await draw(`flowchart TD\na[${name}] --> b[Next]`);
  assert.match(r.svg, new RegExp(`>${name}<`));
});

test("a chain of decisions is one straight column with its exits beside it", async () => {
  const steps = [0, 1, 2, 3, 4], src = "flowchart TD\n" + steps.map((i) => `Q${i}{Is it case ${i}?} -->|yes| R${i}[Answer for case ${i}]\nQ${i} -->|no| Q${i + 1}${i === 4 ? "[None of them]" : ""}`).join("\n");
  const { svg, w } = await draw(src, "DOWN", 588), at = Object.fromEntries((await boxes(svg, "[data-n]")).map((b) => [b.n, { x: b.x + b.w / 2, y: b.y + b.h / 2, left: b.x, right: b.x + b.w }]));
  assert.ok(w <= 588);
  for (const i of steps) {
    assert.ok(Math.abs(at[`Q${i}`].x - at[`Q${i + 1}`].x) < 1, "one column");
    assert.ok(Math.abs(at[`Q${i}`].y - at[`R${i}`].y) < 1 && at[`R${i}`].left > at[`Q${i}`].right, "beside");
  }
  assert.equal((await edges(svg)).length, 10);
  assert.deepEqual(await faults(svg), { n: 0, why: [] });
});
