#!/usr/bin/env node
// Builds each SECTION/clips/NAME.clip into game/clips/NAME.clz, and lists name -> [height, hash] for each section that shows it.
// Use: build_clips.mjs [--sheets DIR] [--jobs N] [--strict] [--report] [FILE.clip ...]. With files it checks only those and publishes nothing.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { availableParallelism } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { checkFacts, numbers } from "./clips/facts.mjs";
import { clipFiles, readMarkers, short, studyPages } from "./clips/pages.mjs";
import { CLIPS, DIAGRAMS, GAME, ROOT, SECTIONS, appPage } from "./clips/repo.mjs";
import { judge, readReviews } from "./clips/reviews.mjs";

const OUT = join(ROOT, GAME, "clips");
const PHONE = 320 / 360, READABLE = 11;   // the text column of a small phone against the stage, and the smallest text in px
const MOST_TRACKS = 100;
const IN_PAGE = [...["lines", "stage", "kinds", "verbs", "compile", "frames"].map((f) => join(CLIPS, `${f}.js`)), join(ROOT, GAME, "clip.js")];

const hash = (...parts) => { const h = createHash("sha256"); parts.forEach((p) => h.update(p)); return h.digest("hex").slice(0, 12); };

async function main() {
  const args = process.argv.slice(2), given = args.filter((a) => a.endsWith(".clip")).map((f) => resolve(f));
  const sheets = args.includes("--sheets") && args[args.indexOf("--sheets") + 1];
  const most = args.includes("--jobs") ? +args[args.indexOf("--jobs") + 1] : Math.min(4, availableParallelism());
  const clips = readClips(given.length ? given : clipFiles()), faults = clips.flatMap((c) => c.facts.faults.map((f) => ({ file: short(c.file), ...f })));
  const markers = given.length ? null : readMarkers(studyPages(), clips.map((c) => c.name));
  if (markers) faults.push(...markers.faults);

  const todo = clips.filter((c) => given.length || sheets || c.asset?.key !== c.key), begin = Date.now();
  await buildAll(todo, Math.min(most, Math.ceil(todo.length / 4)), { faults, sheets });
  if (!given.length) publish(clips, markers.uses);

  faults.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  for (const f of faults) console.error(`[clips] FAULT ${f.file}:${f.line}: ${f.why}`);
  const built = todo.filter((c) => c.asset).length;
  console.log(`[clips] ${clips.length} clips: ${built} built in ${((Date.now() - begin) / 1000).toFixed(1)} s, ${clips.length - todo.length} cached, ${faults.length} faults`);
  if (given.length || args.includes("--report")) clips.filter((c) => c.asset).forEach((c) => console.log(describe(c)));
  const passed = given.length || reviewed(clips, args.includes("--strict"));
  if (faults.length || !passed) process.exitCode = 1;
}

function readClips(files) {
  const page = (path) => (path.endsWith(".md") && existsSync(join(SECTIONS, path)) ? readFileSync(join(SECTIONS, path), "utf8") : null);
  const tools = toolsHash();
  return files.map((file) => {
    const src = readFileSync(file, "utf8"), name = basename(file, ".clip"), out = join(OUT, `${name}.clz`);
    const facts = checkFacts(src, page), asset = existsSync(out) ? JSON.parse(gunzipSync(readFileSync(out))) : null;
    return { name, file, src, facts, writer: facts.writer, source: hash(src), key: hash(src, tools), asset, picture: pictureOf(asset) };
  });
}

// For reviews.mjs. A clip that is not built from its present script has no picture.
export const listClips = () => readClips(clipFiles()).map(({ name, writer, source, key, asset, picture }) => ({ name, writer, source, picture: asset?.key === key ? picture : "" }));

const pictureOf = (asset) => { if (!asset) return ""; const { key, ...clip } = asset; return hash(JSON.stringify(clip)); };

function toolsHash() {
  const fonts = join(ROOT, GAME, "assets/fonts"), kit = ["kit", "scenes", "logos", "check"].map((f) => join(DIAGRAMS, `${f}.js`));
  return hash(...[...IN_PAGE, fileURLToPath(import.meta.url), ...kit, join(ROOT, "package-lock.json"), ...readdirSync(fonts).sort().map((f) => join(fonts, f))].map((f) => readFileSync(f)));
}

export async function clipPage() {
  const app = await appPage();
  for (const path of IN_PAGE) await app.page.addScriptTag({ path });
  return app;
}

async function buildAll(clips, jobs, { faults, sheets }) {
  let next = 0;
  await Promise.all(Array.from({ length: jobs }, async () => {
    const { page, close } = await clipPage();
    try { while (next < clips.length) {
      const c = clips[next++], built = await buildClip(page, c.src);
      faults.push(...built.faults.map((f) => ({ file: short(c.file), ...f })));
      c.asset = built.clip && { key: c.key, ...built.clip };
      c.picture = pictureOf(c.asset);
      c.sound = !built.faults.length && !c.facts.faults.length;
      if (sheets && built.clip) await drawSheet(page, built.clip, join(sheets, `${c.name}.png`));
    } } finally { await close(); }
  }));
}

