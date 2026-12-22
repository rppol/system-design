// Opens the real app in headless Chromium with Mermaid's parser (window.mermaid) and the drawing scripts loaded.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readdirSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer";

export const ROOT = join(fileURLToPath(import.meta.url), "..", "..", "..", "..");
export const GAME = "src/main/java/com/rutik/systemdesign/game";

export async function appPage({ base } = {}) {
  const server = base ? null : await serve();
  const browser = await puppeteer.launch({ args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"] });
  const close = async () => { await browser.close(); server?.close(); };
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1100, height: 900 });
    page.on("pageerror", (e) => console.warn("[page error]", String(e).slice(0, 200)));
    await page.goto(`${base || server.base}/${GAME}/index.html`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction("typeof mdRender === 'function'", { timeout: 60000 });
    for (const path of scripts()) await page.addScriptTag({ path });
    const ready = await page.evaluate(async () => {
      mermaid.initialize({ startOnLoad: false, suppressErrorRendering: true });
      window.ensureMermaid = async () => mermaid;   // until no script and no app code calls it
      for (const w of [400, 500, 600]) if (!(await document.fonts.load(`${w} 16px Archivo`)).length) return `Archivo ${w} did not load`;
      return "";
    });
    if (ready) throw new Error(ready);
    return { page, close };
  } catch (e) { await close(); throw e; }
}

function scripts() {
  const dir = join(ROOT, "scripts/diagrams");
  const own = readdirSync(dir).filter((f) => f.endsWith(".js"));
  own.sort((a, b) => (b === "kit.js") - (a === "kit.js") || a.localeCompare(b));   // the drawers use the kit
  return [...["mermaid/dist/mermaid.min.js", "elkjs/lib/elk.bundled.js"].map((f) => join(ROOT, "node_modules", f)), ...own.map((f) => join(dir, f))];
}

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

export async function serve() {
  const server = createServer(async (req, res) => {
    const file = join(ROOT, normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)));
    try {
      const body = await readFile(file);
      res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
