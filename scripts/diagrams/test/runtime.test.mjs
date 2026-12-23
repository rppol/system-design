// The reader side: which view of a drawing shows, how wide, and the room kept for it before it loads.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { appPage } from "./harness.mjs";

let app, page;
before(async () => {
  app = await appPage(); page = app.page;
  await page.addStyleTag({ content: ".mm-grip { display: block !important; }" });   // a CI machine has no mouse, and the app hides the grip there
  // Serves hand-made files under diagrams/ and counts the requests.
  await page.evaluate(() => {
    const real = window.fetch;
    window.files = {};
    window.asked = [];
    window.fetch = async (url, o) => {
      url = String(url);
      if (!url.startsWith("diagrams/")) return real(url, o);
      asked.push(url);
      const file = files[url];
      if (!file) return new Response("", { status: 404 });
      if (file.wait) await file.wait;
      if (!url.endsWith(".mmz")) return new Response(JSON.stringify(file.body));
      return new Response(new Blob([JSON.stringify(file.body)]).stream().pipeThrough(new CompressionStream("gzip")));
    };
  });
});
after(() => app?.close());
beforeEach(() => page.evaluate(() => {
  document.getElementById("t")?.remove();
  localStorage.removeItem("sd_diagram_dir");
  files = {}; asked = [];
  for (const k in _diagramCache) delete _diagramCache[k];
}));

const FLOW = "flowchart LR\n  a[Start] --> b[End]";
const view = (name, w, h, dir = null, t = 15) => ({
  svg: `<svg data-pick="${name}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="Archivo" font-size="${t}" font-weight="500" word-spacing="1"><text x="0" y="20">write to the log</text></svg>`,
  w, h, t, dir,
});
const PHONE = view("phone", 300, 900, "down"), READER = view("reader", 580, 500, "down"), WIDE = view("wide", 880, 220, "across");
const ONE = [WIDE];
const asset = (views) => ({ v: 2, ctype: "flowchart", views });
const sizes = (views) => views.map((v) => [v.w, v.h, v.t, v.dir, ...(v.cost ? [v.cost] : [])]);

// Mounts blocks in a column. A block is { src, views, wait }: no views means no file, wait holds its file back.
const mount = async (blocks, width, { reserve = true } = {}) => {
  await page.evaluate(async (blocks, width, reserve) => {
    const list = {};
    window.release = [];
    for (const b of blocks) {
      if (b.asset) files[`diagrams/${mmKey(b.src)}.mmz`] = { body: b.asset, wait: b.wait && new Promise((ok) => release.push(ok)) };
      if (b.sizes) list[mmKey(b.src)] = b.sizes;
    }
    const body = document.createElement("div");
    body.id = "t"; body.className = "md-body"; body.style.width = width + "px";
    for (const b of blocks) {
      if (b.gap) body.insertAdjacentHTML("beforeend", `<div style="height: ${b.gap}px"></div>`);
      const n = document.createElement("div");
      n.className = "mermaid"; n.textContent = b.src;
      body.append(n);
    }
    body.insertAdjacentHTML("beforeend", "<h2>After</h2>");
    document.body.prepend(body);   // the app repaints #app as it boots
    renderMermaid(body, reserve ? list : null);
  }, blocks.map((b) => ({ ...b, asset: b.asset || (b.views && asset(b.views)), sizes: b.views && sizes(b.views), views: undefined })), width, reserve);
  await settle();
};
// Waits for two frames, then for the files that are not held back.
const settle = () => page.evaluate(async () => {
  const frames = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r)); };
  await frames();
  for (const n of document.querySelectorAll("#t .mermaid")) if (_mm.get(n)?.near && !files[`diagrams/${mmKey(_mm.get(n).src)}.mmz`]?.wait) await mmLoad(n);
  await new Promise((r) => setTimeout(r, 50));
  await frames();
});
const state = (i = 0) => page.evaluate((i) => {
  const n = document.querySelectorAll("#t .mermaid")[i], sv = n.querySelector("svg");
  return { pick: sv.dataset.pick, w: Math.round(sv.getBoundingClientRect().width), box: n.clientWidth, scrolls: n.scrollWidth > n.clientWidth + 1 };
}, i);
const pick = async (i) => (await state(i)).pick;
const resize = async (w) => { await page.evaluate((w) => { document.getElementById("t").style.width = w + "px"; }, w); await settle(); };
const after2 = () => page.evaluate(() => document.querySelector("#t h2").getBoundingClientRect().top);