// Compiles one script and checks its picture. Returns { clip?, faults: [{ line, why }] }.
export async function buildClip(page, src) {
  const { clip, faults } = await page.evaluate((src) => CLIP_build(src), src);
  if (!clip) return { faults };
  const seen = await page.evaluate((clip) => CLIP_check(clip), clip), lines = [], fault = (line, why) => lines.push({ line, why });
  const captions = CLIP_lines(src).filter((l) => l.verb === ">").map((l) => l.n);
  for (const why of new Set(seen.faults.map((f) => f.why))) {
    const at = seen.faults.filter((f) => f.why === why).map((f) => f.step);
    fault(captions[at[0]], `step ${at.map((i) => i + 1).join(", ")}: ${why}`);
  }
  if (seen.small * PHONE < READABLE) fault(1, `the smallest text is ${(seen.small * PHONE).toFixed(1)}px on a small phone, the limit is ${READABLE}px`);
  if (clip.tracks.length > MOST_TRACKS) fault(1, `${clip.tracks.length} tracks, the limit is ${MOST_TRACKS}. Show less, or make two clips`);
  return { clip, faults: lines };
}

export async function drawSheet(page, clip, file) {
  mkdirSync(join(file, ".."), { recursive: true });
  const columns = 4;
  await page.setViewport({ width: columns * 374 + 6, height: 600, deviceScaleFactor: 1 });
  await page.evaluate((clip, columns) => CLIP_sheet(clip, columns), clip, columns);
  await (await page.$("body > .md-body:last-child")).screenshot({ path: file });
  await page.evaluate(() => CLIP_done());
}

function publish(clips, uses) {
  mkdirSync(OUT, { recursive: true });
  const live = clips.filter((c) => c.asset && c.sound !== false), names = new Set(live.map((c) => `${c.name}.clz`)), sizes = {};
  for (const c of live.filter((c) => c.sound)) writeFileSync(join(OUT, `${c.name}.clz`), gzipSync(JSON.stringify(c.asset), { level: 9 }));
  readdirSync(OUT).filter((f) => f.endsWith(".clz") && !names.has(f)).forEach((f) => rmSync(join(OUT, f)));
  for (const c of live) for (const section of uses.get(c.name) || []) (sizes[section] ??= {})[c.name] = [c.asset.h, c.picture];
  rmSync(join(OUT, "sizes"), { recursive: true, force: true });
  mkdirSync(join(OUT, "sizes"));
  for (const [section, list] of Object.entries(sizes)) writeFileSync(join(OUT, "sizes", `${section}.json`), JSON.stringify(list));
}

// Prints the totals and says if the clips may ship.
export function reviewed(clips, strict, reviews = readReviews()) {
  const { faults, again, facts, view } = judge(reviews, clips);
  console.log(`[clips] reviews: ${clips.length} clips, ${facts} fact-checked, ${view} viewed`);
  if (again.length) console.log(`[clips] ${again.length} clips look different from the ones that were viewed. View them again: ${again.join(", ")}`);
  if (strict) faults.forEach((f) => console.error(`[clips] REVIEW ${f.name}: ${f.why}`));
  return !strict || !faults.length;
}

const STILL = new Set(["paint", "dim", "set", "name", "count", "expect", "then"]);
const IDEAL = 8;

function describe({ name, asset, facts, src }) {
  const { steps } = asset, hints = [], expects = facts.steps.map((s) => s.verbs.has("expect"));
  const still = facts.steps.flatMap((s, i) => ([...s.verbs].every((v) => STILL.has(v)) ? [i + 1] : []));
  const counts = facts.steps.flatMap((s, i) => (!expects[i] && numbers(s.text).some((v) => Number.isInteger(+v) && v > 1 && v < 20) ? [i + 1] : []));
  if (steps.length > IDEAL) hints.push(`${steps.length} steps: is it one idea?`);
  if (still.length) hints.push(`only colour and text change in step ${still.join(", ")}`);
  if (counts.length) hints.push(`a number in the caption and no expect in step ${counts.join(", ")}`);
  if (facts.own.length) hints.push(`values that are not in the page: ${facts.own.join("; ")}`);
  const kb = (gzipSync(JSON.stringify(asset), { level: 9 }).length / 1024).toFixed(1);
  return `[clips] ${name}: ${(asset.dur / 1000).toFixed(1)} s, ${steps.length} steps, ${asset.tracks.length} tracks, ${kb} KB, ${src.length} B script${hints.map((h) => `\n    ${h}`).join("")}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(1); });
