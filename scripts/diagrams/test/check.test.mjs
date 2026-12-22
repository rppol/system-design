import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { appPage } from "./harness.mjs";

let app;
before(async () => { app = await appPage(); });
after(() => app?.close());

test("the harness loads the engine, the layout library and the font", async () => {
  const got = await app.page.evaluate(() => ({ elk: typeof ELK, font: document.fonts.check("500 16px Archivo") }));
  assert.deepEqual(got, { elk: "function", font: true });
});
