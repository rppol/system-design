import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { appPage } from "./harness.mjs";

let app;
before(async () => { app = await appPage(); });
after(() => app?.close());

const SRC = (body) => `sequenceDiagram\n${body}`;
const model = (body) => app.page.evaluate((s) => DIA_sequenceModel(s), SRC(body));
// Draws a block and returns its size, its faults, and the box of each mark.
const draw = (body, width = 588) => app.page.evaluate(async (src, width) => {
  const r = await DIA_sequence(src, { width, id: "k1" });
  if (!r) return null;
  const box = document.createElement("div");
  box.innerHTML = r.svg;
  document.body.prepend(box);
  const svg = box.firstChild;
  svg.setAttribute("width", r.w);
  const o = svg.getBoundingClientRect();
  const of = (q) => [...svg.querySelectorAll(q)].map((el) => {
    const b = el.getBoundingClientRect();
    return { ...el.dataset, x: b.x - o.x, y: b.y - o.y, x1: b.right - o.x, y1: b.bottom - o.y, mid: (b.x + b.right) / 2 - o.x, text: el.textContent };
  });
  const { cut, overlap, through, fo, why } = DIA_check(svg);
  try {
    return { ...r, faults: cut + overlap + through + fo, why, actors: of("[data-a]"), lines: of("path[data-m]").sort((a, b) => a.m - b.m), texts: of("text[data-m]"), numbers: of("[data-k]"), notes: of("[data-note]"), noteTexts: of("[data-note] text"), frames: of("[data-f]"), titles: of("[data-l]"), repeats: of("use").length };
  } finally { box.remove(); }
}, SRC(body), width);

test("the model comes from the parser, in source order", async () => {
  const m = await model(`participant A as One<br/>two
autonumber 5 2
A->>B: hi
B--xA: lost
Note over A,B: seen
alt hit
A--)B: go
else miss
B<<->>B: both
end`);
  assert.deepEqual(m, {
    actors: [{ id: "A", label: "One\ntwo", person: false }, { id: "B", label: "B", person: false }],
    messages: [
      { from: "A", to: "B", label: "hi", line: "solid", start: "none", end: "arrow", number: "5" },
      { from: "B", to: "A", label: "lost", line: "dotted", start: "none", end: "cross", number: "7" },
      { from: "A", to: "B", label: "go", line: "dotted", start: "none", end: "open", number: "9" },
      { from: "B", to: "B", label: "both", line: "solid", start: "arrow", end: "arrow", number: "11" },
    ],
    notes: [{ label: "seen", place: "over", actors: ["A", "B"] }],
    frames: [{ kind: "alt", labels: ["hit", "miss"], first: 2, last: 3 }],
  });
});

test("a construct that is not drawn gives null", async () => {
  assert.equal(await draw("box Team\nparticipant A\nend\nA->>B: x"), null);
  assert.equal(await draw("A->>B: x\ncreate participant C\nB->>C: y"), null);
});

test("messages run between the columns of their actors, downward", async () => {
  const d = await draw("A->>B: one\nB-->>A: two\nA->>C: three");
  const [a, b, c] = d.actors.map((x) => x.mid);
  const ends = [[a, b], [a, b], [a, c]];
  d.lines.forEach((l, i) => {
    assert.ok(Math.abs(l.x - ends[i][0]) < 16 && Math.abs(l.x1 - ends[i][1]) < 16, `line ${i}`);
    assert.ok(!i || l.y > d.lines[i - 1].y1);
  });
  assert.deepEqual(d.lines.map((l) => [l.s, l.t]), Array(3).fill(["none", "arrow"]));
  assert.equal(d.faults, 0, d.why.join());
});

test("a label over a column in between has no line through it", async () => {
  const d = await draw("participant A\nparticipant B\nparticipant C\nA->>C: a label that lies on the middle column\nactivate B\nA->>C: another label on the middle column\nB->>C: x\ndeactivate B");
  assert.equal(d.faults, 0, d.why.join());
});

test("a self message keeps its label before the next column", async () => {
  const d = await draw("A->>A: validate the signature and the expiry\nA->>B: x", 358);
  assert.ok(d.texts[0].x1 < d.actors[1].mid - 4);
  assert.equal(d.faults, 0, d.why.join());
});

test("step numbers follow the source", async () => {
  const d = await draw("autonumber 9 5\nA->>B: x\nB->>B: y\nB-->>A: z");
  assert.deepEqual(d.numbers.map((n) => [n.k, n.text]), [["0", "9"], ["1", "14"], ["2", "19"]]);
  assert.equal(d.faults, 0, d.why.join());
});

