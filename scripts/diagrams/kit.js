// Picks the drawer for a block, and holds the colours, text and logos that the drawers share.
(() => {
  const FONT = "Archivo, system-ui, sans-serif";
  const SPACE = 1;   // word spacing in px
  // The solid colour of a chart mark, the angle on the colour wheel, and the colour that a box is mixed from.
  const HUES = {
    blue: ["#6aa5d0", 207, "#4aa8ee"], green: ["#6db07c", 95, "#4fc06a"], orange: ["#dd9460", 29, "#ff7a1f"], gold: ["#dcb566", 39, "#f5b800"],
    purple: ["#9585c6", 286, "#9b78f0"], red: ["#cf6c84", 355, "#f0446f"], teal: ["#93bdb5", 187, "#5fd6c4"],
  };
  const INK = {
    neutral: "#1b2947", onHue: "#000000", onNeutral: "#ffffff", ground: "#000000",
    edge: "#6b7893", edgeLabel: "#c9d3e4", groupTitle: "#a3afc6", groups: ["#0c1322", "#131d33"],
  };

  const bytes = (hex) => hex.match(/\w\w/g).map((x) => parseInt(x, 16));
  const mix = (a, b, share) => `#${bytes(a).map((v, i) => Math.round(v * share + bytes(b)[i] * (1 - share)).toString(16).padStart(2, "0")).join("")}`;

  // The colours of a box: a dark tint, its edge, the title, and the lines below the title.
  function tint(hue) {
    const base = HUES[hue]?.[2] || "#8d9ab4", dark = "#0a0f1a";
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
    box.innerHTML = String(label ?? "").replace(/ﬂ°°/g, "&#").replace(/ﬂ°/g, "&").replace(/¶ß/g, ";")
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

  // Lines no wider than max, of even length. Only a word wider than max is split, at its punctuation.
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
    return s.split("\n").flatMap((par) => {
      const words = par.split(/\s+/).flatMap((w) => measure(w, size, weight) <= max ? [{ text: w }]
        : w.split(/(?<=[^\p{L}\p{N}])(?=[\p{L}\p{N}])|(?<=\p{Ll})(?=\p{Lu})/u).map((text, i) => ({ text, glue: i > 0 })));
      const lines = fill(words, max);
      let lo = 0, hi = Math.max(...lines.map((l) => measure(l, size, weight)));
      if (lines.length > 1) while (hi - lo > 2) {
        const mid = (lo + hi) / 2, trial = fill(words, mid);
        if (trial.length > lines.length || trial.some((l) => measure(l, size, weight) > mid)) lo = mid; else hi = mid;
      }
      return fill(words, hi + 0.01);
    });
  }

  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const num = (v) => +v.toFixed(1);
  const lead = (size) => Math.round(size * 1.4);

  // The root of every drawing. It holds the defaults that text() leaves out.
  const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(w)} ${Math.ceil(h)}" font-family="${FONT}" font-size="15" font-weight="500" word-spacing="${SPACE}" text-anchor="middle">${body}</svg>`;

  // Lines of text centred on y. lines.drop holds an extra distance down for each line. From line lines.title on, the text is detail.
  function text(lines, x, y, size, fill, { weight = 400, anchor = "middle", attrs = "", detail } = {}) {
    const drop = (i) => i * lead(size) + (lines.drop?.[i] || 0), top = y - drop(lines.length - 1) / 2 + size * 0.35, at = (i) => `x="${num(x)}" y="${num(top + drop(i))}"`;
    const own = [attrs, size !== 15 && `font-size="${size}"`, weight !== 500 && `font-weight="${weight}"`, anchor !== "middle" && `text-anchor="${anchor}"`,
      lines.length === 1 && at(0), fill && `fill="${fill}"`].filter(Boolean).join(" ");
    return `<text ${own}>${lines.length === 1 ? esc(lines[0]) : lines.map((l, i) => `<tspan ${at(i)}${detail && i >= lines.title ? ` fill="${detail}" font-weight="400"` : ""}>${esc(l)}</tspan>`).join("")}</text>`;
  }

  // One arrow head for all the lines of a colour. The line ends 5px before its tip.
  const arrow = (id, color) => `<marker id="${id}" orient="auto-start-reverse" markerUnits="userSpaceOnUse" overflow="visible"><path d="M-2-3.8L5 0L-2 3.8z" fill="${color}"/></marker>`;

  const packs = {};
  async function icon(name, x, y, size, prefix, ground) {
    const [pack, key] = name.split(":");
    packs[pack] ??= fetch(`vendor/icons-${pack}.json`).then((r) => { if (!r.ok) throw new Error(`no icon pack ${pack}`); return r.json(); });
    const set = await packs[pack], art = set.icons[key] || set.icons[set.aliases?.[key]?.parent];
    if (!art) return null;
    const wide = art.width || set.width || 16, tall = art.height || set.height || 16, ratio = Math.sqrt(wide / tall);
    const side = size * Math.min(1, 1.2 / Math.max(ratio, 1 / ratio)), w = side * ratio, h = side / ratio;   // equal area for every logo, up to 1.2 times the size
    const { body, color } = DIA_logoArt(name, art.body, ground);
    const own = body.replace(/\bid="([^"]+)"/g, `id="${prefix}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`)
      .replace(/href="#([^"]+)"/g, `href="#${prefix}$1"`).replace(/currentColor/g, color || (ground === "#ffffff" ? INK.neutral : INK.onNeutral));
    return `<svg x="${num(x - w / 2)}" y="${num(y - h / 2)}" width="${num(w)}" height="${num(h)}" viewBox="0 0 ${wide} ${tall}">${own}</svg>`;
  }

  window.DIA_kit = { tint, parse, FONT, HUES, INK, hueOf, plain, measure, wrap, svg, text, arrow, icon, esc, lead, num };
})();
