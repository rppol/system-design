import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { appPage } from "./harness.mjs";

let page, close;
before(async () => { ({ page, close } = await appPage()); });
after(() => close?.());

const WIDTHS = [358, 588, 900];

// The drawing of a block: its faults, the texts and marks that are missing, and the box of each mark.
const draw = (src, width) => page.evaluate(async (src, width) => {
  const { svg, w, h } = await DIA_chart(src, { width, id: "t" }), model = await DIA_chartModel(src), box = document.createElement("div");
  box.innerHTML = svg;
  document.body.append(box);
  const el = box.firstChild, { cut, overlap, through, fo, t, why } = DIA_check(el);
  const lost = model.texts.filter((s, i) => el.querySelector(`[data-x="${i}"]`)?.textContent.replace(/\s/g, "") !== s.replace(/\s/g, ""));
  const marks = model.values.map((v, i) => {
    const found = el.querySelectorAll(`[data-v="${i}"]`);
    if (found.length !== 1 || found[0].dataset.value !== v.value) return { lost: true };
    const b = found[0].getBBox();
    return { ...v, x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2, d: found[0].getAttribute("d") };
  });
  const printed = [...el.querySelectorAll("text")].map((e) => e.textContent);
  box.remove();
  return { w, h, t, faults: cut + overlap + through + fo, why, lost, marks, printed, model };
}, src, width);

async function sound(src) {
  const out = [];
  for (const width of WIDTHS) {
    const d = await draw(src, width);
    assert.deepEqual([d.faults, d.why, d.lost, d.marks.filter((m) => m.lost)], [0, [], [], []], `at ${width}`);
    assert.ok(d.w <= width && d.t >= 11, `${d.w} wide, text ${d.t} at ${width}`);
    out.push(d);
  }
  return out;
}
const near = (a, b, slack = 0.6) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);
// Every size or place must fit one straight scale through the first and the last value.
function linear(marks, of) {
  const at = marks.map((m) => [+m.value, of(m)]).sort((a, b) => a[0] - b[0]), [v0, p0] = at[0], [v1, p1] = at.at(-1);
  for (const [v, p] of at) near(p, p0 + ((v - v0) / (v1 - v0)) * (p1 - p0));
}

test("bars have lengths in proportion to their values", async () => {
  for (const cats of ['["a", "b", "c", "d"]', '["a rather long category name", "another long category name", "a third", "one more long category name"]']) {
    for (const d of await sound(`xychart-beta\n title "Cost"\n x-axis ${cats}\n y-axis "USD" 0 --> 100\n bar [40, 10, 80.50, 0]`)) {
      const down = d.marks[0].h === d.marks[1].h, [a, b, c, zero] = d.marks.map((m) => (down ? m.w : m.h));
      near(a / b, 4, 0.1); near(c / b, 8.05, 0.1); assert.equal(zero, 0);
      assert.ok(d.printed.includes("80.50"));
    }
  }
});

test("two bar series stand side by side and keep their names", async () => {
  for (const d of await sound('xychart-beta\n x-axis [x, y, z, w]\n y-axis "ms" 0 --> 90\n bar "old" [80, 60, 40, 20]\n bar "new" [40, 30, 20, 10]')) {
    assert.deepEqual(d.model.values[4], { series: "new", label: "x", value: "40" });
    for (let i = 0; i < 4; i++) {
      const [a, b] = [d.marks[i], d.marks[i + 4]];
      assert.ok(a.x + a.w <= b.x || a.y + a.h <= b.y, "the bars touch");
    }
  }
});

test("a negative bar starts at zero", async () => {
  const [, d] = await sound('xychart-beta\n x-axis [a, b, c, d]\n y-axis "log" -2 --> 4\n bar [-1, 2, 4, 1]');
  near(d.marks[0].y, d.marks[1].y + d.marks[1].h);
  near(d.marks[2].h / d.marks[0].h, 4, 0.1);
});

test("a bar axis that does not start at zero says so", async () => {
  for (const d of await sound('xychart-beta\n x-axis [a, b, c, d]\n y-axis "%" 80 --> 100\n bar [90, 95, 85, 100]')) assert.ok(d.printed.includes("Axis starts at 80"));
});

test("line points sit on one scale, on a list and on a number axis", async () => {
  for (const x of ["[a, b, c, d, e]", '"load" 0 --> 1']) {
    for (const d of await sound(`xychart-beta\n x-axis ${x}\n y-axis "ms" 20 --> 100\n line [30, 90.0, 45, 60, 100]\n line [25, 35, 95, 40, 20]`)) {
      linear(d.marks, (m) => m.cy);
      near(d.marks[1].cx - d.marks[0].cx, d.marks[4].cx - d.marks[3].cx);
      assert.equal(d.model.values[1].value, "90.0");
    }
  }
});

