// Where the clip build finds the repo and the drawing scripts.
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { GAME, ROOT } from "../diagrams/test/harness.mjs";

export { GAME, ROOT, appPage } from "../diagrams/test/harness.mjs";
export const DIAGRAMS = join(ROOT, "scripts/diagrams");
export const CLIPS = fileURLToPath(new URL(".", import.meta.url));
export const SECTIONS = join(ROOT, GAME, "..");
