#!/usr/bin/env node
// A clip ships when one reviewer checked its facts, another one viewed it, and both say "right". The writer is neither.
// A stamp ties each verdict to the script, and for a view to the picture, that the reviewer had.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CLIPS } from "./repo.mjs";

const USE = `use: reviews.mjs give facts|view [N] > BATCH    the next N clips without that review, as NAME STAMP
     reviews.mjs take facts|view BATCH RESULT by=REVIEWER    RESULT repeats each line of BATCH and adds: right, or wrong: the reason`;
const FILE = join(CLIPS, "reviews.json"), KINDS = { facts: "fact check", view: "view" };

export const readReviews = (file = FILE) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {});
// One clip in a line, so a change of one review is a change of one line.
const save = (reviews) => writeFileSync(FILE, `{\n${Object.keys(reviews).sort().map((name) => `${JSON.stringify(name)}: ${JSON.stringify(reviews[name])}`).join(",\n")}\n}\n`);

// `clips`: [{ name, writer, source, picture }]. Returns { faults: [{ name, why }], again, facts, view }.
export function judge(reviews, clips) {
  const faults = [], again = [], total = { facts: 0, view: 0 }, names = new Set(clips.map((c) => c.name));
  for (const { name, writer, source, picture } of clips) {
    const r = reviews[name], fault = (why) => faults.push({ name, why });
    if (!r) { fault("no review"); continue; }
    if (r.source !== source) { fault("the script changed after its review"); continue; }
    for (const [kind, title] of Object.entries(KINDS)) {
      if (!r[kind]) fault(`no ${title}`);
      else if (r[kind].verdict !== "right") fault(`the ${title} says "${r[kind].verdict}"`);
      else if (r[kind].by === writer || r[kind].by === r[kind === "facts" ? "view" : "facts"]?.by) fault(`${r[kind].by} cannot do the ${title}: the writer and the two reviewers are three`);
      else total[kind]++;
    }
    if (r.view && r.picture !== picture) again.push(name);
  }
  for (const name of Object.keys(reviews)) if (!names.has(name)) faults.push({ name, why: "a review of a clip that is gone" });
  return { faults, again, ...total };
}

const stamp = (kind, c) => (kind === "facts" ? c.source : `${c.source}-${c.picture}`);
const rows = (text) => text.split("\n").map((l) => l.trim()).filter(Boolean);

export const give = (reviews, kind, clips, n = Infinity) => clips
  .filter((c) => reviews[c.name]?.source !== c.source || reviews[c.name][kind]?.verdict !== "right" || (kind === "view" && reviews[c.name].picture !== c.picture))
  .slice(0, n).map((c) => `${c.name} ${stamp(kind, c)}`).join("\n");

// Returns the new reviews. Throws when the result does not have exactly one verdict for each clip of the batch.
export function take(reviews, kind, batch, result, by, clips) {
  const wrong = [], left = new Map(rows(batch).map((l) => l.split(/\s+/))), out = { ...reviews }, seen = new Set();
  if (!by) wrong.push("no reviewer. Add by=NAME");
  if (!left.size) wrong.push("the batch is empty");
  for (const row of rows(result)) {
    const [, name, mark, verdict, note] = row.match(/^(\S+)\s+(\S+)\s+([a-z][a-z ]*?)\s*(?::\s*(.+))?$/i) || [], c = clips.find((c) => c.name === name);
    if (!name) { wrong.push(`not NAME STAMP VERDICT: "${row}"`); continue; }
    if (seen.has(name)) wrong.push(`${name}: two verdicts`);
    seen.add(name);
    if (!left.has(name)) wrong.push(`${name}: not in the batch`);
    else if (!c || mark !== left.get(name) || mark !== stamp(kind, c)) wrong.push(`${name}: the clip changed after the batch was given`);
    else if (by === c.writer) wrong.push(`${name}: ${by} wrote it`);
    else {
      const old = out[name]?.source === c.source ? out[name] : { source: c.source };
      if (by === old[kind === "facts" ? "view" : "facts"]?.by) wrong.push(`${name}: ${by} did the other review`);
      out[name] = { ...old, ...(kind === "view" && { picture: c.picture }), [kind]: { verdict: verdict.toLowerCase(), by, ...(note && { note }) } };
    }
  }
  for (const name of left.keys()) if (!seen.has(name)) wrong.push(`${name}: no verdict`);
  if (wrong.length) throw new Error(wrong.join("\n"));
  return out;
}

async function main([command, kind, ...rest]) {
  if (!["give", "take"].includes(command) || !KINDS[kind]) throw new Error(USE);
  const { listClips } = await import("../build_clips.mjs"), clips = listClips(), missing = clips.filter((c) => !c.picture);
  if (kind === "view" && missing.length) throw new Error(`build the clips first: ${missing.map((c) => c.name).join(", ")}`);
  if (command === "give") return console.log(give(readReviews(), kind, clips, +rest[0] || undefined));
  const by = rest.find((a) => a.startsWith("by="))?.slice(3), [batch, result] = rest.filter((a) => !a.startsWith("by=")).map((f) => readFileSync(f, "utf8"));
  save(take(readReviews(), kind, batch ?? "", result ?? "", by, clips));
  console.log(`${rows(batch).length} clips recorded`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