test("a value outside the axis widens the axis", async () => {
  const [, d] = await sound('xychart-beta\n x-axis [a, b, c]\n y-axis "%" 40 --> 90\n line [35, 60, 98]');
  linear(d.marks, (m) => m.cy);
});

test("quadrant points stay at their coordinates and labels stay clear", async () => {
  const src = 'quadrantChart\n title Fit\n x-axis Low --> High\n y-axis Slow --> Fast\n quadrant-1 Keep\n quadrant-2 Watch\n quadrant-3 Drop\n quadrant-4 Fix\n "First long point name": [0.2, 0.9]\n Second: [0.22, 0.88]\n "Third: with colon": [0.24, 0.86]\n D: [0.5, 0.5]\n E: [0.98, 0.02]';
  for (const d of await sound(src)) {
    const at = (k) => d.marks.map((m) => ({ value: m.value.split(",")[k], cx: m.cx, cy: m.cy }));
    linear(at(0), (m) => m.cx);
    linear(at(1), (m) => m.cy);
    assert.ok(d.marks[0].cy < d.marks[4].cy);
  }
});

test("ring slices turn by their share", async () => {
  for (const d of await sound('pie showData title Mix\n "A" : 62.5\n "B" : 25\n "C" : 12.5')) {
    const angle = (x, y) => (Math.atan2(x - R, R - y) + 2 * Math.PI) % (2 * Math.PI), R = Math.max(...d.marks.map((m) => m.x + m.w)) / 2;
    const top = d.marks[0].y;
    for (const m of d.marks) {
      const [, x0, y0, x1, y1] = /^M([\d.]+) ([\d.]+)A[\d.]+ [\d.]+ 0 [01] 1 ([\d.]+) ([\d.]+)/.exec(m.d).map(Number);
      const turn = (angle(x1, y1 - top) - angle(x0, y0 - top) + 2 * Math.PI) % (2 * Math.PI);
      near(turn / (2 * Math.PI), m.value / 100, 0.01);
    }
  }
});

test("a pie with a thin slice becomes bars, largest first", async () => {
  for (const d of await sound('pie title Cost\n "Small" : 2\n "Big" : 300\n "Mid" : 100')) {
    near(d.marks[1].w / d.marks[2].w, 3, 0.05);
    assert.ok(d.marks[1].y < d.marks[2].y && d.marks[2].y < d.marks[0].y);
  }
});

test("a timeline keeps every step, event and section in order", async () => {
  const [d] = await sound("timeline\n title Life\n section Start\n T1 : one : two\n T2 : three\n section End\n T3 : a null value");
  assert.deepEqual(d.model.texts, ["Life", "Start", "T1", "one", "two", "T2", "three", "End", "T3", "a null value"]);
  assert.deepEqual(d.printed, d.model.texts);
});

test("sankey flows are as thick or as long as their values", async () => {
  const [phone, wide] = await sound("sankey-beta\nIn,Kept,75\nIn,Lost,25\nKept,Used,60\nKept,Idle,15");
  linear(phone.marks, (m) => m.w);
  const thick = wide.marks.map((m) => +/v([\d.]+)C/.exec(m.d)[1]);
  near(thick[0] / thick[1], 3, 0.05);
  near(thick[2] / thick[3], 4, 0.05);
});

test("gantt bars start and end on the scale of the dates", async () => {
  for (const d of await sound("gantt\n title Plan\n dateFormat YYYY-MM-DD\n section A\n One :a1, 2026-01-05, 2w\n Two :a2, 2026-02-02, 4w\n section B\n Ship :milestone, 2026-03-02, 0d")) {
    assert.equal(d.model.values[0].value, "2026-01-05/2026-01-19");
    near(d.marks[1].w / d.marks[0].w, 2, 0.05);
    near(d.marks[2].cx, d.marks[1].x + d.marks[1].w, 1);
  }
});

test("large values print with thousands separators in bars, pies and sankeys", async () => {
  for (const src of ['xychart-beta\n x-axis [a, b]\n bar [1234567.5, 900000]', 'pie\n "a" : 1234567.5\n "b" : 900000', "sankey-beta\nIn,a,1234567.5\nIn,b,900000"]) {
    for (const d of await sound(src)) assert.match(d.printed.join("\n"), /^1,234,567\.5/m);
  }
});