test("the file name of a drawing carries a revision", async () => {
  const [key, old] = await page.evaluate((s) => [mmKey(s), cyrb53(s).toString(36)], FLOW);
  assert.notEqual(key, old);
  assert.match(key, /^[a-z0-9-]+$/);
});

test("each column takes the shortest view that keeps its text at full size", async () => {
  await mount([{ src: FLOW, views: [PHONE, READER, WIDE] }], 320);
  for (const [w, want] of [[320, "phone"], [358, "phone"], [588, "reader"], [760, "reader"], [900, "wide"], [1200, "wide"], [588, "reader"], [320, "phone"]]) {
    await resize(w);
    const s = await state();
    assert.deepEqual([s.pick, s.scrolls, s.w <= w], [want, false, true], `at ${w}`);
  }
  assert.equal(await page.evaluate(() => asked.length), 1);
});

test("a column a little narrower than its view still takes that view", async () => {
  await mount([{ src: FLOW, views: [view("phone", 358, 900), view("reader", 588, 500)] }], 558);
  assert.deepEqual(await state(), { pick: "reader", w: 558, box: 558, scrolls: false });
  assert.equal(await page.evaluate(() => document.querySelector("#t").getBoundingClientRect().left - document.querySelector("#t svg").getBoundingClientRect().left), 0);
  await resize(1200);
  assert.equal(await page.evaluate(() => document.querySelector("#t").getBoundingClientRect().left - document.querySelector("#t svg").getBoundingClientRect().left), 0);
});

test("with no view at full size the largest text wins", async () => {
  await mount([{ src: FLOW, views: [view("a", 600, 300), view("b", 900, 100)] }], 400);
  assert.equal(await pick(), "a");
});

test("a view that costs more than its height loses, before and after its file is here", async () => {
  const folded = { ...view("folded", 560, 300), cost: 700 };
  await mount([{ src: FLOW, views: [folded, view("plain", 400, 500)], wait: true }], 588);
  const shown = () => page.evaluate(() => { const n = document.querySelector("#t .mermaid"); return [n.dataset.mmVariant, n.querySelector("svg").viewBox.baseVal.width]; });
  assert.deepEqual(await shown(), ["1", 400]);
  await page.evaluate(() => { release.forEach((ok) => ok()); for (const f of Object.values(files)) delete f.wait; }); await settle();
  assert.deepEqual(await shown(), ["1", 400]);
  assert.equal(await pick(), "plain");
});

test("injectPrerendered mounts at once and tells which view shows", async () => {
  const got = await page.evaluate((asset) => {
    const col = document.createElement("div"), n = document.createElement("div");
    col.id = "t"; col.className = "md-body"; col.style.width = "900px"; n.className = "mermaid";
    col.append(n); document.body.prepend(col);
    injectPrerendered(n, asset);
    return [n.dataset.mmVariant, n.querySelector("svg").dataset.pick, typeof window.mmKey];
  }, asset([PHONE, READER, WIDE]));
  assert.deepEqual(got, ["2", "wide", "function"]);
});

test("across and down take a view of that direction", async () => {
  await mount([{ src: FLOW, views: [PHONE, READER, WIDE] }], 588);
  for (const [dir, want] of [["lr", "wide"], ["td", "reader"], ["auto", "reader"]]) {
    await page.evaluate((d) => { localStorage.setItem("sd_diagram_dir", d); applyDiagramDir(); }, dir);
    assert.equal(await pick(), want);
  }
});

