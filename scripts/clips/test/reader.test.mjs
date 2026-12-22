import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DIAGRAMS, appPage } from "../repo.mjs";
import { buildClip, clipPage } from "../../build_clips.mjs";

const FENCE = "```mermaid\nflowchart LR\n  a --> b\n```";
const PAGE = `# Page\n\n**Q: What copies?**\n\n<!-- clip one -->\n\nThe leader copies.\n\n<!-- clip two instead -->\n${FENCE}\n\nThe end.\n`;
const CLIP = `# Copy: who has it?\nstage 3 1.3 96\na server 1,0.9 "A"\nb server 3,0.9 "B"\n> A sends a copy.\nsend a b "copy"\n> B can answer.\npaint b green`;

let app, page, clip;
before(async () => {
  const build = await clipPage();
  ({ clip } = await buildClip(build.page, CLIP));
  await build.close();
  ({ page, ...app } = await appPage());   // without the player: the app must load it
});
after(() => app?.close());

// Opens a page of the reader with its files in memory. `packed` gives the clip file, or null when it is missing.
const open = (name, packed, width = 358) => page.setViewport({ width, height: 800 }).then(() => page.evaluate(async (name, text, packed, clip) => {
  const real = window.fetch, asked = window.asked = [], zip = (o) => new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream("gzip")));
  window.fetch = async (url, ...rest) => {
    asked.push(String(url));
    if (/\.md$/.test(url)) return new Response(text);
    if (/clips\/sizes/.test(url)) return new Response(JSON.stringify({ one: [clip.h, "h1"], two: [clip.h, "h2"] }));
    if (/\.clz/.test(url)) return packed ? zip(clip) : new Response("", { status: 404 });
    return real(url, ...rest);
  };
  await openReaderPath(`${name}/x/x.md`, "x");
  window.before = [...document.querySelectorAll("#readerMain .clip-stage")].map((e) => e.offsetHeight);
  await new Promise((ok) => setTimeout(ok, 700));
}, name, PAGE, packed, clip));

test("a page asks for a clip by its hash, plays it, and keeps its room", async () => {
  for (const width of [320, 358, 1280]) {
    await open(`s${width}`, true, width);
    const got = await page.evaluate(() => {
      const figs = [...document.querySelectorAll("#readerMain .clip")], main = document.querySelector("#readerMain"), body = document.querySelector("#readerBody");
      const smallest = Math.min(...[...figs[0].querySelectorAll("text")].map((t) => parseFloat(getComputedStyle(t).fontSize) * figs[0].querySelector("svg").getScreenCTM().a));
      return { asked: asked.filter((u) => u.includes(".clz")), before, after: figs.map((f) => f.children[0].offsetHeight), buttons: figs.map((f) => f.querySelectorAll("button").length), hidden: getComputedStyle(main.querySelector(".mermaid")).display, spill: body.scrollWidth - body.clientWidth, answer: main.querySelector(".md-a")?.textContent, smallest };
    });
    assert.deepEqual(got.asked, ["clips/one.clz?h1", "clips/two.clz?h2"]);
    assert.deepEqual(got.after, got.before);
    assert.deepEqual([got.buttons, got.hidden, got.spill, got.answer], [[3, 3], "none", 0, "The leader copies."]);
    assert.ok(got.smallest >= 11, `${got.smallest}px at ${width}px`);
  }
});

test("without its file a clip says so, and `instead` shows its diagram again", async () => {
  await open("missing", false);
  assert.deepEqual(await page.evaluate(() => [document.querySelector("#readerMain .mm-fail").textContent, document.querySelectorAll("#readerMain .clip").length, getComputedStyle(document.querySelector("#readerMain .mermaid, #readerMain pre")).display]), ["This clip did not load.", 0, "block"]);
});

test("find skips the caption of a clip", async () => {
  await open("find", true);
  assert.deepEqual(await page.evaluate(() => { readerFindRun("copy: who"); const none = _find.matches.length; readerFindRun("leader copies"); return [none, _find.matches.length]; }), [0, 1]);
});

test("the diagram build still draws the fence below `instead`", async () => {
  const { collect } = await import(pathToFileURL(join(DIAGRAMS, "../build_diagrams.mjs"))), dir = mkdtempSync(join(tmpdir(), "clip-")), file = join(dir, "x.md");
  writeFileSync(file, PAGE);
  try { assert.match(JSON.stringify(await collect([page], [file])), /a --> b/); } finally { rmSync(dir, { recursive: true }); }
});
