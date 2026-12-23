// Picks the drawer for a block, and holds the colours, text and pictures that the drawers share.
(() => {
  const FONT = "Archivo, system-ui, sans-serif";
  const SPACE = 1;   // word spacing in px
  // The colour of a hue, and the angle on the colour wheel that authors give it.
  const HUES = { blue: ["#5fb2f5", 207], green: ["#58c987", 95], orange: ["#ff9550", 29], gold: ["#ffc94d", 39], purple: ["#a18cff", 286], red: ["#ff6f91", 355], teal: ["#54cfc4", 187] };
  const INK = {
    neutral: "#1b2947", onHue: "#000000", onNeutral: "#ffffff", ground: "#000000", plain: "#a9b8d6",
    edge: "#66748f", head: "#aab7d0", edgeLabel: "#c4cede", detail: "#9aa7bf", groupTitle: "#a3afc6", groups: ["#0b0f17", "#131a26"],
  };

  const bytes = (hex) => hex.match(/\w\w/g).map((x) => parseInt(x, 16));
  const mix = (a, b, share) => `#${bytes(a).map((v, i) => Math.round(v * share + bytes(b)[i] * (1 - share)).toString(16).padStart(2, "0")).join("")}`;

  // The colours of a box: a dark tint, its edge, the title, and the lines below the title.
  function tint(hue) {
    const base = HUES[hue]?.[0] || INK.plain, dark = "#0a0f1a";
    return { fill: mix(base, dark, 0.17), edge: mix(base, dark, 0.5), title: mix(base, "#ffffff", 0.3), detail: mix(mix(base, "#ffffff", 0.45), dark, 0.78) };
  }

  window.DIA_draw = async (src, options) => window[`DIA_${await family(src)}`](src, options);
  window.DIA_model = async (src) => window[`DIA_${await family(src)}Model`](src);

  let last = {};   // one source is drawn at several widths in a row. Keep only the type: reading a timeline changes its parsed data
  async function family(src) {
    if (last.src !== src) last = { src, type: (await parse(src)).type };
    const { type } = last;
    return /^(flowchart|state|class)/.test(type) ? "graph" : type === "sequence" ? "sequence" : "chart";
  }

  const parse = (src) => window.mermaid.mermaidAPI.getDiagramFromText(src);

  // The palette hue of a list of CSS declarations. A dark or grey fill takes the hue of its stroke.
  function hueOf(styles) {
    const css = styles.join(";");
    for (const key of ["fill", "stroke"]) {
      const hue = near([...css.matchAll(new RegExp(`(?:^|;)\\s*${key}:\\s*#(\\w{6})\\b`, "g"))].at(-1)?.[1]);
      if (hue) return hue;
    }
    return "neutral";
  }

  function near(hex) {
    if (!hex) return null;
    const [r, g, b] = hex.match(/../g).map((x) => parseInt(x, 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, light = (max + min) / 2;
    if (light < 0.35 || d / (1 - Math.abs(2 * light - 1)) < 0.25) return null;
    const at = 60 * (max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
    const gap = (h) => Math.abs(((at - h + 540) % 360) - 180);
    return Object.keys(HUES).sort((x, y) => gap(HUES[x][1]) - gap(HUES[y][1]))[0];
  }

  // Mermaid swaps #quot; for markers before it parses, so a label needs them swapped back.
  function plain(label) {
    const box = document.createElement("textarea");
    box.innerHTML = String(label ?? "").replace(/&?ﬂ°°/g, "&#").replace(/ﬂ°/g, "&").replace(/¶ß/g, ";")
      .replace(/\s*(<br\s*\/?>|\\n|\n)\s*/gi, "\n")
      .replace(/^[─━—-]{4,}$/gm, "")
      .replace(/<\/?(b|i|u|em|strong|code|small|span|sub|sup)(\s[^>]*)?>/gi, "").replace(/</g, "&lt;");
    return box.value.trim();
  }

  // The second line holds the unicode-range of symbols.woff2 in ui.css.
  const NO_GLYPH = new RegExp("[^\\x20-\\x7e\\xa0-\\xffıŒœ–—‘-‚“-„•…′″‹›€™↑↓−"
    + "\u0177\u0391-\u03a1\u03a3-\u03c9\u1d40\u1d62\u2016\u2070\u2074-\u207b\u207f-\u2089\u2096\u2099\u209c\u2190\u2192\u2194\u21a6\u21d0\u21d2\u21d4\u2200\u2202-\u2203\u2205\u2207-\u2209\u220f\u2211\u221a\u221d-\u221e\u2223\u2227-\u222b\u2248\u2260-\u2261\u2264-\u2265\u2282\u2286\u2295\u2297\u2299\u2308-\u230b\u25a0-\u25a1\u25b2\u25b6\u25bc\u25c0\u25cb\u25cf\u2605\u2713\u2717\u2c7c]", "gu");
  let pen;
  function measure(s, size, weight = 400) {
    pen ??= document.createElement("canvas").getContext("2d");
    const font = `${weight} ${size}px ${FONT}`;
    if (pen.set !== font) { pen.font = pen.set = font; pen.wordSpacing = `${SPACE}px`; }   // setting a font is slower than the measurement
    const lost = s.match(NO_GLYPH)?.length || 0;
    return pen.measureText(lost ? s.replace(NO_GLYPH, "") : s).width + lost * size * 1.05;
  }

  // The places to split a word that is wider than its line, the best first. Inside a name is the last one.
  const SPLITS = [/(?<=[^.\s]\.)(?=[\p{L}\p{N}])/u, /(?<=.[(,])(?=[\p{L}\p{N}])/u, /(?<=.[^\p{L}\p{N}])(?=[\p{L}\p{N}])/u, /(?<=\p{Ll})(?=\p{Lu})/u];

  const AMOUNT = /(^|\s)([~<>≤≥+-]?\d[\d.,]*[kKMB]?) (?=(ns|us|µs|ms|s|sec|min|h|days?|hours?|minutes?|seconds?|[KMGT]i?B|kB|px|rps|RPS|QPS|req\/s)\b)/g;   // a number stays with its unit
  // Lines no wider than max, of even length. A dot between two words goes where the line breaks. torn: the widths of the names that are split, deep: how many of them split at another place than a dot.
  function wrap(s, size, max, weight = 400) {
    const fill = (words, room) => {
      const lines = [];
      for (const { text, glue } of words) {
        const last = lines.at(-1), joined = last === undefined ? text : last + (glue ? "" : " ") + text;
        if (last !== undefined && measure(joined, size, weight) <= room) lines[lines.length - 1] = joined;
        else lines.push(text);
      }
      return lines;
    };
    const torn = [];
    let deep = 0;
    const split = (w, level) => {
      const wide = measure(w, size, weight);
      if (wide <= max || level === SPLITS.length) return [w];
      const parts = w.split(SPLITS[level]);
      if (parts.length > 1) { torn.push(Math.ceil(wide)); deep += level > 0; }
      return parts.flatMap((p) => split(p, level + 1));
    };
    const all = s.split("\n").flatMap((par) => {
      const kept = par.replace(AMOUNT, "$1$2\u00a0").replace(/(\p{Lu}\p{L}*) (?=\d{1,2}(?!\S))/gu, "$1\u00a0").replace(/^(\d{1,2}[.)]) /, "$1\u00a0").split(/[^\S\u00a0]+/).flatMap((w) => (measure(w, size, weight) > max ? w.split("\u00a0") : [w.replaceAll("\u00a0", " ")]));
      const words = kept.flatMap((w) => split(w, 0).map((text, i) => ({ text, glue: i > 0 })));
      const lines = fill(words, max);
      let lo = 0, hi = Math.max(...lines.map((l) => measure(l, size, weight)));
      if (lines.length > 1) while (hi - lo > 2) {
        const mid = (lo + hi) / 2, trial = fill(words, mid);
        if (trial.length > lines.length || trial.some((l) => measure(l, size, weight) > mid)) lo = mid; else hi = mid;
      }
      const even = fill(words, hi + 0.01);
      return par.includes("=") ? even : even.map((l, i) => l.replace(i ? /^[·•] ?/ : "", "").replace(even[i + 1] ? / ?[·•]$/ : "", "")).filter(Boolean);
    });
    return Object.assign(all, { torn, deep });
  }

  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const num = (v) => +v.toFixed(1);
  const lead = (size) => Math.round(size * 1.4);

  // The root of every drawing. It holds the defaults that text() leaves out.
  const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(w)} ${Math.ceil(h)}" font-family="${FONT}" font-size="15" font-weight="500" word-spacing="${SPACE}" text-anchor="middle">${body}</svg>`;

  // Lines of text centred on y. lines.drop holds an extra distance down for each line.
  function text(lines, x, y, size, fill, { weight = 400, anchor = "middle", attrs = "" } = {}) {
    const drop = (i) => i * lead(size) + (lines.drop?.[i] || 0), top = y - drop(lines.length - 1) / 2 + size * 0.35, at = (i) => `x="${num(x)}" y="${num(top + drop(i))}"`;
    const own = [attrs, size !== 15 && `font-size="${size}"`, weight !== 500 && `font-weight="${weight}"`, anchor !== "middle" && `text-anchor="${anchor}"`,
      lines.length === 1 && at(0), fill && `fill="${fill}"`].filter(Boolean).join(" ");
    return `<text ${own}>${lines.length === 1 ? esc(lines[0]) : lines.map((l, i) => `<tspan ${at(i)}>${esc(l)}</tspan>`).join("")}</text>`;
  }

  // A head is a little brighter than its line.
  const headInk = (hue) => (hue ? mix(HUES[hue][0], "#ffffff", 0.75) : INK.head);
  // One arrow head for all the lines of a colour. The line ends 5px before its tip.
  const arrow = (id, hue) => `<marker id="${id}" orient="auto-start-reverse" markerUnits="userSpaceOnUse" overflow="visible"><path d="M-3-4.6L5 0L-3 4.6z" fill="${headInk(hue)}"/></marker>`;

  const packs = {};
  const load = (pack) => packs[pack] ??= fetch(`vendor/icons-${pack}.json`).then((r) => { if (!r.ok) throw new Error(`no icon pack ${pack}`); return r.json(); });

  // A scene, or an icon of the Phosphor duotone set. Its colour comes from the element that uses it.
  async function picture(name) {
    if (name.startsWith("scene:")) return DIA_scene(name.slice(6));
    const art = (await load("ph")).icons[`${name}-duotone`];
    return art ? { w: 48, h: 48, box: "0 0 256 256", body: art.body.replace(/opacity="\.2"/g, 'opacity=".32"') } : null;
  }

  async function icon(name, x, y, size, prefix, ground) {
    const [pack, key] = name.split(":"), set = await load(pack), art = set.icons[key] || set.icons[set.aliases?.[key]?.parent];
    if (!art) return null;
    const wide = art.width || set.width || 16, tall = art.height || set.height || 16, ratio = Math.sqrt(wide / tall);
    const side = size * Math.min(1, 1.2 / Math.max(ratio, 1 / ratio)), w = side * ratio, h = side / ratio;   // equal area for every logo, up to 1.2 times the size
    const { body, color } = DIA_logoArt(name, art.body, ground);
    const own = body.replace(/\bid="([^"]+)"/g, `id="${prefix}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`)
      .replace(/href="#([^"]+)"/g, `href="#${prefix}$1"`).replace(/currentColor/g, color || (ground === "#ffffff" ? INK.neutral : INK.onNeutral));
    return `<svg x="${num(x - w / 2)}" y="${num(y - h / 2)}" width="${num(w)}" height="${num(h)}" viewBox="0 0 ${wide} ${tall}">${own}</svg>`;
  }

  const inRow = (a, b) => Math.abs(a - b) < 40;   // the middles of two nodes that stand in one row

  // True when the links from one node leave the line that they share in the order of the list, also when their nodes stand in several rows.
  // links: { id, at: the middle of the end node, path: the corners from the common node on }
  function branched(links) {
    const same = (a, b) => Math.abs(a - b) < 1.5;
    const all = links.map(({ id, at, path: p }) => {
      const k = same(p[0][0], p[1][0]) ? 0 : 1;   // the axis of the shared line
      return { id, k, at, straight: p.length < 3, runs: p.length < 3 ? [{ at: p[0][k] }] : p.slice(1).flatMap((q, i) => (same(q[1 - k], p[i][1 - k]) && !same(q[k], p[i][k]) ? [{ level: q[1 - k], at: q[k] }] : [])) };
    });
    const trunk = (b) => { const row = all.filter((o) => o.k === b.k && inRow(o.at[1 - b.k], b.at[1 - b.k])); return row.length > 1 && row.every((o) => same(o.runs[0].at, b.runs[0].at)); };   // a whole row on one line
    const free = (a, b) => a.id === b.id || (!inRow(a.at[1 - a.k], b.at[1 - a.k]) && (trunk(a) || trunk(b))) || a.k !== b.k || Math.abs(a.at[1 - a.k] - b.at[1 - a.k]) > 200 || (a.straight && b.at[1 - a.k] < a.at[1 - a.k] - 24) || (b.straight && a.at[1 - a.k] < b.at[1 - a.k] - 24);   // a straight link meets only those that go past its node
    return all.every((a, i) => all.slice(i + 1).every((b) => free(a, b) || a.runs.every((r) => b.runs.every((q) => !(a.straight || b.straight || same(r.level, q.level)) || r.at < q.at + 2))));
  }

  window.DIA_kit = { inRow, branched, tint, parse, picture, HUES, INK, hueOf, plain, measure, wrap, svg, text, arrow, headInk, icon, esc, lead, num };
})();
