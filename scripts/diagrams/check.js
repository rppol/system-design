// Finds drawing faults in a mounted SVG (sizes in viewBox units) and compares a drawing with its model.
(() => {
  const SLACK = 1, STEP = 4, STRIDE = 32;
  const UNPAINTED = "defs,marker,clipPath,mask,symbol,pattern";
  const SHAPES = "path,rect,circle,ellipse,polygon,polyline,line";
  const MARKS = "[data-v],.data-point,[class*='bar-plot'],[class*='line-plot'],.pieCircle,.links,.nodes > .node > rect:only-child";
  const UNBOXED = ".edgeLabel,.edgeTerminals,.data-point,.messageText,.loopText";   // sits on whatever is below it

  window.DIA_check = (svg) => {
    const { seen, painted, pictures } = read(svg), view = svg.viewBox.baseVal, why = [], links = painted.filter((s) => s.line && s.el.matches("[data-e]"));
    let cut = seen.filter((l) => {
      const fault = cutBy(l, painted, view);
      if (fault) why.push(`cut: "${l.name}" ${fault}`);
      return fault;
    }).length;
    let through = seen.filter((l) => {
      const s = painted.find((s) => s.line && crosses(s, l, painted));
      if (s) why.push(`through: "${l.name}" by <${s.el.tagName}${s.el.id ? ` id="${s.el.id}"` : ""}>`);
      return s;
    }).length;
    let overlap = 0;
    seen.forEach((a, i) => seen.slice(i + 1).forEach((b) => {
      if (!a.rows.some((p) => b.rows.some((q) => touch(p.quad, q.quad)))) return;
      overlap++;
      why.push(`overlap: "${a.name}" and "${b.name}"`);
    }));
    pictures.forEach((p, i) => {
      const { x0, x1, y0, y1 } = bounds(p.quad);
      if (view.width && past(p.quad, view)) { cut++; why.push(`cut: the picture of ${p.name} past the viewBox`); }
      if (links.some((s) => near(s.quad, p.quad) && s.pointsNear(p.quad).some((q) => q.x > x0 + 1 && q.x < x1 - 1 && q.y > y0 + 1 && q.y < y1 - 1))) { through++; why.push(`through: the picture of ${p.name}`); }
      const own = (l) => p.el.tagName === "rect" && p.el.parentElement.contains(l.el) && l.rows.every((r) => r.quad.every((q) => q.x > x0 && q.x < x1 && q.y > y0 && q.y < y1));   // a value stands inside its circle
      for (const other of [...pictures.slice(i + 1), ...seen.filter((l) => !own(l))]) {
        if (!(other.rows || [other]).some((r) => touch(r.quad, p.quad))) continue;
        overlap++;
        why.push(`overlap: the picture of ${p.name} and "${other.name}"`);
      }
    });
    const t = Math.min(...seen.map((l) => l.size));
    return { cut, overlap, through, fo: svg.querySelectorAll("foreignObject").length, t: isFinite(t) ? +t.toFixed(2) : 0, why };
  };

  // The area under boxes and text, in square units. The ground of a group is not ink.
  window.DIA_ink = (svg) => {
    const { seen, painted, pictures } = read(svg), cells = new Set(), CELL = 4;
    const solid = painted.filter((s) => s.fill && !s.el.closest(".cluster,[data-g],[data-f]"));
    for (const q of [...[...solid, ...pictures].map((s) => s.quad), ...seen.flatMap((l) => l.rows.map((r) => r.quad))]) {
      const b = bounds(q);
      for (let x = Math.round(b.x0 / CELL); x < Math.round(b.x1 / CELL); x++) for (let y = Math.round(b.y0 / CELL); y < Math.round(b.y1 / CELL); y++) cells.add(`${x},${y}`);
    }
    return cells.size * CELL * CELL;
  };

  // [list in the model, mark in the drawing, name in a finding, comparison]
  const PARTS = [
    ["nodes", "n", "node", place], ["groups", "g", "group", place],
    ["edges", "e", "edge", join], ["messages", "m", "message", join],
    ["actors", "a", "actor", words], ["notes", "note", "note", words],
    ["numbers", "k", "number", words], ["frames", "f", "frame", ([el], f) => differ(sections(el).join(" | "), f.labels.map(squash).filter(Boolean).join(" | "))],
    ["texts", "x", "text", words],
    ["values", "v", "value", ([el], v) => differ(el.dataset.value, String(v.value))],
  ];

  window.DIA_parity = (svg, model) => {
    if (!model) return ["no model"];
    if (model.messages) model = { ...model, numbers: model.messages.flatMap((m, id) => (m.number ? { id, label: m.number } : [])) };
    const diffs = [], groups = new Map((model.groups || []).map((g) => [String(g.id), { group: g.group, box: frame(svg.querySelector(`[data-g="${CSS.escape(g.id)}"]`)) }]));
    for (const [list, mark, name, compare] of PARTS) {
      const drawn = Map.groupBy(svg.querySelectorAll(`[data-${mark}]`), (el) => el.getAttribute(`data-${mark}`));
      (model[list] || []).forEach((item, i) => {
        const id = String(item.id ?? i), els = drawn.get(id) || [], shapes = compare === join ? els.filter((el) => el.tagName !== "text") : els;
        drawn.delete(id);
        const diff = shapes.length === 1 ? compare(els, item, groups) : `drawn ${shapes.length} times`;
        if (diff) diffs.push(`${name} ${id}: ${diff}`);
      });
      for (const id of drawn.keys()) diffs.push(`${name} ${id}: not in the model`);
    }
    // Series share one axis, so all bars go together and all points go together.
    for (const [name, marks] of Map.groupBy(svg.querySelectorAll("[data-v]"), (el) => el.closest("[data-mark]")?.dataset.mark ?? el.tagName)) {
      const diff = misplaced(marks, name, model.log);
      if (diff) diffs.push(`${name} marks: ${diff}`);
    }
    if (diffs.length) return diffs;
    return model.messages ? misrouted(svg, model) : model.edges ? [...loose(svg, model), ...misread(svg, model), ...crowded(svg, model)] : diffs;
  };

  function words([el], item) { const want = squash(item.label ?? item); return drawnAs(el, want) ? "" : differ(squash(el.textContent), want); }

  // A dot between two words can be left out where the line breaks, and only there.
  function drawnAs(el, want) {
    const leaves = [...el.querySelectorAll("tspan,text:not(:has(tspan))")], lines = (leaves.length ? leaves : [el]).map((l) => squash(l.textContent)).join("\n");
    return new RegExp(`^${[...want].map((c) => (/[·•]/.test(c) ? `(?:\\n?${c}|\\n)` : `\\n?${c.replace(/[^\p{L}\p{N}]/u, (s) => `\\u{${s.codePointAt(0).toString(16)}}`)}`)).join("")}$`, "u").test(lines);
  }

  function place([el], item, groups) {
    const up = [];
    for (let g = item.group; g != null; g = groups.get(String(g))?.group) up.push(String(g));
    const b = frame(el);
    for (const [id, { box: f }] of groups) {
      if (!f || el.dataset.g === id) continue;
      const inside = b.left >= f.left - 1 && b.right <= f.right + 1 && b.top >= f.top - 1 && b.bottom <= f.bottom + 1;
      if (inside !== up.includes(id)) return `${inside ? "inside" : "outside"} group ${id}`;
    }
    return words([el], item);
  }

  const sections = (el) => [...el.querySelectorAll("[data-l]")].sort((a, b) => a.dataset.l - b.dataset.l).map((t) => squash(t.textContent)).filter(Boolean);

  // Each message runs between the columns of its actors, below the one before it, and inside its frames only.
  function misrouted(svg, { messages, frames }) {
    const root = svg.getScreenCTM().inverse(), diffs = [], REACH = 16;
    const column = (id) => { const b = bounds(boxQuad(svg.querySelector(`[data-a="${CSS.escape(id)}"] :is(rect,path,circle)`), root)); return (b.x0 + b.x1) / 2; };
    const lines = messages.map((m, i) => {
      const el = svg.querySelector(`path[data-m="${i}"]`), map = root.multiply(el.getScreenCTM());
      const [a, b] = [0, el.getTotalLength()].map((d) => DOMPoint.fromPoint(el.getPointAtLength(d)).matrixTransform(map));
      if (Math.abs(a.x - column(m.from)) > REACH) diffs.push(`message ${i}: starts away from ${m.from}`);
      if (Math.abs(b.x - column(m.to)) > REACH) diffs.push(`message ${i}: ends away from ${m.to}`);
      return a;
    });
    lines.forEach((p, i) => { if (i && p.y <= lines[i - 1].y) diffs.push(`message ${i}: above message ${i - 1}`); });
    (frames || []).forEach((f, i) => {
      const b = bounds(boxQuad(svg.querySelector(`[data-f="${i}"] :is(rect,path)`), root));
      lines.forEach((p, j) => {
        const inside = p.y > b.y0 && p.y < b.y1;
        if (inside !== (j >= f.first && j <= f.last)) diffs.push(`frame ${i}: ${inside ? "holds" : "does not hold"} message ${j}`);
      });
    });
    return diffs;
  }

  // Each link starts and ends beside the picture, the text or the frame of its nodes, not in an empty place.
  function loose(svg, { edges }) {
    const root = svg.getScreenCTM().inverse(), known = new Map();
    const boxes = (id) => {
      const key = CSS.escape(id), group = svg.querySelector(`[data-g="${key}"]`), node = svg.querySelector(`[data-n="${key}"]`);
      const rows = group ? [] : [...node.querySelectorAll("text")].flatMap((el) => textRows(el, root).map((r) => bounds(r.quad)));
      const marks = group ? [group.querySelector("rect")] : [...node.querySelectorAll("[data-p],rect,path,circle")];
      return [...marks.map((el) => bounds(boxQuad(el, root))), ...(group || !rows.length ? [] : [{ x0: Math.min(...rows.map((r) => r.x0)), x1: Math.max(...rows.map((r) => r.x1)), y0: Math.min(...rows.map((r) => r.y0)), y1: Math.max(...rows.map((r) => r.y1)) }])];   // a line starts after the widest row of the text
    };
    return edges.flatMap((e, i) => {
      const path = svg.querySelector(`path[data-e="${i}"]`), ends = [[0, e.from], [path.getTotalLength(), e.to]];
      return ends.flatMap(([at, id]) => {
        const p = path.getPointAtLength(at), room = 26;
        if (!known.has(id)) known.set(id, boxes(id));
        const far = Math.min(...known.get(id).map((b) => Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.y0 - p.y, 0, p.y - b.y1))));
        return far > room ? [`edge ${i}: ends ${Math.round(far)} away from ${id}`] : [];
      });
    });
  }

  // Places, colours and texts of links that say something else than the source.
  function misread(svg, { nodes, edges }) {
    const root = svg.getScreenCTM().inverse(), out = [], label = new Map(nodes.map((n) => [n.id, n.label])), known = new Map();
    const at = (id) => {
      if (!known.has(id)) { const el = svg.querySelector(`[data-n="${CSS.escape(id)}"]`), b = bounds(boxQuad(el.querySelector("[data-p]") || el, root)); known.set(id, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]); }
      return known.get(id);
    };
    const before = (a, b, k, place = at) => { const [p, q] = [place(a), place(b)]; return DIA_kit.inRow(p[k], q[k]) ? p[1 - k] < q[1 - k] : p[k] < q[k]; };
    const reads = (ids, k, place) => ids.every((id, i) => !i || before(ids[i - 1], id, k, place));
    const number = (id) => (/^-?[\d.]+$/.test(label.get(id) ?? "") ? +label.get(id) : NaN), side = (e) => /\bright\b/i.test(e.label) - /\bleft\b/i.test(e.label), sided = new Set();
    for (const [id, list] of Map.groupBy(edges.filter((e) => e.from !== e.to && label.has(e.from) && label.has(e.to)), (e) => e.from)) {
      const search = list.length === 2 && Math.min(...list.map((e) => number(e.to))) < number(id) && number(id) < Math.max(...list.map((e) => number(e.to)));
      if (!search && !(list.some((e) => side(e) < 0) && list.some((e) => side(e) > 0))) continue;
      list.forEach((e) => sided.add(e.to));
      const rank = search && !list.some(side) ? (e) => number(e.to) : side;
      for (const a of list) for (const b of list) if (rank(a) < rank(b) && !before(a.to, b.to, 0)) out.push(`node ${a.to}: not at the left of ${b.to}`);
    }
    const corners = (i) => [...svg.querySelector(`path[data-e="${i}"]`).getAttribute("d").matchAll(/(?:^M|Q|L(?=[^A-Z]+$))([\d.-]+) ([\d.-]+)/g)].map((q) => [+q[1], +q[2]]);
    const branched = (ids) => [...Map.groupBy(edges.map((e, i) => ({ ...e, i })).filter((e) => ids.includes(e.to)), (e) => e.from).values()].every((list) => DIA_kit.branched(list.sort((a, b) => ids.indexOf(a.to) - ids.indexOf(b.to)).map((e) => ({ id: e.to, at: at(e.to), path: corners(e.i) }))));
    // A node beside a branch line stands in the column of that line, and in one column the first node is above the next.
    const stem = (id) => { const i = edges.findIndex((e) => e.to === id), [end, turn, more] = i < 0 ? [] : corners(i).reverse(); return more && Math.abs(end[1] - turn[1]) < 1 ? Math.round(turn[0]) : NaN; };
    const column = (id) => [stem(id) || at(id)[0], at(id)[1]], down = (ids) => ids.every((a, i) => ids.slice(i + 1).every((b) => stem(a) !== stem(b) || at(a)[1] < at(b)[1] || Math.abs(at(a)[0] - at(b)[0]) > 200));
    // Nodes with the same neighbours have only the source to order them.
    const near = new Map(nodes.map((n) => [n.id, []]));
    edges.forEach((e) => { near.get(e.from)?.push(`>${e.to}`); near.get(e.to)?.push(`<${e.from}`); });
    for (const list of Map.groupBy(nodes.filter((n) => near.get(n.id).length && !sided.has(n.id)), (n) => [n.group, ...near.get(n.id).sort()].join("\0")).values()) {
      const ids = list.map((n) => n.id);
      const linked = [...new Set(edges.flatMap((e) => [e.from, e.to]).filter((id) => ids.includes(id)))];   // the source has two orders: of the nodes, and of their links
      if (![ids, linked].some((l) => ((down(l) && (reads(l, 0) || reads(l, 0, column))) || reads(l, 1)) && branched(l))) out.push(`nodes ${ids.join(", ")}: not in source order`);
    }
    const paint = (hue) => DIA_kit.HUES[hue][0];
    edges.forEach((e, i) => {
      const path = svg.querySelector(`path[data-e="${i}"]`), stroke = path.getAttribute("stroke");
      const to = nodes.find((n) => n.id === e.to)?.hue, against = (hue) => stroke === paint(hue) && to !== hue;
      if ((/^(no|false)\b(?!\s+[a-z])/i.test(e.label) && against("green")) || (/^(yes|true)\b(?!\s+[a-z])/i.test(e.label) && against("red"))) out.push(`edge ${i}: "${e.label}" in the colour of the other answer`);
      const points = [...path.getAttribute("d").matchAll(/([ML])(-?[\d.]+) (-?[\d.]+)/g)].map(([, k, x, y]) => ({ k, x: +x, y: +y }));
      if (points.some((p, j) => j && p.k === "L" && points[j - 1].k === "M" && Math.abs(p.x - points[j - 1].x) > 1.5 && Math.abs(p.y - points[j - 1].y) > 1.5)) out.push(`edge ${i}: slopes`);
      const text = [...svg.querySelectorAll(`text[data-e="${i}"]`)].find((el) => squash(el.textContent) === squash(e.label));
      if (!text || !e.label || e.from === e.to) return;
      const b = bounds(boxQuad(text, root)), end = path.getTotalLength();
      let far = Infinity;
      for (let d = 0; d <= end; d += STEP) { const p = path.getPointAtLength(d); far = Math.min(far, Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.y0 - p.y, 0, p.y - b.y1))); }
      if (far > 12) out.push(`edge ${i}: its text "${e.label}" stands ${Math.round(far)} away from it`);
    });
    return out;
  }

  // Names in one line stand 16px apart from the next name or picture, and texts of links 12px, so two of them do not read as one.
  function crowded(svg, { edges }) {
    const root = svg.getScreenCTM().inverse(), names = [], pictures = [], out = [], rows = (el) => textRows(el, root).map((r) => bounds(r.quad));
    for (const el of svg.querySelectorAll("[data-n]")) {
      const mark = el.querySelector("[data-p]"), id = el.dataset.n;
      if (!mark) continue;
      const b = bounds(boxQuad(mark, root));
      pictures.push({ id, b });
      for (const t of el.querySelectorAll("text")) for (const r of rows(t)) if (r.x0 < b.x0 || r.x1 > b.x1 || r.y0 < b.y0 || r.y1 > b.y1) names.push({ id, b: r });
    }
    const tags = edges.flatMap((e, id) => [...svg.querySelectorAll(`text[data-e="${id}"]`)].filter((t) => e.label && drawnAs(t, squash(e.label))).flatMap((t) => rows(t).map((b) => ({ id, b }))));
    const pairs = (list, others, room, name) => {
      for (const p of list) for (const q of others) if (p !== q && p.id !== q.id && Math.min(p.b.y1, q.b.y1) - Math.max(p.b.y0, q.b.y0) > 2) {
        const apart = Math.max(q.b.x0 - p.b.x1, p.b.x0 - q.b.x1) - 2 * SLACK;
        if (apart < room - 0.6) out.push(`${name} ${[p.id, q.id].sort().join(" and ")}: ${Math.round(apart)} apart in one line`);
      }
    };
    pairs(names, [...names, ...pictures], 16, "nodes");
    pairs(tags, tags, 12, "edges");
    return [...new Set(out)];
  }

  function join(els, item) {
    const path = els.find((el) => el.tagName !== "text"), css = getComputedStyle(path), d = path.dataset;
    const line = css.strokeDasharray !== "none" ? "dotted" : parseFloat(css.strokeWidth) > 2 ? "thick" : "solid";
    const row = (ends, texts) => [...ends, ...texts.map(squash).filter(Boolean).sort()].join(" | ");
    return differ(row([line, d.s, d.t], els.filter((el) => el !== path).map((el) => (item.label && drawnAs(el, squash(item.label)) ? item.label : el.textContent))),
      row([item.line, item.start, item.end], [item.label, ...(item.cards || [])]));
  }

  // The size or the position of the marks on one axis must follow their values in a straight line.
  function misplaced(marks, kind, log) {
    const rows = marks.map((el) => ({ b: el.getBBox(), el, v: el.dataset.value.split(",").map(Number) })).filter((r) => r.v.every(Number.isFinite));
    if (rows.length < 2) return "";
    const x = rows.map(({ b }) => b.x + b.width / 2), y = rows.map(({ b }) => -b.y - b.height / 2), v = rows.map((r) => (log ? Math.log(r.v[0]) : r.v[0]));
    if (rows[0].v.length === 2) return follows(v, x) && follows(rows.map((r) => r.v[1]), y) ? "" : "a point is not at its x and y";
    const same = (k) => rows.every((r) => Math.abs(r.b[k] - rows[0].b[k]) < 1), paths = rows[0].el.tagName === "path" ? rows.map((r) => r.el) : [];
    const band = paths.map((el) => +/v([\d.]+)C/.exec(el.getAttribute("d"))?.[1]);
    let sizes = [rows.map(({ b }) => b.height), rows.map(({ b }) => b.width)], want = v.map(Math.abs);
    if (paths.length) sizes.push(paths.map((el) => el.getTotalLength()));                  // the outline of a pie slice grows with its angle
    if (band.length && band.every(Number.isFinite)) sizes = [band];                        // a sankey band is as thick as its value
    else if (kind === "point" || kind !== "bar" && same("width") && same("height") && !paths.some((el) => /a/i.test(el.getAttribute("d")))) { sizes = [y, x]; want = v; }   // points; the middle of a triangle is a little off
    return sizes.some((s) => follows(want, s, want === v ? 1.5 : SLACK)) ? "" : `sizes ${sizes[0].map((s) => s.toFixed(1))} for values ${rows.map((r) => r.v[0])}`;
  }

  function follows(v, size, slack = SLACK) {
    const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length, mv = mean(v), ms = mean(size);
    const spread = Math.max(...v) > Math.min(...v) && v.reduce((a, x) => a + (x - mv) ** 2, 0);
    const slope = spread ? v.reduce((a, x, i) => a + (x - mv) * (size[i] - ms), 0) / spread : 0;
    return (slope > 0 || !spread) && v.every((x, i) => Math.abs(size[i] - ms - slope * (x - mv)) <= slack);
  }

  const differ = (got, want) => got !== want && `${got} for ${want}`;
  const frame = (el) => el && ((el.matches("[data-g]") && el.querySelector("rect")) || el).getBoundingClientRect();

  function read(svg) {
    const root = svg.getScreenCTM().inverse(), shapes = [], labels = [];
    [...svg.querySelectorAll("*")].forEach((el, z) => {
      if (el.closest(UNPAINTED)) return;
      if (el.matches("text")) labels.push(label(el, z, textRows(el, root)));
      else if (el.matches("foreignObject")) labels.push(label(el, z, htmlRows(el, root)));
      else if (el.matches(SHAPES) && !el.closest("svg svg")) shapes.push(shape(el, z, root));
    });
    const pictures = [...svg.querySelectorAll("[data-p]")].map((el) => ({ el, name: el.closest("[data-n]").dataset.n, quad: boxQuad(el, root) }));
    return { seen: labels.filter((l) => l.rows.length), painted: shapes.filter((s) => s.fill || s.line), pictures };
  }

  function cutBy(l, painted, view) {
    for (const row of l.rows) {
      if (view.width && past(row.quad, view)) return "past the viewBox";
      const cover = painted.find((s) => s.opaque && s.z > l.z && near(s.quad, row.quad) && spots(row).some((p) => s.holds(p)));
      if (cover) return `under a <${cover.el.tagName}>`;
      if (l.el.closest(UNBOXED)) continue;
      const boxes = painted.filter((s) => s.fill && s.z < l.z && !s.el.closest(MARKS)).sort((a, b) => a.area - b.area);
      // A long title can have its middle outside its group, so its ends count too.
      const home = [0.5, 0, 1].map((x) => boxes.find((s) => s.holds(spot(row, x, 0.5)))).find(Boolean);
      if (home && !row.quad.every((p) => home.holds(p))) return `wider than its <${home.el.tagName}>`;
    }
    return "";
  }

  function crosses(s, l, painted) {
    return l.rows.some((row) => {
      if (!near(s.quad, row.quad)) return false;
      const back = row.m.inverse(), b = row.box;
      const hits = s.pointsNear(row.quad).filter((p) => { const q = p.matrixTransform(back); return q.x > b.x0 && q.x < b.x1 && q.y > b.y0 && q.y < b.y1; });
      if (!hits.length) return false;
      const patches = painted.filter((o) => o.opaque && o.z > s.z && o.z < l.z && near(o.quad, row.quad));
      return hits.some((p) => !patches.some((o) => o.holds(p)));
    });
  }

  function label(el, z, rows) {
    const m = rows[0]?.m;
    const name = el.textContent.trim().replace(/\s+/g, " ").slice(0, 60);
    return { el, z, rows, name, size: m ? rows[0].font * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) : Infinity };
  }

  function textRows(el, root) {
    if (!el.textContent.trim() || !shown(el)) return [];
    const m = root.multiply(el.getScreenCTM()), lines = [];
    const kids = [...el.children].filter((c) => c.tagName === "tspan");
    for (const part of kids.length ? kids : [el]) {
      if (!part.textContent.trim()) continue;
      const b = part.getBBox(), last = lines.at(-1);
      if (!b.width) continue;
      if (last && Math.abs(last.y - b.y) < 1) { const x = Math.min(last.x, b.x); last.width = Math.max(last.x + last.width, b.x + b.width) - x; last.x = x; }
      else lines.push({ x: b.x, y: b.y, width: b.width, height: b.height });
    }
    const font = Math.min(...(kids.length ? kids : [el]).map((k) => parseFloat(getComputedStyle(k).fontSize)));
    return lines.map((b) => row(b, m, font));
  }

  // Baked drawings from before the redraw keep their labels in HTML.
  function htmlRows(el, root) {
    if (!el.textContent.trim() || !shown(el)) return [];
    const m = root.multiply(el.getScreenCTM()), back = el.getScreenCTM().inverse(), rows = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      if (!walk.currentNode.data.trim()) continue;
      const range = document.createRange(), font = parseFloat(getComputedStyle(walk.currentNode.parentElement).fontSize);
      range.selectNodeContents(walk.currentNode);
      for (const r of range.getClientRects()) {
        const p = new DOMPoint(r.left, r.top).matrixTransform(back), q = new DOMPoint(r.right, r.bottom).matrixTransform(back);
        if (q.x > p.x) rows.push(row({ x: p.x, y: p.y, width: q.x - p.x, height: q.y - p.y }, m, font));
      }
    }
    return rows;
  }

  // The font box is taller than its glyphs, so take the empty part off the top before the slack.
  function row(b, m, font) {
    const k = SLACK / (Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1);
    const box = { x0: b.x + k, x1: b.x + b.width - k, y0: b.y + b.height * 0.12 + k, y1: b.y + b.height - k };
    return { box, m, font, quad: corners(box.x0, box.y0, box.x1, box.y1, m) };
  }

  function shape(el, z, root) {
    const s = { el, z };
    const css = getComputedStyle(el), see = shown(el) ? opacity(el) : 0;
    const fill = css.fill === "none" ? 0 : see * css.fillOpacity * alpha(css.fill);
    s.line = css.stroke !== "none" && parseFloat(css.strokeWidth) > 0 && see * css.strokeOpacity * alpha(css.stroke) > 0.05;
    s.fill = fill > 0.02 && el.tagName !== "line";
    s.opaque = s.fill && fill > 0.95;
    if (!s.fill && !s.line) return s;
    const b = el.getBBox(), m = root.multiply(el.getScreenCTM()), back = m.inverse();
    s.quad = boxQuad(el, root);
    s.area = b.width * b.height * Math.abs(m.a * m.d - m.b * m.c);
    s.holds = (p) => {
      const at = el.ownerSVGElement.createSVGPoint();   // isPointInFill refuses a DOMPoint
      at.x = p.x; at.y = p.y;
      return el.isPointInFill(at.matrixTransform(back));
    };
    s.pointsNear = walker(el, m);
    return s;
  }

  // Reading a point of a path is slow, so walk it in long strides, take short steps only near the text, and keep each point.
  function walker(el, m) {
    const k = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1, known = new Map();
    const at = (d) => known.get(d) || known.set(d, DOMPoint.fromPoint(el.getPointAtLength(d / k)).matrixTransform(m)).get(d);
    let end;
    return (quad) => {
      end ??= el.getTotalLength() * k;
      const b = bounds(quad), out = [];
      const close = (p) => p.x > b.x0 - STRIDE && p.x < b.x1 + STRIDE && p.y > b.y0 - STRIDE && p.y < b.y1 + STRIDE;
      for (let from = 0; from < end; from += STRIDE) {
        if (close(at(from))) for (let d = from; d < Math.min(end, from + STRIDE); d += STEP) out.push(at(d));
      }
      return out;
    };
  }

  const squash = (s) => String(s ?? "").replace(/\s+/g, "");
  const shown = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const alpha = (color) => { const m = /^rgba\(.*,\s*([\d.]+)\)$/.exec(color); return m ? +m[1] : 1; };
  function opacity(el) {
    let o = 1;
    for (; el && el.tagName !== "DIV"; el = el.parentElement) o *= getComputedStyle(el).opacity;
    return o;
  }

  const past = (quad, view) => quad.some((p) => p.x < view.x || p.y < view.y || p.x > view.x + view.width || p.y > view.y + view.height);
  const corners = (x0, y0, x1, y1, m) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
  const boxQuad = (el, root) => { const b = el.getBBox(); return corners(b.x, b.y, b.x + b.width, b.y + b.height, root.multiply(el.getScreenCTM())); };
  const spot = ({ box: b, m }, x, y) => new DOMPoint(b.x0 + (b.x1 - b.x0) * x, b.y0 + (b.y1 - b.y0) * y).matrixTransform(m);
  const spots = (row) => [0, 0.25, 0.5, 0.75, 1].flatMap((x) => [0, 0.5, 1].map((y) => spot(row, x, y)));
  const span = (q, x, y) => { const d = q.map((p) => p.x * x + p.y * y); return [Math.min(...d), Math.max(...d)]; };
  const apart = (a, b, x, y) => { const [a0, a1] = span(a, x, y), [b0, b1] = span(b, x, y); return a1 < b0 || b1 < a0; };
  function bounds(q) { return q.bounds ??= { x0: Math.min(q[0].x, q[1].x, q[2].x, q[3].x), x1: Math.max(q[0].x, q[1].x, q[2].x, q[3].x), y0: Math.min(q[0].y, q[1].y, q[2].y, q[3].y), y1: Math.max(q[0].y, q[1].y, q[2].y, q[3].y) }; }
  const near = (p, q) => { const a = bounds(p), b = bounds(q); return a.x1 >= b.x0 && b.x1 >= a.x0 && a.y1 >= b.y0 && b.y1 >= a.y0; };
  // Two boxes miss each other when one of their four side directions separates them.
  const touch = (a, b) => near(a, b) && ![a, b].some((q) => [[q[0], q[1]], [q[1], q[2]]].some(([p, r]) => apart(a, b, r.x - p.x, r.y - p.y)));
})();