test("across leaves a drawing without a direction as it is", async () => {
  await mount([{ src: FLOW, views: [view("a", 300, 300), view("b", 580, 200)] }], 588);
  await page.evaluate(() => { localStorage.setItem("sd_diagram_dir", "lr"); applyDiagramDir(); });
  assert.equal(await pick(), "b");
});

test("text stays at 11px and the box scrolls", async () => {
  await mount([{ src: FLOW, views: ONE }], 358);
  assert.deepEqual(await state(), { pick: "wide", w: 646, box: 358, scrolls: true });
});

test("a slow drag of the pane changes the view", async () => {
  await mount([{ src: FLOW, views: [PHONE, READER, WIDE] }], 900);
  for (let w = 880; w >= 720; w -= 20) await resize(w);
  assert.equal(await pick(), "reader");
});

test("fit goes under the floor and survives a resize", async () => {
  await mount([{ src: FLOW, views: ONE }], 358);
  await page.click("#t .mm-fit");
  assert.equal((await state()).w, 358);
  await resize(320);
  assert.equal((await state()).w, 320);
  await page.click("#t .mm-fit");
  assert.equal((await state()).w, 646);
});

test("the grip resizes by mouse and keys, and stops at the floor", async () => {
  await mount([{ src: FLOW, views: ONE }], 900);
  await page.focus("#t .mm-grip");
  await page.keyboard.press("ArrowLeft");
  assert.equal((await state()).w, 840);
  const g = await (await page.$("#t .mm-grip")).boundingBox();
  await page.mouse.move(g.x + 8, g.y + 8); await page.mouse.down(); await page.mouse.move(g.x - 700, g.y + 8, { steps: 4 }); await page.mouse.up();
  assert.equal((await state()).w, 646);
  assert.equal(await page.$(".mermaid-overlay"), null);
});

test("Enter on the diagram opens the zoom view, Enter on Fit does not", async () => {
  await mount([{ src: FLOW, views: ONE }], 358);
  await page.focus("#t .mm-fit"); await page.keyboard.press("Enter");
  assert.equal(await page.$(".mermaid-overlay"), null);
  await page.focus("#t .mermaid"); await page.keyboard.press("Enter");
  assert.ok(await page.$(".mermaid-overlay"));
  await page.keyboard.press("Escape");
  assert.equal(await page.$(".mermaid-overlay"), null);
});

test("text has the same width in the reader, in the zoom view and in the build", async () => {
  await mount([{ src: FLOW, views: [READER] }], 588);
  const got = await page.evaluate(() => {
    const len = (root) => root.querySelector("text").getComputedTextLength();
    const n = document.querySelector("#t .mermaid");
    openMermaidZoom(n);
    const o = document.querySelector(".mermaid-overlay"), out = [len(n), len(o), DIA_kit.measure("write to the log", 15, 500)];
    o._close();
    return out;
  });
  for (const w of got) assert.ok(Math.abs(w - got[0]) < 0.3, got.join());
});

test("nothing moves when a drawing arrives", async () => {
  for (const width of [320, 358, 588, 760, 900, 1200]) {
    for (const views of [ONE, [PHONE, READER, WIDE]]) {
      const src = `${FLOW}\n%% ${width} ${views.length}`;
      await mount([{ src, views, wait: true }], width);
      assert.equal(await pick(), undefined, "it waits for its file");
      const top = await after2();
      await page.evaluate(() => { release.forEach((ok) => ok()); for (const f of Object.values(files)) delete f.wait; }); await settle();
      assert.ok(await pick());
      assert.equal(await after2(), top, `at ${width}`);
      await page.evaluate(() => document.getElementById("t").remove());
    }
  }
});

test("the room changes with the column before the drawing is there", async () => {
  await mount([{ src: FLOW, views: [PHONE, READER, WIDE], wait: true }], 358);
  const height = () => page.evaluate(() => Math.round(document.querySelector("#t .mermaid svg").getBoundingClientRect().height));
  assert.equal(await height(), 900);
  await resize(900);
  assert.equal(await height(), 220);
});

