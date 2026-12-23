import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { buildClip, clipPage } from "../../build_clips.mjs";

let app;
before(async () => { app = await clipPage(); });
after(() => app?.close());
const faults = async (src) => (await buildClip(app.page, src)).faults.map((f) => `${f.line}: ${f.why}`).join("\n");

const GOOD = `# Cache: what is new?
stage 3 2 96
k cells 2,1 grey "_ _ _" side=46 "pairs"
a server 1,2 "A"
b server 3,2 green "B"
> The old pairs stay.
set k[0..1] "KV"
paint k[0..1] red
expect 2 k red "KV"
> One pair is new.
send a b "copy"
then set k[2] "KV"
paint k[2] gold
expect 1 k gold`;

test("a sound clip builds, and its smallest text is large enough for a small phone", async () => {
  const { clip, faults } = await buildClip(app.page, GOOD);
  assert.deepEqual(faults, []);
  assert.deepEqual([clip.w, clip.h, clip.steps.length], [360, 192, 2]);
  const { small } = await app.page.evaluate((clip) => CLIP_check(clip), clip);
  assert.ok(small * 320 / 360 >= 11, `${small}`);
});

test("every kind and every verb draws without a fault", async () => assert.equal(await faults(`# All: does it draw?
stage 3 6 92
a server 1,1 "A" "one"
b logos:redis 3,1 "B" hidden
c value 2,1 "x"
R ring 1.1,2.7 r=60 "0"
n server R:90 teal "N" h=26
d dot R:180 gold "7"
w arc R:180..260 gold hidden
P plot 2.75,2.7 w=130 h=90 x=0..4 y=0..4 tick=1 "time" "load"
l curve P "0,1 4,3" orange hidden
p dot P:0,1 orange ""
k cells 2,4 "1 2 3" side=30 below "cells"
m mark k[0] red "here"
h bar 1.5,5.2 w=120 1/4 "full" "1 of 4"
t text 2,5.8 "words"
> First.
show b from a
then link a b "link" plain
trace w
follow p l
move d R:260
expect 2 a+b
> Second.
unlink a b
then send a b "late" late
move m k[2]
move c 2,1.4 trail
count h 1..4 "# of 4"
fill h 4/4
fail n
> Third.
arrive a b
heal n teal
name a "AA"
dim t
hide c
then
send a b lost
> Fourth.
send b a "wait" wait`), ""));

const BROKEN = {
  "a count that differs from the picture": ["paint k[0..1] red", "paint k[0] red", /^9: 2 red "KV" expected at the end of the step, the picture has 1/m],
  "a verb that does not exist": ["then set", "then sett", /^12: no verb "sett"/m],
  "a word that means nothing": ['"copy"', '"copy" fast', /^11: "fast" means nothing here/m],
  "an object that does not exist": ["paint k[2] gold", "paint q gold", /^13: no object "q"/m],
  "a cell that does not exist": ["paint k[2] gold", "paint k[3] gold", /^13: no cell "k\[3\]"/m],
  "a colour that does not exist": ["k gold", "k[2] pink", /pink/m],
  "a picture that does not exist": ["a server", "a serverr", /^4: no picture "serverr"/m],
  "an object outside the stage": ["1,2", "4,2", /^4: a is outside the stage/m],
  "a text that is too wide": ['"A"', '"A name that is far too long for its place"', /^4: .* wide, its place has/m],
  "a line to a hidden part": ["b server 3,2 green", "b server 3,2 green hidden", /^11: one end of this line is hidden/m],
  "a link that outlives its part": ['send a b "copy"', "link a b\nhide b", /b is hidden, but its link is not/m],
  "a no in green": ['"copy"', '"no" green', /^11: "no" has the colour of its opposite/m],
  "a second answer to a message that is not late": ['send a b "copy"', "arrive a b", /^11: no late message/m],
  "a label that shows before the message lands": ['"copy"', '"copy"\nset b "has it"', /^12: "has it" shows before the message or the part that brings it lands/m],
  "a colour that shows before the message lands": ['"copy"', '"copy"\npaint b red', /^12: the colour red shows before/m],
  "a cell that has its value before a part lands on it": ["then set k[2]", "move a k[2]\nset k[2]", /^13: "KV" shows before/m],
  "a part that comes in with the result of a message": ['send a b "copy"', 'set b "has it"\nhide b\nthen show b\nthen send a b "copy"', /^13: "has it" shows before/m],
  "a caption that is too long": ["The old pairs stay.", "x".repeat(81), /^6: the caption has 81 characters, the limit is 80/m],
  "a clip without a title": ["# Cache: what is new?", "", /^1: a clip needs a title/m],
  "a clip of one step": ["> One pair is new.", "", /^1: a clip needs two steps/m],
  "a text over another part": ['b server 3,2 green "B"', 'b server 3,2 green "B"\nc text 1,2.15 "over the name"', /^7: step 1, 2: overlap/m],
  "a part that moves off the stage": ["paint k[2] gold", "paint k[2] gold\nmove a 0.6,0.4", /leaves the stage/m],
};
for (const [name, [from, to, why]] of Object.entries(BROKEN)) test(`refused: ${name}`, async () => {
  assert.ok(GOOD.includes(from));
  assert.match(await faults(GOOD.replace(from, to)), why);
});

