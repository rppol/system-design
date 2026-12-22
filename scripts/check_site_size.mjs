#!/usr/bin/env node
// Fails when a folder is larger than the limit for the site: node scripts/check_site_size.mjs DIR [MB]. GitHub Pages stops at 1 GB.
import { readdirSync, lstatSync } from "node:fs";
import { join, relative, sep } from "node:path";

const [dir = ".", limit = "700"] = process.argv.slice(2), sums = new Map(), MB = 1e6;
let total = 0;
for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
  const path = relative(dir, join(entry.parentPath, entry.name));
  if (!entry.isFile() || path.split(sep)[0] === ".git") continue;
  const { size } = lstatSync(join(dir, path)), folder = path.split(sep).slice(0, -1).join("/") || ".";
  total += size;
  sums.set(folder, (sums.get(folder) || 0) + size);
}
const mb = (n) => `${(n / MB).toFixed(1)} MB`, largest = [...sums].sort((a, b) => b[1] - a[1]).slice(0, 5);
console.log(`[site] ${mb(total)} of ${limit} MB. Largest folders: ${largest.map(([f, n]) => `${f} ${mb(n)}`).join(", ")}`);
if (total > limit * MB) { console.error("[site] The site is over its limit. Make it smaller, or raise the limit in pages.yml."); process.exit(1); }
