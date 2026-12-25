import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { clipPage } from "../../build_clips.mjs";

const CLIP = `# Copy: who has it?
stage 3 1.3 96
a server 1,0.9 "A" "has it"
b server 3,0.9 "B" "empty"
> A sends a copy.
send a b "copy"
then set b "has it"
> B can answer now.
paint b green
> Both can answer.
paint a green`;

let app, page;
before(async () => {
  ({ page, ...app } = await clipPage());
  await page.evaluate(async (src) => { window.CLIP = (await CLIP_build(src)).clip; }, CLIP);
});
after(() => app?.close());
beforeEach(() => page.evaluate(() => {
  document.documentElement.dataset.input = "pointer";
  document.querySelector("#clips")?.remove();
  document.body.insertAdjacentHTML("beforeend", `<div id="clips" class="md-body" style="position:fixed;inset:0;z-index:9999;width:360px;padding:0;background:#000">${'<figure class="clip"><div class="clip-stage"></div><figcaption class="clip-say"></figcaption><div class="clip-bar"></div></figure>'.repeat(2)}</div>`);
  window.P = [...document.querySelectorAll("#clips .clip")].map((fig) => playClip(fig, CLIP));
  window.F = document.querySelector("#clips .clip");
  window.press = (name) => F.querySelector(`[data-do=${name}]`).click();
  window.running = () => document.getAnimations().filter((a) => F.contains(a.effect.target)).length;
}));

test("before the first play a clip shows its last frame and its title, and nothing runs", async () => {
  assert.deepEqual(await page.evaluate(() => [F.children[1].textContent, running(), P[0].playing(), F.querySelector("svg").getAttribute("aria-label")]), ["Copy: who has it?", 0, false, "Copy: who has it?"]);
});

test("the drawing without a script is the last frame of the tracks", async () => {
  const stage = await page.$("#clips .clip-stage"), still = await stage.screenshot({ encoding: "base64" });
  await page.evaluate(() => P[0].rest(CLIP.dur));
  assert.equal(await stage.screenshot({ encoding: "base64" }), still);
});

test("play runs from the start, and a pause keeps the frame as styles", async () => {
  await page.evaluate(() => press("play"));
  await page.waitForFunction(() => P[0].now() > 200);
  assert.equal(await page.evaluate(() => P[0].playing() && running() > 0 && F.children[1].textContent), "A sends a copy.");
  const before = await page.evaluate(() => { press("play"); return [P[0].playing(), running(), P[0].now()]; });
  assert.deepEqual(before.slice(0, 2), [false, 0]);
  assert.ok(before[2] > 200 && before[2] < 5000, `${before[2]}`);
});

test("Next finishes a paused step first, then plays the next one, and ends at the end", async () => {
  const at = () => page.evaluate(() => [P[0].playing(), Math.round(P[0].now()), F.children[1].textContent]);
  await page.evaluate(() => { P[0].rest(1000); press("next"); });
  assert.deepEqual((await at()).toSpliced(1, 1), [true, "A sends a copy."]);
  await page.evaluate(() => { P[0].rest(P[0].ends[0]); press("next"); });
  assert.deepEqual((await at()).toSpliced(1, 1), [true, "B can answer now."]);
  await page.evaluate(() => { P[0].rest(P[0].ends[1] + 60); press("next"); press("next"); });
  assert.deepEqual(await at(), [false, await page.evaluate(() => CLIP.dur), "Both can answer."]);
  await page.evaluate(() => press("prev"));
  assert.deepEqual(await at(), [false, await page.evaluate(() => P[0].ends[1]), "B can answer now."]);
});

test("a step ends with its lines on the stage", async () => {
  const seen = await page.evaluate(() => { P[0].rest(P[0].ends[0]); return Math.max(...[...F.querySelectorAll("[data-e]")].map((e) => +getComputedStyle(e.parentElement).opacity)); });
  assert.equal(seen, 1);
});

test("the keyboard shows the end of a step at once", async () => {
  await page.evaluate(() => F.querySelector("[data-do=next]").focus());
  await page.keyboard.press("Enter");
  assert.deepEqual(await page.evaluate(() => [P[0].playing(), P[0].now() === P[0].ends[0], running()]), [false, true, 0]);
  await page.keyboard.press("ArrowRight");
  assert.deepEqual(await page.evaluate(() => [P[0].playing(), P[0].now() === P[0].ends[1]]), [false, true]);
});

test("reduced motion has no Play, and Next shows the end of a step at once", async () => {
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  try {
    assert.deepEqual(await page.evaluate(() => { press("next"); return [getComputedStyle(F.querySelector("[data-do=play]")).display, P[0].playing(), P[0].now() === P[0].ends[0]]; }), ["none", false, true]);
  } finally { await page.emulateMediaFeatures([]); }
});

test("one clip plays at a time, and two clips share no id", async () => {
  const [first, second, ids] = await page.evaluate(() => {
    press("play");
    document.querySelectorAll("#clips [data-do=play]")[1].click();
    const ids = [...document.querySelectorAll("#clips [id]")].map((e) => e.id);
    return [P[0].playing(), P[1].playing(), ids.length - new Set(ids).size];
  });
  assert.deepEqual([first, second, ids], [false, true, 0]);
});

test("a clip off the screen pauses", async () => {
  await page.evaluate(() => { press("play"); document.querySelector("#clips").style.transform = "translateY(-3000px)"; });
  await page.waitForFunction(() => !P[0].playing(), { timeout: 10000 });
  assert.ok(await page.evaluate(() => P[0].now() < CLIP.dur));
});

test("the caption box and the buttons keep their size", async () => {
  const [heights, targets] = await page.evaluate(() => [
    [...new Set(P[0].ends.map((t) => { P[0].rest(t); return F.offsetHeight; }))].length,
    [...F.querySelectorAll("button, input")].filter((b) => b.offsetHeight < 44 || b.offsetWidth < 44).length,
  ]);
  assert.deepEqual([heights, targets], [1, 0]);
});
