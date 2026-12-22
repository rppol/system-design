// Bars and lines. The same code draws across (categories in a row) and down (one category per line).
(() => {
  const { INK, measure, wrap, text, lead, num } = window.DIA_kit;
  const CAT = 13, VAL = 12, GAP = 2, RULE = "#2b3855";

  // The first layout where every label has room wins.
  function drawXY(m, width) {
    const bars = m.series.filter((s) => s.type === "bar").length;
    const forms = m.down ? ["down"] : !m.cats ? ["across", "across ticks"]
      : bars && bars < m.series.length ? ["across", "down", "across ticks", "down ticks"]
      : bars ? (m.cats.length <= 3 ? ["down"] : ["across", "down"])
      : ["across", "across ticks", "down", "down ticks"];
    for (const form of forms) {
      const out = draw(m, width, form.startsWith("down"), form.endsWith("ticks"));
      if (out) return out;
    }
    throw new Error("no layout fits this chart");
  }
  window.DIA_charts = { ...window.DIA_charts, xychart: drawXY };

  function draw(m, width, down, ticks) {
    const { SERIES, put, head } = window.DIA_charts;
    const n = m.series[0].vals.length, bars = m.series.filter((s) => s.type === "bar"), lines = m.series.filter((s) => s.type === "line");
    const tint = (s) => SERIES[m.series.indexOf(s)], scale = ticks ? steps(...m.range, 4) : [], [lo, hi] = span(m, bars, scale), base = Math.min(Math.max(0, lo), hi), cut = bars.length > 0 && base !== 0;
    
    const W = Math.min(width, down ? 760 : Math.max(300, n * (bars.length ? 150 : 130)));
    if (!ticks && lines.length > 1 && n * lines.length > W / 38) return null;
    const top = head(m.title, m.yTitle, width), under = [top.body], labels = [];
    let y = top.h;
    if (cut) {
      under.push(text([`Axis starts at ${base}`], 0, y - 4, VAL, INK.edgeLabel, { anchor: "start" }));
      y += 22;
    }
    // Names go at the line ends when there is room there, else in a row above the plot.
    const named = m.series.filter((s) => s.name);
    const ends = !down && !bars.length && named.length === m.series.length && endNames(m, W, lo, hi);
    if (named.length && !ends) {
      const key = legend(named, m, tint, width, y);
      under.push(key.body);
      y += key.h;
    }

    const widest = Math.max(...m.series.flatMap((s) => s.vals.map((v) => measure(shown(v), VAL, 500))));
    const plan = { m, W, y, n, lo, hi, bars, lines, base, ticks, ends, widest, under, labels, scale: scale.filter((t) => t.v <= hi) };
    const frame = down ? frameDown(plan) : frameAcross(plan);
    if (!frame) return null;
    const { at, to, size, zone, h } = frame;

    const flip = (a, b) => (down ? [b, a] : [a, b]), marks = [], blocks = [], dots = [], runs = [];
    const all = bars.length * (size + GAP) - GAP;
    bars.forEach((s, k) => {
      const shapes = s.vals.map((v, i) => {
        const side = at(i) - all / 2 + k * (size + GAP), tip = away(to(v.n), to(base), v.n);
        const [x0, y0] = flip(side, to(base)), [x1, y1] = flip(side + size, tip);
        blocks.push({ v, x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1), up: v.n >= base });
        return `<path data-v="${v.v}" data-value="${v.raw}" d="${barPath(side, size, to(base), tip, down)}"/>`;
      });
      marks.push(`<g data-mark="bar" fill="${tint(s)}">${shapes.join("")}</g>`);
    });
    if (cut) marks.push(`<path d="${blocks.map((b) => tear(b, down)).join("")}" fill="${INK.ground}"/>`);
    lines.forEach((s, k) => {
      const pts = s.vals.map((v, i) => { const [x, y] = flip(at(i), to(v.n)); return { s, v, x, y }; }), still = flat(s, m);
      dots.push(...pts);
      pts.slice(1).forEach((p, i) => runs.push([pts[i], p]));
      const d = `M${pts.map((p) => `${num(p.x)} ${num(p.y)}`).join("L")}`, r = still ? 2 : n > 14 ? 3 : 4;
      marks.push(`<g data-mark="point" fill="${tint(s)}">`
        + (bars.length ? `<path d="${d}" fill="none" stroke="${INK.ground}" stroke-width="5"/>` : "")
        + `<path d="${d}" fill="none" stroke="${tint(s)}" stroke-width="2" stroke-linejoin="round"${still ? ' stroke-dasharray="6 4"' : ""}/>`
        + `<g${still ? "" : ` stroke="${INK.ground}" stroke-width="1.5"`}>${pts.map((p) => dot(k, p.x, p.y, r, `data-v="${p.v.v}" data-value="${p.v.raw}" `)).join("")}</g></g>`);
    });

    // Values. Each one takes the first free place around its mark.
    const taken = [];
    if (ends) for (const s of lines) {
      const last = dots.findLast((p) => p.s === s), ls = ends.of.get(s), half = (ls.length * lead(CAT)) / 2;
      labels.push(put(s.name, last.x + 12, last.y, CAT, INK.onNeutral, { lines: ls, anchor: "start" }));
      taken.push({ x0: last.x + 10, x1: W, y0: last.y - half, y1: last.y + half });
    }
    const drop = (label, spots) => {
      const w = measure(label, VAL, 500);
      for (const [x, y] of spots(w)) {
        const box = { x0: x - w / 2, x1: x + w / 2, y0: y - VAL / 2, y1: y + VAL / 2 };
        const host = blocks.find((b) => meet(b, box, 0));
        if (box.x0 < zone[0] || box.x1 > zone[1] || box.y1 > zone[2] || taken.some((t) => meet(t, box, 1)) || dots.some((p) => meet({ x0: p.x - 5, x1: p.x + 5, y0: p.y - 5, y1: p.y + 5 }, box, 0))
          || runs.some(([a, b]) => slices(a, b, box, 3)) || (host && !holds(host, box))) continue;
        taken.push(box);
        labels.push(text([label], x, y, VAL, host ? INK.onHue : INK.onNeutral, { weight: 500 }));
        return true;
      }
      return false;
    };
    if (!ticks) {
      for (const b of blocks) {
        const x = (b.x0 + b.x1) / 2, mid = (b.y0 + b.y1) / 2;
        const spots = down
          ? (w) => (b.up ? [[b.x1 + 6 + w / 2, mid], [b.x1 + 14 + w / 2, mid], [b.x1 + 22 + w / 2, mid], [b.x1 - 6 - w / 2, mid]] : [[b.x0 - 6 - w / 2, mid]])
          : () => (b.up ? [[x, b.y0 - 10], [x, b.y0 - 20], [x, b.y0 + 12], [x, b.y1 - 12]] : [[x, b.y1 + 10]]);
        if (!drop(shown(b.v), spots)) return null;
      }
      const same = (a, b) => String(a.vals.map((v) => v.raw)) === String(b.vals.map((v) => v.raw));
      for (const s of lines) {
        if (m.series.some((o, k) => o !== s && same(o, s) && (o.type === "bar" || k < m.series.indexOf(s)))) continue;
        const own = dots.filter((p) => p.s === s);
        if (flat(s, m)) {
          const level = own.slice(1).map((p, i) => ({ x: (p.x + own[i].x) / 2, y: (p.y + own[i].y) / 2 })).reverse();
          if (!drop(shown(s.vals[0]), (w) => [...level, ...own].flatMap((p) => (down ? [[p.x + 8 + w / 2, p.y], [p.x - 8 - w / 2, p.y]] : [[p.x, p.y - 12], [p.x, p.y + 12]])))) return null;
        } else for (const p of own) {
          const near = [[p.x, p.y - 13], [p.x, p.y + 13]], side = (w) => [[p.x + 9 + w / 2, p.y], [p.x - 9 - w / 2, p.y]];
          const slant = (w) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [p.x + a * (w / 2 + 3), p.y + b * 12]);
          if (!drop(shown(p.v), (w) => (down ? [...side(w), ...slant(w)] : [...near, ...slant(w), ...side(w)]))) return null;
        }
      }
    }
    return { body: under.join("") + marks.join("") + labels.join(""), w: Math.max(W, top.w), h: h + 2 };
  }

  // Categories in a row, values going up. at(i) and to(v) place a category and a value.
  function frameAcross({ m, W, y, n, lo, hi, bars, lines, base, ticks, ends, widest, under, labels, scale }) {
    const { put, stack } = window.DIA_charts;
    const left = ticks ? Math.max(...scale.map((t) => measure(t.s, VAL))) + 10 : 0, right = W - (ends ? ends.w + 14 : 0), span = right - left;
    const plot = W < 400 ? 190 : W < 700 ? 220 : 260;
    let slot = span / n, size = 0, at = (i) => left + slot * (i + 0.5);
    if (bars.length) {
      size = Math.min(56, (slot * 0.74 - GAP * (bars.length - 1)) / bars.length);
      if (!lines.length && widest > (bars.length > 1 ? size + GAP - 1 : slot - 6)) return null;
    } else if (n > 1) {
      const edge = (i) => Math.max(m.cats ? Math.min(measure(m.cats[i].s, CAT), 90) / 2 : 12, ticks ? 6 : widest / 2);
      const a = edge(0), b = ends ? 5 : edge(n - 1);
      slot = (span - a - b) / (n - 1);
      at = (i) => left + a + slot * i;
    }
    const floor = y + (ticks ? 8 : 20) + plot, to = (v) => floor - ((v - lo) / (hi - lo || 1)) * plot;
    const rule = !ticks && (bars.length || lo === 0), below = !ticks && (lo < 0 || !rule) ? 18 : 0;
    let foot = floor + below + 8;
    if (m.cats) {
      const row = catRow(m.cats, slot, at, W, left);
      if (!row) return null;
      labels.push(...row.items.map((c) => put(c.item, c.x, foot + c.top + (c.lines.length * lead(CAT)) / 2, CAT, INK.edgeLabel, { lines: c.lines })));
      foot += row.h;
    } else {
      const [a, b] = m.xRange;
      for (const t of steps(a, b, W < 400 ? 4 : 6)) labels.push(text([t.s], at(0) + ((t.v - a) / (b - a)) * (at(n - 1) - at(0)), foot + 8, VAL, INK.edgeLabel));
      foot += 17;
    }
    if (m.xTitle) {
      const t = stack(m.xTitle, (left + right) / 2, foot + 6, 12, INK.groupTitle, W, { anchor: "middle" });
      labels.push(t.body);
      foot += 6 + t.h;
    }
    if (ticks) {
      under.push(`<path d="${scale.map((t) => `M${num(left)} ${num(to(t.v))}H${num(right)}`).join("")}" stroke="${INK.neutral}"/>`);
      labels.push(...scale.map((t) => text([t.s], left - 10, to(t.v), VAL, INK.groupTitle, { anchor: "end" })));
    } else if (rule) under.push(`<path d="M${num(left)} ${num(to(base))}H${num(right)}" stroke="${RULE}"/>`);
    return { at, to, size, zone: [-1, right + 1, floor + below - (rule && !below ? 1 : -1)], h: foot };
  }

  // One category per line, values going right. A long name sits above its own bar.
  function frameDown({ m, W, y, lo, hi, bars, lines, base, ticks, widest, under, labels, scale }) {
    const { put, stack } = window.DIA_charts, max = W * 0.4;
    const beside = m.cats.map((c) => wrap(c.s, CAT, max)), wide = Math.max(...beside.flat().map((l) => measure(l, CAT)));
    const over = beside.some((l) => l.length > 2) || wide > max + 1, size = bars.length > 1 ? 14 : 18;
    const deep = Math.max(bars.length * (size + GAP) - GAP, lines.length ? 22 : 0), gap = over || bars.length > 1 ? 14 : 10, mids = [];
    if (m.xTitle) {
      const t = stack(m.xTitle, 0, y, 12, INK.groupTitle, W);
      under.push(t.body);
      y += t.h + 8;
    }
    m.cats.forEach((c, i) => {
      const ls = over ? wrap(c.s, CAT, W) : beside[i], tall = ls.length * lead(CAT), row = over ? tall + 3 + deep : Math.max(tall, deep);
      labels.push(put(c, 0, y + (over ? tall : row) / 2, CAT, INK.edgeLabel, { lines: ls, anchor: "start" }));
      mids.push(y + (over ? row - deep / 2 : row / 2));
      y += row + gap;
    });
    y -= gap;
    const left = over ? 0 : wide + 14, from = left + (lines.length && !bars.length ? 8 : 0) + (lo < 0 && bars.length ? widest + 8 : 0), till = W - widest - 14;
    const to = (v) => from + ((v - lo) / (hi - lo || 1)) * (till - from);
    if (ticks) {
      if (over) return null;
      under.push(`<path d="${scale.map((t) => `M${num(to(t.v))} ${num(mids[0] - 12)}V${num(y + 4)}`).join("")}" stroke="${INK.neutral}"/>`);
      labels.push(...scale.map((t) => text([t.s], to(t.v), y + 14, VAL, INK.groupTitle)));
      y += 22;
    } else if (lo < 0 && bars.length) under.push(`<path d="M${num(to(base))} ${num(mids[0] - deep / 2 - 4)}V${num(mids.at(-1) + deep / 2 + 4)}" stroke="${RULE}"/>`);
    return { at: (i) => mids[i], to, size, zone: [left - 2, W + 1, y + 1], h: y };
  }

  // Printed values need no room above the highest one. Printed axis steps end at the first step over it.
  function span(m, bars, scale) {
    const all = m.series.flatMap((s) => s.vals.map((v) => v.n)), [lo, hi] = m.range, max = Math.max(...all);
    if (scale.length) return [lo, scale.find((t) => t.v >= max)?.v ?? hi];
    return [bars.length && lo < 0 ? Math.min(0, ...all) : lo, bars.length ? Math.max(max, Math.min(0, hi)) : max > lo ? max : hi];
  }

  const shown = (v) => window.DIA_charts.grouped(v.raw) + (v.note || "");

  // A line with one value all along is a limit, not a trend.
  const flat = (s, m) => m.series.length > 1 && s.type === "line" && s.vals.length > 1 && s.vals.every((v) => v.n === s.vals[0].n);

  // A value that is not zero keeps a mark of 1px.
  const away = (tip, base, n) => (n && Math.abs(tip - base) < 1 ? base + Math.sign(tip - base) : tip);

  function barPath(side, size, base, tip, down) {
    const len = tip - base, r = num(Math.min(3, Math.abs(len))), s = Math.sign(len) * r, w = num(size - 2 * r);
    return down
      ? `M${num(base)} ${num(side)}h${num(len - s)}q${s} 0 ${s} ${r}v${w}q0 ${r} ${-s} ${r}H${num(base)}z`
      : `M${num(side)} ${num(base)}v${num(len - s)}q0 ${s} ${r} ${s}h${w}q${r} 0 ${r} ${-s}V${num(base)}z`;
  }

  // A slanted gap near the foot of a bar whose axis does not start at zero.
  const tear = (b, down) => (down
    ? `M${num(b.x0 + 8)} ${num(b.y1 + 1)}l5 ${num(b.y0 - b.y1 - 2)}h4l-5 ${num(b.y1 - b.y0 + 2)}z`
    : `M${num(b.x0 - 1)} ${num(b.y1 - 8)}l${num(b.x1 - b.x0 + 2)}-5v-4l${num(b.x0 - b.x1 - 2)} 5z`);

  // Each line has its own point shape, so it can be told apart without its colour.
  function dot(k, x, y, r, attrs = "") {
    if (k % 4 === 0) return `<circle ${attrs}cx="${num(x)}" cy="${num(y)}" r="${r}"/>`;
    const d = k % 4 === 1 ? `M${num(x - r)} ${num(y - r)}h${2 * r}v${2 * r}h${-2 * r}z`
      : k % 4 === 2 ? `M${num(x)} ${num(y - r - 1.5)}l${r + 1.5} ${r + 1.5}l${-r - 1.5} ${r + 1.5}l${-r - 1.5} ${-r - 1.5}z`
      : `M${num(x)} ${num(y - r - 1)}l${r + 1} ${2 * r + 2}h${-2 * r - 2}z`;
    return `<path ${attrs}d="${d}"/>`;
  }

  function legend(named, m, tint, width, y) {
    const { put } = window.DIA_charts, out = [], lines = m.series.filter((s) => s.type === "line");
    let x = 0, row = 0;
    for (const s of named) {
      const pic = s.type === "bar" ? 16 : 22, ls = wrap(s.name.s, CAT, width - pic), w = pic + Math.max(...ls.map((l) => measure(l, CAT)));
      if (x && x + w > width) { x = 0; row += 22; }
      const mid = y + row + 9;
      out.push(s.type === "bar" ? `<rect x="${num(x)}" y="${num(mid - 5)}" width="10" height="10" rx="2" fill="${tint(s)}"/>`
        : `<g fill="${tint(s)}"><path d="M${num(x)} ${num(mid)}h16" stroke="${tint(s)}" stroke-width="2"/>${dot(lines.indexOf(s), x + 8, mid, 4)}</g>`);
      out.push(put(s.name, x + pic, mid + ((ls.length - 1) * lead(CAT)) / 2, CAT, INK.edgeLabel, { lines: ls, anchor: "start" }));
      row += (ls.length - 1) * lead(CAT);
      x += w + 20;
    }
    return { body: out.join(""), h: row + 30 };
  }

  // Names beside the last points, if they are short and stand apart.
  function endNames(m, W, lo, hi) {
    const of = new Map(m.series.map((s) => [s, wrap(s.name.s, CAT, Math.min(150, W * 0.24))]));
    const w = Math.max(...[...of.values()].flat().map((l) => measure(l, CAT)));
    const spots = m.series.map((s) => ({ y: (s.vals.at(-1).n / (hi - lo)) * 220, h: of.get(s).length * lead(CAT) })).sort((a, b) => a.y - b.y);
    const apart = spots.every((p, i) => !i || p.y - spots[i - 1].y >= (p.h + spots[i - 1].h) / 2 + 2);
    return W >= 480 && w <= W * 0.25 && apart && { of, w };
  }

  // Category labels in one row, or in two rows when they are short and close.
  function catRow(cats, slot, at, W, left) {
    const wide = (ls) => Math.max(...ls.map((l) => measure(l, CAT))), hold = (x, w) => Math.min(Math.max(x, left + w / 2), W - w / 2);
    const rows = cats.map((c) => wrap(c.s, CAT, Math.max(slot - 10, 10)));
    const row = (rows, step) => {
      const items = rows.map((lines, i) => ({ item: cats[i], lines, top: (i % step) * lead(CAT), x: hold(at(i), wide(lines)), w: wide(lines) }));
      const apart = items.every((c, i) => i < step || c.x - c.w / 2 - items[i - step].x - items[i - step].w / 2 > 6);
      return apart && { items, h: (Math.max(...rows.map((l) => l.length)) + step - 1) * lead(CAT) };
    };
    const whole = cats.every((c, i) => rows[i].length <= 3 && wide([...rows[i], ...c.s.split(/\s+/)]) <= slot - 10) && row(rows, 1);
    return whole || (cats.length >= 6 && cats.every((c) => !c.s.includes("\n") && measure(c.s, CAT) <= slot * 2 - 10) && row(cats.map((c) => [c.s]), 2)) || null;
  }

  // Round axis steps from lo to hi.
  function steps(lo, hi, count) {
    const raw = (hi - lo) / count, ten = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * ten).find((s) => s >= raw * 0.999);
    const out = [];
    for (let i = Math.ceil(lo / step - 1e-6); i * step <= hi + step * 1e-6; i++) { const v = +(i * step).toPrecision(12); out.push({ v, s: v.toLocaleString("en-US", { maximumFractionDigits: 10 }) }); }
    return out;
  }

  const meet = (a, b, pad) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;
  const holds = (a, b) => b.x0 > a.x0 && b.x1 < a.x1 && b.y0 > a.y0 + 1 && b.y1 < a.y1 - 1;

  // Whether the line from a to b crosses the box, widened by pad.
  function slices(a, b, box, pad) {
    let t0 = 0, t1 = 1;
    for (const [p, d, lo, hi] of [[a.x, b.x - a.x, box.x0 - pad, box.x1 + pad], [a.y, b.y - a.y, box.y0 - pad, box.y1 + pad]]) {
      if (!d) { if (p < lo || p > hi) return false; continue; }
      const u = (lo - p) / d, v = (hi - p) / d;
      t0 = Math.max(t0, Math.min(u, v));
      t1 = Math.min(t1, Math.max(u, v));
    }
    return t0 <= t1;
  }
})();
