#!/usr/bin/env node
// Build-time diagram drawer for the LORA game.
//
// Opens the app in headless Chromium and draws every Mermaid block with scripts/diagrams/.
// Mermaid's own renderer runs first and its output is thrown away: GitHub shows the same
// source with Mermaid, so a block that it cannot draw fails the build.
//
// Assets, all in game/diagrams/:
//   <key>.mmz             gzipped JSON { v, ctype, p?, views: [{ svg, w, h, t, dir, cost? }] }
//   sizes/<section>.json  key -> [w, h, t, dir, cost?] of each view, so the page can reserve the space
// The key is a hash of the source, so the build draws missing keys and removes unused ones.
//
// scripts/diagrams/pictures/<section>.json holds the picture of each flowchart node: key -> { node id: name }.
// A name is a Phosphor icon, "scene:NAME" from scenes.js, or "-" for a plain dot. A known product logo wins
// over the picture, but not over a name that starts with "=". The asset keeps a digest
// of its entry in `p`, so a changed entry draws the block again.
//
// Usage: node scripts/build_diagrams.mjs [--base URL] [--full] [--jobs N] [--report FILE] [--strict]
//   --base    use a running server of the repo root; without it the build starts its own
//   --full    draw everything again
//   --jobs    number of browsers (default: 4, or the core count when that is lower)
//   --report  measure every asset, write the figures to FILE and print tables
//   --strict  exit 1 on a fault, on a difference between a drawing and its source, or on a picture entry with no user

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { availableParallelism } from "node:os";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { GAME, ROOT, appPage } from "./diagrams/test/harness.mjs";

const SECTIONS = join(ROOT, "src/main/java/com/rutik/systemdesign");
const ASSETS = join(ROOT, GAME, "diagrams");
const PICTURES = join(ROOT, "scripts/diagrams/pictures");
const WIDTHS = [358, 588, 900];                 // px of the text column: phone, default reader, full screen
const SCREENS = { 358: { width: 390, height: 844 }, 588: { width: 1100, height: 900 }, 900: { width: 1440, height: 900 } };
const DIRECTED = ["flowchart", "stateDiagram", "classDiagram"];
const FAULTS = ["cut", "overlap", "through", "fo", "parity"];
const SKIP = new Set(["node_modules", ".git"]);

async function main() {
  const args = process.argv.slice(2);
  const value = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : "");
  const base = value("--base") || process.env.LORA_BASE;
  const jobs = +value("--jobs") || Math.min(4, availableParallelism());
  const report = value("--report"), strict = args.includes("--strict");

  const files = walk(SECTIONS);
  console.log(`[diagrams] scanning ${files.length} markdown files under ${relative(ROOT, SECTIONS)}`);
  const apps = await Promise.all(Array.from({ length: jobs }, () => appPage({ base })));
  const pages = apps.map((a) => a.page);
  try {
    const blocks = await collect(pages, files);
    console.log(`[diagrams] ${blocks.length} unique fences, ${jobs} browsers`);
    mkdirSync(ASSETS, { recursive: true });

    const path = (b) => join(ASSETS, `${b.key}.mmz`);
    const load = (b) => { const file = readFileSync(path(b)); return { asset: JSON.parse(gunzipSync(file)), bytes: file.length }; };
    const todo = args.includes("--full") ? blocks : blocks.filter((b) => !existsSync(path(b)) || load(b).asset.p !== digest(b.pictures));
    const plain = blocks.filter((b) => b.type === "flowchart" && !b.pictures).length;
    if (plain) console.log(`[diagrams] ${plain} flowcharts have no pictures`);
    let done = 0;
    const failed = await drawAll(pages, todo, (b, asset) => {
      writeFileSync(path(b), gzipSync(JSON.stringify(asset), { level: 9 }));
      if (++done % 500 === 0) console.log(`[diagrams] drawn ${done} of ${todo.length}`);
    });

    const live = new Set(blocks.map((b) => `${b.key}.mmz`));
    const old = readdirSync(ASSETS).filter((f) => f.endsWith(".mmz") && !live.has(f));
    old.forEach((f) => rmSync(join(ASSETS, f)));
    console.log(`[diagrams] done: ${done} drawn, ${blocks.length - todo.length} cached, ${old.length} pruned, ${failed} failed; ${live.size} live assets`);
    if (failed) process.exitCode = 1;            // a block that cannot be drawn is a content defect

    const drawn = blocks.filter((b) => existsSync(path(b)));
    writeSizes(drawn, load);
    if (report || strict) {
      const rows = await measure(pages, drawn, load);
      if (report) writeFileSync(report, JSON.stringify(rows));
      printTables(rows);
      const wrong = await strays(pages, blocks);
      wrong.forEach((w) => console.error(`[diagrams] PICTURE ${w}`));
      if (strict && (printFaults(rows) + wrong.length)) process.exitCode = 1;
    }
  } finally { await Promise.all(apps.map((a) => a.close())); }
}

