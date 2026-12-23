// Draws flowchart, state and class diagrams: Mermaid parses them, ELK places them, this file sizes and paints them.
// A part of a flowchart is a picture with its text below it or at its right. A class is a table.
(() => {
  const { esc, HUES, INK, tint, hueOf, plain, measure, wrap, text, icon, picture, lead, num, inRow } = DIA_kit;
  const NODE = 15, SMALL = 13, EDGE = 13, TITLE = 14, BOLD = 560, PAD = 16, TALL = 900, ROW = { x: 14, y: 8 };
  const full = (width) => (width < 800 ? 0.93 : 0.86);   // mmFull in game/app.js: the reader takes this scale as full size
  const GAP = 5;
  const SHAPES = {
    squareRect: "part", roundedRect: "part", stadium: "part", circle: "part", doublecircle: "part", cylinder: "part", subroutine: "part", hexagon: "part", lean_right: "part", iconSquare: "part",
    diamond: "decision", rect: "state", classBox: "class", note: "note", stateStart: "start", stateEnd: "end", choice: "choice", fork: "bar", join: "bar",
  };
  const HEADS = { none: "none", "": "none", undefined: "none", arrow_point: "arrow", arrow_barb: "arrow",
    extension: "triangle-open", composition: "diamond", aggregation: "diamond-open", dependency: "arrow", arrow_circle: "circle", arrow_cross: "cross" };
  const LINES = { normal: "solid", dotted: "dotted", solid: "solid", dashed: "dotted", thick: "thick", invisible: "hidden" };
  const BLANK = new Set(["start", "end", "choice", "bar"]);   // their labels are ids
  const KINDS = { interface: "teal", abstract: "purple", enumeration: "gold", enum: "gold" };
  const PICTURED = new Set(["part", "decision"]);
  const VALUE = /^(.{1,4}|(?=.*[^a-z])\S{5,11})$/i;

  window.DIA_graphModel = async (src) => {
    const { nodes, edges, groups } = await read(src);
    return { nodes, groups, edges: edges.filter((e) => e.line !== "hidden").map((e) => ({ ...e, cards: e.cards.filter(Boolean) })) };
  };

  let last = {};   // one source is drawn at several widths in a row
  window.DIA_graph = async (src, { dir, width, id, pictures }) => {
    if (last.src !== src || last.pictures !== pictures) last = { src, pictures, m: { ...scopes(await read(src, pictures)), laid: new Map() } };
    last.m.side = pictureSize(last.m.all.size - last.m.kids.size + 1, width);
    const laid = await unbroken(last.m, dir, width), tries = [[gather, centre], [gather], []].map((steps) => () => { const d = { ...copy(laid), cost: laid.cost }; steps.forEach((f) => f(d, last.m)); aside(d, width); return { d, bad: seat(d) }; });
    let { d, bad } = tries[0]();
    if (bad >= 10) for (const next of tries.slice(1)) { const found = next(); if (found.bad < 10) { ({ d } = found); break; } }   // a step that takes the room of a text is not worth it
    return { svg: await paint(d, id), cost: Math.ceil(d.cost * (last.m.own && last.m.own !== dir ? 2 : 1)), w: Math.ceil(d.w), h: Math.ceil(d.h), t: d.edges.some((e) => e.tags.length) || d.nodes.some((n) => n.body?.length || n.node.shape === "class" || n.node.shape === "note") ? EDGE : d.groups.some((g) => g.lines.length) ? TITLE : NODE };
  };

  async function read(src, pictures = {}) {
    const { db } = await DIA_kit.parse(src), data = db.getData(), nodes = [], groups = [];
    const holders = new Map(data.nodes.filter((n) => n.shape === "noteGroup").map((n) => [n.id, n.parentId]));   // Mermaid boxes a state with its note
    for (const n of data.nodes) {
      if (holders.has(n.id)) continue;
      const [pictured, lines] = (pictures[n.id] || "-").split("|"), label = plain(n.label), named = lines ? headline(label, +lines) : !n.isGroup && PICTURED.has(SHAPES[n.shape]) && splitName(label);
      const base = { id: n.id, label: named || label, source: label, titled: lines ? named.includes("\n") : !!named, fixed: !!lines, group: (holders.has(n.parentId) ? holders.get(n.parentId) : n.parentId) ?? null, hue: hueOf([...(n.cssCompiledStyles || []), ...(n.cssStyles || [])]) };
      const shape = SHAPES[n.shape];
      if (n.isGroup) groups.push({ ...base, dir: n.explicitDir ? n.dir : null });
      else if (!shape) throw new Error(`no drawing for the shape ${n.shape}`);
      else if (shape === "class") nodes.push(classNode(n, { ...base, hue: base.hue === "neutral" ? KINDS[n.annotations[0]?.toLowerCase()] || "blue" : base.hue }));
      else {
        const said = pictured, brand = shape === "part" && said[0] !== "=" ? DIA_logo(n.icon, base.label) : null, drawn = brand && (await icon(brand, 0, 0, 100, "", INK.ground)), logo = drawn ? brand : null, size = drawn && drawn.match(/ (width|height)="[\d.]+/g).slice(0, 2).map((s) => +s.split('"')[1] / 100);
        const name = said.replace("=", ""), art = PICTURED.has(shape) && !logo && name !== "-" && (await picture(name));   // "=" keeps the logo away from a label that only looks like a product
        if (shape === "state" && base.hue === "neutral") { const [name] = label.split("\n"); base.hue = FAIL.test(name) ? "red" : GOOD.test(name) ? "green" : "blue"; }
        nodes.push({ ...base, label: BLANK.has(shape) ? "" : base.label, shape, logo, size, product: !!n.icon, art: art ? { name, ...art } : null, value: PICTURED.has(shape) && !logo && !art && VALUE.test(base.label) });
      }
    }
    const notes = new Set(nodes.filter((n) => n.shape === "note").map((n) => n.id));
    const edges = data.edges.map((e) => ({
      from: e.start, to: e.end, label: plain(e.label), start: HEADS[e.arrowTypeStart], end: HEADS[e.arrowTypeEnd],
      line: notes.has(e.start) || notes.has(e.end) ? "dotted" : LINES[e.pattern ?? "normal"], cards: [e.startLabelRight, e.endLabelLeft].map(plain),
    }));
    for (const n of nodes) {   // a class box is wide enough for a cardinality between two of its lines
      const sides = [edges.filter((e) => e.from === n.id), edges.filter((e) => e.to === n.id)];
      n.least = Math.min(300, Math.max(...sides.map((side) => { const card = longest(side.flatMap((e) => e.cards), EDGE); return card && (side.length + 1) * (card + 18); })));
    }
    const odd = edges.find((e) => !e.line || !e.start || !e.end);
    if (odd) throw new Error(`no drawing for the link ${odd.from} to ${odd.to}`);
    if (nodes.some((n) => n.shape === "state" && /half.?open/i.test(n.label))) for (const n of nodes) if (n.hue === "blue" && /^(open|closed)\b/i.test(n.label)) n.hue = /^open/i.test(n.label) ? "red" : "green";   // a circuit breaker
    titles(nodes);
    equals(nodes, edges);
    outcomes(nodes, edges);
    return { nodes, edges, groups, dir: FLOW[db.getDirection?.()] };
  }

  const GOOD = /success|succeed|(?<!in|auto)complete|\bdone|(?<!un)healthy|committed|approved|delivered|settled|resolved|paid|published|(?<!not ?)ready$|^ok$/i;
  const FAIL = /fail|error|exception|reject|den(y|ied)|drop|\blost\b|\bloses?\b|(data|packet|message) loss|crash|taken.?down|overspen|\bfiring|\bdlq|dead.?letter|unhealthy|expired|abandon|escalat|abort|dead|timed?.?out|invalid|kill|block|unavailable|evict|stale|wrong|overload/i;
  // A link that is one of several ways out takes the red or the green of its end when the words at its end or on it say failure or success.
  const YES = /^(yes|true)\b(?!\s+[a-z])/i, NO = /^(no|false)\b(?!\s+[a-z])/i;   // no green on a "no", no red on a "yes"
  const PASS = /^(pass(es|ed)?(?! (along|on|through)\b)|ok|valid|allow(ed)?|accept(ed)?|hit)\b/i;
  function outcomes(nodes, edges) {
    const at = new Map(nodes.map((n) => [n.id, n])), out = Map.groupBy(edges, (e) => e.from);
    const forks = edges.filter((e) => PICTURED.has(at.get(e.from)?.shape) && out.get(e.from).length > 1);
    for (const e of forks) {
      const from = at.get(e.from), { hue, label = "" } = at.get(e.to) || {}, good = GOOD.test(e.label) || PASS.test(e.label), bad = FAIL.test(e.label);
      if (from.hue === hue) continue;
      if (hue === "red" ? (bad || FAIL.test(label)) && !good && !YES.test(e.label) : hue === "green" && from.shape === "decision" && (good || GOOD.test(label)) && !bad && !NO.test(e.label)) e.hue = hue;
    }
    if (edges.some((e) => e.hue === "red")) for (const e of forks) if (at.get(e.to)?.hue === "red" && at.get(e.from).hue !== "red" && !GOOD.test(e.label) && !PASS.test(e.label)) e.hue = "red";   // all ways to a failure look the same
  }

  // Three or more equal choices share one colour: a red or a green one would read as the wrong or the right answer.
  function equals(nodes, edges) {
    const at = new Map(nodes.map((n) => [n.id, n])), verdict = (s) => YES.test(s) || NO.test(s) || GOOD.test(s) || FAIL.test(s);
    for (const [id, list] of Map.groupBy(edges, (e) => e.from)) {
      const ends = [...new Set(list.map((e) => at.get(e.to)))], hues = new Set(ends.map((n) => n?.hue));
      if (ends.length < 3 || !PICTURED.has(at.get(id)?.shape) || !list.every((e) => e.label) || !(hues.has("red") || hues.has("green")) || hues.size < 2) continue;
      if (ends.some((n) => !n || !PICTURED.has(n.shape) || verdict(n.label)) || list.some((e) => verdict(e.label))) continue;
      for (const n of ends) n.hue = at.get(id).hue === "blue" ? "teal" : "blue";
    }
  }

  function classNode(n, base) {
    const generic = (s) => { while (/~.*~/.test(s)) s = s.replace(/~(.*)~/, "<$1>"); return s; };   // Mermaid leaves the outer pair of a nested type
    const row = (q) => ({ label: plain(generic(q.text.replace(/^\\/, ""))), look: { $: 'text-decoration="underline"', "*": 'font-style="italic"' }[q.classifier] || "" });
    const kind = n.annotations.map((a) => `«${plain(a)}»`), name = plain(n.text), parts = [n.members.map(row), n.methods.map(row)].filter((p) => p.length);
    return { ...base, shape: "class", kind, name, parts, label: [...kind, name, ...parts.flat().map((q) => q.label)].join("\n") };
  }

  // Siblings stand in source order, but "left" and "right" on their links decide first, and a search tree has its numbers in rising order.
  function plant(nodes, edges) {
    const at = new Map(nodes.map((n) => [n.id, n])), number = (id) => (/^-?[\d.]+$/.test(at.get(id)?.label) ? +at.get(id).label : NaN);
    const side = (e) => /\bright\b/i.test(e.label) - /\bleft\b/i.test(e.label), order = { nodes: nodes.slice(), edges: edges.slice(), ranked: [] };
    const sort = (list, key, by) => { const slots = list.map((x) => order[key].indexOf(x)).sort((a, b) => a - b); list.toSorted(by).forEach((x, i) => { order[key][slots[i]] = x; }); };
    for (const [id, list] of Map.groupBy(edges.filter((e) => e.from !== e.to), (e) => e.from)) {
      const [low, high] = list.map((e) => number(e.to)).sort((a, b) => a - b), sides = list.map(side), said = at.get(id)?.value ? sides.some(Boolean) : sides.includes(-1) && sides.includes(1);
      const rank = said ? side : list.length === 2 && low < number(id) && number(id) < high ? (e) => number(e.to) : null;
      if (!rank || list.some((e) => !at.has(e.to))) continue;
      const ranks = new Map(list.map((e) => [e.to, rank(e)]));
      sort(list, "edges", (a, b) => rank(a) - rank(b));
      sort([...ranks.keys()].map((k) => at.get(k)), "nodes", (a, b) => ranks.get(a.id) - ranks.get(b.id));
      order.ranked.push([...ranks.keys()].sort((a, b) => ranks.get(a) - ranks.get(b)));
    }
    return order;
  }

  // Adds what the layout needs: the children of each scope in source order, the scope that holds both
  // ends of each edge, the groups that an edge enters, and the edges that point back.
  function scopes({ nodes, groups, edges, dir }) {
    let drawn = 0, ranked;
    ({ nodes, edges, ranked } = plant(nodes, edges.map((e) => ({ ...e, i: e.line === "hidden" ? -1 : drawn++ }))));
    const all = new Map([...nodes, ...groups].map((n) => [n.id, n])), kids = new Map([[null, new Set()], ...groups.map((g) => [g.id, new Set()])]);
    const path = (id) => { const out = []; for (let at = id; at != null; at = all.get(at).group) out.unshift(at); return out; };
    for (const n of [...nodes, ...groups]) path(n.id).forEach((id) => kids.get(all.get(id).group).add(id));
    const open = new Set();
    edges = edges.map((e) => {
      const a = path(e.from).slice(0, -1), b = path(e.to).slice(0, -1);
      let same = 0;
      while (same < a.length && a[same] === b[same]) same++;
      [...a.slice(same), ...b.slice(same)].forEach((g) => open.add(g));
      return { ...e, home: same ? a[same - 1] : null };
    });
    const outer = edges.map((e) => ({ ...e, from: path(e.from)[0], to: path(e.to)[0] }));
    for (const list of [edges, outer]) backEdges([...all.keys()], list).forEach((i) => { if (list[i].from !== list[i].to || list === edges) edges[i].back = true; });
    return { all, kids, open, edges, path, ranked, own: nodes.filter((n) => n.value).length * 2 > nodes.length ? dir : null };
  }

  // ---------- layout ----------
  // ELK's worker answers through timers, which take longer than the layout. Its dispatcher answers at once.
  const engine = new ELK().worker.worker;
  function ask(data) {
    let answer;
    engine.onmessage = (m) => { answer = m.data; };
    engine.dispatcher.saveDispatch({ data });
    if (answer.error) throw new Error(answer.error.message || "ELK failed");
    return answer.data;
  }
  ask({ cmd: "register", algorithms: ["layered"] });

  const OURS = new Set(["edge", "node", "group", "body", "block"]);
  function layout(m, graph) {
    const key = JSON.stringify(graph, (k, v) => (OURS.has(k) ? undefined : v));
    if (!m.laid.has(key)) m.laid.set(key, collect(ask({ cmd: "layout", graph })));
    return m.laid.get(key);
  }

  const INLINE = { "elk.edgeLabels.inline": "true" };
  const FLOW = { LR: "RIGHT", RL: "LEFT", TB: "DOWN", TD: "DOWN", BT: "UP" };
  const CROSS = { RIGHT: "DOWN", LEFT: "DOWN", DOWN: "RIGHT", UP: "RIGHT" };

  // The best drawing of one scope for a width: its unlinked parts side by side in rows.
  // The best layout, then again with each authored line whole that the width allows.
  async function unbroken(m, dir, width) {
    const lay = () => { m.seen = new Map(); return fit(m, null, dir, width); };
    const texts = (d) => [...d.nodes, ...d.groups, ...d.edges.flatMap((e) => e.tags)].map((b) => b.lines), broken = () => texts(d).filter((l) => l.of), deep = (d) => texts(d).reduce((n, l) => n + (l.deep || 0), 0);
    const mend = async (items, room) => {
      const old = items.map((it) => it.room);
      for (const it of items) it.room = room;
      const next = await lay(), fits = (next.w * full(width) <= width || next.w <= d.w) && next.h < d.h * 1.2 && wire(next) < wire(d) * 1.1 + 20 && deep(next) <= deep(d);
      if (fits) d = next; else items.forEach((it, i) => { it.room = old[i]; });
      return fits;
    };
    for (const it of [...m.all.values(), ...m.edges]) it.room = 0;
    let d = await lay();
    if (dir === "RIGHT" && d.w * full(width) > width) return d;   // the reader shows the DOWN view then
    const all = broken().filter((l) => !l.once);
    const could = (w) => (w + 2 * PAD) * full(width) <= width;
    if (all.length > 1 && all.every((l) => could(l.cut[0]))) await mend(all.map((l) => l.of), Infinity);
    for (const words of [true, false]) {   // no name in two pieces comes before whole lines
      const tried = new Set();
      for (let l; tried.size < 12 && (l = broken().find((b) => !tried.has(b.of) && (!words || b.deep)));) {   // a try takes a second in the largest drawings
        tried.add(l.of);
        for (const w of words ? l.cut.slice(-1) : l.cut) if (could(w) && await mend([l.of], w)) break;
      }
    }
    return d;
  }

  async function fit(m, scope, dir, width) {
    const key = [scope, dir, Math.round(width)].join("\0");
    if (!m.seen.has(key)) m.seen.set(key, (async () => {
      const lay = async (side) => { const parts = []; for (const ids of islands(m, scope)) parts.push(await best(m, scope, ids, dir, width, side)); return { parts, ...pack(parts, width) }; };
      const d = await lay();
      if (new Set(d.parts.map((p) => p.beside)).size < 2) return d;   // parallel parts have their text on the same side
      const [a, b] = [await lay(true), await lay(false)];
      return a.cost * (a.w > width ? 9 : 1) <= b.cost * (b.w > width ? 9 : 1) ? a : b;
    })());
    return m.seen.get(key);
  }

  function islands(m, scope) {
    const top = (id) => { const p = m.path(id); return p[scope === null ? 0 : p.indexOf(scope) + 1]; };
    const within = (e) => scope === null || m.path(e.from).includes(scope);
    const root = new Map([...m.kids.get(scope)].map((id) => [id, id]));
    const find = (id) => { while (root.get(id) !== id) id = root.get(id); return id; };
    for (const e of m.edges) if (within(e) && e.from !== scope && e.to !== scope) {
      const a = find(top(e.from)), b = find(top(e.to));
      if (a !== b) root.set(b, a);
    }
    return [...Map.groupBy(root.keys(), find).values()];
  }

  // Rows of parts, of even length: the narrowest width that needs no extra row.
  function pack(parts, width) {
    const rows = (room) => parts.reduce((out, p) => {
      const last = out.at(-1), w = last && last.w + 24 + p.w;
      if (last && w <= room) { last.parts.push(p); last.w = w; } else out.push({ parts: [p], w: p.w });
      return out;
    }, []);
    let lo = 0, hi = width;
    const count = rows(width).length;
    while (hi - lo > 4) { const mid = (lo + hi) / 2; if (rows(mid).length > count) lo = mid; else hi = mid; }
    const out = { w: 0, h: 0, cost: 0, groups: [], nodes: [], edges: [] };
    const lines = rows(hi), widestRow = Math.max(...lines.map((r) => r.w)), column = lines.every((r) => r.parts.length === 1) && parts.every((p) => p.nodes.length === 1 && !p.nodes[0].beside);   // names below their pictures: one axis
    for (const row of lines) {
      let x = column ? (widestRow - row.w) / 2 : 0, y = out.h && out.h + 24;
      for (const p of row.parts) { add(out, p, x, y); x += p.w + 24; }
      out.w = Math.max(out.w, row.w); out.h = y + Math.max(...row.parts.map((p) => p.h)); out.cost += Math.max(...row.parts.map((p) => p.cost));
    }
    return out;
  }

  const copy = (d) => { const out = { w: d.w, h: d.h, groups: [], nodes: [], edges: [] }; add(out, d, 0, 0); return out; };
  function add(out, p, dx, dy, depth = 0) {
    const move = (o) => ({ ...o, x: o.x + dx, y: o.y + dy });
    out.nodes.push(...p.nodes.map(move));
    out.groups.push(...p.groups.map((g) => ({ ...move(g), depth: g.depth + depth })));
    out.edges.push(...p.edges.map((e) => ({ ...e, tags: e.tags.map(move), routes: e.routes.map((r) => r.map(move)) })));
  }

  // Full-size text first, then the shorter drawing. A plan with a cost must be that much shorter to win.
  async function best(m, scope, ids, dir, width, side) {
    const nested = ids.some((id) => m.kids.has(id)), tangled = ids.some((id) => m.open.has(id));
    let win = null, fault;
    const narrow = width < 400;
    const roots = treeOf(m, ids, dir);
    const run = async (plan) => {
      const beside = !!(plan.beside || plan.outline);
      if (side !== undefined && side !== beside) return null;
      const found = await (plan.outline ? outline(m, ids, plan.room, width) : plan.ladder ? ladder(m, plan.ladder, plan.room, plan.aside, width) : plan.steps ? steps(m, plan.steps, plan.across, width) : place(m, scope, ids, dir, width, { ...plan, roots, tight: narrow || plan.tight, tagged: ids.length > 1 && m.edges.some((e) => e.label) })).catch((e) => { fault = e; });   // ELK can lose a route when it wraps loops
      if (!found) return null;
      const over = Math.max(1, found.w / width), d = { ...found, beside, fit: (over * (scope === null ? full(width) : 1) <= 1 ? 1 : 1 / over) * (found.mixed > 2 ? 0.4 : 1), cost: found.h * (plan.cost || 1) * (found.mixed || 1) * over ** 2 };
      const gain = win && win.cost - d.cost;
      if (!win || d.fit > win.fit + 0.01 || (d.fit > win.fit - 0.01 && (gain > 6 || (gain > -6 && wire(d) < wire(win) * 0.95)))) win = d;
      return d;
    };
    const good = (d) => d?.w <= width && !(d.mixed > 1.2);
    const rooms = [190, 150, 120].filter((w, i) => i === 2 || w <= width - 40);
    const chain = chainOf(m, ids), forks = dir === "DOWN" && ids.filter((id) => m.all.get(id).value).length * 2 < ids.length && decisions(m, ids);
    for (const room of rooms) {
      const flat = await run({ room });
      if (good(flat)) break;
      if (flat && dir === "RIGHT" && !tangled && !chain && ids.length > 2 && m.all.get(ids[0]).shape !== "class") {
        const rows = Math.ceil(flat.w / width), light = !m.edges.some((e) => e.back) && m.edges.length <= m.all.size;
        for (const r of [0, 1, 2, 3].map((k) => rows + k)) if (good(await run({ room, aspect: flat.w / r / (flat.h * r), cost: light ? 1.2 : 1.6 }))) break;
      }
    }
    if (tangled) await run({ room: Math.min(190, width - 40), dense: true });
    for (const room of rooms) if (good(await run({ room, beside: true, cost: dir === "RIGHT" ? 1.15 : chain ? 1 : 1.1 }))) break;
    if (chain && ids.length > 3 && (dir === "RIGHT" || narrow)) for (const across of [6, 5, 4, 3, 2]) if (across < ids.length) await run({ steps: chain, across, cost: narrow ? 1.35 : 1.1 });
    if (forks) for (const aside of narrow ? [70] : [200, 140, 100]) for (const room of rooms) await run({ room, aside, ladder: forks, cost: 0.9 });
    if (nested && (win.fit < 1 || win.h > 300)) for (const room of rooms) {
      await run({ room, turn: true, cost: 1.25 });
      await run({ room, turn: true, share: true, cost: 1.25 });
      await run({ room, share: true, cost: 1.1 });
      if (win.w <= width) break;
    }
    if (win?.fit < 1 || win?.mixed > 1.2) await run({ room: 120, dense: true });
    if (win?.fit < 1 && dir === "RIGHT" && !narrow) await run({ room: 90, tight: true });
    if (win?.fit < 0.85 && dir === "DOWN") for (const room of [160, 120]) if ((await run({ room, outline: true, cost: 1.5 }))?.w <= width) break;
    if (win?.fit < 0.85 || win?.mixed > 1.2) for (const bound of [4, 3, 2]) await run({ room: 120, bound, dense: true, turn: nested, cost: 1.5 });
    if (win?.h > TALL && !narrow) {
      if (dir === "DOWN") await run({ room: 190, alone: true, cost: 1.1 });
      await run({ room: 300 });
      if (dir === "DOWN") for (const room of [200, 160]) await run({ room, outline: true, cost: 1.2 });
    }
    if (!win) throw fault;
    return win;
  }

  function treeOf(m, ids, dir) {
    const mine = m.edges.filter((e) => ids.includes(e.from));
    if (ids.length < 3 || (dir !== "DOWN" && dir !== "RIGHT") || mine.length !== ids.length - 1 || new Set(mine.map((e) => e.to)).size !== mine.length || ids.some((id) => m.kids.has(id)) || mine.some((e) => !ids.includes(e.to) || e.back || e.i < 0 || e.cards.some(Boolean))) return null;
    return Map.groupBy(mine, (e) => e.from);
  }

  // A tree with each parent in the middle above its children, one line for each level, and the children in their order. Null when it is wider than the column.
  function tree(m, ids, out, dir, width, plan) {
    const down = dir === "DOWN", single = plan.alone && loners(m, ids), levels = levelsOf(m, ids), pictured = new Set(levels.filter((l) => l.some((id) => m.all.get(id).art || m.all.get(id).logo)).flat()), room = down ? plan.room - 20 : 120, narrow = width < 400;
    const forked = new Set([...out.values()].filter((l) => l.length > 1).flat().map((e) => e.to)), ends = new Set(levels.filter((l) => l.every((id) => !out.has(id) && forked.has(id))).flat()), column = plan.beside && down && chainOf(m, ids) ? widest(m, ids) : 0;
    const items = new Map(ids.map((id) => {
      const b = block(m.all.get(id), { room: plan.room, width, side: m.side, across: !down, beside: plan.beside || single?.has(id) || (!down && ends.has(id)), column, row: down && pictured.has(id) });
      return [id, { id, b, low: down ? b.cx : b.cy, high: down ? b.width - b.cx : b.height - b.cy }];
    }));
    for (const e of m.edges) if (items.has(e.to) && items.has(e.from)) { const it = items.get(e.to), tag = tagSize(e.label ? fold(e, narrow ? 90 : room) : []), half = (down ? tag.width : tag.height) / 2; Object.assign(it, { e, tag, low: Math.max(it.low, half), high: Math.max(it.high, half) }); }
    const space = !narrow ? 16 : ids.every((id) => m.all.get(id).value) ? 0 : 8, number = (id) => +m.all.get(id).label, chain = ids.length - out.size === 1 && ids.some((id) => /^(null|nil|none)$/i.test(m.all.get(id).label));   // a linked list does not lean
    const grow = (id) => {
      const list = (out.get(id) || []).map((e) => ({ id: e.to, label: e.label, ...grow(e.to) })), it = items.get(id), low = [it.low], high = [it.high], far = [];
      for (const kid of list) {
        const at = far.length ? Math.max(...kid.low.map((v, i) => (high[i + 1] ?? -Infinity) + v + space)) : 0;
        far.push(at);
        kid.low.forEach((v, i) => { low[i + 1] = Math.max(low[i + 1] ?? -Infinity, v - at); high[i + 1] = Math.max(high[i + 1] ?? -Infinity, at + kid.high[i]); });
      }
      const middle = (far[0] + far.at(-1)) / 2, near = far.length > 2 && far.find((x) => Math.abs(x - middle) < 14), lean = list.length === 1 && m.all.get(id).value && !chain ? (/\bright\b/i.test(list[0].label) || number(list[0].id) > number(id)) - (/\bleft\b/i.test(list[0].label) || number(list[0].id) < number(id)) : 0;
      const root = list.length ? (near || middle) - lean * 26 : 0;
      it.kids = list.map((kid, i) => [kid.id, far[i] - root]);
      for (let i = 1; i < low.length; i++) { low[i] += root; high[i] -= root; }
      return { low, high };
    };
    const top = ids.find((id) => !items.get(id).e), size = grow(top), left = Math.max(...size.low), d = { w: Math.ceil(left + Math.max(...size.high)), h: 0, groups: [], nodes: [], edges: [] };
    const walk = (id, x) => { items.get(id).at = x; items.get(id).kids.forEach(([kid, by]) => walk(kid, x + by)); };
    walk(top, left);
    let y = 0;
    for (const level of levels) {
      const row = level.map((id) => items.get(id)), up = Math.max(...row.map((it) => (down ? it.b.cy : it.b.cx))), rest = Math.max(...row.map((it) => (down ? it.b.height - it.b.cy : it.b.width - it.b.cx)));
      const tag = Math.max(...row.map((it) => (it.e ? (down ? it.tag.height : it.tag.width) : 0))), forks = row.some((it) => it.e && out.get(it.e.from).length > 1), start = y;
      if (row[0].e) y += Math.max(26, (forks ? 12 : 0) + (tag ? tag + 34 : 0));
      for (const it of row) {
        const at = y + up;
        Object.assign(it.b, down ? { x: it.at - it.b.cx, y: at - it.b.cy } : { x: at - it.b.cx, y: it.at - it.b.cy });
        d.nodes.push(Object.assign(it.b, { id: it.id }));
        if (!it.e) continue;
        const from = items.get(it.e.from), foot = down ? from.b.y + from.b.height : from.b.x + (from.b.beside || !from.b.head ? from.b.width : from.b.art.x + from.b.art.w + GAP), head = down ? it.b.y : it.b.x + (it.b.beside || !it.b.head ? 0 : it.b.art.x - GAP), bus = start + 12;
        const route = Math.abs(from.at - it.at) < 1 ? [[from.at, foot], [from.at, head]] : [[from.at, foot], [from.at, bus], [it.at, bus], [it.at, head]], a = Math.abs(from.at - it.at) < 1 ? start : bus, mid = (Math.max(a + 10, y - 22 - (down ? it.tag.height : it.tag.width)) + y - 22) / 2;
        const point = ([p, q]) => (down ? { x: p, y: q } : { x: q, y: p }), c = point([it.at, mid]);
        d.edges.push({ ...it.e, tags: it.tag.lines.length ? [{ ...it.tag, x: c.x - it.tag.width / 2, y: c.y - it.tag.height / 2 }] : [], routes: [route.map(point)] });
      }
      y += up + rest;
    }
    d.h = Math.ceil(y);
    if (!down) [d.w, d.h] = [d.h, d.w];
    return d.w * full(width) <= width ? d : null;
  }

  const widest = (m, ids) => Math.max(...ids.map((id) => (m.side * (m.all.get(id).art?.w || 0)) / 48));

  const wire = (d) => d.edges.flatMap((e) => e.routes).reduce((sum, r) => sum + r.reduce((s, p, i) => s + (i && 20 + Math.hypot(p.x - r[i - 1].x, p.y - r[i - 1].y)), 0), 0);

  async function place(m, scope, ids, dir, width, plan) {
    const plain = plan.roots && !plan.aspect && !plan.bound && !plan.dense && tree(m, ids, plan.roots, dir, width, plan);
    if (plain) return plain;
    if (plan.beside && dir === "DOWN" && chainOf(m, ids)) plan.column = widest(m, ids);
    const cells = new Map(), boxes = new Map(), inner = plan.share ? shares(m, ids, dir, width) : () => width - 2 * PAD;
    const parts = new Set(), open = new Set([scope]);
    (function walk(list) { for (const id of list) if (m.open.has(id)) { open.add(id); walk(m.kids.get(id)); } else parts.add(id); })(ids);
    const mine = m.edges.filter((e) => open.has(e.home) && [e.from, e.to].every((id) => parts.has(id) || open.has(id)));
    const { ends, ports, most } = bundles(mine, parts), out = Map.groupBy(mine, (e) => e.from), last = (id) => !out.has(id) && mine.some((e) => e.to === id && out.get(e.from).length > 1);
    const leaves = new Set(levelsOf(m, [...parts]).filter((l) => l.every((id) => !m.kids.has(id) && last(id))).flat());
    const rows = dir === "DOWN" && new Set(levelsOf(m, [...parts]).filter((l) => l.length > 1 && l.some((id) => m.all.get(id).art || m.all.get(id).logo)).flat());
    const single = plan.alone && loners(m, ids), cell = async (id) => {
      const n = m.all.get(id);
      let c;
      if (!m.kids.has(id)) c = core(block(n, { room: plan.room, width, side: m.side, links: most(id), across: dir === "RIGHT", beside: plan.beside || single?.has(id) || (dir === "RIGHT" && leaves.has(id)), column: plan.column, row: rows && rows.has(id) }), dir, most(id));
      else if (!m.open.has(id)) {
        const flow = FLOW[n.dir] || dir;
        c = { ...framed(n, await fit(m, id, plan.turn ? CROSS[flow] : flow, inner(id))), layoutOptions: { "elk.alignment": dir === "DOWN" ? "TOP" : "LEFT" } };
      } else {
        const lines = title(n, Math.min(220, width - 4 * PAD)), least = Math.ceil(longest(lines, TITLE, 500)) + 2 * PAD;
        c = { group: n, lines, children: [], edges: [], layoutOptions: {
          ...options(dir, plan, false), "elk.padding": `[top=${lines.length ? 12 + tall(lines, TITLE) + 10 : PAD},left=${PAD},bottom=${PAD},right=${PAD}]`,
          "elk.nodeSize.constraints": "[MINIMUM_SIZE]", "elk.nodeSize.minimum": dir === "DOWN" ? `(40, ${least})` : `(${least}, 40)`,   // ELK turns a nested box with the direction but not its minimum
        } };
        boxes.set(id, c);
        for (const kid of m.kids.get(id)) c.children.push(await cell(kid));
        if (plan.bound) tiers(m, c, plan.bound);
      }
      if (!c.children) { c.ports = (ports.get(id) || []).map((port) => ({ id: port, width: 0, height: 0 })); cells.set(id, c); }
      return Object.assign(c, { id });
    };
    const root = { id: "\0root", children: [], edges: [], layoutOptions: options(dir, plan) };
    boxes.set(scope, root);
    for (const id of ids) root.children.push(await cell(id));
    if (plan.bound) tiers(m, root, plan.bound, boxes.size === 1);

    const room = plan.tight ? 90 : dir === "RIGHT" ? 120 : plan.room - 20;
    const loops = Map.groupBy(mine.filter((e) => e.from === e.to), (e) => e.from);   // the loops of a node are one line with all their texts
    mine.forEach((e, k) => {
      const loop = loops.get(e.from) || [];
      if (e.from === e.to && loop[0] !== e) return;
      const tag = (label, layoutOptions) => ({ ...tagSize(label === e.label ? fold(e, room) : wrap(label, EDGE, room)), text: "t", layoutOptions });
      boxes.get(e.home).edges.push({
        id: `e${k}`, sources: [ends[k].from], targets: [ends[k].to], edge: { ...e, tied: [ends[k].from !== e.from, ends[k].to !== e.to] },
        labels: [
          e.from === e.to && loop.length > 1 ? pile(loop.map((o) => ({ ...tag(o.label, {}), edge: o }))) : e.label && tag(e.label, INLINE),
          ...e.cards.map((c, end) => { const t = tag(c, { "elk.edgeLabels.placement": end ? "HEAD" : "TAIL" }); return c && { ...t, end }; }),
        ].filter(Boolean),
      });
    });
    const d = layout(m, root), sets = twins(mine, parts), ranked = m.ranked.filter((l) => l.every((id) => parts.has(id))), side = dir === "DOWN" || dir === "UP" ? 0 : 1;
    const planted = (x) => inOrder(x, ranked, side);   // "left" stands at the left, on every level
    const right = (x) => planted(x) && inOrder(x, sets);
    const clear = (x) => seat(copy(x)) < 10;   // no link through a node, and room for each text
    if (right(d) && clear(d)) return d;
    const swapped = copy(d);
    arrange(swapped, m, dir);
    if (right(swapped) && clear(swapped)) return swapped;
    // The text of a link takes a level of its own. Twins stay on one level when the links without a text have an empty one.
    const links = [...boxes.values()].flatMap((b) => b.edges.filter((e) => e.labels));
    for (const set of sets) {
      const own = links.filter((l) => set.includes(l.edge.from) || set.includes(l.edge.to));
      if (own.some((l) => l.edge.label)) for (const l of own) if (!l.labels.length) l.labels.push({ text: "t", width: 1, height: 1, layoutOptions: INLINE });
    }
    const tries = [], spots = new Map([...d.nodes.map((n) => [n.id, side ? n.y + n.cy : n.x + n.cx]), ...d.groups.map((g) => [g.id, side ? g.y + g.height / 2 : g.x + g.width / 2])]);
    for (const set of sets) { const free = set.map((id) => spots.get(id)).sort((a, b) => a - b); set.forEach((id, i) => spots.set(id, free[i])); }
    // First with each set of twins in order, then with the order of the source, then with each node as near to the start as it can be.
    for (const option of [{ "elk.layered.crossingMinimization.semiInteractive": "true" }, { "elk.layered.crossingMinimization.forceNodeModelOrder": "true" }, { "elk.layered.layering.strategy": "LONGEST_PATH_SOURCE" }]) {
      root.layoutOptions = { ...options(dir, plan), ...option };
      for (const [id, box] of boxes) if (id !== scope) box.layoutOptions = { ...box.layoutOptions, "elk.layered.crossingMinimization.semiInteractive": String(!tries.length) };
      for (const id of sets.flat()) if (cells.has(id)) cells.get(id).layoutOptions = { ...cells.get(id).layoutOptions, "elk.position": `(${spots.get(id)},${spots.get(id)})` };
      const next = copy(layout(m, root));
      arrange(next, m, dir);
      if (right(next) && crossings(next) <= crossings(d) && clear(next)) return next;
      tries.push(next);
    }
    const cost = (x) => (right(x) ? 1.2 : planted(x) ? 3 : 9) * (clear(x) ? 1 : 3), found = [swapped, ...tries, d].map((x) => ({ x, mixed: cost(x) })).reduce((a, b) => (b.mixed < a.mixed ? b : a));
    return { ...found.x, mixed: found.mixed };
  }

  function pile(tags) {
    let height = -8;
    for (const t of tags) { t.down = height + 8; height = t.down + t.height; }
    return { text: "t", pile: tags, width: Math.max(...tags.map((t) => t.width)), height, layoutOptions: INLINE };
  }

  // Nodes with the same neighbours. Nothing but the source gives them an order: that of their links.
  function twins(edges, parts) {
    const links = new Map([...parts].map((id) => [id, []]));
    for (const e of edges) { links.get(e.from)?.push(`>${e.to}`); links.get(e.to)?.push(`<${e.from}`); }
    return [...Map.groupBy([...parts].filter((id) => links.get(id).length), (id) => links.get(id).sort().join("\0")).values()].filter((l) => l.length > 1).map((l) => [...new Set(edges.flatMap((e) => [e.from, e.to]).filter((id) => l.includes(id)))]);
  }

  // They read from left to right in rows, or from top to bottom in columns, and their links leave a common line in that order. With `side`, only the place on that axis counts.
  function inOrder(d, sets, side) {
    const at = new Map([...d.nodes.map((n) => [n.id, [n.x + n.cx, n.y + n.cy]]), ...d.groups.map((g) => [g.id, [g.x + g.width / 2, g.y + g.height / 2]])]);
    if (side !== undefined) return sets.every((list) => list.every((id, i) => !i || at.get(list[i - 1])[side] < at.get(id)[side]));
    const reads = (list, k) => list.every((id, i) => { const [p, q] = [at.get(list[i - 1]), at.get(id)]; return !i || (inRow(p[k], q[k]) ? p[1 - k] < q[1 - k] : p[k] < q[k]); });
    return sets.every((list) => (reads(list, 0) || reads(list, 1)) && branched(d, list, at));
  }

  function branched(d, list, at) {
    return [...Map.groupBy(d.edges.filter((e) => list.includes(e.to)), (e) => e.from).values()].every((links) => DIA_kit.branched(links.toSorted((a, b) => list.indexOf(a.to) - list.indexOf(b.to)).map((e) => ({ id: e.to, at: at.get(e.to), path: unjog(e.routes[0].map((p) => ({ ...p })), e.tied || []).map((p) => [p.x, p.y]) }))));
  }

  // Puts the members of each level in rows of at most `bound`, in source order. ELK ignores partitions as soon as one group is open, so hidden links do it there.
  function tiers(m, box, bound, flat) {
    let row = 0;
    for (const level of levelsOf(m, box.children.map((c) => c.id))) {
      const count = Math.ceil(level.length / bound), size = Math.ceil(level.length / count);
      if (flat) level.forEach((id, i) => { const c = box.children.find((k) => k.id === id); c.layoutOptions = { ...c.layoutOptions, "elk.partitioning.partition": String(row + Math.floor(i / size)) }; });
      else level.slice(size).forEach((to, i) => { const from = level[(Math.floor(i / size) + 1) * size - 1]; box.edges.push({ id: `${to}\0row`, sources: [from], targets: [to], edge: { from, to, i: -1 } }); });
      row += count;
    }
  }

  function framed(n, body) {
    const lines = title(n, Math.max(body.w, 150)), top = lines.length ? 12 + tall(lines, TITLE) + 10 : PAD;
    return { id: n.id, group: n, lines, body, top, width: Math.ceil(Math.max(body.w, longest(lines, TITLE, 500))) + 2 * PAD, height: Math.ceil(body.h) + top + PAD };
  }

  // The longest path of a tree, when the other branches are at most three short exits beside each step.
  function decisions(m, ids) {
    const mine = m.edges.filter((e) => ids.includes(e.from)), out = Map.groupBy(mine, (e) => e.from);
    if (mine.length !== ids.length - 1 || ids.some((id) => m.kids.has(id) || m.all.get(id).shape === "class") || new Set(mine.map((e) => e.to)).size !== mine.length || mine.some((e) => !ids.includes(e.to) || e.line === "hidden")) return null;
    const next = new Map(spines(mine).map((e) => [e.from, e])), steps = [];
    const line = (e) => { const more = out.get(e.to) || []; return more.length ? more.length === 1 && [e, ...line(more[0]) || [null]] : [e]; };
    for (let id = ids.find((k) => !mine.some((e) => e.to === k)); id !== undefined; id = next.get(id)?.to) {
      const ends = out.get(id) || [];
      if (ends.length && ends.every((e) => !out.has(e.to))) {   // three or more last answers are equal and stand in one list, two go on like the step before them
        if (ends.length > 2) next.delete(id);
        else next.set(id, ends.find((e) => e.label && e.label === steps.at(-1)?.down.label) || ends.at(-1));
      }
      steps.push({ id, down: next.get(id), exits: (out.get(id) || []).filter((e) => e !== next.get(id)).map(line) });
    }
    const exits = steps.flatMap((s) => s.exits);
    return exits.length > 1 && exits.every((l) => l && !l.includes(null)) && steps.every((s) => s.exits.length < (s.down ? 4 : 7)) ? steps : null;
  }

  // Decisions in one straight column, with the exits of each one to its right.
  async function ladder(m, steps, room, aside, width) {
    const out = { w: 0, h: 0, groups: [], nodes: [], edges: [] };
    const part = (id, beside) => ({ ...block(m.all.get(id), { room: beside ? room : Math.min(room, 160), width, side: m.side, beside }), id }), mark = (e) => tagSize(e?.label ? fold(e, aside) : []);
    const span = ({ e, tag }) => (e.label ? tag.width + 34 : 34), put = (b, x, y) => out.nodes.push(Object.assign(b, { x: x - b.cx, y: y - b.cy }));
    const join = (e, tag, route) => out.edges.push({ ...e, tags: e.label ? [tag] : [], routes: [route] });
    const rows = steps.map(({ id, down, exits }) => ({ box: part(id), down, note: mark(down), exits: exits.map((line) => line.map((e) => ({ e, tag: mark(e), box: part(e.to, true) }))) }));
    if (width >= 400 && rows.some((r) => [r.note, ...r.exits.flat().map((x) => x.tag)].some((t) => t.lines.length > 3))) return null;
    const mid = Math.max(...rows.map((r) => r.box.width)) / 2, right = Math.max(...rows.map((r) => Math.max(r.box.width, r.note.width) / 2));
    const fork = (r) => mid + Math.max(r.box.art.w / 2 + GAP + 12, r.box.width / 2 + 4);
    const low = (r) => r.exits[0]?.[0].tag.height > r.box.art.h + 6;
    const from = Math.max(mid + right + 8, ...rows.flatMap((r) => r.exits.map(([x]) => (r.exits.length > 1 || low(r) ? fork(r) : mid + r.box.art.w / 2 + GAP) + span(x))));
    let y = 0, last;
    for (const r of rows) {
      const high = r.exits.map((line) => ({ up: Math.max(...line.map((x) => Math.max(x.box.cy, x.tag.height / 2))), down: Math.max(...line.map((x) => Math.max(x.box.height - x.box.cy, x.tag.height / 2))) }));
      const single = high.length === 1, half = high.length >> 1, over = high.slice(0, half).reduce((h, t) => h + t.up + t.down + 10, 0);
      const above = high.length % 2 ? over + high[half].up : over - 5;
      const at = y + Math.max(r.box.cy, above), edge = mid + r.box.art.w / 2 + GAP;
      put(r.box, mid, at);
      if (last) {
        const foot = last.box.y + last.box.height;
        Object.assign(last.note, { x: mid - last.note.width / 2, y: last.low });
        join(last.down, last.note, [{ x: mid, y: foot }, { x: mid, y: r.box.y }]);
      }
      let top = at - above;
      r.exits.forEach((line, i) => {
        const level = top + high[i].up;
        let start = single && !low(r) ? edge : fork(r), route = Math.abs(level - at) > 1 ? [{ x: edge, y: at }, { x: fork(r), y: at }, { x: fork(r), y: level }] : [{ x: edge, y: level }], to = from;
        for (const x of line) {
          if (x !== line[0]) to += span(x);
          Object.assign(x.tag, { x: (start + to - 12 - x.tag.width) / 2, y: level - x.tag.height / 2 });
          join(x.e, x.tag, [...route, { x: to, y: level }]);
          put(x.box, to + x.box.cx, level);
          to += x.box.width;
          route = [{ x: to, y: level }];
          start = to;
        }
        top += high[i].up + high[i].down + 10;
      });
      const foot = at - r.box.cy + r.box.height;
      r.low = !single && mid + r.note.width / 2 > fork(r) - 6 ? Math.max(top - 4, foot + 12) : foot + 12;
      y = Math.max(top + 6, r.down?.label ? r.low + r.note.height + 24 : foot + 26);
      last = r;
    }
    out.w = Math.max(...out.nodes.map((n) => n.x + n.width));
    out.h = Math.max(...[...out.nodes, ...out.edges.flatMap((e) => e.tags)].map((n) => n.y + n.height));
    return out;
  }

  function chainOf(m, ids) {
    const mine = m.edges.filter((e) => ids.includes(e.from)), next = new Map(mine.map((e) => [e.from, e])), to = new Set(mine.map((e) => e.to));
    if (mine.length !== ids.length - 1 || next.size !== mine.length || to.size !== mine.length || ids.some((id) => m.kids.has(id) || m.all.get(id).shape === "class") || mine.some((e) => !ids.includes(e.to) || e.i < 0 || e.cards.some(Boolean))) return null;
    const out = [];
    for (let id = ids.find((k) => !to.has(k)); id !== undefined; id = next.get(id)?.to) out.push({ id, down: next.get(id) });
    return out.length === ids.length ? out : null;
  }

  // A chain in rows of equal columns, each row read from the left.
  async function steps(m, chain, across, width) {
    const col = Math.min(chain.some((c) => c.down?.label) ? 280 : 210, Math.floor((width - 2) / across)), out = { w: 0, h: 0, groups: [], nodes: [], edges: [] };
    const cells = chain.map(({ id, down }) => ({ box: { ...block(m.all.get(id), { room: col - 22, width: col + 38, side: m.side }), id }, down }));
    for (const c of cells) if (c.box.width > col - 8) throw new Error("a step is wider than its column");
    const join = (e, tag, route) => out.edges.push({ ...e, tags: e.label ? [tag] : [], routes: [route] });
    let y = 0, turn;
    for (let i = 0; i < cells.length; i += across) {
      const row = cells.slice(i, i + across).map((c, k, all) => ({ ...c, x: col * (k + 0.5), tag: tagSize(c.down?.label ? k < all.length - 1 && k < across - 1 ? fold(c.down, col - 54 - (c.box.art.w + all[k + 1].box.art.w) / 2) : fold(c.down, Math.max(80, col * k - 40)) : []) }));
      const inner = row.slice(0, -1), tight = (c, k) => { const over = c.tag.width + (c.box.width + row[k + 1].box.width) / 2 - col; return over > -8 && c.tag.height > Math.min(c.box.art.h, row[k + 1].box.art.h) + (over > 30 ? 14 : 20); };   // a tall text between two wide names stands above its line
      const axis = y + Math.max(...row.map((c) => c.box.cy), ...inner.map((c, k) => (tight(c, k) ? c.tag.height + 6 : c.tag.height / 2)));
      for (const c of row) out.nodes.push(Object.assign(c.box, { x: c.x - c.box.cx, y: axis - c.box.cy }));
      inner.forEach((c, k) => {
        const from = c.x + c.box.art.w / 2 + GAP, to = row[k + 1].x - row[k + 1].box.art.w / 2 - GAP;
        if (c.tag.lines.length && (c.tag.width > to - from - 32 || c.tag.lines.length > 3)) throw new Error("a label is wider than its link");
        Object.assign(c.tag, { x: (from + to - 8 - c.tag.width) / 2, y: axis - (tight(c, k) ? c.tag.height + 4 : c.tag.height / 2), above: tight(c, k) });
        join(c.down, c.tag, [{ x: from, y: axis }, { x: to, y: axis }]);
      });
      if (turn) turn(row[0].box.y);
      const end = row.at(-1), foot = end.box.y + end.box.height, low = Math.max(...row.map((c) => c.box.y + c.box.height));
      const run = low + Math.max(10, end.tag.height / 2 + 4);
      if (end.tag.width > end.x - col / 2 - 24) throw new Error("a label is wider than its turn");
      turn = end.down && ((top) => {
        Object.assign(end.tag, { x: (end.x + col / 2 - end.tag.width) / 2, y: run - end.tag.height / 2 });
        join(end.down, end.tag, [{ x: end.x, y: foot }, { x: end.x, y: run }, { x: col / 2, y: run }, { x: col / 2, y: top }]);
      });
      out.h = low;
      y = run + Math.max(22, end.tag.height / 2 + 8);
    }
    out.w = Math.max(...out.nodes.map((n) => n.x + n.width));
    const left = Math.min(...out.nodes.map((n) => n.x));   // the first column can be narrower than its room
    for (const o of [...out.nodes, ...out.edges.flatMap((e) => [...e.tags, ...e.routes.flat()])]) o.x -= left;
    out.w -= left;
    return out;
  }

  // A tree as an indented list: children below their parent, each on a branch of its trunk. Where the
  // width allows it, a long list of children stands in columns.
  async function outline(m, ids, room, width) {
    const top = (id) => m.path(id).find((x) => ids.includes(x)), across = m.edges.filter((e) => top(e.from) && top(e.from) !== top(e.to));   // a link can end inside a group
    const mine = m.edges.filter((e) => ids.includes(e.from));
    if (mine.length !== ids.length - 1 || across.length !== mine.length || mine.some((e) => !top(e.to) || e.cards.some(Boolean)) || new Set(mine.map((e) => top(e.to))).size !== mine.length) throw new Error("not a tree");
    const branch = async (goal, space) => {
      const id = top(goal);
      const n = m.all.get(id), body = m.kids.has(id) && await fit(m, id, FLOW[n.dir] || "DOWN", space - 2 * PAD);
      const box = { ...(body ? framed(n, body) : { ...block(n, { room, width: Math.min(width, space + 60), side: Math.min(m.side, 36), beside: true }), id }), x: 0, y: 0 }, trunk = body ? 30 : box.cx, foot = body ? box.height : box.cy + box.art.h / 2 + GAP;
      const out = { w: box.width, h: box.height, entry: body ? 30 : box.cy, reach: 0, groups: [], nodes: [], edges: [] };
      if (body) { out.groups.push({ ...box, depth: 0 }); add(out, body, PAD, box.top, 1); } else out.nodes.push(box);
      if (goal !== id) {
        const end = out.nodes.find((b) => b.id === goal);
        out.entry = end?.y + end?.cy; out.reach = end?.x + end?.art.x;
        if (!end || out.nodes.some((b) => b.x < end.x && b.y < out.entry && b.y + b.height > out.entry)) throw new Error("no free way into a group");
      }
      const join = (e, tag, route) => { if (e.i >= 0) out.edges.push({ ...e, tags: e.label ? [tag] : [], routes: [route] }); };
      const kids = mine.filter((e) => e.from === id).map((e) => ({ e, tag: tagSize(e.label ? fold(e, 90) : []) }));
      if (kids.length === 1 && kids[0].tag.width / 2 <= trunk && ids.includes(kids[0].e.to)) {
        const [{ e, tag }] = kids, y = Math.max(box.height + 6, foot + (e.label ? tag.height + 36 : 26)), kid = await branch(e.to, space);
        add(out, kid, 0, y);
        Object.assign(tag, { x: trunk - tag.width / 2, y: y - 24 - tag.height });
        join(e, tag, [{ x: trunk, y: foot }, { x: trunk, y }]);
        return Object.assign(out, { w: Math.max(out.w, kid.w, e.label ? tag.x + tag.width : 0), h: y + kid.h });
      }
      const items = [];
      for (const { e, tag } of kids) {
        const inset = e.label ? tag.width + 34 : 28, kid = await branch(e.to, space - trunk - inset), rise = Math.max(0, tag.height / 2 - kid.entry);
        items.push({ e, tag, kid, inset, rise, w: inset + kid.w, h: rise + Math.max(kid.h, kid.entry + tag.height / 2) + 8 });
      }
      const tall = (list) => list.reduce((h, i) => h + i.h, 0), wide = (list) => Math.max(...list.map((i) => i.w));
      const split = (limit) => items.reduce((cols, i) => { if (tall(cols.at(-1)) + i.h > limit && cols.at(-1).length) cols.push([]); cols.at(-1).push(i); return cols; }, [[]]);
      let cols = [items];
      for (const count of width > 400 && items.length > 3 ? [2, 3] : []) {
        let limit = tall(items) / count;
        while (split(limit).length > count) limit += 8;
        const trial = split(limit);
        if (trunk + trial.reduce((w, c) => w + wide(c) + 24, -24) <= space) cols = trial;
      }
      const y0 = Math.max(foot, box.height) + 10;
      let x = trunk;
      cols.forEach((list, c) => {
        let y = Math.max(foot, box.height) + (cols.length > 1 ? 24 : 6);
        for (const { e, tag, kid, inset, rise, h } of list) {
          const mid = y + rise + kid.entry;
          add(out, kid, x + inset, y + rise);
          Object.assign(tag, { x: x + 10, y: mid - tag.height / 2 });
          join(e, tag, [{ x: trunk, y: foot }, ...(c ? [{ x: trunk, y: y0 }, { x, y: y0 }] : []), { x, y: mid }, { x: x + inset + kid.reach, y: mid }]);
          y += h;
        }
        out.w = Math.max(out.w, x + wide(list)); out.h = Math.max(out.h, y - 8);
        x += wide(list) + 24;
      });
      return out;
    };
    return branch(ids.find((id) => !mine.some((e) => top(e.to) === id)), width);
  }

  function options(dir, { aspect, bound, dense, tight, tagged }, root = true) {
    return {
      "elk.algorithm": "layered", "elk.direction": dir, "elk.edgeRouting": "ORTHOGONAL", "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.json.edgeCoords": "ROOT", "elk.json.shapeCoords": "ROOT", "elk.padding": "[top=1,left=1,bottom=1,right=1]",
      "elk.spacing.nodeNode": tight ? "10" : "18", "elk.spacing.edgeNode": tight ? "10" : "14", "elk.spacing.edgeEdge": "12", "elk.spacing.labelNode": "0",
      "elk.layered.spacing.nodeNodeBetweenLayers": tagged ? "18" : "26", "elk.layered.spacing.edgeNodeBetweenLayers": dir === "RIGHT" ? "18" : "12", "elk.spacing.nodeSelfLoop": "22", "elk.layered.spacing.edgeEdgeBetweenLayers": "12",
      ...(root && { "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES", "elk.layered.considerModelOrder.crossingCounterNodeInfluence": "0.1" }),   // ELK rejects this on a group laid out with its parent
      "elk.layered.cycleBreaking.strategy": "DEPTH_FIRST", "elk.layered.nodePlacement.strategy": dense ? "NETWORK_SIMPLEX" : "BRANDES_KOEPF", "elk.layered.nodePlacement.bk.fixedAlignment": "BALANCED", "elk.layered.nodePlacement.bk.edgeStraightening": "NONE", "elk.separateConnectedComponents": "false",
      ...(aspect && { "elk.aspectRatio": String(aspect), "elk.layered.wrapping.strategy": "MULTI_EDGE", "elk.layered.wrapping.additionalEdgeSpacing": "12" }),
      ...(bound && { "elk.partitioning.activate": "true" }),
    };
  }

  // The lines of a label. When a line of a list wraps, the entries of the list stand 5px apart. A line that continues the one above it is not an entry.
  function fold(item, room, of = () => [EDGE, 400]) {
    const said = (item.label || " ").split("\n"), keep = said.length > 1 || !/\s/.test(item.label), parts = said.map((s, i) => wrap(s, of(i)[0], Math.max(room, item.room || 0), of(i)[1])), lines = parts.flat(), torn = [...new Set(parts.flatMap((p) => p.torn))].sort((a, b) => b - a);
    if (keep && lines.length > said.length) Object.assign(lines, { of: item, cut: [...torn, ...said.map((s, i) => parts[i].length > 1 && measure(s, ...of(i)) + 0.5)].filter(Boolean).sort((a, b) => b - a) });
    else if (torn.length) Object.assign(lines, { of: item, cut: torn, once: true });
    if (said.length > 2 && lines.length > said.length && keep) {
      let drop = 0;
      const drops = parts.flatMap((p, i) => { drop += i && entry(said[i - 1], said[i]) ? 5 : 0; return p.map(() => drop); });
      if (drop) lines.drop = drops;
    }
    return Object.assign(lines, { first: parts[0].length, deep: parts.reduce((n, p) => n + p.deep, 0) });
  }
  const entry = (above, line) => !/[,:(+&/-]$|\([^)]*$/.test(above) && !/^-/.test(line) && !JOIN.test(above.split(" ").at(-1)) && /^([^a-z(+&/]|[a-z]\w*[._(@=])/.test(line) && !/^[A-Z]{2,}\b/.test(line);

  // Authors also break one sentence or a plain list over lines. So a first line is a title only when the next line looks like detail,
  // or when it could be a title and most of the boxes in the drawing have one.
  const JOIN = /^(a|[Aa]n|[Tt]he|and|or|of|to|from|for|in|on|with|into|at|by|is|as|are|per|via|when|than|plus|if|then|only)$/;   // "Team A" ends in a name
  const CODE = /[._(@]|[a-z][A-Z]/;
  const DETAIL = /^[(§–•·→-]|[,·=:%]|\d| [+/] /;
  function titles(nodes) {
    const several = nodes.filter((n) => (n.fixed || !n.titled) && n.shape !== "class" && n.shape !== "note" && n.source.includes("\n")).map((n) => ({ n, sure: titled({ ...n, label: n.source }) }));
    const sure = several.filter((o) => o.sure).length + nodes.filter((n) => n.titled && !n.fixed).length, no = several.filter((o) => o.sure === false).length;
    for (const o of several) if (!o.n.fixed) o.n.titled = o.sure ?? sure > no;   // a name set by hand counts as its source reads
  }

  // The first `count` lines are the name, in one line.
  const headline = (label, count) => { const all = label.split("\n"); return [all.slice(0, count).join(" "), ...all.slice(count)].join("\n"); };

  // "Name - what it does" and "Name (what it does)" on one line: the name is the title. Null for any other label.
  function splitName(label) {
    const [, name, dash, rest] = /^([\w@/.][^(\n]{1,31}?)(?: ([-–—]) | (?=\())(.+)/s.exec(label) || [];
    if (!name || name.split(" ").length > 4 || (dash ? /^[\w.]+( [-+*/] |$)/.test(rest) || /[-+*/=<>]/.test(name) : !/^\([^)]{6,}\)$/m.test(rest.split("\n")[0]))) return null;
    return `${name}\n${rest}`;
  }

  // true: a title. false: none. null: it could be one.
  function titled({ label, product }) {
    const [first, next, ...more] = label.split("\n"), words = first.split(" ");
    if (/[·,:;&+/–(-]$/.test(first) || label.includes("?") || /^[a-z][\w' -]*:/.test(next) || (/^[a-z]/.test(next) && /^[a-z]/.test(first) && !product && !CODE.test(first)) || words.length > 4 || JOIN.test(words.at(-1)) || JOIN.test(next.split(" ")[0])) return false;
    if (/: |^\W/.test(first)) return more.length > 0;
    if (/^[A-Z]\w+ \d+$/.test(first) || DETAIL.test(next) || (more.length && [next, ...more].every((l) => /^[A-Z]/.test(l))) || (/^[a-z]/.test(next) && (product || /^[A-Z][\w-]*( [A-Z][\w-]*)+$/.test(first)))) return true;
    return /^[a-z]/.test(next) || more.some((l) => DETAIL.test(l)) || (words.length > 1 && words.every((w) => /^[A-Z]/.test(w))) ? null : false;
  }
  const tall = (lines, size) => lines.length * lead(size) + (lines.drop?.at(-1) || 0);
  const tagSize = (lines) => ({ lines, width: lines.length && Math.ceil(longest(lines, EDGE)) + 12, height: lines.length && tall(lines, EDGE) + 2 });
  const longest = (lines, px, weight) => Math.max(0, ...lines.map((l) => measure(l, px, weight)));
  const title = (g, room) => (g.label ? fold(g, room, () => [TITLE, 500]) : []);

  function levelsOf(m, ids) {
    const within = (id) => m.path(id).findLast((k) => ids.includes(k)), level = new Map();
    const links = m.edges.filter((e) => !e.back).map((e) => ({ from: within(e.from), to: within(e.to) })).filter((e) => e.from && e.to && e.from !== e.to);
    const of = (id) => { if (!level.has(id)) { level.set(id, 0); level.set(id, Math.max(0, ...links.filter((e) => e.to === id).map((e) => of(e.from) + 1))); } return level.get(id); };
    return [...Map.groupBy(ids, of)].sort(([a], [b]) => a - b).map(([, l]) => l);
  }
  const loners = (m, ids) => new Set(levelsOf(m, ids).filter((l) => l.length === 1).flat());

  // The width that each group can have beside the others: in one level when the flow runs down, else next to every level.
  function shares(m, ids, dir, width) {
    const isGroup = (id) => m.kids.has(id), levels = levelsOf(m, ids), full = levels.filter((l) => l.some(isGroup)).length;
    return (id) => {
      const level = levels.find((l) => l.includes(id)) || [id], groups = dir === "RIGHT" ? full : level.filter(isGroup).length, nodes = (dir === "RIGHT" ? levels : level).length - groups;
      return (width - nodes * 170 - 40 * (groups + nodes - 1)) / groups - 2 * PAD;
    };
  }

  // Edges that leave one node share a port, so they read as one trunk. Edges that meet share one only
  // when their sources have no other edge, else the picture would show links that are not in the source.
  function bundles(edges, nodes) {
    const ends = edges.map((e) => ({ from: e.from, to: e.to })), ports = new Map(), sides = new Map();
    const join = (list, end) => {
      const id = edges[list[0]][end];
      if (list.length < 2 || !nodes.has(id)) return;
      const port = `${id}\0${end}${ports.get(id)?.length || 0}`;
      ports.set(id, [...(ports.get(id) || []), port]);
      list.forEach((i) => { ends[i][end] = port; });
    };
    const split = (end, pick) => Map.groupBy(edges.keys().filter((i) => !edges[i].back && edges[i].from !== edges[i].to && !edges[i].cards.some(Boolean) && pick(edges[i], i)),
      (i) => `${edges[i][end]}\0${edges[i].line}\0${edges[i].start}\0${edges[i].end}`).values();   // a two-way line does not join a one-way line
    for (const list of split("from", () => true)) join(list, "from");
    for (const list of split("to", (e, i) => ends[i].from === e.from && e.line !== "dotted")) join(list, "to");
    edges.forEach((e, i) => ["from", "to"].forEach((end) => {
      const key = `${e[end]}\0${(end === "to") !== !!e.back}`;
      if (e.from !== e.to) sides.set(key, (sides.get(key) || new Set()).add(ends[i][end] === e[end] ? i : ends[i][end]));
    }));
    return { ends, ports, most: (id) => Math.max(1, ...[true, false].map((s) => sides.get(`${id}\0${s}`)?.size || 0)) };
  }

  // The edge of each node that leads to the longest path. Kept straight, it stops a tree from drifting sideways.
  function spines(edges) {
    const out = Map.groupBy(edges.filter((e) => !e.back && e.from !== e.to), (e) => e.from), far = new Map();
    const reach = (id) => { if (!far.has(id)) { far.set(id, 0); far.set(id, 1 + Math.max(0, ...(out.get(id) || []).map((e) => reach(e.to)))); } return far.get(id); };
    return [...out.values()].map((list) => list.reduce((a, b) => (reach(b.to) > reach(a.to) ? b : a)));
  }

  function backEdges(ids, edges) {
    const back = new Set(), state = new Map(), out = Map.groupBy(edges.keys(), (i) => edges[i].from);
    const visit = (id) => {
      state.set(id, "open");
      for (const i of out.get(id) || []) {
        const at = state.get(edges[i].to);
        if (at === "open") back.add(i); else if (!at) visit(edges[i].to);
      }
      state.set(id, "done");
    };
    ids.forEach((id) => state.has(id) || visit(id));
    return back;
  }

  const pictureSize = (count, width) => Math.min(width < 400 ? 44 : 50, count < 8 ? 50 : count < 15 ? 46 : count < 23 ? 40 : count < 33 ? 34 : 30);

  // The picture and the text of a node, and their places in a box that is GAP wider on every side.
  // cx and cy: the middle of the picture. links: how many links reach its fuller side, so a dot can grow with them.
  function block(n, { room, width, side, links = 1, across = false, beside = false, column = 0, row = false }) {
    const own = table(n, room) || (n.value && value(n, links, across));
    if (own) return { node: n, beside, ...own, art: { x: 0, y: 0, w: own.width, h: own.height }, cx: own.width / 2, cy: own.height / 2 };
    const art = n.art || n.logo ? { w: (side * (n.art ? n.art.w : 48)) / 48, h: (side * (n.art ? n.art.h : 48)) / 48 } : { w: n.shape === "state" ? 21 : 17, h: n.shape === "state" ? 21 : 17 }, icon = n.art?.w === 48, pad = beside ? Math.max(0, (column - art.w) / 2) : 0;
    if (!n.art && !n.logo) art[across ? "h" : "w"] += (links - 1) * 10;
    const long = !n.titled && n.label.length > 70, main = long ? [14, 450] : [NODE, BOLD], of = (i) => (n.titled && i ? [SMALL, 400] : main);
    const wide = Math.sqrt(n.label.split("\n").reduce((w, l, i) => w + measure(l, ...of(i)), 0) * 34);   // long text gets a wide block, not a tall one
    const lines = !n.label.trim() ? Object.assign([], { first: 0 }) : fold(n, Math.min(width - (beside ? art.w + 40 : 24), Math.max(room, wide)), of), split = n.titled ? lines.first : lines.length, drop = lines.drop;
    const head = lines.slice(0, split), body = lines.slice(split);
    if (drop) { head.drop = drop.slice(0, split); body.drop = drop.slice(split).map((d) => d - drop[split]); }
    const w = Math.ceil(Math.max(longest(head, ...main), longest(body, SMALL))), h = tall(head, main[0]) + tall(body, SMALL), apart = (beside ? 10 : 6) - (icon ? 3 : 0);
    const box = { node: n, beside, lines, head, body, main, art, tw: w, th: h };
    if (beside) {
      const height = Math.max(art.h, h) + 2 * GAP;
      Object.assign(art, { x: GAP, y: (height - art.h) / 2 });
      Object.assign(box, { width: Math.ceil(art.w + pad + apart + w) + 2 * GAP, height, tx: GAP + art.w + pad + apart, ty: (height - h) / 2 });
    } else {
      const across = Math.ceil(Math.max(art.w, w)) + 2 * GAP;
      const high = row ? Math.max(side, art.h) : art.h;
      Object.assign(art, { x: (across - art.w) / 2, y: GAP + (high - art.h) / 2 });
      Object.assign(box, { width: across, height: high + apart + h + 2 * GAP, tx: across / 2, ty: GAP + high + apart });
    }
    return Object.assign(box, { cx: art.x + art.w / 2, cy: art.y + art.h / 2 });
  }

  function value(n, links, across) {
    const text = measure(n.label, NODE, BOLD), d = Math.max(36, 8 + (links - 1) * 12), size = { width: Math.max(d, Math.ceil(text) + 20), height: 36 };
    if (across) size.height = d;
    return { lines: [n.label], width: size.width + 2 * GAP, height: size.height + 2 * GAP };
  }

  function table(n, room) {
    switch (n.shape) {
      case "class": {
        const most = Math.max(room, 126) + 40, rows = n.parts.map((p) => p.map((q) => ({ ...q, lines: wrap(q.label, EDGE, most) })));
        const name = wrap(n.name, NODE, most, 500), all = [...n.kind, ...rows.flat().flatMap((q) => q.lines)];
        return {
          lines: name, rows, width: Math.ceil(Math.max(n.least - 2 * ROW.x, longest(name, NODE, 500), longest(all, EDGE))) + 2 * ROW.x,
          height: 2 * ROW.y + n.kind.length * lead(EDGE) + name.length * lead(NODE) + rows.reduce((h, p) => h + 2 * ROW.y + p.reduce((k, q) => k + q.lines.length, 0) * lead(EDGE), 0),
        };
      }
      case "note": { let lines = fold(n, room); if (lines.of) lines = wrap(n.label.replaceAll("\n", " "), EDGE, room); return { lines, width: Math.ceil(longest(lines, EDGE)) + 20, height: tall(lines, EDGE) + 8 }; }
      case "start": case "end": return { lines: [], width: 26, height: 26 };
      case "choice": return { lines: [], width: 26, height: 26 };
      case "bar": return { lines: [], width: 70, height: 8 };
      default: return null;
    }
  }

  // What ELK places: the whole block, or only the picture when the links pass beside the text. The text then is a label that keeps its room.
  function core(b, dir, links) {
    const across = dir === "RIGHT" || dir === "LEFT", { art } = b, whole = !b.head || across === b.beside;
    const box = whole ? { dx: 0, dy: 0, width: b.width, height: b.height } : { dx: art.x - GAP, dy: art.y - GAP, width: art.w + 2 * GAP, height: art.h + 2 * GAP };
    const reach = across ? art.h : b.head ? art.w : b.width, top = whole && dir === "DOWN" && b.head;
    return { ...box, block: b,
      labels: whole ? [] : [{ text: "t", width: b.beside ? b.width - box.width : b.width, height: b.beside ? b.height : b.height - box.height }],
      layoutOptions: b.node.shape !== "class" && { ...(top && { "elk.alignment": "TOP" }), "elk.portAlignment.default": "CENTER", "elk.spacing.portPort": String(Math.min(12, (reach - 6) / Math.max(1, links - 1))), "elk.nodeLabels.placement": b.beside ? "[OUTSIDE, H_RIGHT, V_CENTER]" : "[OUTSIDE, V_BOTTOM, H_CENTER]" } };
  }

  // Flattens an ELK result into lists in paint order.
  function collect(root) {
    const out = { w: root.width, h: root.height, groups: [], nodes: [], edges: [] }, at = new Map();
    const off = (p, b) => p.x < b.x - 2 || p.x > b.x + b.width + 2 || p.y < b.y - 2 || p.y > b.y + b.height + 2;
    (function walk(box, depth) {
      for (const c of box.children) {
        at.set(c.id, c);
        if (c.group) out.groups.push({ ...c, depth });
        else out.nodes.push({ ...c.block, id: c.id, x: c.x - c.dx, y: c.y - c.dy });
        if (c.children) walk(c, depth + 1);
        else if (c.body) add(out, c.body, c.x + PAD, c.y + c.top, depth + 1);
      }
      for (const { edge, labels = [], sections } of box.edges) {
        if (!sections?.length || off(sections[0].startPoint, at.get(edge.from)) || off(sections.at(-1).endPoint, at.get(edge.to))) throw new Error(`no route for the link ${edge.from} to ${edge.to}`);   // ELK loses one when it folds a wide drawing
        if (labels[0]?.pile) {
          for (const t of labels[0].pile) out.edges.push({ ...edge, ...t.edge, tags: t.lines.length ? [{ ...t, x: labels[0].x + (labels[0].width - t.width) / 2, y: labels[0].y + t.down }] : [], routes: sections.map((s) => [s.startPoint, ...(s.bendPoints || []), s.endPoint].map((p) => ({ ...p }))) });
        } else if (edge.i >= 0) out.edges.push({ ...edge, tags: labels.filter((l) => l.lines), routes: sections.map((s) => square([s.startPoint, ...(s.bendPoints || []), s.endPoint], out.nodes.filter((n) => n.id !== edge.from && n.id !== edge.to).map((n) => area(n, GAP - 2)))) });
      }
    })(root, 0);
    for (const e of out.edges) if (e.from === e.to) atPicture(e, out.nodes.find((n) => n.id === e.from));
    return out;
  }

  // ELK puts a loop in the middle of the block. Both of its ends belong at the picture, so the loop and its texts move there.
  function atPicture(e, n) {
    if (!n?.art || n.node.shape === "class") return;
    for (const p of e.routes) {
      const a = p[0], z = p.at(-1), [k, size] = Math.abs(a.x - p[1].x) < 0.5 ? ["x", "w"] : ["y", "h"], mid = n[k] + n.art[k] + n.art[size] / 2, half = Math.min(9, Math.max(5, n.art[size] / 2 - 4)), was = (a[k] + z[k]) / 2, up = Math.sign(z[k] - a[k]) || 1;
      if (p.length !== 4) continue;
      a[k] = p[1][k] = mid - up * half; z[k] = p[2][k] = mid + up * half;
      for (const t of e.tags) if (t.end === undefined) t[k] += mid - was;
    }
  }

  // ELK can lose the bends of a link that starts and ends on one line and shares a trunk. It then slopes.
  // Such a link goes straight when nothing is in its way, else its lost bends come back near the end.
  function square(p, others) {
    const slope = (i) => p[i] && Math.abs(p[i].x - p[i - 1].x) > 1 && Math.abs(p[i].y - p[i - 1].y) > 1, n = p.length - 1;
    if (!p.some((_, i) => i && slope(i))) return p;
    const [a, b] = [p[0], p[n]], [k, side] = Math.abs(a.x - b.x) < Math.abs(a.y - b.y) ? ["y", "x"] : ["x", "y"], way = 14 * Math.sign(b[k] - a[k]);
    if (Math.abs(a[side] - b[side]) < 1 && !hits({ x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y) }, others)) return [a, b];
    const turn = (end, from, by) => [{ [k]: end[k] + by, [side]: end[side] }, { [k]: end[k] + by, [side]: from[side] }];
    return [a, ...(slope(1) ? turn(a, p[1], way) : []), ...p.slice(1, n), ...(slope(n) ? turn(b, p[n - 1], -way).reverse() : []), b];
  }

  // ---------- after the layout ----------
  const ahead = (e, side) => (side ? e.routes[0].toReversed() : e.routes[0]);
  const movable = (e) => e.routes.length === 1 && e.from !== e.to;
  const corners = (p) => p.filter((q, i) => !i || i === p.length - 1 || !["x", "y"].some((k) => Math.abs(p[i - 1][k] - q[k]) < 0.5 && Math.abs(q[k] - p[i + 1][k]) < 0.5));

  // Nodes with the same neighbours change places until they stand in source order. Each takes the links of its new place, so no link crosses more than before.
  function arrange(d, m, dir) {
    const at = new Map(d.nodes.map((n) => [n.id, n])), [c, size, v, high] = dir === "DOWN" || dir === "UP" ? ["x", "width", "y", "height"] : ["y", "height", "x", "width"], mid = (n, k) => n[k] + n[`c${k}`];
    const reads = (a, b) => (inRow(mid(a, v), mid(b, v)) ? mid(a, c) - mid(b, c) : mid(a, v) - mid(b, v)), other = { to: "from", from: "to" };
    for (const twin of twins(d.edges, [...m.all.keys()].filter((id) => at.has(id)))) for (const list of Map.groupBy(twin, (id) => m.all.get(id).group).values()) {
      const nodes = list.map((id) => at.get(id)), places = nodes.toSorted(reads);
      if (nodes.every((n, i) => n === places[i])) continue;
      const links = (id) => ["to", "from"].flatMap((end) => d.edges.filter((e) => e[end] === id).sort((a, b) => (a[other[end]] < b[other[end]] ? -1 : 1)).map((e) => ({ e, end })));
      const old = places.map((n) => ({ [c]: n[c], [v]: n[v], [size]: n[size], [high]: n[high], mid: { x: mid(n, "x"), y: mid(n, "y") }, links: links(n.id).map(({ e }) => ({ routes: e.routes, tags: e.tags.map((t) => ({ x: t.x + t.width / 2, y: t.y + t.height / 2 })) })) }));
      const move = (packed) => {
        let free;
        nodes.forEach((n, i) => {
          const was = old[i], last = old[i - 1];
          free = i && inRow(last.mid[v], was.mid[v]) ? free + was[c] - last[c] - last[size] : was[c];
          n[v] = was.mid[v] - n[`c${v}`];
          n[c] = packed ? free : was.mid[c] - n[`c${c}`];
          free += n[size];
          const by = mid(n, c) - was.mid[c];
          links(n.id).forEach(({ e, end }, k) => {
            const { routes, tags } = was.links[k], own = routes.map((r) => r.map((q) => ({ ...q }))), line = end === "to" ? own.at(-1).reverse() : own[0], [p, q] = line;
            for (const far of [0, 1]) if (Math.abs(p[v] - was[v] - far * was[high]) < 3) { p[v] = n[v] + far * n[high]; break; }
            if (line.length > 2) q[c] += by;
            else if (Math.abs(by) > 0.5) { const bus = q[v] + Math.sign(p[v] - q[v]) * 12; line.splice(1, 0, { [c]: p[c] + by, [v]: bus }, { [c]: q[c], [v]: bus }); }
            p[c] += by;
            if (end === "to") line.reverse();
            e.routes = own;
            if (tags.length === e.tags.length) e.tags.forEach((t, j) => Object.assign(t, { x: tags[j].x - t.width / 2, y: tags[j].y - t.height / 2 }));
          });
        });
      };
      const edges = new Set(nodes.flatMap((n) => links(n.id).map((l) => l.e)));
      attempt(d, m, edges, nodes, () => move(true), true) || attempt(d, m, edges, nodes, () => move(false), true);
    }
    for (const list of twins(d.edges, [...at.keys()])) if (!inOrder(d, [list])) regroup(d, m, list.map((id) => at.get(id)), c, v);
  }

  // The links to a later row of the same fan go past the first row as one line at its far side, and part again above their row.
  function regroup(d, m, nodes, c, v) {
    const place = (n, k) => n[k] + n[`c${k}`], rows = nodes.toSorted((a, b) => place(a, v) - place(b, v)).reduce((out, n) => { if (out.length && inRow(place(out.at(-1)[0], v), place(n, v))) out.at(-1).push(n); else out.push([n]); return out; }, []);
    rows.slice(1).forEach((row, i) => {
      const past = place(rows[i][0], v);
      for (const links of Map.groupBy(d.edges.filter((e) => movable(e) && row.some((n) => n.id === e.to)), (e) => e.from).values()) {
        const trunk = Math.max(...links.flatMap(({ routes: [p] }) => p.slice(1).filter((q, k) => Math.abs(q[c] - p[k][c]) < 1 && (q[v] - past) * (p[k][v] - past) < 0).map((q) => q[c])));
        if (!isFinite(trunk) || (links.length > 1 && links.some((e) => e.label))) continue;   // on a common line nobody can tell whose text it is
        attempt(d, m, new Set(links), [], () => {
          for (const e of links) {
            const [p] = e.routes, end = p.at(-1), bus = p.length > 2 ? p[1][v] : (p[0][v] + past) / 2, low = end[v] - 16 * Math.sign(end[v] - p[0][v]), at = (x, y) => ({ [c]: x, [v]: y });
            e.routes = [corners([p[0], at(p[0][c], bus), at(trunk, bus), at(trunk, low), at(end[c], low), end])];
          }
        }, true);
      }
    });
  }

  // Links with the same heads that reach a node side by side end in one point.
  function gather(d, m) {
    const at = new Map(d.nodes.map((n) => [n.id, n]));
    const kind = (e) => { const [p, q] = ahead(e, 1), up = Math.abs(p.x - q.x) < 0.5; return [e.to, e.start, e.end, up, Math.round(up ? p.y : p.x), Math.sign(up ? q.y - p.y : q.x - p.x)].join("\0"); };
    for (const list of Map.groupBy(d.edges.filter((e) => movable(e) && at.has(e.to) && !e.cards.some(Boolean)), kind).values()) {
      const [p, q] = ahead(list[0], 1), k = Math.abs(p.x - q.x) < 0.5 ? "x" : "y", ends = list.map((e) => ahead(e, 1)[0][k]), low = Math.min(...ends), high = Math.max(...ends);
      const straight = list.filter((e) => e.routes[0].length === 2), node = at.get(list[0].to);
      if (list.length < 2 || high - low < 1 || high - low > 14 * list.length || straight.length > 1) continue;
      const mid = straight.length ? ahead(straight[0], 1)[0][k] : k === "x" ? node.x + node.cx : node.y + node.cy;
      attempt(d, m, new Set(list), [], () => { for (const e of list) if (!straight.includes(e)) { slide(e, 1, k, mid - ahead(e, 1)[0][k]); } });
      if (list.every((e) => Math.abs(ahead(e, 1)[0][k] - mid) < 0.5)) list.forEach((e) => { e.tied = [e.tied?.[0], true]; });
    }
  }

  function slide(e, side, k, by) {
    const [p, q] = ahead(e, side), j = k === "x" ? "y" : "x", size = k === "x" ? ["width", "height"] : ["height", "width"];
    for (const t of e.tags) if (t.end === undefined && Math.abs(t[k] + t[size[0]] / 2 - p[k]) < 9 && (t[j] + t[size[1]] / 2 - p[j]) * (t[j] + t[size[1]] / 2 - q[j]) <= 0) t[k] += by;
    p[k] += by; q[k] += by;
  }

  // ELK puts a parent above one of its children, and a join below one of its sources. Moves each one to the middle of its links, with the plain chain behind it.
  // Then a single link gets straight, and one to a group meets the middle of its frame.
  function centre(d, m) {
    const at = new Map(d.nodes.map((n) => [n.id, n])), frames = new Map(d.groups.map((g) => [g.id, g])), links = d.edges.filter(movable);
    const sets = twins(d.edges, [...at.keys(), ...frames.keys()]).filter((set) => inOrder(d, [set]));
    for (const alone of [false, true]) for (const side of [0, 1]) {
      const id = (e) => (side ? e.to : e.from), port = (e, s = side) => { const [p] = ahead(e, s); return `${s ? e.to : e.from}\0${Math.round(p.x)}\0${Math.round(p.y)}`; };
      const fans = [...Map.groupBy(links.filter((e) => at.has(id(e))), (e) => port(e)).values()].filter((l) => (alone ? l.length === 1 : l.length > 1));
      const [first] = [fans[0] && ahead(fans[0][0], side)];
      const j = first && Math.abs(first[0].x - first[1].x) < 0.5 ? "y" : "x";
      fans.sort((a, b) => (side ? 1 : -1) * (ahead(a[0], side)[0][j] - ahead(b[0], side)[0][j]));
      for (const fan of fans) {
        const [p, q] = ahead(fan[0], side), k = Math.abs(p.x - q.x) < 0.5 ? "x" : "y", level = k === "x" ? "y" : "x", frame = alone && frames.get(side ? fan[0].from : fan[0].to), far = frame ? [frame[k] + (k === "x" ? frame.width : frame.height) / 2] : fan.map((e) => ahead(e, 1 - side)[0][k]);
        const middle = (Math.min(...far) + Math.max(...far)) / 2, close = far.toSorted((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0], by = (Math.abs(close - middle) < 14 ? close : middle) - p[k];
        if (Math.abs(by) < 3 || fan.some((e) => { const [a, b] = ahead(e, 1 - side); return Math.abs(a[k] - b[k]) > 0.5; })) continue;
        if (alone && (frame ? ahead(fan[0], side).length > 2 : Math.abs(by) > 16 && links.filter((e) => port(e, 1 - side) === port(fan[0], 1 - side)).length > 1)) continue;
        const bus = (list, s) => list.map((e) => ahead(e, s)).find((r) => r.length > 2)?.[1][level];
        const plan = () => {
          const moving = new Set([id(fan[0])]), steps = [], done = new Set(fan);
          for (const e of fan) steps.push([frame ? "shift" : ahead(e, side).length > 2 ? "slide" : "bend", e, side, bus(fan, side)]);
          for (const n of moving) for (const e of d.edges) if (!done.has(e) && (e.from === n || e.to === n)) {
            done.add(e);
            if (!movable(e)) return null;
            const s = e.to === n ? 1 : 0, r = ahead(e, s), other = s ? e.from : e.to;
            if (Math.abs(r[0][k] - r[1][k]) > 0.5) return null;
            if (r.length > 2) { steps.push(["slide", e, s]); continue; }
            const near = links.filter((x) => port(x, 1 - s) === port(e, 1 - s));
            if (moving.has(other)) steps.push(["shift", e, s]);
            else if (near.length > 1) { const y = bus(near, 1 - s); if (y === undefined) return null; steps.push(["bend", e, s, y]); }
            else if (frames.has(other)) { const f = frames.get(other), to = r[0][k] + by; if (to < f[k] + 20 || to > f[k] + (k === "x" ? f.width : f.height) - 20) return null; steps.push(["shift", e, s]); }
            else { moving.add(other); steps.push(["shift", e, s]); }
          }
          const follows = ([, e, s]) => moving.has(s ? e.from : e.to);
          if (steps.slice(0, fan.length).some(follows)) return null;
          return { moving: [...moving].map((n) => at.get(n)), steps: steps.map((st) => (follows(st) ? ["shift", ...st.slice(1)] : st)) };
        };
        const found = plan();
        if (!found || found.steps.some(([how, e, , y]) => (how === "bend" && y === undefined) || (alone && how !== "shift" && e !== fan[0]))) continue;
        for (const part of alone && !frame ? [1] : [1, 0.75, 0.5]) if (attempt(d, m, new Set(found.steps.map(([, e]) => e)), found.moving, () => {
          for (const n of found.moving) n[k] += by * part;
          for (const [how, e, s, y] of found.steps) {
            if (how === "bend") {
              const r = ahead(e, s), next = [{ ...r[0], [k]: r[0][k] + by * part }, { [k]: r[0][k] + by * part, [level]: y }, { [k]: r[1][k], [level]: y }, r[1]];
              e.routes = [s ? next.reverse() : next];
            } else if (how === "slide") slide(e, s, k, by * part);
            else { e.routes[0].forEach((q) => { q[k] += by * part; }); e.tags.forEach((t) => { t[k] += by * part; }); }
            e.routes = [corners(e.routes[0])];
          }
        }, false, sets)) break;
      }
    }
  }

  // Makes a change when it does no harm: no new touch, and no new crossing. With `rough`, only a touch counts, and texts of links get a new place later.
  function attempt(d, m, edges, nodes, change, rough, sets = []) {
    const measured = () => (rough ? Math.floor(harm(d, m, edges, nodes, []) / 1e4) : harm(d, m, edges, nodes));
    const before = measured(), old = [...[...edges].map((e) => [e, { routes: e.routes.map((r) => r.map((q) => ({ ...q }))), tags: e.tags.map((t) => ({ ...t })) }]), ...nodes.map((n) => [n, { x: n.x, y: n.y }])];
    change();
    if (measured() <= before && inOrder(d, sets)) return true;
    for (const [o, was] of old) Object.assign(o, was);
    return false;
  }

  const area = (o, by = 0) => ({ x0: o.x + by, x1: o.x + o.width - by, y0: o.y + by, y1: o.y + o.height - by });
  const bodyOf = (n) => area(n, n.node.shape === "class" ? -5 : GAP - 2);   // a class box has no margin of its own
  const meets = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const runsOf = (e) => e.routes.flatMap((r) => r.slice(1).map((q, i) => ({ x0: Math.min(q.x, r[i].x), x1: Math.max(q.x, r[i].x), y0: Math.min(q.y, r[i].y), y1: Math.max(q.y, r[i].y) })));
  const crossed = (a, b) => {
    const [v, h] = a.x1 - a.x0 < 0.5 ? [a, b] : [b, a];
    return v.x1 - v.x0 < 0.5 && h.y1 - h.y0 < 0.5 && h.x0 + 1 < v.x0 && v.x0 < h.x1 - 1 && v.y0 + 1 < h.y0 && h.y0 < v.y1 - 1;
  };
  function crossings(d) {
    const runs = d.edges.map(runsOf);
    return runs.reduce((n, list, i) => n + runs.slice(i + 1).reduce((k, more) => k + list.reduce((c, a) => c + more.filter((b) => crossed(a, b)).length, 0), 0), 0);
  }

  function harm(d, m, edges, nodes, tags = d.edges.flatMap((e) => e.tags.filter((t) => t.end === undefined).map((t) => ({ e, ...area(t, 1) })))) {
    const same = (p, q) => Math.abs(p.x - q.x) < 1 && Math.abs(p.y - q.y) < 1, joined = (a, b) => (a.from === b.from && same(ahead(a, 0)[0], ahead(b, 0)[0])) || (a.to === b.to && same(ahead(a, 1)[0], ahead(b, 1)[0]));
    const boxes = d.nodes.map((n) => ({ n, ...bodyOf(n) })), wide = (r) => ({ x0: r.x0 - 5, x1: r.x1 + 5, y0: r.y0 - 5, y1: r.y1 + 5 });
    let touches = 0, soft = 0;
    const off = (o) => o.x0 < -1 || o.y0 < -1 || o.x1 > d.w + 1 || o.y1 > d.h + 1;
    const heads = nodes.length ? names(d) : [];
    for (const n of nodes) {
      const own = boxes.find((b) => b.n === n), path = m.path(n.id);
      touches += boxes.filter((b) => b.n !== n && meets({ ...own, x0: own.x0 - 12, x1: own.x1 + 12 }, b)).length + d.nodes.filter((o) => o !== n && meets(area(n, 1), area(o, 1))).length * 20 + hits(own, tags) + hits(own, heads) + off(area(n, n.node.shape === "class" ? 0 : GAP - 2)) * 20 + d.edges.filter((e) => e.from !== n.id && e.to !== n.id && hits(own, runsOf(e))).length * 5;   // a line through a node is worse than a tight place
      for (const g of d.groups) { const f = area(g); touches += path.includes(g.id) ? own.x0 < f.x0 + 6 || own.x1 > f.x1 - 6 || own.y0 < f.y0 + 6 || own.y1 > f.y1 - 6 : meets(own, f); }
    }
    for (const e of edges) {
      const runs = runsOf(e);
      for (const s of [0, 1]) { const own = boxes.find((b) => b.n.id === (s ? e.to : e.from)), q = ahead(e, s)[1]; touches += e.from !== e.to && own && q.x > own.x0 - 4 && q.x < own.x1 + 4 && q.y > own.y0 - 4 && q.y < own.y1 + 4; }
      for (const r of runs) touches += boxes.filter((b) => b.n.id !== e.from && b.n.id !== e.to && meets(r, b)).length * 5 + tags.filter((t) => t.e !== e && meets(r, t)).length;
      for (const t of tags) if (t.e === e) touches += hits(t, boxes) + tags.filter((o) => o !== t && meets({ ...t, x0: t.x0 - 4, x1: t.x1 + 4 }, o)).length + d.edges.filter((o) => o !== e && hits(t, runsOf(o))).length;
      for (const other of d.edges) if (other !== e) for (const b of runsOf(other)) for (const a of runs) soft += crossed(a, b) || 9 * (!joined(e, other) && (a.x1 - a.x0 < 0.5) === (b.x1 - b.x0 < 0.5) && meets(wide(a), b));
    }
    return touches * 1e4 + soft;
  }

  const hits = (box, list) => list.filter((o) => meets(box, o)).length;
  const names = (d) => d.groups.filter((g) => g.lines.length).map((g) => nameAt(g));
  const nameAt = (g, side = g.side ?? PAD) => ({ x0: g.x + side - 5, x1: g.x + side + longest(g.lines, TITLE, 500) + 5, y0: g.y + 10, y1: g.y + 14 + tall(g.lines, TITLE) });

  // A group title that a line crosses moves along the top edge to the first free place. The group grows for it when nothing is beside it.
  function aside(d, width) {
    const runs = () => d.edges.flatMap(runsOf);
    for (const g of d.groups.filter((b) => b.lines.length && hits(nameAt(b), runs()))) {
      const lines = runs(), boxes = d.nodes.map((n) => area(n, GAP - 2)), tags = d.edges.flatMap((e) => e.tags.map((t) => area(t)));
      const others = d.groups.filter((o) => o !== g).map((o) => area(o)), inner = d.groups.filter((o) => o.depth > g.depth).map((o) => area(o)), own = area(g), wide = longest(g.lines, TITLE, 500);
      const clear = (side) => { const r = nameAt(g, side); return !hits({ ...r, x0: r.x0 - 5, x1: r.x1 + 5 }, lines) && !hits(r, boxes) && !hits(r, inner); };
      let side = PAD + 8;
      while (side < width && !clear(side)) side += 4;
      const more = Math.ceil(side + wide + PAD - g.width);
      const grow = (by) => {
        if (by > 0 && (g.depth || own.x1 + by > width || [others, boxes, lines, tags].some((list) => hits({ ...own, x0: own.x1 + 1, x1: own.x1 + by + 12 }, list)))) return false;
        g.width += Math.max(0, by); d.w = Math.max(d.w, g.x + g.width);
        return true;
      };
      if (side < width && grow(more)) g.side = side;
      else if (!narrower(d, g, lines, clear, grow)) drop(d, g, lines);
    }
  }

  // The title in more lines, in the widest place beside the lines that cross it, or at the end of a group that grows for it.
  function narrower(d, g, lines, clear, grow) {
    const name = nameAt(g), left = g.x + PAD, right = g.x + g.width - PAD, was = g.lines;
    const cuts = lines.filter((l) => l.x1 - l.x0 < 1 && l.x0 > g.x && l.x0 < g.x + g.width && l.y0 < name.y1 && l.y1 > name.y0).map((l) => l.x0).sort((a, b) => a - b);
    const places = [left, ...cuts.map((x) => x + 12)].map((x, i) => ({ x, w: (cuts[i] === undefined ? right : cuts[i] - 12) - x })).sort((a, b) => b.w - a.w);
    const end = places.find((p) => p.x + p.w === right), free = (p) => { g.lines = p.lines.slice(0, was.length); const ok = clear(p.x - g.x); g.lines = was; return ok; };
    const tries = [...places, ...[10, 20, 30, 40, 50, 60, 70, 80].map((by) => ({ x: end.x, w: end.w + by, by }))].map((p) => ({ by: 0, ...p, lines: title(g.group, Math.max(1, p.w)) }))
      .filter(({ lines: l, w }) => l.length <= was.length + 2 && !l.torn?.length && longest(l, TITLE, 500) <= w).sort((a, b) => a.lines.length - b.lines.length);
    for (const p of tries) {
      const more = tall(p.lines, TITLE) - tall(was, TITLE);
      if (!free(p) || !grow(p.by) || (more > 0 && !lower(d, (name.y0 + name.y1) / 2, more))) continue;
      Object.assign(g, { lines: p.lines, side: p.x - g.x });
      return true;
    }
    return false;
  }

  // A line that crosses a title goes on below it for a visible length.
  function drop(d, g, lines) {
    const name = nameAt(g), ends = lines.filter((l) => l.x1 - l.x0 < 1 && l.x0 > name.x0 && l.x0 < name.x1 && l.y0 < name.y0 && l.y1 > name.y1).map((l) => l.y1);
    const by = Math.ceil(name.y1 + 26 - Math.min(...ends));
    if (by > 0 && Number.isFinite(by)) lower(d, (name.y0 + name.y1) / 2, by);
  }

  // Moves all that is below y down. Not possible when a node stands on y.
  function lower(d, y, by) {
    const low = (o) => o.y > y;
    if (d.nodes.some((n) => !low(n) && n.y + n.height > y)) return false;
    for (const o of d.groups) if (!low(o) && o.y + o.height > y) o.height += by;
    for (const o of [...d.nodes, ...d.groups, ...d.edges.flatMap((e) => [...e.tags, ...e.routes.flat()])].filter(low)) o.y += by;
    d.h += by;
    return true;
  }

  // Puts the text of each link on a straight part of its line, near the place that the layout gave it, with some line before it and after it.
  // It stands beside the line only where nothing else is free. Returns the fault of the worst place: 10 and more is a touch.
  function seat(d) {
    const at = new Map(d.nodes.map((n) => [n.id, n]));
    for (const e of d.edges) e.path = e.routes.map((r) => trace(e, r, at));
    const runs = d.edges.map((e) => ({ e, list: runsOf({ routes: e.path }) })), solid = [...d.nodes.map(bodyOf), ...names(d), ...d.edges.flatMap((e) => e.tags.filter((t) => t.above).map((t) => area(t, 1)))], frames = d.groups.map((g) => area(g));
    const inside = ({ e, list }) => e.from !== e.to && d.nodes.some((n) => hits(bodyOf(n), n.id === e.from ? list.slice(1) : n.id === e.to ? list.slice(0, -1) : list));
    let worst = runs.some(inside) ? 10 : 0;
    for (const { e, list } of runs) for (const t of e.tags) if (t.end === undefined && !t.above) {
      const near = { x: t.x + t.width / 2, y: t.y + t.height / 2 }, others = runs.filter((r) => r.e !== e).flatMap((r) => r.list);
      const spots = e.from === e.to ? [{ ...near, off: 0 }] : e.path.flatMap((p) => p.slice(1).flatMap((b, i) => {
        const a = p[i], [k, side, size, wide] = Math.abs(a.x - b.x) < 0.5 ? ["y", "x", t.height, t.width] : ["x", "y", t.width, t.height], way = Math.sign(b[k] - a[k]), first = a[k] + way * (k === "x" && !i && at.get(e.from)?.beside ? 22 : 12), last = b[k] - way * (i === p.length - 2 ? 22 : 12);
        const lo = Math.min(first, last) + size / 2, hi = Math.max(first, last) - size / 2, short = (last - first) * way < size ? size - (last - first) * way : 0, middle = (first + last) / 2;
        const own = list.filter((_, j) => j !== i), along = short ? [middle] : [Math.min(hi, Math.max(lo, near[k])), middle, lo, hi];
        const spot = (v, by) => ({ [k]: v, [side]: a[side] + by, own, short: by ? 0 : short, beside: by, off: Math.hypot(near[k] - v, near[side] - a[side] - by) });
        return along.flatMap((v) => [spot(v, 0), spot(v, wide / 2 + 4), spot(v, -wide / 2 - 4)]);
      }));
      for (const s of spots) {
        const box = area({ x: s.x - t.width / 2, y: s.y - t.height / 2, width: t.width, height: t.height }, 1), out = box.x0 < -1 || box.y0 < -1 || box.x1 > d.w + 1 || box.y1 > d.h + 1;
        const split = frames.filter((f) => meets(box, f) && !(box.x0 > f.x0 && box.x1 < f.x1 && box.y0 > f.y0 && box.y1 < f.y1)).length;
        s.bad = 10 * (hits(box, solid) + hits(box, others) + hits(box, s.own || []) + split + out) + (s.short ? 4 + s.short / 8 : 0) + (s.beside ? 6 : 0) + s.off / 60;
      }
      const { x, y, bad } = spots.reduce((a, b) => (b.bad < a.bad ? b : a));
      worst = Math.max(worst, bad);
      const own = area(Object.assign(t, { x: x - t.width / 2, y: y - t.height / 2 }), 1);
      solid.push({ ...own, x0: own.x0 - 1, x1: own.x1 + 1 });
    }
    // A cardinality takes the free place nearest to the box, on either side of its own line.
    const taken = [...runs.flatMap((r) => r.list), ...solid];
    for (const e of d.edges) for (const t of e.tags) if (t.end !== undefined) {
      const route = t.end ? e.path.at(-1).toReversed() : e.path[0], [p, q] = route, upright = Math.abs(q.x - p.x) < Math.abs(q.y - p.y), way = Math.sign(upright ? q.y - p.y : q.x - p.x);
      const width = t.width - 6, places = [1, 8, 16, 24, 32, 44].flatMap((far) => [8, -8].map((off) => {
        const x = upright ? p.x + off + Math.sign(off) * width / 2 : p.x + way * (far + width / 2), y = upright ? p.y + way * (far + t.height / 2) : p.y + off * 0.5 + Math.sign(off) * t.height / 2;
        const box = area({ x: x - width / 2, y: y - t.height / 2, width, height: t.height });
        return { x: x - t.width / 2, y: box.y0, box, bad: (box.x0 < 0 || box.y0 < 0 || box.x1 > d.w || box.y1 > d.h) * 9 + hits(box, taken) };
      }));
      const { x, y, box } = places.reduce((a, b) => (b.bad < a.bad ? b : a));
      Object.assign(t, { x, y });
      taken.push(box);
    }
    return worst;
  }

  // ---------- paint ----------
  async function paint(d, id) {
    const under = (x, y) => { const g = d.groups.filter((b) => x > b.x && x < b.x + b.width && y > b.y && y < b.y + b.height).at(-1); return g ? tone(g) : INK.ground; };
    d.groups.sort((a, b) => a.depth - b.depth);
    const pictures = new Map(), heads = new Map();
    const titles = names(d);
    const arrow = (hue) => { if (!heads.has(hue)) heads.set(hue, `${id}a${heads.size}`); return heads.get(hue); };
    const use = (n) => { if (!pictures.has(n.art.name)) pictures.set(n.art.name, { ...n.art, id: `${id}p${pictures.size}` }); return pictures.get(n.art.name).id; };
    const shared = trunks(d.edges), lines = d.edges.map((e) => edgeSvg(e, arrow, titles, under, shared.grey));
    const parts = [
      ...d.groups.map(groupSvg),
      `<g fill="none" stroke="${INK.edge}" stroke-width="2" stroke-linecap="round">${lines.map((l) => l.path).join("")}${shared.svg}${[...new Set(lines.flatMap((l) => l.heads))].join("")}</g>`,
      ...await Promise.all(d.nodes.map((n, i) => nodeSvg(n, `${id}-${i}-`, use))),
      ...d.edges.flatMap((e) => e.tags.map((t) => text(t.lines, t.x + t.width / 2, t.y + t.height / 2, EDGE, INK.edgeLabel, { attrs: `data-e="${e.i}"` }))),
    ];
    const defs = [...[...heads].map(([hue, name]) => DIA_kit.arrow(name, hue)), ...[...pictures.values()].map((p) => `<symbol id="${p.id}" viewBox="${p.box}">${p.body}</symbol>`)];
    return DIA_kit.svg(d.w, d.h, defs.join("") + parts.join(""));
  }

  const tone = (g) => INK.groups[g.depth % INK.groups.length];
  const rect = (x, y, w, h, r, fill) => `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" rx="${num(r)}" fill="${fill}"/>`;
  const card = (x, y, w, h, r, { fill, edge }) => rect(x + 0.5, y + 0.5, w - 1, h - 1, r, fill).replace("/>", ` stroke="${edge}"/>`);

  function groupSvg(b) {
    const { id, hue } = b.group, { lines } = b;
    const title = lines.length ? text(lines, b.x + (b.side ?? PAD), b.y + 12 + tall(lines, TITLE) / 2, TITLE, HUES[hue]?.[0] || INK.groupTitle, { weight: 500, anchor: "start" }) : "";
    return `<g data-g="${esc(id)}">${rect(b.x, b.y, b.width, b.height, 14, tone(b))}${title}</g>`;
  }

  function classSvg(b, look) {
    const { node: n, x, y, width: w, height: h, lines, rows } = b, mid = x + w / 2;
    let at = y + ROW.y, out = card(x, y, w, h, 10, look);
    const put = (ls, size, more) => { const tall = ls.length * lead(size); out += text(ls, more ? x + ROW.x : mid, at + tall / 2, size, size === NODE ? look.title : look.detail, more || { weight: size === NODE ? 500 : 400 }); at += tall; };
    n.kind.forEach((k) => put([k], EDGE));
    put(lines, NODE);
    for (const part of rows) {
      at += ROW.y;
      out += `<path d="M${num(x)} ${num(at)}h${num(w)}" stroke="${look.edge}"/>`;
      at += ROW.y;
      part.forEach((q) => put(q.lines, EDGE, { anchor: "start", attrs: q.look }));
    }
    return `<g data-n="${esc(n.id)}">${out}</g>`;
  }

  const SHADES = { white: "#fff", gray: "#7d879b", grey: "#7d879b", black: "#000" };   // the states of a graph search

  async function nodeSvg(b, id, use) {
    const { node: n, x, y, width: w, height: h, art } = b, cx = num(x + b.cx), cy = num(y + b.cy), color = HUES[n.hue]?.[0] || INK.plain, shade = SHADES[n.label.toLowerCase()];
    const ax = num(x + art.x), ay = num(y + art.y), size = `width="${num(art.w)}" height="${num(art.h)}"`;
    let mark;
    switch (n.shape) {
      case "class": return classSvg(b, tint(n.hue));
      case "note": return `<g data-n="${esc(n.id)}"><path d="M${num(x + 5)} ${num(y + 4)}v${num(h - 8)}" stroke="${INK.edge}" stroke-width="2" stroke-linecap="round"/>${text(b.lines, x + 14, y + h / 2, EDGE, INK.edgeLabel, { anchor: "start" })}</g>`;
      case "start": return `<g data-n="${esc(n.id)}"><circle data-p="" cx="${cx}" cy="${cy}" r="8" fill="${INK.edgeLabel}"/></g>`;
      case "end": return `<g data-n="${esc(n.id)}"><circle data-p="" cx="${cx}" cy="${cy}" r="8" fill="none" stroke="${INK.edgeLabel}" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="4" fill="${INK.edgeLabel}"/></g>`;
      case "choice": return `<g data-n="${esc(n.id)}"><path data-p="" d="M${cx} ${num(y + 5)}l8 8l-8 8l-8-8z" fill="${INK.edgeLabel}"/></g>`;
      case "bar": return `<g data-n="${esc(n.id)}"><rect data-p="" x="${num(x)}" y="${num(y + 1)}" width="${w}" height="6" rx="3" fill="${INK.edgeLabel}"/></g>`;
    }
    if (n.value) {
      const r = Math.min(w, h) / 2 - GAP - 1.3;
      return `<g data-n="${esc(n.id)}"><rect data-p="" x="${num(x + GAP + 1.3)}" y="${num(y + GAP + 1.3)}" width="${num(w - 2 * GAP - 2.6)}" height="${num(h - 2 * GAP - 2.6)}" rx="${num(r)}" fill="${color}" fill-opacity=".24" stroke="${color}" stroke-width="2.6"/>${text(b.lines, x + w / 2, y + h / 2, NODE, "#fff", { weight: BOLD })}</g>`;
    }
    if (n.logo) mark = `<g data-p="">${await icon(n.logo, x + b.cx, y + b.cy, art.h * 0.8, id, INK.ground)}</g>`;
    else if (n.art) mark = `<use data-p="" href="#${use(n)}" x="${ax}" y="${ay}" ${size} color="${color}"/>`;
    else if (n.shape === "state") mark = `<rect data-p="" x="${num(x + art.x + 1.5)}" y="${num(y + art.y + 1.5)}" width="${num(art.w - 3)}" height="${num(art.h - 3)}" rx="9" ${shade ? `fill="${shade}" stroke="${INK.plain}"` : `fill="${color}" fill-opacity=".24" stroke="${color}"`} stroke-width="2.6"/>`;
    else if (n.shape === "decision" && art.w === art.h) mark = `<path data-p="" d="M${cx} ${num(y + art.y + 1.5)}l7 7l-7 7l-7-7z" fill="${color}" stroke="${color}" stroke-opacity=".3" stroke-width="4" stroke-linejoin="round"/>`;
    else mark = `<rect data-p="" x="${num(x + art.x + 2.5)}" y="${num(y + art.y + 2.5)}" width="${num(art.w - 5)}" height="${num(art.h - 5)}" rx="6" fill="${color}" stroke="${color}" stroke-opacity=".3" stroke-width="5"/>`;
    return `<g data-n="${esc(n.id)}">${mark}${captions(b).map((t) => text(t.lines, x + b.tx, t.y + tall(t.lines, t.size) / 2, t.size, t.fill, { weight: t.weight, anchor: b.beside ? "start" : "middle" })).join("")}</g>`;
  }

  function captions(b) {
    const [size, weight] = b.main, y = b.y + b.ty;
    return [{ lines: b.head, y, size, weight, fill: "#fff" }, { lines: b.body, y: y + tall(b.head, size), size: SMALL, weight: 400, fill: INK.detail }].filter((t) => t.lines.length);
  }

  const REACH = { arrow: 5, "triangle-open": 12, diamond: 16, "diamond-open": 16, circle: 8 };   // the part of a line that its head covers
  const STROKE = { solid: "", dotted: ' stroke-dasharray="1 6"', thick: ' stroke-width="3.4"' };

  // ELK can move a link a few pixels aside just before its end. An end that other links share keeps its place.
  function unjog(p, tied) {
    for (const [i, [end, a, b, c]] of [p.slice(0, 4), p.slice(-4).reverse()].entries()) {
      if (p.length < (tied[i] ? 5 : 4) || Math.hypot(a.x - b.x, a.y - b.y) > 7) continue;
      const k = Math.abs(end.x - a.x) < 0.5 ? "x" : "y";
      if (tied[i]) c[k] = end[k]; else end[k] = b[k];
      p.splice(p.indexOf(a), 1); p.splice(p.indexOf(b), 1);
    }
    return p;
  }

  function trace(e, route, at) {
    const p = unjog(route.map((q) => ({ ...q })), e.tied || []);
    meet(p, 0, at.get(e.from)); meet(p, p.length - 1, at.get(e.to));
    return p;
  }

  function edgeSvg(e, arrow, titles, under, grey) {
    const heads = [], tag = e.tags.find((t) => t.end === undefined);
    const d = e.path.map((p) => {
      heads.push(head(e.end, p.at(-2), p.at(-1), under), head(e.start, p[1], p[0], under));
      return bend(p, REACH[e.start] || 0, REACH[e.end] || 0, tag ? [...titles, { x0: tag.x + 1, x1: tag.x + tag.width - 1, y0: tag.y - 1, y1: tag.y + tag.height + 1 }] : titles);
    }).join("");
    const mark = (kind, side) => (kind === "arrow" ? ` marker-${side}="url(#${arrow(grey.has(e) ? null : e.hue)})"` : "");
    return { path: `<path data-e="${e.i}" data-s="${e.start}" data-t="${e.end}" d="${d}"${e.hue ? ` stroke="${HUES[e.hue][0]}"` : ""}${STROKE[e.line]}${mark(e.start, "start")}${mark(e.end, "end")}/>`, heads };
  }

  // Links of several colours that leave or reach a node at one point: the part that two of them share is grey, and so is a common head.
  function trunks(edges) {
    const grey = new Set(), out = new Set();
    for (const side of [0, 1]) {
      const from = (e) => { return side ? e.path.at(-1).toReversed() : e.path[0]; };
      const ports = Map.groupBy(edges.filter((e) => e.from !== e.to).map((e) => ({ e, p: from(e) })), ({ e, p: [a] }) => `${side ? e.to : e.from}\0${Math.round(a.x)}\0${Math.round(a.y)}`);
      for (const list of ports.values()) {
        if (new Set(list.map(({ e }) => e.hue)).size < 2) continue;
        if (side) list.forEach(({ e }) => grey.add(e));
        list.forEach(({ e, p }, i) => list.slice(i + 1).filter((o) => o.e.hue !== e.hue && o.e.line === e.line).forEach(({ p: q }) => { const run = common(p, q); if (run.length > 1) out.add(`<path d="${bend(run, side ? 8 : 0, 0, [])}"${STROKE[e.line]}/>`); }));
      }
    }
    return { grey, svg: [...out].join("") };
  }

  function common(p, q) {
    const out = [p[0]], same = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 1;
    for (let i = 1; p[i] && q[i]; i++) {
      if (same(p[i], q[i])) { out.push(p[i]); continue; }
      const a = out.at(-1), k = Math.abs(p[i].x - a.x) < 0.5 ? "y" : "x", side = k === "y" ? "x" : "y", [u, v] = [p[i][k] - a[k], q[i][k] - a[k]];
      if (Math.abs(q[i][side] - a[side]) < 0.5 && u * v > 0) out.push(Math.abs(u) < Math.abs(v) ? p[i] : q[i]);
      break;
    }
    return out;
  }

  // ELK ends a link on the side of a block. Move the end on to the picture or the line of text that it points at.
  function meet(p, i, b) {
    if (!b) return;
    const end = p[i], near = i ? p[i - 1] : p[1], flat = Math.abs(near.y - end.y) < 0.5, far = (r) => (flat ? [r.x0, r.x1] : [r.y0, r.y1]), way = Math.sign(flat ? near.x - end.x : near.y - end.y);
    const solid = [{ x0: b.x + b.art.x, x1: b.x + b.art.x + b.art.w, y0: b.y + b.art.y, y1: b.y + b.art.y + b.art.h }];
    if (b.node.logo) {   // a flat logo does not fill its square
      const [k, half] = flat ? ["x", b.node.size[0]] : ["y", b.node.size[1]], mid = b[k] + b[`c${k}`], by = half * b.art.h * 0.4;
      Object.assign(solid[0], { [`${k}0`]: mid - by, [`${k}1`]: mid + by });
    }
    if (b.head) {
      const said = captions(b).flatMap((t) => t.lines.map((l, k) => {
        const w = measure(l, t.size, t.weight), x0 = b.x + b.tx - (b.beside ? 0 : w / 2), y0 = t.y + k * lead(t.size) + (t.lines.drop?.[k] || 0);
        return { x0, x1: x0 + w, y0, y1: y0 + lead(t.size) };
      }));
      if (flat && said.length) for (const l of said) Object.assign(l, { x0: Math.min(...said.map((q) => q.x0)), x1: Math.max(...said.map((q) => q.x1)) });   // no line starts between two lines of text
      solid.push(...said);
    }
    const hits = solid.filter((r) => (flat ? end.y > r.y0 - 3 && end.y < r.y1 + 3 : end.x > r.x0 - 3 && end.x < r.x1 + 3)).map((r) => (way > 0 ? far(r)[1] : -far(r)[0]));
    if (hits.length) end[flat ? "x" : "y"] = way * (Math.max(...hits) + (b.head ? GAP : 0));
  }

  // The line stops where its head starts, and leaves a gap at a group title.
  function bend(p, tail, tip, names) {
    const len = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
    const to = (a, b, r) => { const l = len(a, b) || 1; return { x: a.x + ((b.x - a.x) / l) * r, y: a.y + ((b.y - a.y) / l) * r }; };
    const at = ({ x, y }) => `${num(x)} ${num(y)}`;
    let from = to(p[0], p[1], tail), d = `M${at(from)}`;
    const line = (end) => {
      const hits = names.map((n) => gap(from, end, n)).filter(Boolean).sort((a, b) => len(from, a[0]) - len(from, b[0]));
      for (const [a, b] of hits) d += `L${at(a)}M${at(b)}`;
      d += `L${at(end)}`;
    };
    for (let i = 1; i < p.length - 1; i++) {
      const r = Math.min(10, len(p[i], p[i - 1]) / 2, len(p[i], p[i + 1]) / 2);
      line(to(p[i], p[i - 1], r));
      from = to(p[i], p[i + 1], r);
      d += `Q${at(p[i])} ${at(from)}`;
    }
    line(to(p.at(-1), p.at(-2), tip));
    return d;
  }

  // Where a straight run enters and leaves a title.
  function gap(a, b, n) {
    if (Math.abs(a.x - b.x) < 1) {
      const [y0, y1] = [a.y, b.y].sort((p, q) => p - q);
      if (a.x <= n.x0 || a.x >= n.x1 || y1 <= n.y0 || y0 >= n.y1) return null;
      const cut = [{ x: a.x, y: Math.max(n.y0, y0) }, { x: a.x, y: Math.min(n.y1, y1) }];
      return a.y < b.y ? cut : cut.reverse();
    }
    const [x0, x1] = [a.x, b.x].sort((p, q) => p - q);
    if (a.y <= n.y0 || a.y >= n.y1 || x1 <= n.x0 || x0 >= n.x1) return null;
    const cut = [{ x: Math.max(n.x0, x0), y: a.y }, { x: Math.min(n.x1, x1), y: a.y }];
    return a.x < b.x ? cut : cut.reverse();
  }

  function head(kind, from, tip, under) {
    if (kind === "none" || kind === "arrow") return "";
    const at = `transform="translate(${num(tip.x)} ${num(tip.y)}) rotate(${Math.round((Math.atan2(tip.y - from.y, tip.x - from.x) * 180) / Math.PI)})"`;
    if (kind === "cross") return `<path d="M-11-4l8 8m0-8l-8 8" ${at}/>`;
    if (kind === "circle") return `<circle cx="-4" r="4" ${at} fill="${INK.head}"/>`;
    const d = kind === "triangle-open" ? "M0 0L-12-7V7z" : "M0 0L-8-5L-16 0L-8 5z";
    return `<path d="${d}" ${at} fill="${kind === "diamond" ? INK.head : under((from.x + tip.x) / 2, (from.y + tip.y) / 2)}"/>`;
  }
})();