test("a frame holds its own messages and no other, also when nested", async () => {
  const d = await draw("A->>B: before\nloop every shard of the table, until the cursor is empty\nA->>B: in\nopt cold\nB->>C: deep\nend\nend\nA->>B: after", 358);
  const [f, g] = d.frames, holds = (f) => d.lines.map((l) => l.y > f.y && l.y1 < f.y1 && l.x > f.x && l.x1 < f.x1);
  assert.deepEqual(holds(f), [false, true, true, false]);
  assert.deepEqual(holds(g), [false, false, true, false]);
  assert.deepEqual(d.titles.map((t) => t.l), ["0", "0"]);
  assert.equal(d.faults, 0, d.why.join());
});

test("notes stay on their side of the column", async () => {
  const d = await draw("A->>B: x\nNote right of A: right side\nNote left of B: left side\nNote over A,B: both of them");
  const [a, b] = d.actors.map((x) => x.mid), [r, l, o] = d.notes;
  assert.ok(r.x > a && l.x1 < b && o.x < a && o.x1 > b);
});

test("an arrow meets the edge of an activation bar", async () => {
  const d = await draw("A->>B: go\nactivate B\nB->>A: done\ndeactivate B\nA->>B: go");
  assert.ok(d.lines[2].x1 - d.lines[0].x1 > 3);
});

test("the columns use the width when the labels need it", async () => {
  const body = "A->>B: a label with quite a lot of words in it\nB->>C: and here is one more long label to place\nC->>D: and a third label that is long too";
  const [narrow, mid, wide] = [await draw(body, 358), await draw(body, 588), await draw(body, 900)];
  assert.ok(narrow.w <= 358 && mid.w > 500 && mid.w <= 588 && wide.w > 700 && wide.w <= 900, [narrow.w, mid.w, wide.w].join());
  assert.ok(narrow.h > mid.h && mid.h > wide.h);
  assert.ok((await draw("A->>B: ping", 900)).w < 360);
});

test("many participants make the drawing wider and never shrink the text", async () => {
  const d = await draw(Array.from({ length: 9 }, (_, i) => `Service${i}->>Service${i + 1}: call`).join("\n"), 358);
  assert.ok(d.w > 700);
  assert.equal(d.t, 13);
});

test("in a drawing that scrolls, the text of a long line or note starts at its left end", async () => {
  const wide = Array.from({ length: 7 }, (_, i) => `Service${i}->>Service${i + 1}: call`).join("\n");
  const d = await draw(`${wide}\nService7-->>Service0: done\nNote over Service0,Service7: seen`, 358);
  const last = d.lines.at(-1), label = d.texts.find((t) => t.m === last.m);
  assert.ok(label.x - last.x < 20, `${label.x} ${last.x}`);
  assert.ok(d.noteTexts[0].x - d.notes[0].x < 20, `${d.noteTexts[0].x}`);
});

test("a tall drawing repeats the names at the bottom", async () => {
  const many = (n) => Array(n).fill("A->>B: step").join("\n");
  assert.equal((await draw(many(5))).repeats, 0);
  assert.equal((await draw(many(25))).repeats, 1);
});

test("a name stays whole on a phone when small text makes room for it", async () => {
  const r = await draw("participant T as 50 threads\nparticipant H as HikariCP Pool\nparticipant D as Database\nT->>H: borrow()\nH-->>D: execute query\nH--xT: ConnectionTimeoutException after 5000ms", 358);
  assert.match(r.texts.find((t) => t.m === "2").text, /ConnectionTimeoutException/);
  assert.ok(r.w <= 358 * 13 / 11, String(r.w));
});

test("a number stays with the name in a header", async () => {
  const { svg } = await draw("participant C as Coordinator\nparticipant A as Participant 1<br/>(Paxos group)\nparticipant B as Participant 2<br/>(Paxos group)\nC->>A: Prepare\nC->>B: Prepare", 358);
  assert.match(svg, />Participant 1</);
});

test("the numbers of a message and of a self-message below it stand apart", async () => {
  const { numbers, faults, why } = await draw("autonumber\nA->>B: filter\nA->>A: open\nB->>A: done\nA->>A: close", 900);
  numbers.sort((a, b) => a.y - b.y).slice(1).forEach((n, i) => assert.ok(n.y - numbers[i].y >= 20, `${n.text}: ${n.y - numbers[i].y}`));
  assert.equal(faults, 0, String(why));
});
