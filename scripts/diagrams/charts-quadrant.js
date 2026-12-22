// Four panels with points. A label moves to a free place; its point never does.
(() => {
  const { INK, HUES, measure, wrap, text, lead, num } = window.DIA_kit;
  const NAME = 13, R = 5, PAD = 8, SEAM = 4;

  window.DIA_charts = { ...window.DIA_charts, quadrantChart: (m, width) => draw(m, width, false) || draw(m, width, true) };

  // With `keyed`, the points carry numbers and a list gives their names.
  function draw(m, width, keyed) {
    const { put, stack, head } = window.DIA_charts, top = head(m.title, null, width);
    const left = m.y.some(Boolean) ? 24 : 0, side = keyed && width > 700, body = [top.body];
    const w = side ? 560 : Math.min(width - left, 640), box = { x: left, y: top.h, w, h: width < 400 ? 340 : Math.min(Math.round(w * 0.78), 460) };
    const sx = (v) => box.x + v * box.w, sy = (v) => box.y + (1 - v) * box.h, half = { w: (box.w - SEAM) / 2, h: (box.h - SEAM) / 2 };
    const panels = [[1, 0], [0, 0], [0, 1], [1, 1]].map(([cx, cy], q) => {
      const x0 = box.x + cx * (half.w + SEAM), y0 = box.y + cy * (half.h + SEAM);
      return { cx, cy, x0, y0, x1: x0 + half.w, y1: y0 + half.h, name: m.quads[q] };
    });
    body.push(`<g fill="${INK.groups[0]}">${panels.map((p) => `<rect x="${num(p.x0)}" y="${num(p.y0)}" width="${num(half.w)}" height="${num(half.h)}" rx="8"/>`).join("")}</g>`);

    const pts = m.points.map((p, i) => ({ ...p, px: sx(p.x), py: sy(p.y), label: keyed ? String(i + 1) : p.name.s }));
    const spots = place([...panels.filter((p) => p.name).map((p) => ({ options: corners(p) })), ...pts.map((p) => ({ options: around(p, panels, keyed) }))], pts);
    if (!spots && !keyed) return null;
    if (!spots) throw new Error("no room for the point numbers");
    const names = panels.filter((p) => p.name);
    names.forEach((p, i) => { const s = spots[i]; body.push(put(p.name, s.x, s.y, 14, INK.groupTitle, { lines: s.lines, anchor: s.anchor, weight: 500 })); });
    const ties = pts.map((p, i) => [p, spots[names.length + i]]).filter(([, s]) => s.tie);
    if (!keyed && width < 400 && ties.length > 1) return null;   // too crowded, a numbered list reads better
    if (ties.length) body.push(`<path d="${ties.map(([p, s]) => `M${num(p.px)} ${num(p.py)}L${num(s.tie[0])} ${num(s.tie[1])}`).join("")}" stroke="${INK.edge}"/>`);
    body.push(`<g fill="${HUES.blue[0]}" stroke="${INK.ground}" stroke-width="1.5">${pts.map((p) => `<circle data-v="${p.v}" data-value="${p.raw}" cx="${num(p.px)}" cy="${num(p.py)}" r="${R}"/>`).join("")}</g>`);
    pts.forEach((p, i) => {
      const s = spots[names.length + i], o = { lines: s.lines, anchor: s.anchor };
      body.push(keyed ? text(s.lines, s.x, s.y, NAME, INK.onNeutral, { ...o, weight: 500 }) : put(p.name, s.x, s.y, NAME, INK.onNeutral, o));
    });

    let foot = box.y + box.h;
    if (m.x.some(Boolean)) foot += 8 + axis(m.x, box, foot + 8, body, false);
    if (m.y.some(Boolean)) axis(m.y, { x: -box.y - box.h, w: box.h }, 0, body, true);
    if (!keyed) return { body: body.join(""), w: Math.max(box.x + box.w, top.w), h: foot + 1 };

    const longest = Math.max(...pts.map((p) => measure(p.name.s, NAME))), cols = !side && (width > 500 || longest + 24 <= (width - 20) / 2) ? 2 : 1, from = side ? box.x + box.w + 28 : 0, room = ((side ? width - from : width) - (cols - 1) * 20) / cols;
    const rows = Math.ceil(pts.length / cols);
    let y = side ? box.y : foot + 14, low = y, start = y;
    pts.forEach((p, i) => {
      if (i && i % rows === 0) y = start;
      const x = from + Math.floor(i / rows) * (room + 20);
      const t = stack(p.name, x + 24, y, NAME, INK.edgeLabel, room - 24);
      body.push(text([p.label], x, y + lead(NAME) / 2, NAME, INK.onNeutral, { anchor: "start", weight: 500 }), t.body);
      y += t.h + 6;
      low = Math.max(low, y);
    });
    return { body: body.join(""), w: width, h: Math.max(foot, low - 6) + 1 };
  }

  // Low end, arrow, high end. The y axis is the same row turned by 90 degrees, on one line.
  function axis([low, high], box, y, body, turned) {
    const { put } = window.DIA_charts, out = [], end = box.x + box.w, max = turned ? Infinity : box.w * 0.44;
    const a = low ? wrap(low.s, 12, max) : [], b = high ? wrap(high.s, 12, max) : [], wide = (ls) => Math.max(0, ...ls.map((l) => measure(l, 12)));
    if (wide(a) + wide(b) > box.w - 8) throw new Error("the axis labels are too long");
    const h = Math.max(a.length, b.length) * lead(12), mid = y + h / 2, from = box.x + wide(a) + 10, till = end - wide(b) - 10;
    if (low) out.push(put(low, box.x, mid, 12, INK.edgeLabel, { lines: a, anchor: "start" }));
    if (high) out.push(put(high, end, mid, 12, INK.edgeLabel, { lines: b, anchor: "end" }));
    if (high && till - from > 24) out.push(`<path d="M${num(from)} ${num(mid)}H${num(till)}m-5-4l5 4l-5 4" fill="none" stroke="${INK.edge}"/>`);
    body.push(turned ? `<g transform="rotate(-90)">${out.join("")}</g>` : out.join(""));
    return h;
  }

  // Places for a quadrant name: its outer corner, the other corners, then along the sides and in narrower lines.
  function corners(p) {
    const full = p.x1 - p.x0 - 24, sizes = [1, 0.7, 0.5].map((k) => wrap(p.name.s, 14, full * k, 500)).filter((l, i, all) => all.findIndex((o) => o.length === l.length) === i);
    const all = sizes.map((lines) => ({ lines, w: Math.max(...lines.map((l) => measure(l, 14, 500))), h: lines.length * lead(14) })).filter((o) => o.w <= full + 1);
    const at = ({ lines, w, h }, side, k) => {
      const right = side ? !p.cx : !!p.cx, y = p.y0 + 10 + (p.cy ? 1 - k : k) * (p.y1 - p.y0 - 20 - h);
      return spot(right ? p.x1 - 12 - w : p.x0 + 12, y, w, h, lines, right ? "end" : "start");
    };
    return [[0, 1], [0.15, 0.3, 0.45, 0.6, 0.75]].flatMap((ks) => all.flatMap((o) => ks.flatMap((k) => [at(o, 0, k), at(o, 1, k)])));
  }

  // Places for a label, best first: beside, above or below, at a corner, then further off with a thin tie.
  function around(p, panels, keyed) {
    const own = panels.filter((b) => p.px > b.x0 - SEAM && p.px < b.x1 + SEAM && p.py > b.y0 - SEAM && p.py < b.y1 + SEAM);
    const room = panels[0].x1 - panels[0].x0 - 2 * PAD, out = [], seen = new Set();
    for (const max of keyed ? [room] : [room, 170, 130, 100, 76]) {
      const lines = wrap(p.label, NAME, Math.min(max, room), keyed ? 500 : 400), w = Math.max(...lines.map((l) => measure(l, NAME, keyed ? 500 : 400))), h = lines.length * lead(NAME) - 4;
      if (seen.has(lines.length) || lines.length > 3) continue;
      seen.add(lines.length);
      const beside = (g, dy) => [[p.px + g, p.py - h / 2 + dy, "start"], [p.px - g - w, p.py - h / 2 + dy, "end"]];
      const stacked = (g) => [[p.px - w / 2, p.py - g - h, "middle"], [p.px - w / 2, p.py + g, "middle"]];
      const slide = [0.25, 0.75, 0, 1].flatMap((k) => [[p.px - w * k, p.py - 9 - h, "start"], [p.px - w * k, p.py + 9, "start"]]);
      const near = [...beside(10, 0), ...stacked(9), ...slide, ...beside(9, -9), ...beside(9, 9)];
      const far = [22, 34, 48].flatMap((g) => [...beside(g, 0), ...stacked(g), ...beside(g, -g), ...beside(g, g)]);
      for (const [list, tied] of [[near, false], [far, true]]) for (const [x, y, anchor] of list) {
        const s = spot(x, y, w, h, lines, anchor);
        if (!own.some((b) => s.x0 >= b.x0 + PAD && s.x1 <= b.x1 - PAD && s.y0 >= b.y0 + 5 && s.y1 <= b.y1 - 5)) continue;
        if (tied) s.tie = [Math.min(Math.max(p.px, s.x0 - 3), s.x1 + 3), Math.min(Math.max(p.py, s.y0), s.y1)];
        out.push(s);
      }
    }
    return [...out.filter((s) => !s.tie), ...out.filter((s) => s.tie)];
  }

  const spot = (x, y, w, h, lines, anchor) => ({ x0: x, y0: y, x1: x + w, y1: y + h, lines, anchor, x: anchor === "start" ? x : anchor === "end" ? x + w : x + w / 2, y: y + h / 2 });

  // One option for every item, so that no two meet. Tight items choose first; a dead end steps back.
  function place(items, pts) {
    const names = items.length - pts.length;
    // A tie keeps clear of the other points.
    const free = (s, own) => pts.every((p) => {
      const x = s.tie[0] - own.px, y = s.tie[1] - own.py, k = Math.min(1, Math.max(0, ((p.px - own.px) * x + (p.py - own.py) * y) / (x * x + y * y)));
      return p === own || Math.hypot(own.px + x * k - p.px, own.py + y * k - p.py) > R + 1;
    });
    const clear = (s) => pts.every((p) => p.px < s.x0 - R - 1 || p.px > s.x1 + R + 1 || p.py < s.y0 - R - 1 || p.py > s.y1 + R + 1);
    const gap = (s, p) => Math.hypot(Math.max(s.x0 - p.px, 0, p.px - s.x1), Math.max(s.y0 - p.py, 0, p.py - s.y1));
    const closest = (s, own) => pts.every((p) => p === own || gap(s, p) > gap(s, own) + 2);
    const jobs = items.map((it, i) => ({ i, options: it.options.filter((s) => clear(s) && (i < names || (s.tie ? free : closest)(s, pts[i - names]))) })).sort((a, b) => a.options.length - b.options.length), out = [];
    let left = 30000;
    const meet = (a, b) => a.x0 < b.x1 + 5 && b.x0 < a.x1 + 5 && a.y0 < b.y1 + 2 && b.y0 < a.y1 + 2;
    const tieHits = (a, b, i) => a.tie && Array.from({ length: 9 }, (_, k) => (k + 1) / 10).some((k) => {
      const p = pts[i], x = p.px + (a.tie[0] - p.px) * k, y = p.py + (a.tie[1] - p.py) * k;
      return x > b.x0 - 2 && x < b.x1 + 2 && y > b.y0 - 2 && y < b.y1 + 2;
    });
    const step = (k) => {
      if (k === jobs.length) return true;
      for (const s of jobs[k].options) {
        if (left-- < 0) return false;
        if (jobs.slice(0, k).some((j) => meet(out[j.i], s) || tieHits(s, out[j.i], jobs[k].i - names) || tieHits(out[j.i], s, j.i - names))) continue;
        out[jobs[k].i] = s;
        if (step(k + 1)) return true;
      }
      return false;
    };
    return step(0) ? out : null;
  }
})();