// Coordinates need one decimal, the full digits double the size of the assets.
// Labels, names, references, logos, and a scale or matrix keep theirs.
const KEEP = /(?<=\s)(?:aria-[\w-]+|data-[\w-]+|id|class|(?:xlink:)?href)="[^"]*"|(?:url|scale|matrix)\([^)]*\)/;
const DIGITS = new RegExp(`${KEEP.source}|-?\\d+\\.\\d{2,}`, "g");
export const shrink = (svg) => svg && svg.replace(/<(svg(?= x=)|symbol).*?<\/\1|<(?:"[^"]*"|[^">])+>/gs, (tag, art) => (art ? tag : tag.replace(DIGITS, (m) => (/^[-\d]/.test(m) ? (+m).toFixed(1) : m))));

export function typeOf(src) {
  const body = src.replace(/^---\n[\s\S]*?\n---\n/, "").replace(/%%\{[\s\S]*?\}%%/g, "");
  const first = body.split("\n").map((l) => l.trim()).find((l) => l && !l.startsWith("%%")) || "";
  const word = first.match(/^[A-Za-z]+/)?.[0] || "?";
  return word === "graph" ? "flowchart" : word;
}

const digest = (entry) => entry && createHash("sha256").update(JSON.stringify(entry)).digest("hex").slice(0, 8);
const pictures = () => Object.assign({}, ...(existsSync(PICTURES) ? readdirSync(PICTURES) : []).map((f) => JSON.parse(readFileSync(join(PICTURES, f), "utf8"))));

// The entries that no block, no node or no picture answers to.
export async function strays(pages, blocks, all = pictures()) {
  const known = new Map(blocks.map((b) => [b.key, b.src])), found = [];
  for (const key of Object.keys(all)) if (!known.has(key)) found.push(`${key}: no such block`);
  const items = Object.entries(all).filter(([key]) => known.has(key)).map(([key, entry]) => ({ key, entry, src: known.get(key) }));
  await queue(pages, chunks(items, 50), async (page, part) => found.push(...await page.evaluate(async (items) => {
    const wrong = [];
    for (const { key, entry, src } of items) {
      const ids = new Set((await DIA_model(src)).nodes.map((n) => String(n.id)));
      for (const [id, name] of Object.entries(entry)) {
        if (!ids.has(id)) wrong.push(`${key}: no node ${id}`);
        else if (!/^-(\||$)/.test(name) && !(await DIA_kit.picture(name.replace("=", "").split("|")[0]))) wrong.push(`${key}: no picture ${name}`);
      }
    }
    return wrong;
  }, part)));
  return found;
}

// One entry per different block: { key, src, file, line, type, pictures, sections }.
export async function collect(pages, files) {
  const lists = [];
  await queue(pages, files.map((file, i) => ({ file, i })), async (page, { file, i }) => {
    const md = readFileSync(file, "utf8");
    if (!md.includes("mermaid")) return;
    const found = await page.evaluate((text) => {
      const div = document.createElement("div");
      div.innerHTML = mdRender(text);
      return [...div.querySelectorAll(".mermaid")].map((n) => {
        const src = n.textContent.trim();
        return { key: mmKey(src), src };
      });
    }, md);
    const at = lineNumbers(md);
    lists[i] = found.map((b) => ({ ...b, file: relative(ROOT, file), line: at.get(squash(b.src)) || 0, type: typeOf(b.src) }));
  });
  const seen = new Map(), chosen = pictures();
  for (const b of lists.flat().filter(Boolean)) {
    if (!seen.has(b.key)) seen.set(b.key, { ...b, pictures: chosen[b.key], sections: new Set() });
    seen.get(b.key).sections.add(relative(SECTIONS, join(ROOT, b.file)).split(sep)[0]);
  }
  return [...seen.values()];
}

// A folded layout has a cost above its height, because it is harder to follow.
const cost = (v) => v.cost ?? v.h;

// The view that the reader shows in a column, by the rule of mmPick() in game/app.js:
// the cheapest one at full size or close to it, else the one with the largest text.
export function pick(views, width) {
  const full = views.filter((v) => v.w * (width < 800 ? 0.93 : 0.86) <= width);
  return full.length ? full.reduce((a, b) => (cost(b) < cost(a) ? b : a)) : views.reduce((a, b) => (b.t / b.w > a.t / a.w ? b : a));
}

