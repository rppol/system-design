import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

globalThis.window = globalThis;
await import("../logos.js");

const ROOT = join(fileURLToPath(import.meta.url), "../../../..");
const packs = Object.fromEntries(["logos", "simple-icons"].map((p) => [p, JSON.parse(readFileSync(join(ROOT, `node_modules/@iconify-json/${p}/icons.json`), "utf8"))]));
const art = (id) => {
  const [p, name] = id.split(":"), pack = packs[p], icon = pack?.icons[name] || pack?.icons[pack.aliases?.[name]?.parent];
  return icon && { ...icon, wide: (icon.width || pack.width || 16) / (icon.height || pack.height || 16) };
};
const symbol = (id) => {
  assert.ok(art(id), `${id} is in no pack`);
  assert.ok(art(id).wide < 1.6 || id === "logos:cloudflare-icon", `${id} is a wide wordmark`);
};

test("a wordmark gives way to the symbol of the same brand", () => {
  assert.equal(DIA_logo("logos:kafka", "Kafka"), "simple-icons:apachekafka");
  assert.equal(DIA_logo("logos:redis", "Cache"), "logos:redis");
});

test("a label gets a logo only when its first line is a product name", () => {
  assert.equal(DIA_logo(null, "Redis<br/>sessions"), "logos:redis");
  assert.equal(DIA_logo(null, "Redis\nsessions"), "logos:redis");
  for (const label of ["Redis pool", "redis", "Linear", "Heap", "", null]) assert.equal(DIA_logo(null, label), null);
});

test("a tool takes its own logo, then the logo of its maker", () => {
  assert.equal(DIA_toolLogo("Amazon Athena"), "logos:aws-athena");
  assert.equal(DIA_toolLogo("AWS Cost Explorer"), "simple-icons:amazonwebservices");
  assert.equal(DIA_toolLogo("Delta Lake"), null);
});

test("a one-colour logo keeps its brand colour only where that is readable", () => {
  const black = '<path fill="#000" d="M0 0h9v9z"/>';
  assert.equal(DIA_logoArt("x", black, "#000000").color, null);
  assert.equal(DIA_logoArt("x", black, "#ffffff").color, "#000");
  assert.match(DIA_logoArt("x", black, "#000000").body, /^<g fill="currentColor"><path fill="currentColor"/);
  assert.equal(DIA_logoArt("x", '<path fill="#f00"/><path fill="#00f"/>', "#000000").body, '<path fill="#f00"/><path fill="#00f"/>');
});

test("every logo of the list and of the study files exists and is not a wordmark", () => {
  const list = readFileSync(join(ROOT, "scripts/diagrams/logos.js"), "utf8");
  for (const [, id] of list.matchAll(/"((?:logos|simple-icons):[^"]+)"/g)) if (DIA_logo(id) === id) symbol(id);
  const study = join(ROOT, "src/main/java/com/rutik/systemdesign");
  for (const file of readdirSync(study, { recursive: true })) {
    if (!file.endsWith(".md")) continue;
    for (const [, id] of readFileSync(join(study, file), "utf8").matchAll(/\bicon: "([\w-]+:[\w-]+)"/g)) symbol(DIA_logo(id));
  }
});
