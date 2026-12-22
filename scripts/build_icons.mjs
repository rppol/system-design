// Bundles the logo and icon packs of the LORA game into game/vendor/.
//
// The full packs (icons-logos.json, icons-simple-icons.json, icons-ph.json) feed the diagram
// build only: build_diagrams.mjs puts the logo or the picture of a node into the drawing.
// They hold every id, so an author can use any `logos:` id. They do not ship.
//
// The output is gitignored and made again on every deploy.
//
// Add a pack: append to PACKS. Each must be an installed @iconify-json/<name>.
//
// Two more outputs hold only what the app shows: vendor/icons-ui.json, the ids that
// app.js names as quoted literals ("lucide:house"), and vendor/icons-tech.json, the
// product logos of the Tech screen from scripts/diagrams/logos.js. An id that no pack
// has fails the build. Needs questions/tech.json, so run extract.py first.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

globalThis.window = globalThis;
await import("./diagrams/logos.js");

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VENDOR = path.join(REPO, "src/main/java/com/rutik/systemdesign/game/vendor");

// name = the prefix that authors write (`logos:aws-s3`).
const PACKS = [
  { name: "logos", pkg: "@iconify-json/logos" },                 // full colour — preferred
  { name: "simple-icons", pkg: "@iconify-json/simple-icons" },   // monochrome — fallback for products logos lacks
  { name: "ph", pkg: "@iconify-json/ph" },                       // Phosphor: the pictures of flowchart nodes, by their duotone names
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
// Subsets: { "<prefix>:<name>": { w, h, body } }, aliases resolved to their parent.
const pickIcons = (ids, who) => {
  const out = {};
  for (const id of [...new Set(ids)].sort()) {
    const [prefix, name] = id.split(":");
    const pack = loaded[prefix];
    const icon = pack && (pack.icons[name] || pack.icons[pack.aliases?.[name]?.parent]);
    if (!icon) {
      console.error(`[icons] ${who} names ${id}, which no bundled pack has`);
      process.exitCode = 1;
      continue;
    }
    out[id] = { w: icon.width || pack.width || 16, h: icon.height || pack.height || 16, body: icon.body };
  }
  return out;
};
// Logos show at 24px, so path coordinates need no more than 1/2400 of the box. Arc flags can stand without a separator.
const slim = (body, box) => {
  const digits = box > 100 ? 1 : 2;
  const NUM = /-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/iy;
  return body.replace(/ d="([^"]+)"/g, (_, d) => ` d="${d.replace(/([a-z])([^a-z]*(?:e-?\d[^a-z]*)*)/gi, (_, cmd, args) => {
    let out = cmd, at = 0, last = "";
    for (let i = 0; ; i++) {
      while (/[\s,]/.test(args[at] ?? "")) at++;
      if (at >= args.length) return out;
      NUM.lastIndex = at;
      const flag = /a/i.test(cmd) && (i % 7 === 3 || i % 7 === 4), raw = flag ? args[at] : NUM.exec(args)[0];
      at += raw.length;
      const n = flag ? raw : String(+(+raw).toFixed(digits)).replace(/^(-?)0\./, "$1.");
      out += (i && !n.startsWith("-") && !(n.startsWith(".") && last.includes(".")) ? " " : "") + n;
      last = n;
    }
  })}"`);
};
const write = (file, data) => {
  const text = JSON.stringify(data);
  fs.writeFileSync(path.join(VENDOR, file), text);
  console.log(`[icons] ${file}: ${(text.length / 1024).toFixed(0)} KB`);
};

const GAME = path.dirname(VENDOR);
const app = fs.readFileSync(path.join(GAME, "app.js"), "utf8");
write("icons-ui.json", pickIcons([...app.matchAll(/["'`]((?:lucide|logos|simple-icons):[a-z0-9-]+)["'`]/g)].map((m) => m[1]), "app.js"));

// Logos of the Tech screen: `names` gives the logo of a tool, `icons` the art with its colour on the dark and light grounds.
const GROUND = { dark: "#101a30", light: "#ffffff" };
const tools = JSON.parse(fs.readFileSync(path.join(GAME, "questions/tech.json"), "utf8")).tech.map((t) => t.n);
const names = Object.fromEntries(tools.map((n) => [n, DIA_toolLogo(n)]).filter(([, id]) => id));
const icons = pickIcons(Object.values(names), "logos.js");
for (const [id, icon] of Object.entries(icons)) {
  const art = Object.entries(GROUND).map(([mode, ground]) => [mode, DIA_logoArt(id, icon.body, ground)]);
  icon.body = slim(art[0][1].body, icon.w);
  for (const [mode, { color }] of art) if (color) icon[mode] = color;
}
write("icons-tech.json", { names, icons });
console.log(`[icons] ${Object.keys(names).length} of ${tools.length} tools have a logo`);
