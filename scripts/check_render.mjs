#!/usr/bin/env node
// Draws every Mermaid block of one file the way the build does, and checks the drawings.
// Run it on a file whose diagrams you changed, before you commit: a block that cannot be
// drawn fails the build, and GitHub shows only an error box for it.
//
// Needs `npm ci` first.
//   node scripts/check_render.mjs FILE.md [--strict]
// For a flowchart without pictures it prints an empty entry for scripts/diagrams/pictures/<section>.json.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { collect, drawAll, measure, printFaults } from "./build_diagrams.mjs";
import { appPage } from "./diagrams/test/harness.mjs";

const file = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!file || !existsSync(file)) { console.error("usage: check_render.mjs FILE.md [--strict]"); process.exit(2); }

const { page, close } = await appPage();
try {
  const blocks = await collect([page], [resolve(file)]), assets = new Map();
  const failed = await drawAll([page], blocks, (b, asset) => assets.set(b, asset));
  const rows = await measure([page], blocks.filter((b) => assets.has(b)), (b) => ({ asset: assets.get(b), bytes: 0 }));
  const faults = printFaults(rows);
  for (const b of blocks.filter((b) => b.type === "flowchart" && !b.pictures && assets.has(b))) {
    const { nodes } = await page.evaluate((src) => DIA_model(src), b.src);
    console.log(`line ${b.line} has no pictures: "${b.key}": ${JSON.stringify(Object.fromEntries(nodes.map((n) => [n.id, "-"])))}`);
  }
  if (failed || (faults && process.argv.includes("--strict"))) process.exitCode = 1;
  console.log(`${blocks.length} mermaid blocks: ${failed} not drawn, ${faults} with a fault.`);
} finally { await close(); }
