// Draws a sequence diagram: columns as wide as their labels need, then one row per step.
(() => {
  const { INK, HUES, tint, parse, plain, measure, wrap, svg, text, arrow, headInk, esc, lead, num } = window.DIA_kit;

  const NODE = 15, SMALL = 13, ROW = lead(SMALL);
  const PLATE = { x: 14, y: 11, r: 10 };
  const NOTE = { x: 12, y: 8, r: 8, over: 18 };
  const FRAME = { x: 14, y: 10, r: 12 };
  const LOOP = { w: 24, h: 20 };
  const DISC = 10, BAR = 4, HEAD = 5, GAP = 12, TALL = 700;
  const TURN = ["blue", "teal", "purple", "orange", "gold", "green"];   // the colours of the actors in order. Red is for a lost message
  const NOTED = { fill: "#131d33", edge: INK.neutral };
  const BARS = "#46587f";

  const SIGNALS = {
    SOLID: ["solid", "none", "arrow"], DOTTED: ["dotted", "none", "arrow"],
    SOLID_CROSS: ["solid", "none", "cross"], DOTTED_CROSS: ["dotted", "none", "cross"],
    SOLID_POINT: ["solid", "none", "open"], DOTTED_POINT: ["dotted", "none", "open"],
    SOLID_OPEN: ["solid", "none", "none"], DOTTED_OPEN: ["dotted", "none", "none"],
    BIDIRECTIONAL_SOLID: ["solid", "arrow", "arrow"], BIDIRECTIONAL_DOTTED: ["dotted", "arrow", "arrow"],
  };
  const SECTIONS = { ALT_ELSE: "else", PAR_AND: "and", CRITICAL_OPTION: "option" };
  const PLACES = ["left", "right", "over"];

  // Column plans from tight to one line per label: the least column, the most lines of a label and of a note,
  // and the widest word, text, name and outer edge. A drawing takes the widest mix that fits.
  const PLANS = [
    { column: 60, label: 6, note: 9, word: 84, most: 110, name: 84, edge: 104 },
    { column: 84, label: 3, note: 5, word: 190, most: 190, name: 132, edge: 160 },
    { column: 112, label: 2, note: 3, word: 200, most: 260, name: 132, edge: 220 },
    { column: 160, label: 1, note: 2, word: 260, most: 360, name: 132, edge: 300 },
  ];
  const WHOLE = [[190, 160], [190, 104], [130, 104], [105, 104], [PLANS[0].word, PLANS[0].edge]];   // the widest word and the outer edge of the tightest plan, the best first
  const LEAST = 11 / SMALL;   // the reader may shrink a drawing until its small text is 11px

  window.DIA_sequence = async (src, { width, id }) => {
    const model = await read(src);
    if (!model) return null;
    const plans = PLANS.map((p) => ({ ...p, gaps: gaps(model, p) }));
    const at = (t, near) => {
      const k = Math.min(Math.floor(t), PLANS.length - 2), a = plans[k], b = plans[k + 1], mix = (x, y) => x + (y - x) * (t - k);
      return place(model, { gaps: a.gaps.map((g, i) => mix(g, b.gaps[i])), edge: mix(a.edge, b.edge), name: a.name, near });
    };
    let lo = 0, hi = PLANS.length - 1, best = at(hi);
    if (best.w > width) {
      for (const [word, edge] of WHOLE) {   // small text before a name in two pieces
        const plan = { ...PLANS[0], word, edge };
        plans[0] = { ...plan, gaps: gaps(model, plan) };
        best = at(lo);
        if (best.w * LEAST <= width) break;
      }
      if (best.w * LEAST > width) best = at(1, width);
      else if (best.w <= width) while (hi - lo > 0.02) {
        const mid = (lo + hi) / 2, trial = at(mid);
        if (trial.w <= width) { lo = mid; best = trial; } else hi = mid;
      }
    }
    return paint(model, best, id);
  };

  window.DIA_sequenceModel = async (src) => {
    const model = await read(src);
    if (!model) return null;
    const { steps, ...lists } = model;
    return { ...lists, frames: lists.frames.map((f) => ({ ...f, labels: f.labels.filter(Boolean) })) };
  };

  // The parsed block as lists, and as steps in source order. Null when it holds a construct that is not drawn.
  async function read(src) {
    const { db } = await parse(src);
    if (db.getBoxes().length || db.getCreatedActors().size || db.getDestroyedActors().size || db.getDiagramTitle()) return null;
    const names = Object.fromEntries(Object.entries(db.LINETYPE).map(([name, n]) => [n, name]));
    const said = (s) => plain(s).replace(/^"([^"]*)"$/, "$1");   // Mermaid keeps the quotes of a sequence label
    const actors = [...db.getActors().values()].map((a) => ({ id: a.name, label: said(a.description), person: a.type === "actor" }));
    const messages = [], notes = [], frames = [], steps = [], open = [];
    let count = null;
    for (const m of db.getMessages()) {
      const name = names[m.type], label = typeof m.message === "string" ? said(m.message) : "";
      const start = /^(LOOP|ALT|OPT|PAR|RECT|CRITICAL|BREAK)_START$/.exec(name);
      if (SIGNALS[name] && !m.centralConnection) {
        const [line, start, end] = SIGNALS[name];
        steps.push({ kind: "message", i: messages.length });
        messages.push({ from: m.from, to: m.to, label, line, start, end, number: count ? String(count.next) : null });
        if (count) count.next += count.step;
      } else if (name === "NOTE") {
        steps.push({ kind: "note", i: notes.length });
        notes.push({ label, place: PLACES[m.placement], actors: [...new Set([m.from, m.to])] });
      } else if (name === "AUTONUMBER") {
        const { start = count?.next ?? 1, step = 1, visible } = m.message;
        count = visible ? { next: start, step } : null;
      } else if (name === "ACTIVE_START" || name === "ACTIVE_END") {
        steps.push({ kind: name === "ACTIVE_START" ? "on" : "off", actor: m.from });
      } else if (start) {
        const kind = start[1].toLowerCase();
        open.push(frames.length);
        steps.push({ kind: "open", i: frames.length, word: kind });
        frames.push({ kind, labels: kind === "rect" ? [] : [label], first: messages.length, last: -1 });
      } else if (SECTIONS[name]) {
        const i = open.at(-1);
        steps.push({ kind: "section", i, word: SECTIONS[name], part: frames[i].labels.length });
        frames[i].labels.push(label);
      } else if (/_END$/.test(name)) {
        frames[open.at(-1)].last = messages.length - 1;
        steps.push({ kind: "close", i: open.pop() });
      } else return null;
    }
    return { actors, messages, notes, frames, steps };
  }

  // The space between neighbouring columns that one plan asks for.
  function gaps({ actors, messages, notes }, plan) {
    const plates = actors.map((a) => plate(a, plan.name)), order = new Map(actors.map((a, i) => [a.id, i]));
    const out = plates.slice(1).map((p, i) => Math.max(plan.column, (plates[i].w + p.w) / 2 + 8));
    const needs = [];
    for (const m of messages) {
      const w = fit(m.label, plan.label, plan);
      const [i, j] = [order.get(m.from), order.get(m.to)].sort((a, b) => a - b);
      needs.push(i === j ? [i, i + 1, w + LOOP.w + 2 * GAP] : [i, j, w + 2 * GAP + (m.number ? DISC : 0)]);
    }
    for (const n of notes) {
      const w = fit(n.label, plan.note, plan) + 2 * NOTE.x;
      const [i, j = i] = n.actors.map((a) => order.get(a)).sort((a, b) => a - b);
      if (i !== j) needs.push([i, j, w - 2 * NOTE.over]);
      else if (n.place === "over") needs.push([i - 1, i, w / 2 + GAP], [i, i + 1, w / 2 + GAP]);
      else needs.push(n.place === "left" ? [i - 1, i, w + 2 * GAP] : [i, i + 1, w + 2 * GAP]);
    }
    needs.sort((a, b) => a[1] - a[0] - (b[1] - b[0]));
    for (const [i, j, w] of needs) {
      if (i < 0 || j > out.length) continue;
      const short = w - out.slice(i, j).reduce((a, b) => a + b, 0);
      for (let k = i; k < j && short > 0; k++) out[k] += short / (j - i);
    }
    return out;
  }

  function plate(a, most) {
    const numbered = a.label.match(/\S+ \d{1,2}(?!\S)/g) || [];   // "Participant 1" stays on one line
    const lines = wrap(a.label, NODE, Math.max(most, Math.min(120, wide(numbered, NODE, 500) + 1)), 500), glyph = a.person ? 24 : 0;
    return { lines, glyph, w: Math.max(56, wide(lines, NODE, 500) + glyph + 2 * (most < 100 ? 9 : PLATE.x)), h: lines.length * lead(NODE) + 2 * PLATE.y };
  }

  const wide = (lines, size, weight) => Math.max(0, ...lines.map((l) => measure(l, size, weight)));

  // The least width that holds a label in this many lines. It splits a word only when the word is wider than `word`.
  const fits = new Map();
  function fit(label, lines, { word, most }) {
    const key = `${lines} ${word} ${most} ${label}`;
    if (!fits.has(key)) {
      const own = label.split("\n"), count = Math.max(lines, own.length);
      const least = Math.max(40, Math.min(word, wide(label.split(/\s+/), SMALL)));
      const max = Math.max(least, Math.min(most, wide(own, SMALL)));
      let w = least;
      while (w < max && wrap(label, SMALL, w).length > count) w = Math.min(max, w * 1.08);
      fits.set(key, wide(wrap(label, SMALL, w + 0.5), SMALL));
    }
    return fits.get(key);
  }

  // Column positions, and the lines and left and right edges of every step.
  function place({ actors, messages, notes, frames, steps }, { gaps, edge, name, near }) {
    const xs = [0], plates = actors.map((a) => plate(a, name));
    gaps.forEach((g) => xs.push(xs.at(-1) + g));
    const col = new Map(actors.map((a, i) => [a.id, i])), open = [];
    let x0 = Infinity, x1 = -Infinity;
    const grow = (b) => {
      const o = open.at(-1);
      if (o) { o.x0 = Math.min(o.x0, b.x0); o.x1 = Math.max(o.x1, b.x1); }
      x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1);
      return b;
    };
    plates.forEach(({ w }, i) => { x0 = Math.min(x0, xs[i] - w / 2); x1 = Math.max(x1, xs[i] + w / 2); });

    const rows = steps.map((s) => {
      if (s.kind === "message") {
        const m = messages[s.i], a = xs[col.get(m.from)], b = xs[col.get(m.to)], disc = m.number ? DISC : 0;
        if (a === b) {
          const room = (xs[col.get(m.from) + 1] ?? Infinity) - a - LOOP.w - 2 * GAP + 0.5;
          const lines = wrap(m.label, SMALL, Math.min(room, edge)), at = a + LOOP.w + GAP;
          return grow({ lines, x0: a - 8 - disc, x1: at + wide(lines, SMALL), at });
        }
        const lines = m.label ? wrap(m.label, SMALL, Math.abs(b - a) - 2 * GAP - disc + 0.5) : [];
        const side = Math.sign(b - a), half = wide(lines, SMALL) / 2;
        // In a drawing that scrolls, the middle of a long line can be out of sight, so its text starts at the left end.
        const at = near && Math.abs(b - a) > near / 2 ? Math.min(a, b) + half + GAP + (a < b ? disc : 0) : (a + b + side * disc) / 2;
        return grow({ lines, x0: Math.min(a, b) - 8 - (a < b ? disc : 0), x1: Math.max(a, b) + 8 + (a > b ? disc : 0), at });
      }
      if (s.kind === "note") {
        const n = notes[s.i], [i, j = i] = n.actors.map((a) => col.get(a)).sort((a, b) => a - b);
        const left = xs[i] - (xs[i - 1] ?? -Infinity), right = (xs[i + 1] ?? Infinity) - xs[i];
        const most = i !== j ? xs[j] - xs[i] + 2 * NOTE.over : n.place === "over" ? 2 * Math.min(left, right, edge / 2 + GAP + NOTE.x) - 2 * GAP : Math.min(n.place === "left" ? left : right, edge + 2 * (GAP + NOTE.x)) - 2 * GAP;
        const lines = wrap(n.label, SMALL, most - 2 * NOTE.x + 0.5), w = i !== j ? most : wide(lines, SMALL) + 2 * NOTE.x;
        const at = n.place === "over" ? (xs[i] + xs[j]) / 2 : n.place === "left" ? xs[i] - GAP - w / 2 : xs[i] + GAP + w / 2;
        const text = near && w > near ? at - w / 2 + NOTE.x + wide(lines, SMALL) / 2 : at;
        return grow({ lines, at: text, x0: at - w / 2, x1: at + w / 2 });
      }
      if (s.kind === "open") open.push({ x0: Infinity, x1: -Infinity, titles: [] });
      if (s.kind === "open" || s.kind === "section") {
        const row = { word: measure(s.word, SMALL, 500), label: frames[s.i].labels[s.part ?? 0] ?? "" };
        open.at(-1).titles.push(row);
        row.frame = open.at(-1);
        return row;
      }
      if (s.kind !== "close") return {};
      const f = open.pop(), need = Math.max(...f.titles.map((t) => t.word + 8 + fit(t.label, 2, { word: 84, most: 200 })));
      f.x0 -= FRAME.x;
      f.x1 = Math.max(f.x1 + FRAME.x, f.x0 + 2 * FRAME.x + need);
      f.titles.forEach((t) => {
        t.lines = t.label ? wrap(t.label, SMALL, f.x1 - f.x0 - 2 * FRAME.x - t.word - 8 + 0.5) : [];
      });
      return grow(f);
    });
    return { xs: xs.map((x) => x - x0), rows, plates, x0, w: x1 - x0 };
  }

  function paint({ actors, messages, notes, frames, steps }, { xs, rows, plates, x0, w }, id) {
    const col = new Map(actors.map((a, i) => [a.id, i]));
    const top = Math.max(...plates.map((p) => p.h));
    const panels = [], lines = { solid: [], dotted: [] }, discs = [], labels = [], numbers = [], plaques = [], cuts = [], bars = [];
    const live = actors.map(() => []), open = [], heads = new Set();
    let y = top + 6;

    const say = (row, at, mid, attrs, anchor) => {
      const half = wide(row.lines, SMALL), left = anchor === "start" ? at : at - half / 2;
      cuts.push({ x0: left - 3, x1: left + half + 3, y0: mid - (row.lines.length * ROW) / 2 - 1, y1: mid + (row.lines.length * ROW) / 2 + 1 });
      return small(text(row.lines, at, mid, SMALL, "", { attrs, anchor }));
    };
    const edge = (i, side, extra = 0) => { const n = live[i].length + extra; return n ? xs[i] + side * BAR + (n - 1) * BAR : xs[i]; };

    let last = y;   // the height of the last message, where an activation starts or ends
    steps.forEach((s, k) => {
      const row = rows[k];
      if (s.kind === "message") {
        const m = messages[s.i], a = col.get(m.from), b = col.get(m.to), tall = row.lines.length * ROW;
        const next = steps[k + 1], extra = next?.kind === "on" && next.actor === m.to ? 1 : 0;
        const mark = `data-m="${s.i}"`;
        let d, lineY;
        const from = a <= b ? 1 : -1;   // the side of its column where the line leaves
        const ends = ["start", "end"].map((at) => m[at] === "none" ? "" : ` marker-${at}="url(#${id}${m[at]})"`).join("");
        [m.start, m.end].forEach((h) => heads.add(h));
        const short = (h) => h === "none" ? 0 : h === "cross" ? 9 : h === "open" ? 1 : HEAD;
        if (a === b) {
          const h = Math.max(LOOP.h, tall), out = edge(a, 1) + (m.number ? DISC + 1 : 0), to = edge(a, 1, extra) + short(m.end), far = xs[a] + LOOP.w;
          if (m.number && k) y = Math.max(y, last + 2 * DISC - 4 - (h - LOOP.h) / 2);   // two numbers in a column do not touch
          lineY = y + 7 + (h - LOOP.h) / 2;
          d = `M${num(out)} ${num(lineY)}H${num(far - 6)}q6 0 6 6v${LOOP.h - 12}q0 6-6 6H${num(to)}`;
          if (row.lines.length) labels.push(say(row, row.at - x0, lineY + LOOP.h / 2, mark, "start"));
          y += 7 + h + 5;
        } else {
          lineY = y + 7 + tall + 5;
          d = `M${num(edge(a, from) + from * (m.number ? DISC + 1 : short(m.start)))} ${num(lineY)}H${num(edge(b, -from, extra) - from * short(m.end))}`;
          if (row.lines.length) labels.push(say(row, row.at - x0, y + 7 + tall / 2, mark));
          y = lineY + 6;
        }
        lines[m.line].push(`<path ${mark} data-s="${m.start}" data-t="${m.end}" d="${d}"${ends}/>`);
        if (m.number) {
          const r = m.number.length > 2 ? DISC + 3 : DISC;
          discs.push(`<circle cx="${num(edge(a, from))}" cy="${num(lineY)}" r="${r}"/>`);
          numbers.push(small(text([m.number], edge(a, from), lineY, SMALL, "", { attrs: `data-k="${s.i}"`, weight: 500 })));
        }
        last = lineY + (a === b ? LOOP.h : 0);
      } else if (s.kind === "note") {
        const h = row.lines.length * ROW + 2 * NOTE.y, left = row.x0 - x0;
        y += 7;
        cuts.push({ x0: left, x1: row.x1 - x0, y0: y, y1: y + h });
        plaques.push(`<g data-note="${s.i}">${box(left, y, row.x1 - row.x0, h, NOTE.r)}${small(text(row.lines, row.at - x0, y + h / 2, SMALL, ""))}</g>`);
        y += h + 6;
      } else if (s.kind === "open") {
        y += 8;
        open.push({ y, depth: open.length, body: [] });
        panels.push(open.at(-1));
        y += FRAME.y - 2;
        if (s.word !== "rect") y = title(open.at(-1), s, row, y);
      } else if (s.kind === "section") {
        const f = row.frame;
        y += 8;
        open.at(-1).body.push(`<path d="M${num(f.x0 - x0)} ${num(y)}H${num(f.x1 - x0)}" stroke="${INK.edge}" stroke-dasharray="3 5"/>`);
        y = title(open.at(-1), s, row, y + 7);
      } else if (s.kind === "close") {
        const f = open.pop();
        y += FRAME.y - 2;
        Object.assign(f, { i: s.i, x: row.x0 - x0, w: row.x1 - row.x0, h: y - f.y });
        y += 6;
      } else {
        const i = col.get(s.actor);
        if (s.kind === "on") live[i].push(last);
        else if (live[i].length) { const from = live[i].pop(); bars.push([xs[i] + live[i].length * BAR, from, Math.max(last, from + 8)]); }
      }
    });
    live.forEach((from, i) => from.forEach((at, n) => bars.push([xs[i] + n * BAR, at, y])));

    function title(f, s, row, y) {
      const left = row.frame.x0 - x0 + FRAME.x, h = Math.max(1, row.lines.length) * ROW;
      f.body.push(small(text([s.word], left, y + ROW / 2, SMALL, INK.groupTitle, { anchor: "start", weight: 500, attrs: "data-w" })));
      cuts.push({ x0: left - 3, x1: left + row.word + 3, y0: y, y1: y + ROW });
      if (row.lines.length) f.body.push(say(row, left + row.word + 8, y + h / 2, `data-l="${s.part ?? 0}"`, "start"));
      return y + h;
    }

    // A column line stops at every text and note, so nothing is painted over it.
    const run = (x, from, to) => {
      let d = "", at = from;
      for (const c of [...cuts.filter((c) => x > c.x0 && x < c.x1 && c.y1 > from && c.y0 < to).sort((a, b) => a.y0 - b.y0), { y0: to, y1: to }]) {
        if (c.y0 - at > 1) d += `M${num(x)} ${num(at)}V${num(c.y0)}`;
        at = Math.max(at, c.y1);
      }
      return d;
    };
    const end = y + 10, repeat = end > TALL;
    const names = actors.map((a, i) => {
      const p = plates[i], at = xs[i] + p.glyph / 2, g = at - wide(p.lines, NODE, 500) / 2 - 17, m = top / 2;
      const glyph = p.glyph ? `<circle cx="${num(g)}" cy="${num(m - 5)}" r="4"/><path d="M${num(g - 7)} ${num(m + 8)}a7 7 0 0 1 14 0z"/>` : "";
      const look = tint(TURN[i % TURN.length]);
      return `<g data-a="${esc(a.id)}" fill="${look.title}">${box(xs[i] - p.w / 2, 0, p.w, top, PLATE.r, look)}${glyph}${text(p.lines, at, m, NODE, "", { weight: 500 })}</g>`;
    }).join("");
    const markers = {
      arrow: arrow(`${id}arrow`),
      open: `<marker id="${id}open" orient="auto-start-reverse" markerUnits="userSpaceOnUse" overflow="visible"><path d="M-5-3.8L0 0L-5 3.8" fill="none" stroke="${INK.head}" stroke-width="1.6"/></marker>`,
      cross: `<marker id="${id}cross" markerUnits="userSpaceOnUse" overflow="visible"><path d="M-4-4L4 4M4-4L-4 4" stroke="${headInk("red")}" stroke-width="2"/></marker>`,
    };
    const group = (attrs, items) => items.length ? `<g ${attrs}>${items.join("")}</g>` : "";
    const body = [
      [...heads].map((h) => markers[h] || "").join(""),
      group(`fill="${INK.edgeLabel}" font-size="${SMALL}" font-weight="400"`, panels.map((f) => `<g data-f="${f.i}">${box(f.x, f.y, f.w, f.h, FRAME.r, { fill: INK.groups[f.depth % 2] })}${f.body.join("")}</g>`)),
      ...xs.map((x, i) => `<path d="${run(x, top, end)}" fill="none" stroke="${tint(TURN[i % TURN.length]).edge}"/>`),
      bars.length ? `<path d="${bars.map((b) => run(...b)).join("")}" fill="none" stroke="${BARS}" stroke-width="${2 * BAR}"/>` : "",
      group(`fill="none" stroke="${INK.edge}" stroke-width="1.6"`, [...lines.solid, group('stroke-dasharray="5 4"', lines.dotted)].filter(Boolean)),
      group(`fill="${INK.neutral}"`, discs),
      group(`fill="${INK.edgeLabel}" font-size="${SMALL}" font-weight="400"`, labels),
      group(`fill="${INK.onNeutral}" font-size="${SMALL}"`, numbers),
      group(`fill="${INK.edgeLabel}" font-size="${SMALL}" font-weight="400"`, plaques),
      `<g id="${id}names">${names}</g>`,
      repeat ? `<use href="#${id}names" y="${num(end)}"/>` : "",
    ].join("");
    const h = Math.ceil(end + (repeat ? top : 0));
    return { svg: svg(w, h, body), w: Math.ceil(w), h, t: SMALL };
  }

  const box = (x, y, w, h, r, { fill, edge } = NOTED) => `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" rx="${r}" fill="${fill}"${edge ? ` stroke="${edge}"` : ""}/>`;
  // The groups already set the size and weight of small text.
  const small = (t) => t.replace(` font-size="${SMALL}"`, "").replace(' font-weight="400"', "");
})();
