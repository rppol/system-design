// node scripts/diagrams/sheets.mjs: contact sheets of every drawing -> review/all/SECTION-WIDTH-NN.png and D/all/index.json
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"; import { gunzipSync } from "node:zlib";
import * as build from "../build_diagrams.mjs";
import { appPage } from "./test/harness.mjs";
import { fileURLToPath } from "node:url";
const R = fileURLToPath(new URL("../..", import.meta.url)).replace(/\/$/, ""), D = R + "/review";
const open = async (n) => { const apps = await Promise.all(Array.from({ length: n }, () => appPage())); return { pages: apps.map((a) => a.page), close: () => Promise.all(apps.map((a) => a.close())) }; };
const allBlocks = async (pages) => { const root = R + "/src/main/java/com/rutik/systemdesign"; return build.collect(pages, readdirSync(root, { recursive: true }).filter((p) => p.endsWith(".md")).sort().map((p) => `${root}/${p}`)); };
const only = process.argv[2], OUT = D + "/all", A = R + "/src/main/java/com/rutik/systemdesign/game/diagrams", t0 = Date.now();
if (!only) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const { pages, close } = await open(4);
try {
  const blocks = (await allBlocks(pages)).filter((b) => existsSync(`${A}/${b.key}.mmz`)), by = blocks.reduce((m, b) => { const k = [...b.sections][0]; return m.set(k, [...(m.get(k) || []), b]); }, new Map()), jobs = [];
  for (const [section, list] of by) if (!only || section === only) for (const width of [358, 900]) {
    const cols = width === 358 ? 5 : 2, W = width + 40, items = list.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line).map((b) => {
      const v = build.pick(JSON.parse(gunzipSync(readFileSync(`${A}/${b.key}.mmz`))).views, width), w = Math.max(Math.min(v.w, Math.ceil(v.w * 11 / v.t)), Math.min(v.w, width));
      return { key: b.key, file: b.file.replace(/.*systemdesign\//, ""), line: b.line, type: b.type, svg: v.svg, w, h: Math.ceil(v.h * w / v.w), scroll: w > width };
    });
    let sheet; const fresh = () => { sheet = { section, width, cols, W, items: [], h: Array(cols).fill(0) }; jobs.push(sheet); };
    fresh();
    for (const it of items) {
      const span = Math.min(cols, Math.ceil((it.w + 20) / W)), need = it.h + 52;
      const spot = () => Array.from({ length: cols - span + 1 }, (_, i) => ({ i, y: Math.max(...sheet.h.slice(i, i + span)) })).reduce((a, b) => (b.y < a.y ? b : a));
      let s = spot();
      if (sheet.items.length && (sheet.items.length === 12 || s.y + need > 2000)) { fresh(); s = spot(); }
      sheet.items.push({ ...it, x: s.i * W + 20, y: s.y + 8, room: span * W - 30 });
      for (let k = 0; k < span; k++) sheet.h[s.i + k] = s.y + need;
    }
  }
  const count = new Map(), index = [];
  for (const j of jobs) { const k = `${j.section}-${j.width}`, n = (count.get(k) || 0) + 1; count.set(k, n); j.name = `${k}-${String(n).padStart(3, "0")}.png`; index.push({ sheet: j.name, section: j.section, width: j.width, keys: j.items.map((i) => i.key), diagrams: j.items.map(({ key, file, line, type, scroll }) => ({ key, file, line, type, scroll })) }); }
  writeFileSync(OUT + "/index.json", JSON.stringify(index, null, 1));
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  await Promise.all(pages.map(async (page) => {
    await page.evaluate(() => { document.documentElement.style.cssText = "height:auto;overflow:visible;background:#000"; document.body.style.cssText = "margin:0;background:#000;overflow:visible;display:block;height:auto"; });
    for (let j; (j = jobs.shift());) {
      const w = j.cols * j.W + 10, h = Math.ceil(Math.max(...j.h)) + 10;
      await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
      await page.evaluate((html) => { document.body.innerHTML = html; }, j.items.map((i) => `<div style="position:absolute;left:${i.x}px;top:${i.y}px"><p style="margin:0 0 6px;color:#6c6;font:11px/13px monospace;width:${i.room}px;overflow-wrap:anywhere">${i.key} ${esc(i.file)}:${i.line}${i.scroll ? " SCROLLS" : ""}</p>${i.svg.replace("<svg", `<svg width="${i.w}" height="${i.h}" style="display:block"`)}</div>`).join(""));
      await page.screenshot({ path: `${OUT}/${j.name}`, clip: { x: 0, y: 0, width: w, height: h } });
    }
  }));
  console.log("sheets", index.length, "diagrams", blocks.length, "s", (Date.now() - t0) / 1000);
} finally { await close(); }
