import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readMarkers } from "../pages.mjs";

const read = (text, names = ["raft"]) => readMarkers([{ path: "hld/x/x.md", text }], names);
const FENCE = "```mermaid\nflowchart LR\n  a --> b\n```";

test("a marker counts for its section", () => {
  const { uses, faults } = read(`## 4\n\n<!-- clip raft -->\n\ntext\n\n<!-- clip raft instead -->\n${FENCE}`);
  assert.deepEqual([faults, [...uses.get("raft")]], [[], ["hld"]]);
});

test("a marker in a code block is an example", () => {
  assert.deepEqual(read(`<!-- clip raft -->\n\n\`\`\`\`md\n\`\`\`\n<!-- clip none -->\n\`\`\`\`\n`).faults, []);
});

const BROKEN = {
  "a name that no clip has": ["<!-- clip raft -->\n\n<!-- clip rafts -->", 3, /no clip has the name "rafts"/],
  "a word that means nothing": ["<!-- clip raft -->\n\n<!-- clip raft insted -->", 3, /stands alone/],
  "a marker in a sentence": ["<!-- clip raft -->\n\nSee <!-- clip raft --> here", 3, /stands alone/],
  "no empty line above": ["text\n<!-- clip raft -->", 2, /an empty line above/],
  "instead without a diagram": ["<!-- clip raft instead -->\n\ntext", 1, /needs its diagram in the next line/],
  "a clip that no page shows": ["text", 1, /no page shows this clip/],
};
for (const [name, [text, line, why]] of Object.entries(BROKEN)) test(`refused: ${name}`, () => {
  const { faults } = read(text);
  assert.equal(faults.length, 1);
  assert.equal(faults[0].line, line);
  assert.match(faults[0].why, why);
});

test("refused: one name for two clips", () => assert.match(read("<!-- clip raft -->", ["raft", "raft"]).faults[0].why, /two clips have this name/));

test("the size guard stops a site over its limit and skips .git", () => {
  const dir = mkdtempSync(join(tmpdir(), "site-")), guard = fileURLToPath(new URL("../../check_site_size.mjs", import.meta.url));
  try {
    for (const f of [".git", "a/b"]) mkdirSync(join(dir, f), { recursive: true });
    writeFileSync(join(dir, ".git/pack"), Buffer.alloc(3e6));
    writeFileSync(join(dir, "a/b/big"), Buffer.alloc(2e6));
    assert.match(String(execFileSync("node", [guard, dir, "2.5"])), /2\.0 MB of 2\.5 MB\. Largest folders: a\/b 2\.0 MB/);
    assert.equal(spawnSync("node", [guard, dir, "1.5"]).status, 1);
  } finally { rmSync(dir, { recursive: true }); }
});
