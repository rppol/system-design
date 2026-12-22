// Timeline, pie, sankey and gantt.
(() => {
  const { INK, HUES, measure, wrap, text, lead, num } = window.DIA_kit;
  const BLUE = HUES.blue[0], RULE = "#2b3855";
  window.DIA_charts = { ...window.DIA_charts, timeline: drawTimeline, pie: drawPie, sankey: drawSankey, gantt: drawGantt };

  // ---- timeline: a row when its steps have room, else a list ----
  function drawTimeline(m, width) {
    const down = listSteps(m, width), across = rowSteps(m, width) || (width > 700 && down.h > 400 && twoLists(m, width));
    return across && across.h < down.h * 0.75 ? across : down;
  }

  // A long list continues in a second column.
  function twoLists(m, width) {
    const top = window.DIA_charts.head(m.title, null, width), room = (width - 40) / 2, [only] = m.sections, many = m.sections.length > 1, items = many ? m.sections : only.steps;
    const part = (from, to) => listSteps({ sections: many ? items.slice(from, to) : [{ ...only, name: from ? null : only.name, steps: items.slice(from, to) }] }, room, many ? from : 0);
    const cuts = items.slice(1).map((_, i) => [part(0, i + 1), part(i + 1)]).map(([a, b]) => ({ a, b, h: Math.max(a.h, b.h) }));
    if (!cuts.length) return null;
    const { a, b, h } = cuts.reduce((x, y) => (y.h < x.h ? y : x)), x = a.w + 40;
    return { body: `${top.body}<g transform="translate(0 ${top.h})">${a.body}</g><g transform="translate(${num(x)} ${top.h})">${b.body}</g>`, w: Math.max(top.w, x + b.w), h: top.h + h };
  }

  function listSteps(m, width, first = 0) {
    const { SERIES, stack, head } = window.DIA_charts, top = head(m.title, null, width), body = [top.body], steps = m.sections.flatMap((s) => s.steps);
    const wide = Math.max(...steps.map((s) => measure(s.name.s, 14, 500))), col = width < 400 ? 0 : Math.min(wide, 170), x = col ? col + 24 : 5, from = x + 20, room = Math.min(width - from, 640);
    let y = top.h, w = top.w;
    m.sections.forEach((s, k) => {
      if (s.name) {
        const t = stack(s.name, 0, y + (k ? 10 : 0), 13, INK.groupTitle, width, { weight: 500 });
        body.push(t.body);
        y += t.h + 12 + (k ? 10 : 0);
      }
      const dots = [];
      for (const step of s.steps) {
        const n = stack(step.name, 0, y, 14, INK.onNeutral, col + 1, { weight: 500 });
        const name = col ? n : stack(step.name, from, y, 14, INK.onNeutral, room, { weight: 500 });
        body.push(name.body);
        dots.push(y + 10);
        let at = col ? y : y + name.h + 2;
        for (const e of step.events) {
          const t = stack(e, from, at, 14, INK.edgeLabel, room);
          body.push(t.body);
          at += t.h + 6;
          w = Math.max(w, from + t.w);
        }
        y = Math.max(at - 6, y + name.h) + 18;
      }
      body.push(`<path d="M${num(x)} ${num(dots[0])}V${num(dots.at(-1))}" stroke="${RULE}" stroke-width="2"/><g fill="${SERIES[(first + k) % SERIES.length]}">${dots.map((d) => `<circle cx="${num(x)}" cy="${num(d)}" r="5"/>`).join("")}</g>`);
    });
    return { body: body.join(""), w: Math.min(w + 1, width), h: y - 17 };
  }

  function rowSteps(m, width) {
    const { SERIES, stack, head } = window.DIA_charts, steps = m.sections.flatMap((s) => s.steps), slot = Math.min(width / steps.length, 260), room = slot - 18;
    if (slot < 138 || steps.length < 2) return null;
    const top = head(m.title, null, width), body = [top.body], heads = m.sections.map((s) => s.name && wrap(s.name.s, 13, slot * s.steps.length - 18, 500).length * lead(13)), up = Math.max(0, ...heads.map((h) => h || 0));
    const names = steps.map((s) => wrap(s.name.s, 14, room, 500).length * lead(14)), line = top.h + (up ? up + 12 : 0) + Math.max(...names) + 14;
    let i = 0, low = line;
    m.sections.forEach((s, k) => {
      const x0 = i * slot;
      if (s.name) body.push(stack(s.name, x0, top.h, 13, INK.groupTitle, slot * s.steps.length - 18, { weight: 500 }).body);
      const dots = s.steps.map((step) => {
        const x = i * slot;
        body.push(stack(step.name, x, line - 14 - names[i], 14, INK.onNeutral, room, { weight: 500 }).body);
        let y = line + 14;
        for (const e of step.events) {
          const t = stack(e, x, y, 13, INK.edgeLabel, room);
          body.push(t.body);
          y += t.h + 6;
        }
        low = Math.max(low, y - 6);
        i++;
        return x + 5;
      });
      body.push(`<path d="M${num(x0 + 5)} ${num(line)}H${num(i * slot - 18)}" stroke="${RULE}" stroke-width="2"/><g fill="${SERIES[k % SERIES.length]}">${dots.map((d) => `<circle cx="${num(d)}" cy="${num(line)}" r="5"/>`).join("")}</g>`);
    });
    return { body: body.join(""), w: Math.max(slot * steps.length, top.w), h: low + 1 };
  }

  // ---- pie: a ring with its values, or bars when a slice is too thin to see ----
  function drawPie(m, width) {
    const { SERIES, put, head, xychart, grouped } = window.DIA_charts, sum = m.slices.reduce((a, s) => a + s.n, 0);
    const share = (s) => { const p = (s.n / sum) * 100; return p < 0.1 ? "under 0.1%" : `${+p.toFixed(1)}%`; }, whole = Math.abs(sum - 100) < 1e-9;
    if (m.slices.some((s) => s.n / sum < 0.04)) {
      const by = [...m.slices].sort((a, b) => b.n - a.n), note = (s) => (whole ? "%" : `  (${share(s)})`);
      return xychart({ title: m.title, cats: by.map((s) => s.name), range: [0, by[0].n], down: true, series: [{ type: "bar", vals: by.map((s) => ({ ...s, note: note(s) })) }] }, width);
    }
    const top = head(m.title, null, width), body = [top.body], R = width < 400 ? 62 : 84, cy = R, gap = 28, from = 2 * R + gap;
    const nums = m.slices.map((s) => (whole ? `${s.raw}%` : grouped(s.raw))), numW = Math.max(...nums.map((s) => measure(s, 14, 500))), x = from + 18 + numW + 12, room = width - x;
    const rows = m.slices.map((s) => wrap(s.name.s, 13, room)), extra = whole ? 0 : lead(12), tall = rows.map((r) => r.length * lead(13) + extra), high = tall.reduce((a, b) => a + b + 10, -10);
    const y0 = top.h + Math.max(0, (high - 2 * R) / 2), mid = [R, y0 + cy];
    let turn = 0, y = top.h + Math.max(0, (2 * R - high) / 2), w = top.w;
    const pt = (a, r) => `${num(mid[0] + r * Math.sin(a))} ${num(mid[1] - r * Math.cos(a))}`;
    const arcs = m.slices.map((s, i) => {
      const a = turn, b = (turn += (s.n / sum) * 2 * Math.PI), big = b - a > Math.PI ? 1 : 0, r = R * 0.6;
      return `<path data-v="${s.v}" data-value="${s.raw}" fill="${SERIES[i % SERIES.length]}" d="M${pt(a, R)}A${R} ${R} 0 ${big} 1 ${pt(b, R)}L${pt(b, r)}A${num(r)} ${num(r)} 0 ${big} 0 ${pt(a, r)}z"/>`;
    });
    body.push(`<g stroke="${INK.ground}" stroke-width="2">${arcs.join("")}</g>`);
    m.slices.forEach((s, i) => {
      const first = y + lead(13) / 2;
      body.push(`<rect x="${from}" y="${num(first - 5)}" width="10" height="10" rx="2" fill="${SERIES[i % SERIES.length]}"/>`,
        text([nums[i]], from + 18, first, 14, INK.onNeutral, { anchor: "start", weight: 500 }),
        put(s.name, x, y + (rows[i].length * lead(13)) / 2, 13, INK.edgeLabel, { lines: rows[i], anchor: "start" }));
      if (!whole) body.push(text([share(s)], x, y + tall[i] - lead(12) / 2, 12, INK.groupTitle, { anchor: "start" }));
      w = Math.max(w, x + Math.max(...rows[i].map((l) => measure(l, 13)), whole ? 0 : measure(share(s), 12)));
      y += tall[i] + 10;
    });
    return { body: body.join(""), w: Math.min(w + 1, width), h: top.h + Math.max(high, 2 * R) + 1 };
  }

  // ---- sankey: bands between columns, or on a phone a tree with one bar for each flow ----
  function drawSankey(m, width) {
    const depth = (n) => (n.col ??= Math.max(0, ...n.in.map((l) => depth(l.from) + 1)));
    const cols = Math.max(...m.nodes.map(depth)) + 1;
    return (width - 10) / cols < 125 ? flowTree(m, width) : flowBands(m, width, cols);
  }

  // Of six node orders, the one with the fewest bands behind a label.
  function flowBands(m, width, cols) {
    const leaf = (n) => (n.out.length ? 1 : 0);
    return [() => 0, (a, b) => leaf(a) - leaf(b), (a, b) => leaf(b) - leaf(a)].flatMap((by) => [1, -1].map((way) => bandsBy(m, width, cols, by, way))).reduce((a, b) => (b.hidden < a.hidden ? b : a));
  }

  function bandsBy(m, width, cols, by, way) {
    const { put } = window.DIA_charts, W = Math.min(width, cols * 230), step = (W - 8 - Math.min(150, W / cols - 20)) / (cols - 1), HEAD = 6;
    const order = [], visit = (n) => { if (!order.includes(n)) { order.push(n); n.out.forEach((l) => visit(l.to)); } };
    m.nodes.filter((n) => !n.in.length).forEach(visit);
    if (way < 0) order.reverse();
    const col = Array.from({ length: cols }, (_, c) => order.filter((n) => n.col === c).sort(by));
    for (const n of m.nodes) {
      n.lines = wrap(n.name.s, 13, (n.col === cols - 1 ? W - 8 - step * (cols - 1) + 8 : step) - 18);
      n.top = (n.lines.length + 1) * lead(13) + HEAD;
    }
    const big = Math.max(...m.nodes.map((n) => n.sum)), unit = 150 / big;
    const high = (ns) => ns.reduce((a, n) => a + n.top + Math.max(n.sum * unit, 2) + 12, -12), H = Math.max(...col.map(high));
    for (const ns of col) {
      let y = (H - high(ns)) / 2;
      for (const n of ns) { n.x = n.col * step; n.y = y + n.top; y = n.y + Math.max(n.sum * unit, 2) + 12; }
    }
    const bands = [], lanes = [], used = new Map(), take = (n, dir, h) => { const k = used.get(n) || { in: 0, out: 0 }, y = n.y + k[dir]; k[dir] += h; used.set(n, k); return y; };
    for (const l of [...m.links].sort((a, b) => a.to.y - b.to.y)) {
      const h = l.n * unit, a = take(l.from, "out", h), b = take(l.to, "in", h), x0 = l.from.x + 8, x1 = l.to.x, mx = (x0 + x1) / 2;
      for (let t = 0; t <= 1; t += 0.05) lanes.push([x0 + (x1 - x0) * (1.5 * t * (1 - t) + t ** 3), a + (b - a) * (3 * t * t - 2 * t ** 3) + h / 2]);
      bands.push(`<path data-v="${l.v}" data-value="${l.raw}" d="M${num(x0)} ${num(a)}C${num(mx)} ${num(a)} ${num(mx)} ${num(b)} ${num(x1)} ${num(b)}v${num(Math.max(h, 1))}C${num(mx)} ${num(b + h)} ${num(mx)} ${num(a + h)} ${num(x0)} ${num(a + Math.max(h, 1))}z"/>`);
    }
    const body = [`<g class="links" fill="${BLUE}" fill-opacity=".32">${bands.join("")}</g>`,
      `<g class="links" fill="${BLUE}">${m.nodes.map((n) => `<rect x="${num(n.x)}" y="${num(n.y)}" width="8" height="${num(Math.max(n.sum * unit, 2))}" rx="1"/>`).join("")}</g>`];
    let w = 0, hidden = 0;
    for (const n of m.nodes) {
      const y = n.y - n.top, wide = Math.max(...n.lines.map((l) => measure(l, 13)));
      hidden += lanes.filter((p) => p[0] > n.x && p[0] < n.x + wide && p[1] > y - 2 && p[1] < n.y - HEAD + 2).length;
      body.push(put(n.name, n.x, y + (n.lines.length * lead(13)) / 2, 13, INK.edgeLabel, { lines: n.lines, anchor: "start" }));
      body.push(text([sumOf(n)], n.x, y + (n.lines.length + 0.5) * lead(13), 13, INK.onNeutral, { anchor: "start", weight: 500 }));
      w = Math.max(w, n.x + 8, n.x + wide, n.x + measure(sumOf(n), 13, 500));
    }
    return { body: body.join(""), w: Math.min(w + 1, width), h: H + 1, hidden };
  }

  const sumOf = (n) => window.DIA_charts.grouped(String(+n.sum.toFixed(6)));

  function flowTree(m, width) {
    const { put, grouped } = window.DIA_charts, body = [], big = Math.max(...m.nodes.map((n) => n.sum)), seen = new Set(), IN = 18;
    let y = 0;
    const row = (n, link, deep) => {
      const x = deep * IN, val = link ? grouped(link.raw) : sumOf(n), vw = measure(val, 14, 500), ls = wrap(n.name.s, 14, width - x - vw - 14), first = !seen.has(n);
      const top = y, full = width - x, len = Math.max(((link ? link.n : n.sum) / big) * (width - IN * 4), 1);
      seen.add(n);
      const o = { lines: ls, anchor: "start" }, at = y + (ls.length * lead(14)) / 2;
      body.push(first ? put(n.name, x, at, 14, INK.onNeutral, o) : text(ls, x, at, 14, INK.onNeutral, o));
      body.push(text([val], x + full, y + lead(14) / 2, 14, INK.onNeutral, { anchor: "end", weight: 500 }));
      y += ls.length * lead(14) + 4;
      body.push(`<rect${link ? ` data-v="${link.v}" data-value="${link.raw}"` : ""} x="${x}" y="${num(y)}" width="${num(len)}" height="6" rx="${num(Math.min(2, len / 2))}" fill="${BLUE}"/>`);
      y += 18;
      if (!first) return top;
      const kids = n.out.map((l) => row(l.to, l, deep + 1));
      if (kids.length) body.push(`<path d="${kids.map((k, i) => `M${x + 5} ${num(i ? kids[i - 1] + 10 : top + ls.length * lead(14) + 14)}V${num(k + 10)}h8`).join("")}" fill="none" stroke="${RULE}"/>`);
      return top;
    };
    m.nodes.filter((n) => !n.in.length).forEach((n) => row(n, null, 0));
    return { body: body.join(""), w: width, h: y - 11 };
  }

  // ---- gantt ----
  function drawGantt(m, width) {
    const { SERIES, put, stack, head } = window.DIA_charts, top = head(m.title, null, width), body = [top.body], over = width < 480;
    const tasks = m.sections.flatMap((s) => s.tasks), t0 = Math.min(...tasks.map((t) => +t.start)), t1 = Math.max(...tasks.map((t) => +t.end));
    const col = over ? 0 : Math.max(...tasks.map((t) => measure(t.name.s, 13))) + 16, x = (t) => col + 6 + ((t - t0) / (t1 - t0)) * (width - col - 12);
    const day = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), months = [], first = new Date(t0), marks = [];
    for (let d = new Date(first.getFullYear(), first.getMonth() + 1, 1); +d <= t1; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(new Date(d));
    let y = top.h;
    const from = y + 18;
    body.push(...months.map((d) => text([d.toLocaleDateString("en-US", { month: "short" })], Math.min(x(+d), width - 14), y + 8, 12, INK.groupTitle)));
    y += 26;
    const grid = body.push("") - 1;
    m.sections.forEach((s, k) => {
      if (s.name) {
        const t = stack(s.name, 0, y + (k ? 8 : 0), 13, INK.groupTitle, width, { weight: 500 });
        body.push(t.body);
        y += t.h + 6 + (k ? 8 : 0);
      }
      for (const t of s.tasks) {
        const a = x(+t.start), b = x(+t.end), last = new Date(+t.end - 864e5), dates = t.point ? day(t.start) : `${day(t.start)} - ${day(last)}`, w = measure(dates, 12);
        body.push(put(t.name, 0, y + 9, 13, INK.edgeLabel, { anchor: "start" }));
        if (over) body.push(text([dates], width, y + 9, 12, INK.groupTitle, { anchor: "end" }));
        const row = over ? y + 26 : y + 9, own = `data-v="${t.v}" data-value="${t.raw}" fill="${SERIES[k % SERIES.length]}"`;
        marks.push(t.point ? `<path ${own} d="M${num(a)} ${num(row - 6)}l6 6l-6 6l-6-6z"/>` : `<rect ${own} x="${num(a)}" y="${num(row - 5)}" width="${num(b - a)}" height="10" rx="3"/>`);
        if (!over) {
          const right = b + 8 + w <= width, tx = right ? b + (t.point ? 12 : 8) : a - (t.point ? 12 : 8);
          marks.push(`<rect x="${num(right ? tx - 3 : tx - w - 3)}" y="${num(row - 8)}" width="${num(w + 6)}" height="16" fill="${INK.ground}"/>`, text([dates], tx, row, 12, INK.groupTitle, { anchor: right ? "start" : "end" }));
        }
        y += over ? 40 : 24;
      }
    });
    if (!over) body[grid] = `<path d="${months.map((d) => `M${num(x(+d))} ${num(from)}V${num(y)}`).join("")}" stroke="${INK.neutral}"/>`;
    return { body: body.join("") + marks.join(""), w: width, h: y };
  }
})();
