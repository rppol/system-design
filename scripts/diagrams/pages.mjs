#!/usr/bin/env node
// Opens pages with many diagrams on a 4x slowed CPU, scrolls through each, and prints what the diagrams cost.
// Usage: node scripts/diagrams/pages.mjs [PATH.md ...]   (paths from the systemdesign folder)
import puppeteer from "puppeteer";
import { GAME, serve } from "./test/harness.mjs";

// The pages with the most diagram bytes before the redraw.
const HEAVY = [
  "hld/database_sharding/database_sharding.md",
  "book/understanding_distributed_systems/03_scalability/03_scalability.md",
  "book/system_design_interview_vol_1/10_design_a_notification_system/10_design_a_notification_system.md",
  "hld/message_queues/message_queues.md",
  "book/understanding_distributed_systems/02_coordination/02_coordination.md",
];
const SCREENS = {
  phone: { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  desktop: { width: 1440, height: 900 },
};

const paths = process.argv.length > 2 ? process.argv.slice(2) : HEAVY;
const server = await serve(), browser = await puppeteer.launch({ args: ["--no-sandbox"] });
try {
  for (const [screen, viewport] of Object.entries(SCREENS)) {
    const table = {};
    for (const path of paths) table[path.split("/").slice(-1)[0].replace(".md", "")] = await visit(path, viewport);
    console.log(screen);
    console.table(table);
  }
} finally { await browser.close(); server.close(); }

async function visit(path, viewport) {
  const context = await browser.createBrowserContext(), page = await context.newPage();
  const files = new Map();
  page.on("response", (r) => { if (r.url().includes("/diagrams/") && r.ok()) files.set(r.url(), r.buffer().then((b) => b.length, () => 0)); });
  await page.setViewport(viewport);
  await page.emulateCPUThrottling(4);
  await page.evaluateOnNewDocument(record);
  await page.goto(`${server.base}/${GAME}/index.html#/reader/${encodeURIComponent(path)}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#readerMain .mermaid", { timeout: 60000 });
  const got = await page.evaluate(scrollThrough);
  const sizes = await Promise.all(files.values());
  await context.close();
  return { ...got, "KB loaded": +(sizes.reduce((a, b) => a + b, 0) / 1e3).toFixed(1) };
}

function record() {
  window.seen = { mounts: [], tasks: [], shift: 0 };
  new PerformanceObserver((l) => seen.tasks.push(...l.getEntries())).observe({ type: "longtask", buffered: true });
  new PerformanceObserver((l) => l.getEntries().forEach((e) => { seen.shift += e.value; })).observe({ type: "layout-shift", buffered: true });
  addEventListener("DOMContentLoaded", () => {
    const show = window.mmShow;
    window.mmShow = (n) => {
      const from = performance.now(), old = n.querySelector("svg");
      show(n);
      n.getBoundingClientRect();                 // the layout belongs to the cost
      const svg = n.querySelector("svg");
      if (svg !== old && svg?.firstChild) seen.mounts.push({ from, to: performance.now() });
    };
  });
}

async function scrollThrough() {
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), body = document.querySelector("#readerMain").closest(".reader-body");
  await wait(1500);
  const before = seen.shift;
  for (let end = false; !end;) {
    body.scrollBy(0, 500);
    await wait(120);
    end = body.scrollTop + body.clientHeight >= body.scrollHeight - 2;
  }
  await wait(1000);
  const time = seen.mounts.map((m) => m.to - m.from).sort((a, b) => a - b);
  const long = (list) => Math.round(Math.max(0, ...list.map((t) => t.duration)));
  const ours = seen.tasks.filter((t) => seen.mounts.some((m) => m.from < t.startTime + t.duration && m.to > t.startTime));
  return { diagrams: document.querySelectorAll("#readerMain .mermaid").length, mounted: time.length, "mount ms median": +(time[time.length >> 1] || 0).toFixed(1), "mount ms max": +(time.at(-1) || 0).toFixed(1),
    "longest diagram task ms": long(ours), "longest task ms": long(seen.tasks), "shift on scroll": +(seen.shift - before).toFixed(3) };
}
