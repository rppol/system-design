import { test } from "node:test";
import assert from "node:assert/strict";
import { give, judge, take } from "../reviews.mjs";
import { reviewed } from "../../build_clips.mjs";

const CLIPS = [{ name: "kv", writer: "w1", source: "s1", picture: "p1" }, { name: "raft", writer: "w1", source: "s2", picture: "p2" }];
const right = (source, picture) => ({ source, picture, facts: { verdict: "right", by: "f1" }, view: { verdict: "right", by: "v1" } });
const GOOD = { kv: right("s1", "p1"), raft: right("s2", "p2") };
const change = (edit) => { const r = structuredClone(GOOD); edit(r); return r; };
const quiet = (t, work) => { t.mock.method(console, "log", () => {}); t.mock.method(console, "error", () => {}); return work(); };

test("two right reviews let a clip ship", (t) => {
  assert.deepEqual(judge(GOOD, CLIPS), { faults: [], again: [], facts: 2, view: 2 });
  assert.equal(quiet(t, () => reviewed(CLIPS, true, GOOD)), true);
});

const BROKEN = {
  "a clip without a record": [(r) => delete r.kv, "kv: no review"],
  "a clip that nobody viewed": [(r) => delete r.kv.view, "kv: no view"],
  "a clip without a fact check": [(r) => delete r.kv.facts, "kv: no fact check"],
  "a verdict that is not right": [(r) => { r.kv.view.verdict = "small fix"; }, 'kv: the view says "small fix"'],
  "a script that changed": [(r) => { r.kv.source = "s0"; }, "kv: the script changed after its review"],
  "a record without a clip": [(r) => { r.gone = right("s", "p"); }, "gone: a review of a clip that is gone"],
  "a writer who reviews": [(r) => { r.kv.facts.by = "w1"; }, /^kv: w1 cannot do the fact check/],
  "one reviewer for both": [(r) => { r.kv.facts.by = "v1"; }, /^kv: v1 cannot do/],
};
for (const [name, [edit, why]] of Object.entries(BROKEN)) test(`--strict refuses ${name}`, (t) => {
  const reviews = change(edit), said = judge(reviews, CLIPS).faults.map((f) => `${f.name}: ${f.why}`);
  assert.ok(said.some((s) => (why.test ? why.test(s) : s === why)), said.join("\n"));
  assert.equal(quiet(t, () => reviewed(CLIPS, true, reviews)), false);
  assert.equal(quiet(t, () => reviewed(CLIPS, false, reviews)), true);
});

test("a new picture from the same script is a report, not a fault", (t) => {
  const reviews = change((r) => { r.kv.picture = "p0"; });
  assert.deepEqual(judge(reviews, CLIPS), { faults: [], again: ["kv"], facts: 2, view: 2 });
  assert.equal(quiet(t, () => reviewed(CLIPS, true, reviews)), true);
  assert.equal(give(reviews, "view", CLIPS), "kv s1-p1");
});

test("a batch goes out and comes back", () => {
  const batch = give({}, "facts", CLIPS);
  assert.equal(batch, "kv s1\nraft s2");
  const facts = take({}, "facts", batch, "raft s2 wrong: the count is 5\nkv s1 right", "f1", CLIPS);
  assert.deepEqual(facts.raft, { source: "s2", facts: { verdict: "wrong", by: "f1", note: "the count is 5" } });
  assert.equal(give(facts, "facts", CLIPS), "raft s2");
  assert.equal(give({}, "facts", CLIPS, 1), "kv s1");
  const both = take(facts, "view", "kv s1-p1", "kv s1-p1 right", "v1", CLIPS);
  assert.deepEqual(both.kv, right("s1", "p1"));
});

test("a changed script loses its old reviews", () => {
  const now = [{ ...CLIPS[0], source: "s9" }];
  assert.deepEqual(take(GOOD, "facts", "kv s9", "kv s9 right", "f1", now).kv, { source: "s9", facts: { verdict: "right", by: "f1" } });
});

const BATCH = "kv s1\nraft s2", ALL = "kv s1 right\nraft s2 right";
const REFUSED = {
  "a clip without a verdict": [BATCH, "kv s1 right", "f1", /raft: no verdict/],
  "two verdicts for one clip": [BATCH, `${ALL}\nkv s1 wrong: x`, "f1", /kv: two verdicts/],
  "a clip of another batch": ["kv s1", ALL, "f1", /raft: not in the batch/],
  "a clip that changed after the batch": ["kv s0\nraft s2", "kv s0 right\nraft s2 right", "f1", /kv: the clip changed/],
  "a verdict of the writer": [BATCH, ALL, "w1", /kv: w1 wrote it/],
  "a result without a reviewer": [BATCH, ALL, undefined, /no reviewer/],
  "a line without a verdict": [BATCH, "kv s1\nraft s2 right", "f1", /not NAME STAMP VERDICT/],
  "an empty batch": ["", "", "f1", /the batch is empty/],
};
for (const [name, [batch, result, by, why]] of Object.entries(REFUSED)) test(`take refuses ${name}`, () => assert.throws(() => take({}, "facts", batch, result, by, CLIPS), why));

test("take refuses the reviewer who did the other review", () => {
  const facts = take({}, "facts", "kv s1", "kv s1 right", "f1", CLIPS);
  assert.throws(() => take(facts, "view", "kv s1-p1", "kv s1-p1 right", "f1", CLIPS), /f1 did the other review/);
});
