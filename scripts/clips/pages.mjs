// The clip markers in the study pages: <!-- clip NAME --> or <!-- clip NAME instead -->, which hides the block below it.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { SECTIONS } from "./repo.mjs";

const MARKER = /^<!-- clip ([\w-]+)( instead)? -->\s*$/;

export function studyPages(root = SECTIONS) {
  return readdirSync(root, { recursive: true }).filter((f) => f.endsWith(".md") && !f.startsWith(`game${sep}`) && !f.includes("node_modules") && !f.endsWith("CLAUDE.md"))
    .map((f) => ({ path: f.split(sep).join("/"), text: readFileSync(join(root, f), "utf8") }));
}

export function clipFiles(root = SECTIONS) {
  return readdirSync(root, { recursive: true }).filter((f) => /[/\\]clips[/\\][^/\\]+\.clip$/.test(f)).sort().map((f) => join(root, f));
}

// Returns { uses: name -> set of sections, faults }. A marker inside a code block is an example, so it does not count.
export function readMarkers(pages, names) {
  const uses = new Map(), faults = [], known = new Set();
  for (const name of names) { if (known.has(name)) faults.push({ file: `${name}.clip`, line: 1, why: "two clips have this name" }); known.add(name); }
  for (const { path, text } of pages) {
    if (!text.includes("<!-- clip")) continue;
    const lines = text.split(/\r?\n/), fault = (i, why) => faults.push({ file: path, line: i + 1, why });
    let fence = null;
    lines.forEach((line, i) => {
      const [, mark] = line.match(/^\s*(```+|~~~+)/) || [];
      if (mark && (!fence || (mark[0] === fence[0] && mark.length >= fence.length))) { fence = fence ? null : mark; return; }
      if (fence || !line.includes("<!-- clip")) return;
      const [, name, instead] = line.match(MARKER) || [];
      if (!name) return fault(i, "a clip marker stands alone in its line, as <!-- clip NAME --> or <!-- clip NAME instead -->");
      if (!known.has(name)) fault(i, `no clip has the name "${name}"`);
      if (i && lines[i - 1].trim()) fault(i, "a clip marker needs an empty line above it");
      if (instead && !/^```/.test(lines[i + 1] || "")) fault(i, '"instead" needs its diagram in the next line');
      if (!uses.has(name)) uses.set(name, new Set());
      uses.get(name).add(path.split("/")[0]);
    });
  }
  for (const name of known) if (!uses.has(name)) faults.push({ file: `${name}.clip`, line: 1, why: "no page shows this clip" });
  return { uses, faults };
}

export const short = (file) => relative(SECTIONS, file).split(sep).join("/");
