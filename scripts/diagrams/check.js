// Finds drawing faults in a mounted SVG (sizes in viewBox units) and compares a drawing with its model.
(() => {
  const SLACK = 1, STEP = 2;
  const UNPAINTED = "defs,marker,clipPath,mask,symbol,pattern";
  const SHAPES = "path,rect,circle,ellipse,polygon,polyline,line";
  const MARKS = ".data-point,[class*='bar-plot'],[class*='line-plot'],.pieCircle,.links,.nodes > .node > rect:only-child";
  const UNBOXED = ".edgeLabel,.edgeTerminals,.data-point,.messageText,.loopText";   // sits on whatever is below it

  window.DIA_check = (svg) => {
    const root = svg.getScreenCTM().inverse(), all = [...svg.querySelectorAll("*")];
    const shapes = [], labels = [], why = [];
    all.forEach((el, z) => {
      if (el.closest(UNPAINTED)) return;
      if (el.matches("text")) labels.push(label(el, z, textRows(el, root)));
      else if (el.matches("foreignObject")) labels.push(label(el, z, htmlRows(el, root)));
      else if (el.matches(SHAPES) && !el.closest("svg svg")) shapes.push(shape(el, z, root));
    });
    const seen = labels.filter((l) => l.rows.length);
    const painted = shapes.filter((s) => s.fill || s.line);
    const view = svg.viewBox.baseVal;

    const cut = seen.filter((l) => {
      const fault = cutBy(l, painted, view);
      if (fault) why.push(`cut: "${l.name}" ${fault}`);
      return fault;
    }).length;
    const through = seen.filter((l) => {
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
    const t = Math.min(...seen.map((l) => l.size));
    return { cut, overlap, through, fo: svg.querySelectorAll("foreignObject").length, t: isFinite(t) ? +t.toFixed(2) : 0, why };
  };

  window.DIA_parity = (svg, model) => {
    const diffs = [], groups = new Map(model.groups.map((g) => [g.id, g]));
    const only = (mark, id) => {
      const els = [...svg.querySelectorAll(`[data-${mark}]`)].filter((e) => e.getAttribute(`data-${mark}`) === String(id));
      if (mark === "e") return els;
      if (els.length !== 1) diffs.push(`${mark === "n" ? "node" : "group"} ${id}: drawn ${els.length} times`);
      return els.slice(0, 1);
    };
    const boxOf = (el) => (el.querySelector("rect,path,circle,ellipse,polygon") || el).getBoundingClientRect();
    const parents = (item) => { const up = []; for (let g = item.group; g != null; g = groups.get(g)?.group) up.push(g); return up; };

    const frames = new Map(model.groups.flatMap((g) => only("g", g.id).map((el) => [g.id, boxOf(el)])));
    const place = (kind, item, el) => {
      const got = squash(el.textContent), b = boxOf(el), up = parents(item);
      if (got !== squash(item.label)) diffs.push(`${kind} ${item.id}: "${got}" for "${squash(item.label)}"`);
      for (const [id, f] of frames) {
        if (id === item.id) continue;
        const inside = b.left >= f.left - 1 && b.right <= f.right + 1 && b.top >= f.top - 1 && b.bottom <= f.bottom + 1;
        if (inside !== up.includes(id)) diffs.push(`${kind} ${item.id}: ${inside ? "inside" : "outside"} group ${id}`);
      }
    };
    model.nodes.forEach((n) => only("n", n.id).forEach((el) => place("node", n, el)));
    model.groups.forEach((g) => only("g", g.id).forEach((el) => place("group", g, el)));

    model.edges.forEach((e, i) => {
      const els = only("e", i), paths = els.filter((el) => el.tagName !== "text");
      if (paths.length !== 1) return diffs.push(`edge ${i}: drawn ${paths.length} times`);
      const css = getComputedStyle(paths[0]);
      const line = css.strokeDasharray !== "none" ? "dotted" : parseFloat(css.strokeWidth) > 2 ? "thick" : "solid";
      const texts = els.filter((el) => el.tagName === "text").map((el) => squash(el.textContent)).filter(Boolean);
      const want = [e.line, e.start, e.end, ...[e.label, ...(e.cards || [])].map(squash).filter(Boolean).sort()].join(" | ");
      const got = [line, paths[0].dataset.s, paths[0].dataset.t, ...texts.sort()].join(" | ");
      if (got !== want) diffs.push(`edge ${i}: ${got} for ${want}`);
    });
    for (const [mark, list] of [["n", model.nodes], ["g", model.groups], ["e", model.edges]]) {
      const ids = new Set(list.map((x, i) => String(mark === "e" ? i : x.id)));
      svg.querySelectorAll(`[data-${mark}]`).forEach((el) => { const id = el.getAttribute(`data-${mark}`); if (!ids.has(id)) diffs.push(`data-${mark} ${id}: not in the model`); });
    }
    return diffs;
  };

  function cutBy(l, painted, view) {
    for (const row of l.rows) {
      if (view.width && row.quad.some((p) => p.x < view.x || p.y < view.y || p.x > view.x + view.width || p.y > view.y + view.height)) return "past the viewBox";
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
      const hits = s.points().filter((p) => { const q = p.matrixTransform(back); return q.x > b.x0 && q.x < b.x1 && q.y > b.y0 && q.y < b.y1; });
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
    s.quad = corners(b.x, b.y, b.x + b.width, b.y + b.height, m);
    s.area = b.width * b.height * Math.abs(m.a * m.d - m.b * m.c);
    s.holds = (p) => {
      const at = el.ownerSVGElement.createSVGPoint();   // isPointInFill refuses a DOMPoint
      at.x = p.x; at.y = p.y;
      return el.isPointInFill(at.matrixTransform(back));
    };
    let points;
    s.points = () => points ??= sample(el, m);
    return s;
  }

  function sample(el, m) {
    const end = el.getTotalLength(), step = STEP / (Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1), out = [];
    for (let at = 0; at < end; at += step) out.push(DOMPoint.fromPoint(el.getPointAtLength(at)).matrixTransform(m));
    return out;
  }

  const squash = (s) => String(s || "").replace(/\s+/g, "");
  const shown = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const alpha = (color) => { const m = /^rgba\(.*,\s*([\d.]+)\)$/.exec(color); return m ? +m[1] : 1; };
  function opacity(el) {
    let o = 1;
    for (; el && el.tagName !== "DIV"; el = el.parentElement) o *= getComputedStyle(el).opacity;
    return o;
  }

  const corners = (x0, y0, x1, y1, m) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
  const spot = ({ box: b, m }, x, y) => new DOMPoint(b.x0 + (b.x1 - b.x0) * x, b.y0 + (b.y1 - b.y0) * y).matrixTransform(m);
  const spots = (row) => [0, 0.25, 0.5, 0.75, 1].flatMap((x) => [0, 0.5, 1].map((y) => spot(row, x, y)));
  const span = (q, x, y) => { const d = q.map((p) => p.x * x + p.y * y); return [Math.min(...d), Math.max(...d)]; };
  const apart = (a, b, x, y) => { const [a0, a1] = span(a, x, y), [b0, b1] = span(b, x, y); return a1 < b0 || b1 < a0; };
  const near = (a, b) => !apart(a, b, 1, 0) && !apart(a, b, 0, 1);
  // Two boxes miss each other when one of their four side directions separates them.
  const touch = (a, b) => near(a, b) && ![a, b].some((q) => [[q[0], q[1]], [q[1], q[2]]].some(([p, r]) => apart(a, b, r.x - p.x, r.y - p.y)));
})();