test("a message without words runs along the link that is there, and the link stays", async () => {
  const { clip, faults } = await buildClip(app.page, GOOD.replace('send a b "copy"', "link a b\nthen send a b"));
  assert.deepEqual(faults, []);
  assert.equal(clip.svg.match(/marker-end/g).length, 1);
});

test("words above a sloping line stand clear of it, also in a taller font box", async () => {
  const { clip, faults } = await buildClip(app.page, `# Slope: does it touch?\nstage 3 5.8 56\na user 3.2,2.75 "A"\nb cells 2,1.5 grey "_" side=100 tall=36\n> A deletes the key.\nsend a b "delete"\n> It is gone.\npaint b green`);
  assert.deepEqual(faults, []);
  const [, x, y] = clip.svg.match(/<text[^>]* x="([\d.]+)" y="([\d.]+)"[^>]*>delete/).map(Number), [, a, b, c, d] = clip.svg.match(/<path data-e="" d="M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)"/).map(Number);
  const line = (at) => b + (d - b) * (at - a) / (c - a);
  assert.ok(Math.min(line(x - 18), line(x + 18)) - y > 3, "the line runs through the foot of the word");
});

test("a plot has a tick at 0 when it starts below 0", async () => {
  const { clip } = await buildClip(app.page, GOOD.replace('a server 1,2 "A"', 'a server 1,2 "A"\nP plot 2,1.8 w=90 h=40 x=-1.5..1.5 y=0..1 tick=1'));
  assert.equal(clip.svg.match(/v5/g).length, 3);
});

test("one line with a fault does not hide the next", async () => {
  assert.match(await faults(GOOD.replace("paint k[0..1] red", "paint q red").replace("paint k[2] gold", "paint k[9] gold")), /^8: [^]*^13: /m);
});

// The compiler has no smaller text and few clips have so many tracks, so the page is a stand-in here.
const drawn = (clip, seen) => { const answers = [{ clip }, seen]; return buildClip({ evaluate: async () => answers.shift() }, GOOD); };
test("refused: text under 11px on a small phone", async () => {
  assert.match((await drawn({ tracks: [] }, { faults: [], small: 12 })).faults[0].why, /the smallest text is 10\.7px on a small phone, the limit is 11px/);
});
test("refused: too many tracks", async () => {
  assert.match((await drawn({ tracks: Array(101) }, { faults: [], small: 13 })).faults[0].why, /101 tracks, the limit is 100/);
});
