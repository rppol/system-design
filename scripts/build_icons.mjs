// Build-time icon-pack bundler for the LORA reader's Mermaid icon nodes.
//
// The reader renders Mermaid diagrams that can use iconify icon nodes
// (`n@{ icon: "logos:aws-s3" }`) and architecture-beta services so a real
// product logo (the actual S3 bucket, Lambda lambda, Kafka, Redis, ...) shows
// instead of a plain labeled box. Mermaid resolves those ids from icon packs
// registered via `mermaid.registerIconPacks()`. To stay OFFLINE (Pages PWA +
// Android WebView) the pack must be a BUNDLED local JSON, never fetched from
// iconify's CDN — this script copies the pack(s) out of the CI-only
// @iconify-json devDependency into game/vendor/, where both the runtime
// (ensureMermaid) and the build-time pre-renderer (build_diagrams.mjs) load it.
//
// CI-only, like build_diagrams.mjs / build_banks.sh. The output is gitignored
// and regenerated on every deploy. The full pack is bundled (not a curated
// subset) so an author can reference ANY `logos:` id without maintaining a
// registry — "don't miss". At runtime the vendor JSON is only fetched on the
// engine-fallback path (an un-baked/edited fence); the normal path is the
// pre-rendered .mmz, which already has the icon baked in.
//
// Add a pack: append to PACKS. Each must be an installed @iconify-json/<name>.
//
// Second output, vendor/icons-ui.json: the app UI's own icons, read by icon(id)
// in app.js. It holds only the ids app.js names as quoted literals
// ("lucide:house", "logos:java", "simple-icons:redis"), so write ids in full,
// never assembled from parts. An id no pack has fails the build.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VENDOR = path.join(REPO, "src/main/java/com/rutik/systemdesign/game/vendor");

// name = the prefix authors reference (`logos:aws-s3`). Order = registration
// order; `logos` (full colour) is primary, `simple-icons` (monochrome, inherits
// currentColor) is the fallback.
const PACKS = [
  { name: "logos", pkg: "@iconify-json/logos" },                 // full colour — preferred
  { name: "simple-icons", pkg: "@iconify-json/simple-icons" },   // monochrome — fallback for products logos lacks
];

fs.mkdirSync(VENDOR, { recursive: true });

const loadPack = (pkg) => {
  const src = path.join(REPO, "node_modules", pkg, "icons.json");
  if (fs.existsSync(src)) return JSON.parse(fs.readFileSync(src, "utf8"));
  console.error(`[icons] MISSING ${pkg} — is it in devDependencies and installed?`);
  process.exitCode = 1;
  return null;
};
const loaded = { lucide: loadPack("@iconify-json/lucide") };

for (const { name, pkg } of PACKS) {
  const pack = loadPack(pkg);
  if (!pack) continue;
  loaded[name] = pack;
  // The pack JSON is already the exact shape registerIconPacks() wants
  // ({ prefix, icons, width, height, ... }). Re-stringify minified to drop any
  // stray whitespace; keep it byte-stable across runs (sorted keys not needed —
  // the source order is stable).
  const out = path.join(VENDOR, `icons-${name}.json`);
  fs.writeFileSync(out, JSON.stringify(pack));
  const kb = (fs.statSync(out).size / 1024).toFixed(0);
  console.log(`[icons] ${name}: ${Object.keys(pack.icons).length} icons -> ${path.relative(REPO, out)} (${kb} KB)`);
}
// UI subsets: { "<prefix>:<name>": { w, h, body } }, aliases resolved to their parent.
// Ids named only inside the TECH_LOGOS block go to icons-tech.json, which the Tech screen loads on open.
const APP = fs.readFileSync(path.join(REPO, "src/main/java/com/rutik/systemdesign/game/app.js"), "utf8");
const idsIn = (s) => new Set([...s.matchAll(/["'`]((?:lucide|logos|simple-icons):[a-z0-9-]+)["'`]/g)].map((m) => m[1]));
const techBlock = (APP.match(/^const TECH_LOGOS = \{[\s\S]*?^\};/m) || [""])[0];
const uiIds = idsIn(APP.replace(techBlock, ""));
const writeSubset = (file, ids) => {
  const out = {};
  for (const id of [...ids].sort()) {
    const [prefix, name] = id.split(":");
    const pack = loaded[prefix];
    const icon = pack && (pack.icons[name] || pack.icons[pack.aliases?.[name]?.parent]);
    if (!icon) {
      console.error(`[icons] app.js names ${id}, which no bundled pack has`);
      process.exitCode = 1;
      continue;
    }
    out[id] = { w: icon.width || pack.width || 16, h: icon.height || pack.height || 16, body: icon.body };
  }
  fs.writeFileSync(path.join(VENDOR, file), JSON.stringify(out));
  console.log(`[icons] ${file}: ${Object.keys(out).length} icons`);
};
writeSubset("icons-ui.json", uiIds);
writeSubset("icons-tech.json", [...idsIn(techBlock)].filter((id) => !uiIds.has(id)));
console.log("[icons] done");