// The smallest set of views that serves each width as well as all of them, and keeps both directions.
export function chooseViews(all) {
  const shown = (v, width) => { const k = Math.min(1, width / v.w); return { t: v.t * k, cost: cost(v) * k }; };
  const best = WIDTHS.map((width) => shown(pick(all, width), width));
  const dirs = new Set(all.map((v) => v.dir));
  const serves = (set) => new Set(set.map((v) => v.dir)).size === dirs.size && WIDTHS.every((width, i) => {
    const got = shown(pick(set, width), width);
    return got.t >= best[i].t * 0.99 && got.cost <= best[i].cost * 1.1;
  });
  const sets = Array.from({ length: 2 ** all.length - 1 }, (_, i) => all.filter((_, k) => (i + 1) >> k & 1));
  const load = (set) => set.length * 1e9 + set.reduce((n, v) => n + v.svg.length, 0);
  return sets.filter(serves).reduce((a, b) => (load(b) < load(a) ? b : a)).sort((a, b) => a.w - b.w);
}

// Draws each block and gives its asset to `keep`. Returns the number that failed.
export async function drawAll(pages, blocks, keep) {
  const failed = {};
  await queue(pages, blocks, async (page, b) => {
    try {
      const all = await page.evaluate(drawInPage, b, WIDTHS, DIRECTED.includes(b.type));
      keep(b, { v: 2, ctype: b.type, p: digest(b.pictures), views: chooseViews(all.map((v) => ({ ...v, svg: shrink(v.svg) }))) });
    } catch (e) {
      const n = failed[b.type] = (failed[b.type] || 0) + 1;
      if (n <= 20) console.error(`[diagrams] FAILED ${b.file}:${b.line} (${b.key}): ${String(e.message || e).slice(0, 300)}`);
    }
  });
  const total = Object.values(failed).reduce((a, b) => a + b, 0);
  if (total) console.error("[diagrams] failed blocks per type:", failed);
  return total;
}

async function drawInPage({ src, key, pictures }, widths, directed) {
  await mermaid.render(`d${key}m`, src);   // the parser alone misses some faults, such as a group inside itself
  const plans = directed ? widths.flatMap((width) => (width === widths[0] ? [["DOWN", width]] : [["RIGHT", width], ["DOWN", width]])) : widths.map((width) => ["RIGHT", width]);
  const out = [];
  for (const [i, [dir, width]] of plans.entries()) {
    const d = await DIA_draw(src, { dir, width, pictures, id: `d${key}v${i}` });
    if (!d) throw new Error("no drawer supports this block");
    out.push({ svg: d.svg, w: Math.ceil(d.w), h: Math.ceil(d.h), t: d.t, dir: directed ? { RIGHT: "across", DOWN: "down" }[dir] : null, ...(d.cost > d.h + 1 && { cost: Math.round(d.cost) }) });
  }
  return out;
}

function writeSizes(blocks, load) {
  const sections = { career: {} };   // its pages have no diagram, and the reader still asks for the file
  for (const b of blocks) {
    const views = load(b).asset.views.map((v) => [v.w, v.h, v.t, v.dir, ...(v.cost ? [v.cost] : [])]);
    for (const s of b.sections) (sections[s] ??= {})[b.key] = views;
  }
  rmSync(join(ASSETS, "sizes"), { recursive: true, force: true });
  mkdirSync(join(ASSETS, "sizes"));
  for (const [s, sizes] of Object.entries(sections)) writeFileSync(join(ASSETS, "sizes", `${s}.json`), JSON.stringify(sizes));
}

// Checks every stored drawing, then mounts each asset at each width as the reader does.
export async function measure(pages, blocks, load) {
  const parts = chunks(blocks.map((b) => { const { key, file, line, type } = b, row = { key, file, line, type }; return { b, row }; }), 20);
  await queue(pages, parts, async (page, part) => {
    const items = part.map(({ b, row }) => { const { asset, bytes } = load(b); row.bytes = bytes; return { src: b.src, svgs: asset.views.map((v) => v.svg) }; });
    (await page.evaluate(checkInPage, items)).forEach((found, i) => Object.assign(part[i].row, found));
  });
  for (const width of WIDTHS) {
    await Promise.all(pages.map((p) => p.setViewport(SCREENS[width])));
    await queue(pages, parts, async (page, part) => {
      (await page.evaluate(mountInPage, part.map(({ b }) => load(b).asset), width)).forEach(({ shown, ...at }, i) => {
        const { row } = part[i], d = row.drawings[shown];
        row[`w${width}`] = { ...at, px: +(d.t * at.used / d.w).toFixed(1), els: d.els, empty: +(1 - d.ink * (at.used / d.w) ** 2 / (width * at.h)).toFixed(2) };
      });
    });
  }
  return parts.flat().map(({ row: { drawings, ...row } }) => row);
}