test("a diagram far from the screen is not fetched, and a resize only changes its room", async () => {
  await mount([{ src: FLOW, views: [PHONE, WIDE] }, { src: FLOW + "\n%% far", views: [PHONE, WIDE], gap: 5000 }], 900);
  assert.equal(await page.evaluate(() => asked.length), 1);
  await page.evaluate(() => document.querySelectorAll("#t .mermaid")[1].scrollIntoView()); await settle();
  assert.equal(await pick(1), "wide");
  await page.evaluate(() => scrollTo(0, 0)); await settle();
  await resize(358);
  assert.equal(await pick(0), "phone");
  assert.equal(await pick(1), undefined);
  await page.evaluate(() => document.querySelectorAll("#t .mermaid")[1].scrollIntoView()); await settle();
  assert.equal(await pick(1), "phone");
  assert.equal(await page.evaluate(() => asked.length), 2);
});

test("a contents jump lands on its heading without loading the drawings before it", async () => {
  await mount(Array.from({ length: 12 }, (_, i) => ({ src: `${FLOW}\n%% ${i}`, views: [PHONE, READER, WIDE] })), 358);
  const early = await page.evaluate(() => asked.length);
  await page.evaluate(() => { const t = document.getElementById("t"); t.lastChild.id = "end"; t.insertAdjacentHTML("beforeend", '<div style="height: 3000px"></div>'); return scrollToHeading(t, "end"); });
  await settle();
  assert.ok(Math.abs(await after2()) < 200, `heading at ${await after2()}`);
  const top = await after2();
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(await after2(), top);
  assert.ok(await page.evaluate(() => asked.length) < 12, `${early} at first`);
});

test("without a sizes file the drawings still show", async () => {
  await mount([{ src: FLOW, views: [PHONE, READER, WIDE] }], 588, { reserve: false });
  assert.equal(await pick(), "reader");
});

test("a block without a drawing, or with an old one, shows its text", async () => {
  for (const old of [undefined, { v: 1, svg0: "<svg></svg>", d0: [9, 9] }]) {
    await mount([{ src: "flowchart LR\n  a[<b>One</b>] --> b", asset: old }], 588);
    const got = await page.evaluate(() => ({ code: document.querySelector("#t pre code").textContent, line: document.querySelector("#t .mm-fail").textContent, svg: document.querySelectorAll("#t svg").length }));
    assert.deepEqual(got, { code: "flowchart LR\n  a[<b>One</b>] --> b", line: "The drawing for this diagram is missing. This is its source.", svg: 0 });
    await page.evaluate(() => document.getElementById("t").remove());
  }
});

test("a drawing waits for the symbol font, and shows without it when the font fails", async () => {
  const got = await page.evaluate(async (src, body) => {
    files[`diagrams/${mmKey(src)}.mmz`] = { body };
    const face = [...document.fonts].find((f) => f.unicodeRange !== "U+0-10FFFF");
    const asked = [];
    let fail, done = false;
    document.fonts.load = (font, text) => { asked.push([font, text]); return new Promise((_, no) => { fail = no; }); };
    try {
      const asset = loadDiagramAsset(src).then((a) => { done = true; return a; });
      await new Promise((r) => setTimeout(r, 200));
      const early = done;
      fail?.(new Error("offline"));
      return { early, views: (await asset).views.length, font: asked[0]?.[0], covered: face.unicodeRange.includes(`U+${asked[0]?.[1].codePointAt(0).toString(16).toUpperCase()}`) };
    } finally { delete document.fonts.load; }
  }, FLOW, asset(ONE));
  assert.deepEqual(got, { early: false, views: 1, font: "1em Archivo", covered: true });
});

test("the app has no Mermaid engine", async () => {
  const src = await page.evaluate(() => fetch("app.js").then((r) => r.text()));
  assert.doesNotMatch(src, /mermaid\.min\.js|npm\/mermaid|mermaid\.initialize|__mmBuildVariants|ensureMermaid/);
});