async function checkInPage(items) {
  const box = document.createElement("div"), out = [];
  box.className = "md-body";
  document.body.append(box);
  for (const { src, svgs } of items) {
    const row = { cut: 0, overlap: 0, through: 0, fo: 0, parity: 0, boxes: 0, why: [], drawings: [] };
    const model = await DIA_model(src);
    for (const [i, html] of svgs.entries()) {
      box.innerHTML = `<div class="mermaid">${html}</div>`;
      const svg = box.querySelector("svg"), got = DIA_check(svg), diffs = DIA_parity(svg, model);
      for (const k of ["cut", "overlap", "through", "fo"]) row[k] += got[k];
      row.parity += diffs.length;
      row.why.push(...[...got.why, ...diffs.map((d) => `parity: ${d}`)].map((w) => `view ${i} ${w}`));
      row.boxes = svg.querySelectorAll("[data-n],.node").length;
      row.drawings.push({ t: got.t, w: svg.viewBox.baseVal.width, els: svg.querySelectorAll("*").length + 1, ink: DIA_ink(svg) });
    }
    out.push(row);
  }
  box.remove();
  return out;
}

function mountInPage(all, width) {
  const col = document.createElement("div");
  col.className = "md-body";
  col.style.cssText = `position:absolute;left:0;top:0;box-sizing:content-box;padding:0;max-width:none;width:${width}px`;
  document.body.append(col);
  const out = all.map((asset) => {
    const n = document.createElement("div");
    n.className = "mermaid";
    col.replaceChildren(n);
    injectPrerendered(n, asset);
    const b = n.querySelector("svg").getBoundingClientRect();
    return { shown: +n.dataset.mmVariant, used: Math.round(b.width), h: Math.round(b.height), scroll: n.classList.contains("h-scroll") };
  });
  col.remove();
  return out;
}

export function printTables(rows) {
  const types = [...new Set(rows.map((r) => r.type))].map((t) => [t, rows.filter((r) => r.type === t)]).sort((a, b) => b[1].length - a[1].length);
  const table = (title, of) => { console.log(`[diagrams] ${title}`); console.table(Object.fromEntries([...types, ["all", rows]].map(([t, list]) => [t, of(list)]))); };
  const at = (list, q) => list.sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))];
  const count = (list, test) => list.filter(test).length;
  table("diagrams with a fault, and file size", (l) => ({ total: l.length, ...Object.fromEntries(FAULTS.map((k) => [k, count(l, (r) => r[k])])),
    "KB median": +(at(l.map((r) => r.bytes), 0.5) / 1e3).toFixed(1), "KB p95": +(at(l.map((r) => r.bytes), 0.95) / 1e3).toFixed(1), "MB total": +(l.reduce((n, r) => n + r.bytes, 0) / 1e6).toFixed(1) }));
  for (const width of WIDTHS) table(`${width}px column, medians (used and empty: diagrams with 5 or more boxes)`, (l) => {
    const w = `w${width}`, of = (list, k, q = 0.5) => at(list.map((r) => r[w][k]), q), big = l.filter((r) => r.boxes >= 5);
    return { "text px": of(l, "px"), "under 11px": count(l, (r) => r[w].px < 11), scroll: count(l, (r) => r[w].scroll), height: of(l, "h"), "over 1200px": count(l, (r) => r[w].h > 1200),
      "used %": Math.round(of(big, "used") / width * 100) || "", "empty %": Math.round(of(big, "empty") * 100) || "", elements: of(l, "els") };
  });
}

export function printFaults(rows) {
  const bad = rows.filter((r) => FAULTS.some((k) => r[k]));
  for (const r of bad.slice(0, 50)) console.error(`[diagrams] FAULT ${r.file}:${r.line} (${r.key})\n  ${r.why.slice(0, 5).join("\n  ") || `HTML labels: ${r.fo}`}`);
  if (bad.length) console.error(`[diagrams] ${bad.length} of ${rows.length} diagrams have a fault`);
  return bad.length;
}

async function queue(pages, items, work) {
  let next = 0;
  await Promise.all(pages.map(async (page) => { while (next < items.length) await work(page, items[next++]); }));
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith(".md")) out.push(p);
  }
  return out;
}

function lineNumbers(md) {
  const at = new Map(), lines = md.split("\n");
  lines.forEach((l, i) => {
    if (!/^[\s>]*```mermaid/.test(l)) return;
    const end = lines.findIndex((x, j) => j > i && /^[\s>]*```/.test(x));
    const src = squash(lines.slice(i + 1, end < 0 ? undefined : end).join("\n"));
    if (!at.has(src)) at.set(src, i + 1);
  });
  return at;
}

const squash = (s) => s.replace(/\s+/g, "");
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exit(1); });
