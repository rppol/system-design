// Draws flowchart, state and class diagrams: Mermaid parses them, ELK places them, this file sizes and paints them.
(() => {
  const { esc, HUES, INK, tint, hueOf, plain, measure, wrap, text, icon, lead, num } = DIA_kit;
  const NODE = 15, EDGE = 13, TITLE = 14, LOGO = 40, MARK = 24, PAD = 16, TALL = 900, ROW = { x: 14, y: 8 };
  const SHAPES = {
    squareRect: "rect", roundedRect: "round", stadium: "stadium", diamond: "diamond", circle: "circle", doublecircle: "double",
    cylinder: "cylinder", subroutine: "subroutine", hexagon: "hexagon", lean_right: "slant", iconSquare: "icon",
    rect: "round", classBox: "class", note: "note", stateStart: "start", stateEnd: "end", choice: "choice", fork: "bar", join: "bar",
  };
  const HEADS = { none: "none", "": "none", undefined: "none", arrow_point: "arrow", arrow_barb: "arrow",
    extension: "triangle-open", composition: "diamond", aggregation: "diamond-open", dependency: "arrow", arrow_circle: "circle", arrow_cross: "cross" };
  const NAMED = new Set(["rect", "round", "stadium", "cylinder", "subroutine"]);   // shapes that show a logo beside their label
  const LINES = { normal: "solid", dotted: "dotted", solid: "solid", dashed: "dotted", thick: "thick", invisible: "hidden" };
  const BLANK = new Set(["start", "end", "choice", "bar"]);   // their labels are ids

  window.DIA_graphModel = async (src) => {
    const { nodes, edges, groups } = await read(src);
    return { nodes, groups, edges: edges.filter((e) => e.line !== "hidden").map((e) => ({ ...e, cards: e.cards.filter(Boolean) })) };
  };

  let last = {};   // one source is drawn at several widths in a row
  window.DIA_graph = async (src, { dir, width, id }) => {
    if (last.src !== src) last = { src, m: { ...scopes(await read(src)), laid: new Map() } };
    const d = await unbroken(last.m, dir, width);
    seat(d);
    return { svg: await paint(d, id), cost: Math.ceil(d.cost), w: Math.ceil(d.w), h: Math.ceil(d.h), t: d.edges.some((e) => e.tags.length) || d.nodes.some((n) => n.node.shape === "class" || n.node.shape === "note") ? EDGE : d.groups.some((g) => g.lines.length) ? TITLE : NODE };
  };

  async function read(src) {
    const data = (await DIA_kit.parse(src)).db.getData(), nodes = [], groups = [];
    const holders = new Map(data.nodes.filter((n) => n.shape === "noteGroup").map((n) => [n.id, n.parentId]));   // Mermaid boxes a state with its note
    for (const n of data.nodes) {
      if (holders.has(n.id)) continue;
      const base = { id: n.id, label: plain(n.label), group: (holders.has(n.parentId) ? holders.get(n.parentId) : n.parentId) ?? null, hue: hueOf([...(n.cssCompiledStyles || []), ...(n.cssStyles || [])]) };
      const shape = SHAPES[n.shape];
      if (n.isGroup) groups.push({ ...base, dir: n.explicitDir ? n.dir : null });
      else if (!shape) throw new Error(`no drawing for the shape ${n.shape}`);
      else if (shape === "class") nodes.push(classNode(n, base));
      else {
        const logo = n.icon || (n.shape !== "rect" && NAMED.has(shape)) ? DIA_logo(n.icon, base.label) : null, art = logo && (await icon(logo, 0, 0, 1, "", INK.ground));   // "rect" is a state, not a product
        nodes.push({ ...base, label: BLANK.has(shape) ? "" : base.label, shape: n.icon && !art ? "round" : shape, logo: art ? logo : null });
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
    titles(nodes);
    return { nodes, edges, groups };
  }

  function classNode(n, base) {
    const row = (q) => ({ label: plain(q.text.replace(/^\\/, "")), look: { $: 'text-decoration="underline"', "*": 'font-style="italic"' }[q.classifier] || "" });
    const kind = n.annotations.map((a) => `«${plain(a)}»`), name = plain(n.text), parts = [n.members.map(row), n.methods.map(row)].filter((p) => p.length);
    return { ...base, shape: "class", kind, name, parts, label: [...kind, name, ...parts.flat().map((q) => q.label)].join("\n") };
  }

  // Adds what the layout needs: the children of each scope in source order, the scope that holds both
  // ends of each edge, the groups that an edge enters, and the edges that point back.
  function scopes({ nodes, groups, edges }) {
    const all = new Map([...nodes, ...groups].map((n) => [n.id, n])), kids = new Map([[null, new Set()], ...groups.map((g) => [g.id, new Set()])]);
    const path = (id) => { const out = []; for (let at = id; at != null; at = all.get(at).group) out.unshift(at); return out; };
    for (const n of [...nodes, ...groups]) path(n.id).forEach((id) => kids.get(all.get(id).group).add(id));
    const open = new Set();
    let drawn = 0;
    edges = edges.map((e) => {
      const a = path(e.from).slice(0, -1), b = path(e.to).slice(0, -1);
      let same = 0;
      while (same < a.length && a[same] === b[same]) same++;
      [...a.slice(same), ...b.slice(same)].forEach((g) => open.add(g));
      return { ...e, home: same ? a[same - 1] : null, i: e.line === "hidden" ? -1 : drawn++ };
    });
    backEdges([...all.keys()], edges).forEach((i) => { edges[i].back = true; });
    return { all, kids, open, edges, path };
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

  const OURS = new Set(["edge", "node", "group", "body"]);
  function layout(m, graph) {
    const key = JSON.stringify(graph, (k, v) => (OURS.has(k) ? undefined : v));
    if (!m.laid.has(key)) m.laid.set(key, collect(ask({ cmd: "layout", graph })));
    return m.laid.get(key);
  }

  const FLOW = { LR: "RIGHT", RL: "LEFT", TB: "DOWN", TD: "DOWN", BT: "UP" };
  const CROSS = { RIGHT: "DOWN", LEFT: "DOWN", DOWN: "RIGHT", UP: "RIGHT" };

  // The best drawing of one scope for a width: its unlinked parts side by side in rows.
  // The best layout, then again with each authored line whole that the width allows.
  async function unbroken(m, dir, width) {
    const lay = () => { m.seen = new Map(); return fit(m, null, dir, width); };
    const broken = () => [...d.nodes, ...d.groups, ...d.edges.flatMap((e) => e.tags)].map((b) => b.lines).filter((l) => l.of);
    const mend = async (items, room) => {
      const old = items.map((it) => it.room);
      for (const it of items) it.room = room;
      const next = await lay(), fits = (next.w * 0.93 <= width || next.w <= d.w) && next.h < d.h * 1.3;
      if (fits) d = next; else items.forEach((it, i) => { it.room = old[i]; });
      return fits;
    };
    for (const it of [...m.all.values(), ...m.edges]) it.room = 0;
    let d = await lay();
    if (dir === "RIGHT" && d.w * 0.93 > width) return d;   // the reader shows the DOWN view then
    const all = broken(), tried = new Set();
    const could = (w) => (w + 2 * PAD) * 0.93 <= width;
    if (all.length > 1 && all.every((l) => could(l.cut[0]))) await mend(all.map((l) => l.of), Infinity);
    for (let l; (l = broken().find((b) => !tried.has(b.of)));) {
      tried.add(l.of);
      for (const w of l.cut) if (could(w) && await mend([l.of], w)) break;
    }
    return d;
  }

  async function fit(m, scope, dir, width) {
    const key = [scope, dir, Math.round(width)].join("\0");
    if (!m.seen.has(key)) m.seen.set(key, (async () => {
      const parts = [];
      for (const ids of islands(m, scope)) parts.push(await best(m, scope, ids, dir, width));
      return pack(parts, width);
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
    for (const row of rows(hi)) {
      let x = 0, y = out.h && out.h + 24;
      for (const p of row.parts) { add(out, p, x, y); x += p.w + 24; }
      out.w = Math.max(out.w, row.w); out.h = y + Math.max(...row.parts.map((p) => p.h)); out.cost += Math.max(...row.parts.map((p) => p.cost));
    }
    return out;
  }

  function add(out, p, dx, dy, depth = 0) {
    const move = (o) => ({ ...o, x: o.x + dx, y: o.y + dy });
    out.nodes.push(...p.nodes.map(move));
    out.groups.push(...p.groups.map((g) => ({ ...move(g), depth: g.depth + depth })));
    out.edges.push(...p.edges.map((e) => ({ ...e, tags: e.tags.map(move), routes: e.routes.map((r) => r.map(move)) })));
  }

  // Full-size text first, then the shorter drawing. A plan with a cost must be that much shorter to win.
  async function best(m, scope, ids, dir, width) {
    const nested = ids.some((id) => m.kids.has(id)), tangled = ids.some((id) => m.open.has(id));
    let win = null, fault;
    const run = async (plan) => {
      const found = await (plan.outline ? outline(m, ids, plan.room, width) : plan.steps ? ladder(m, plan.steps, plan.room, width) : place(m, scope, ids, dir, width, { ...plan, tight: width < 400, tagged: ids.length > 1 && m.edges.some((e) => e.label) })).catch((e) => { fault = e; });   // ELK can lose a route when it wraps loops
      if (!found) return null;
      const over = Math.max(1, found.w / width), d = { ...found, fit: over * (scope === null ? 0.93 : 1) <= 1 ? 1 : 1 / over, cost: found.h * (plan.cost || 1) * over ** 2 };   // the reader takes 0.93 as full size
      const gain = win && win.cost - d.cost;
      if (!win || d.fit > win.fit + 0.01 || (d.fit > win.fit - 0.01 && (gain > 6 || (gain > -6 && wire(d) < wire(win) * 0.95)))) win = d;
      return d;
    };
    if (tangled) await run({ room: Math.min(200, width - 40), dense: true });
    const rooms = [200, 160, 126].filter((w, i) => i === 2 || w <= width - 40);
    for (const room of rooms) {
      const flat = await run({ room });
      if (flat?.w <= width) break;
      if (flat && dir === "RIGHT" && !tangled && ids.length > 2 && m.all.get(ids[0]).shape !== "class") {
        const rows = Math.ceil(flat.w / width), chained = !m.edges.some((e) => e.back) && m.edges.length <= m.all.size;
        const split = m.edges.every((e, i) => !e.back && m.edges.every((o, k) => k === i || (o.from !== e.from && o.to !== e.to)));   // a row may end at a label only in a plain chain, a branch is hard to follow across rows
        for (const r of [0, 1, 2, 3].map((k) => rows + k)) if ((await run({ room, aspect: flat.w / r / (flat.h * r), cost: chained ? 1.2 : 1.6, split: split && r <= ids.length / 3 }))?.w <= width) break;
      }
    }
    const steps = dir === "DOWN" && decisions(m, ids);
    if (steps) for (const room of rooms) if ((await run({ room, steps }))?.w <= width) break;
    if (nested && (win.fit < 1 || win.h > 300)) for (const room of rooms) {
      await run({ room, turn: true, cost: 1.25 });
      await run({ room, turn: true, share: true, cost: 1.25 });
      await run({ room, share: true, cost: 1.1 });
      if (win.w <= width) break;
    }
    if (win?.fit < 1) await run({ room: 126, dense: true });
    if (win?.fit < 0.85 && dir === "DOWN" && !tangled) for (const room of [160, 126]) if ((await run({ room, outline: true, cost: 1.5 }))?.w <= width) break;
    if (win?.fit < 0.85) for (const bound of [4, 3, 2]) await run({ room: 126, bound, dense: true, turn: nested, cost: 1.5 });
    if (win?.h > TALL && width > 400) {   // use the width: longer lines, or a list in columns
      await run({ room: 300 });
      if (dir === "DOWN" && !tangled) for (const room of [200, 160]) await run({ room, outline: true, cost: 1.2 });
    }
    if (!win) throw fault;
    return win;
  }

  const wire = (d) => d.edges.flatMap((e) => e.routes).reduce((sum, r) => sum + r.reduce((s, p, i) => s + (i && Math.hypot(p.x - r[i - 1].x, p.y - r[i - 1].y)), 0), 0);

  async function place(m, scope, ids, dir, width, plan) {
    const cells = new Map(), boxes = new Map(), side = plan.share ? abreast(m, ids, dir) : { groups: 1, nodes: 0 };
    const inner = (width - side.nodes * 170 - 40 * (side.groups + side.nodes - 1)) / side.groups - 2 * PAD;
    const cell = async (id) => {
      const n = m.all.get(id);
      let c;
      if (!m.kids.has(id)) c = { ...size(n, plan.room, width), node: n };
      else if (!m.open.has(id)) {
        const flow = FLOW[n.dir] || dir;
        c = { ...framed(n, await fit(m, id, plan.turn ? CROSS[flow] : flow, inner)), layoutOptions: { "elk.alignment": dir === "DOWN" ? "TOP" : "LEFT" } };
      } else {
        const lines = title(n, Math.min(220, width - 4 * PAD)), least = Math.ceil(longest(lines, TITLE, 500)) + 2 * PAD;
        c = { group: n, lines, children: [], edges: [], layoutOptions: {
          ...options(dir, plan, false), "elk.padding": `[top=${lines.length ? 12 + tall(lines, TITLE) + 10 : PAD},left=${PAD},bottom=${PAD},right=${PAD}]`,
          "elk.nodeSize.constraints": "[MINIMUM_SIZE]", "elk.nodeSize.minimum": dir === "DOWN" ? `(40, ${least})` : `(${least}, 40)`,   // ELK turns a nested box with the direction but not its minimum
        } };
        boxes.set(id, c);
        for (const kid of m.kids.get(id)) c.children.push(await cell(kid));
      }
      if (!c.children) { c.ports = []; cells.set(id, c); }
      return Object.assign(c, { id });
    };
    const root = { id: "\0root", children: [], edges: [], layoutOptions: options(dir, plan) };
    boxes.set(scope, root);
    for (const id of ids) root.children.push(await cell(id));

    const mine = m.edges.filter((e) => boxes.has(e.home) && (cells.has(e.from) || boxes.has(e.from)) && (cells.has(e.to) || boxes.has(e.to)));
    const ends = bundles(mine, cells), spine = new Set(plan.dense ? spines(mine) : []);
    mine.forEach((e, k) => {
      const room = plan.tight ? 90 : dir === "RIGHT" ? 120 : plan.room - 20;
      const tag = (label, layoutOptions) => ({ ...tagSize(label === e.label ? fold(e, EDGE, room) : wrap(label, EDGE, room)), text: "t", layoutOptions });
      const home = boxes.get(e.home);
      if (plan.split && e.label) {   // ELK cannot fold a row at a label, only at a node
        const via = { ...tag(e.label), id: `t${k}`, via: true };
        home.children.push(via);
        home.edges.push({ id: `e${k}`, sources: [ends[k].from], targets: [via.id], edge: e }, { id: `f${k}`, sources: [via.id], targets: [ends[k].to], edge: e });
        return;
      }
      home.edges.push({
        id: `e${k}`, sources: [ends[k].from], targets: [ends[k].to], edge: e,
        layoutOptions: spine.has(e) ? { "elk.layered.priority.straightness": "20" } : {},
        labels: [
          e.label && tag(e.label, { "elk.edgeLabels.inline": "true" }),
          ...e.cards.map((c, end) => { const t = tag(c, { "elk.edgeLabels.placement": end ? "HEAD" : "TAIL" }); return c && { ...t, end }; }),
        ].filter(Boolean),
      });
    });
    return layout(m, root);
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
      const ends = out.get(id) || [];   // the last step goes down on the same answer as the step before it
      if (ends.length && ends.every((e) => !out.has(e.to))) next.set(id, ends.find((e) => e.label && e.label === steps.at(-1)?.down.label) || ends.at(-1));
      steps.push({ id, down: next.get(id), exits: (out.get(id) || []).filter((e) => e !== next.get(id)).map(line) });
    }
    const exits = steps.flatMap((s) => s.exits);
    return exits.length > 1 && exits.every((l) => l && !l.includes(null)) && steps.every((s) => s.exits.length < 4) ? steps : null;
  }

  // Decisions in one straight column, with the exits of each one to its right.
  async function ladder(m, steps, room, width) {
    const out = { w: 0, h: 0, groups: [], nodes: [], edges: [] };
    const box = (id) => ({ ...size(m.all.get(id), room, width), id, node: m.all.get(id) }), mark = (e) => tagSize(e?.label ? fold(e, EDGE, width < 400 ? 70 : 110) : []);
    const span = ({ e, tag }) => (e.label ? tag.width + 34 : 34), put = (b, x, y) => out.nodes.push(Object.assign(b, { x, y: y - b.height / 2 }));
    const join = (e, tag, route) => out.edges.push({ ...e, tags: e.label ? [tag] : [], routes: [route] });
    const rows = steps.map(({ id, down, exits }) => ({ box: box(id), down, note: mark(down), exits: exits.map((line) => line.map((e) => ({ e, tag: mark(e), box: box(e.to) }))) }));
    const mid = Math.max(...rows.map((r) => Math.max(r.box.width, r.note.width))) / 2 + 1;
    const from = Math.max(...rows.flatMap((r) => r.exits.map(([x]) => mid + r.box.width / 2 + span(x) + (r.exits.length > 1 ? 12 : 0))));
    let y = 1, last;
    for (const r of rows) {
      const tall = r.exits.map((line) => Math.max(...line.map((x) => Math.max(x.box.height, x.tag.height)))), side = tall.reduce((h, t) => h + t + 14, -14);
      const at = y + Math.max(r.box.height, side) / 2, edge = mid + r.box.width / 2;
      put(r.box, mid - r.box.width / 2, at);
      if (last) {
        const foot = last.box.y + last.box.height;
        Object.assign(last.note, { x: mid - last.note.width / 2, y: (foot + r.box.y - 6 - last.note.height) / 2 });
        join(last.down, last.note, [{ x: mid, y: foot }, { x: mid, y: r.box.y }]);
      }
      let top = at - side / 2;
      r.exits.forEach((line, i) => {
        const level = top + tall[i] / 2;
        let route = Math.abs(level - at) > 1 ? [{ x: edge, y: at }, { x: edge + 12, y: at }, { x: edge + 12, y: level }] : [{ x: edge, y: level }], to = from;
        for (const x of line) {
          if (x !== line[0]) to += span(x);
          Object.assign(x.tag, { x: (route.at(-1).x + to - 6 - x.tag.width) / 2, y: level - x.tag.height / 2 });
          join(x.e, x.tag, [...route, { x: to, y: level }]);
          put(x.box, to, level);
          to += x.box.width;
          route = [{ x: to, y: level }];
        }
        top += tall[i] + 14;
      });
      y = Math.max(y + Math.max(r.box.height, side) + 14, at + r.box.height / 2 + (r.down?.label ? r.note.height + 28 : 28));
      last = r;
    }
    out.w = Math.max(...out.nodes.map((n) => n.x + n.width)) + 1;
    out.h = Math.max(...out.nodes.map((n) => n.y + n.height)) + 1;
    return out;
  }

  // A tree as an indented list: children below their parent, each on a branch of its trunk. Where the
  // width allows it, a long list of children stands in columns.
  async function outline(m, ids, room, width) {
    const mine = m.edges.filter((e) => ids.includes(e.from));
    if (mine.length !== ids.length - 1 || mine.some((e) => !ids.includes(e.to) || e.cards.some(Boolean)) || new Set(mine.map((e) => e.to)).size !== mine.length) throw new Error("not a tree");
    const block = async (id, space) => {
      const n = m.all.get(id), body = m.kids.has(id) && await fit(m, id, FLOW[n.dir] || "DOWN", space - 2 * PAD);
      const box = { ...(body ? framed(n, body) : { ...size(n, room, width), id, node: n }), x: 0, y: 0 }, foot = box.height, trunk = Math.min(30, box.width / 2);
      const out = { w: box.width, h: foot, entry: body ? 30 : foot / 2, groups: [], nodes: [], edges: [] };
      if (body) { out.groups.push({ ...box, depth: 0 }); add(out, body, PAD, box.top, 1); } else out.nodes.push(box);
      const join = (e, tag, route) => { if (e.i >= 0) out.edges.push({ ...e, tags: e.label ? [tag] : [], routes: [route] }); };
      const kids = mine.filter((e) => e.from === id).map((e) => ({ e, tag: tagSize(e.label ? fold(e, EDGE, 90) : []) }));
      if (kids.length === 1) {   // an only child stands straight below
        const [{ e, tag }] = kids, y = foot + (e.label ? tag.height + 34 : 28), kid = await block(e.to, space);
        add(out, kid, 0, y);
        Object.assign(tag, { x: Math.max(0, trunk - tag.width / 2), y: foot + 11 });
        join(e, tag, [{ x: trunk, y: foot }, { x: trunk, y }]);
        return Object.assign(out, { w: Math.max(out.w, kid.w, e.label ? tag.x + tag.width : 0), h: y + kid.h });
      }
      const items = [];
      for (const { e, tag } of kids) {
        const inset = e.label ? tag.width + 34 : 28, kid = await block(e.to, space - trunk - inset), rise = Math.max(0, tag.height / 2 - kid.entry);
        items.push({ e, tag, kid, inset, rise, w: inset + kid.w, h: rise + Math.max(kid.h, kid.entry + tag.height / 2) + 16 });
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
      let x = trunk;
      cols.forEach((list, c) => {
        let y = foot + (cols.length > 1 ? 28 : 16);
        for (const { e, tag, kid, inset, rise, h } of list) {
          const mid = y + rise + kid.entry;
          add(out, kid, x + inset, y + rise);
          Object.assign(tag, { x: x + 12, y: mid - tag.height / 2 });
          join(e, tag, [{ x: trunk, y: foot }, ...(c ? [{ x: trunk, y: foot + 14 }, { x, y: foot + 14 }] : []), { x, y: mid }, { x: x + inset, y: mid }]);
          y += h;
        }
        out.w = Math.max(out.w, x + wide(list)); out.h = Math.max(out.h, y - 16);
        x += wide(list) + 24;
      });
      return out;
    };
    const tree = await block(ids.find((id) => !mine.some((e) => e.to === id)), width - 2), out = { w: tree.w + 2, h: tree.h + 2, groups: [], nodes: [], edges: [] };
    add(out, tree, 1, 1);
    return out;
  }

  function options(dir, { aspect, bound, dense, tight, tagged }, root = true) {
    return {
      "elk.algorithm": "layered", "elk.direction": dir, "elk.edgeRouting": "ORTHOGONAL", "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.json.edgeCoords": "ROOT", "elk.json.shapeCoords": "ROOT", "elk.padding": "[top=1,left=1,bottom=1,right=1]",
      "elk.spacing.nodeNode": tight ? "14" : "20", "elk.spacing.edgeNode": tight ? "12" : "16", "elk.spacing.edgeEdge": "12", "elk.spacing.edgeLabel": "0",
      "elk.layered.spacing.nodeNodeBetweenLayers": tagged ? "22" : "28", "elk.layered.spacing.edgeNodeBetweenLayers": tagged ? "12" : "14", "elk.spacing.nodeSelfLoop": "22", "elk.layered.spacing.edgeEdgeBetweenLayers": "12",
      ...(root && { "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES", "elk.layered.considerModelOrder.crossingCounterNodeInfluence": "0.1" }),   // ELK rejects this on a group laid out with its parent
      "elk.layered.cycleBreaking.strategy": "DEPTH_FIRST", "elk.layered.nodePlacement.strategy": dense ? "NETWORK_SIMPLEX" : "BRANDES_KOEPF", "elk.layered.nodePlacement.bk.fixedAlignment": "BALANCED", "elk.separateConnectedComponents": "false",
      ...(aspect && { "elk.aspectRatio": String(aspect), "elk.layered.wrapping.strategy": "MULTI_EDGE", "elk.layered.wrapping.additionalEdgeSpacing": "12" }),
      ...(bound && { "elk.layered.layering.strategy": "COFFMAN_GRAHAM", "elk.layered.layering.coffmanGraham.layerBound": String(bound) }),
    };
  }

  // The lines of a label. Authored lines are often a list, so when one of them wraps the others stand 5px apart from it.
  function fold(item, size, room, weight) {
    const said = (item.label || " ").split("\n"), keep = said.length > 1 || !/\s/.test(item.label), parts = said.map((s) => wrap(s, size, keep ? Math.max(room, item.room) : room, weight)), lines = parts.flat();
    if (keep && lines.length > said.length) Object.assign(lines, { of: item, cut: said.filter((s, i) => parts[i].length > 1).map((s) => measure(s, size, weight) + 0.5).sort((a, b) => b - a) });
    if (item.titled) lines.title = parts[0].length;
    if (said.length > 2 && lines.of) lines.drop = parts.flatMap((p, i) => p.map(() => i * 5));
    return lines;
  }
  // Authors also break one sentence or a plain list over lines. So a first line is a title only when the next line looks like detail,
  // or when it could be a title and most of the boxes in the drawing have one.
  const JOIN = /^(a|an|the|and|or|of|to|from|for|in|on|with|into|at|by|is|as|are|per|via|when|than|plus|if|then|only)$/i;
  const DETAIL = /^[(§–•·-]|[,·=:%]|\d| [+/] /;
  function titles(nodes) {
    const several = nodes.filter((n) => n.shape !== "class" && n.shape !== "note" && n.label.includes("\n")).map((n) => ({ n, sure: titled(n) }));
    const most = several.filter((o) => o.sure).length > several.length / 2;
    for (const { n, sure } of several) n.titled = sure ?? most;
  }

  // true: a title. false: none. null: it could be one.
  function titled({ label, shape }) {
    const [first, next, ...more] = label.split("\n"), name = first.replace(/(: .*| \(.*\))$/, "");
    if (!/^[A-Z]/.test(first) || /[:,;&+/–-]$/.test(first) || (first + next).includes("?") || name.split(" ").length > 4 || JOIN.test(first.split(" ").at(-1)) || JOIN.test(next.split(" ")[0])) return false;
    if (name !== first) return more.length > 0 || (!first.includes(":") && DETAIL.test(next));
    if (/^[A-Z]\w+ \d+$/.test(first) || DETAIL.test(next) || (/^[a-z]/.test(next) && (shape === "icon" || /^[A-Z][\w-]*( [A-Z][\w-]*)+$/.test(first)))) return true;
    return /^[a-z]/.test(next) || more.some((l) => DETAIL.test(l)) ? null : false;
  }
  const tall = (lines, size) => lines.length * lead(size) + (lines.drop?.at(-1) || 0);
  const tagSize = (lines) => ({ lines, width: Math.ceil(longest(lines, EDGE)) + 10, height: tall(lines, EDGE) + 4 });
  const longest = (lines, px, weight) => Math.max(0, ...lines.map((l) => measure(l, px, weight)));
  const title = (g, room) => (g.label ? fold(g, TITLE, room, 500) : []);

  // What sits side by side with a group: the levels when the flow runs across, else the fullest level.
  function abreast(m, ids, dir) {
    const links = m.edges.filter((e) => !e.back && e.from !== e.to && ids.includes(e.from) && ids.includes(e.to)), level = new Map();
    const of = (id) => { if (!level.has(id)) level.set(id, Math.max(0, ...links.filter((e) => e.to === id).map((e) => of(e.from) + 1))); return level.get(id); };
    const isGroup = (id) => m.kids.has(id), levels = [...Map.groupBy(ids, of).values()];
    if (dir === "RIGHT") { const groups = levels.filter((l) => l.some(isGroup)).length; return { groups, nodes: levels.length - groups }; }
    const sides = levels.map((l) => { const groups = l.filter(isGroup).length; return { groups, nodes: l.length - groups }; });
    return sides.sort((x, y) => y.groups - x.groups)[0];
  }

  // Edges that leave one node share a port, so they read as one trunk. Edges that meet share one only
  // when their sources have no other edge, else the picture would show links that are not in the source.
  function bundles(edges, cells) {
    const ends = edges.map((e) => ({ from: e.from, to: e.to }));
    const join = (list, end) => {
      const cell = cells.get(edges[list[0]][end]);
      if (list.length < 2 || !cell) return;
      const port = { id: `${cell.id}\0${end}${cell.ports.length}`, width: 0, height: 0 };
      cell.ports.push(port);
      list.forEach((i) => { ends[i][end] = port.id; });
    };
    const split = (end, pick) => Map.groupBy(edges.keys().filter((i) => !edges[i].back && edges[i].from !== edges[i].to && !edges[i].cards.some(Boolean) && pick(edges[i], i)),
      (i) => `${edges[i][end]}\0${edges[i].line}\0${edges[i][end === "from" ? "start" : "end"]}`).values();
    for (const list of split("from", () => true)) join(list, "from");
    for (const list of split("to", (e, i) => ends[i].from === e.from && e.line !== "dotted")) join(list, "to");
    return ends;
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

  function size(n, room, width) {
    const wide = Math.min(width - 60, Math.sqrt(measure(n.label.replace(/\n/g, " "), NODE, 500) * 34));   // long text gets a wide box, not a tall one
    const beside = n.logo && n.shape !== "icon" ? MARK + 8 : 0;
    const lines = fold(n, NODE, n.shape === "circle" || n.shape === "double" ? Math.min(room, 110) : Math.max(room, wide), 500);
    const w = Math.ceil(longest(lines, NODE, 500)) + beside, h = tall(lines, NODE);
    switch (n.shape) {
      case "class": {
        const most = Math.max(room, 126) + 40, rows = n.parts.map((p) => p.map((q) => ({ ...q, lines: wrap(q.label, EDGE, most) })));
        const name = wrap(n.name, NODE, most, 500), all = [...n.kind, ...rows.flat().flatMap((q) => q.lines)];
        return {
          lines: name, rows, width: Math.ceil(Math.max(n.least - 2 * ROW.x, longest(name, NODE, 500), longest(all, EDGE))) + 2 * ROW.x,
          height: 2 * ROW.y + n.kind.length * lead(EDGE) + name.length * lead(NODE) + rows.reduce((h, p) => h + 2 * ROW.y + p.reduce((k, q) => k + q.lines.length, 0) * lead(EDGE), 0),
        };
      }
      case "start": case "end": return { lines: [], width: 20, height: 20 };
      case "choice": return { lines: [], width: 28, height: 28 };
      case "bar": return { lines: [], width: 70, height: 6 };
      case "note": { const small = fold(n, EDGE, room); return { lines: small, width: Math.ceil(longest(small, EDGE)) + 24, height: tall(small, EDGE) + 16 }; }
      case "diamond": return { lines, width: w + 60, height: h + 28 };
      case "hexagon": return { lines, width: w + 48, height: h + 22 };
      case "slant": case "subroutine": return { lines, width: w + 48, height: h + 22 };
      case "circle": case "double": { const d = Math.ceil(Math.hypot(w, h)) + (n.shape === "double" ? 28 : 18); return { lines, width: Math.max(44, d), height: Math.max(44, d) }; }
      case "cylinder": return { lines, width: Math.max(72, w + 32), height: h + 36 };
      case "icon": return { lines, width: Math.max(LOGO + 32, w + 32), height: LOGO + 8 + h + 24 };
      default: return { lines, width: Math.max(44, w + 32), height: h + 22 };
    }
  }

  // Flattens an ELK result into lists in paint order.
  function collect(root) {
    const out = { w: root.width, h: root.height, groups: [], nodes: [], edges: [] };
    (function walk(box, depth) {
      for (const c of box.children) {
        if (c.via) continue;
        if (c.group) out.groups.push({ ...c, depth });
        else out.nodes.push(c);
        if (c.children) walk(c, depth + 1);
        else if (c.body) add(out, c.body, c.x + PAD, c.y + c.top, depth + 1);
      }
      const vias = new Map(box.children.filter((c) => c.via).map((c) => [c.id, c])), points = (list) => list.map((s) => [s.startPoint, ...(s.bendPoints || []), s.endPoint]);
      for (const { id, edge, labels = [], sections, sources, targets } of box.edges) {
        if (!sections?.length) throw new Error(`no route for the link ${edge.from} to ${edge.to}`);
        if (edge.i < 0 || vias.has(sources[0])) continue;
        const via = vias.get(targets[0]), rest = via && box.edges.find((e) => e.id === id.replace("e", "f")).sections;
        out.edges.push({ ...edge, tags: via ? [via] : labels, routes: via ? [points([...sections, ...rest]).flat()] : points(sections) });
      }
    })(root, 0);
    return out;
  }

  // ELK can put a cardinality on the line of a neighbour. Take the free place nearest to the box, on either side of its own line.
  function seat(d) {
    const hits = (b, o) => b.x < o.x + o.width && o.x < b.x + b.width && b.y < o.y + o.height && o.y < b.y + b.height;
    const runs = d.edges.flatMap((e) => e.routes.flatMap((r) => r.slice(1).map((q, i) => ({ x: Math.min(q.x, r[i].x), y: Math.min(q.y, r[i].y), width: Math.abs(q.x - r[i].x), height: Math.abs(q.y - r[i].y) }))));
    const taken = [...runs, ...d.nodes, ...d.edges.flatMap((e) => e.tags.filter((t) => t.end === undefined))];
    for (const e of d.edges) for (const t of e.tags) if (t.end !== undefined) {
      const route = t.end ? e.routes.at(-1).toReversed() : e.routes[0], [p, q] = route, upright = Math.abs(q.x - p.x) < Math.abs(q.y - p.y), way = Math.sign(upright ? q.y - p.y : q.x - p.x);
      const width = t.width - 6, places = [1, 8, 16, 24, 32, 44].flatMap((far) => [8, -8].map((off) => {
        const x = upright ? p.x + off + Math.sign(off) * width / 2 : p.x + way * (far + width / 2), y = upright ? p.y + way * (far + t.height / 2) : p.y + off * 0.5 + Math.sign(off) * t.height / 2;
        const box = { x: x - width / 2, y: y - t.height / 2, width, height: t.height };
        const out = box.x < 0 || box.y < 0 || box.x + width > d.w || box.y + t.height > d.h;
        return { x: x - t.width / 2, y: box.y, bad: out * 9 + taken.filter((o) => hits(box, o)).length };
      }));
      const { x, y } = places.reduce((a, b) => (b.bad < a.bad ? b : a));
      taken.push(Object.assign(t, { x, y }));
    }
  }

  // ---------- paint ----------
  async function paint(d, id) {
    const under = (x, y) => { const g = d.groups.filter((b) => x > b.x && x < b.x + b.width && y > b.y && y < b.y + b.height).at(-1); return g ? tone(g) : INK.ground; };
    d.groups.sort((a, b) => a.depth - b.depth);
    const arrow = `${id}a`, at = new Map(d.nodes.map((n) => [n.id, n]));
    const names = d.groups.filter((g) => g.lines.length).map((g) => ({ x0: g.x + PAD - 5, x1: g.x + PAD + longest(g.lines, TITLE, 500) + 5, y0: g.y + 10, y1: g.y + 14 + tall(g.lines, TITLE) }));
    const lines = d.edges.map((e) => edgeSvg(e, at, arrow, names, under)), tags = d.edges.flatMap((e) => e.tags.map((t) => ({ ...t, i: e.i })));
    const parts = [
      ...d.groups.map(groupSvg),
      `<g fill="none" stroke="${INK.edge}" stroke-width="1.1">${lines.map((l) => l.path).join("")}${[...new Set(lines.flatMap((l) => l.heads))].join("")}</g>`,
      ...tags.filter((t) => t.end === undefined).map((t) => rect(t.x, t.y, t.width, t.height, 0, under(t.x + t.width / 2, t.y + t.height / 2))),
      ...await Promise.all(d.nodes.map((n, i) => nodeSvg(n, `${id}-${i}-`))),
      ...tags.map((t) => text(t.lines, t.x + t.width / 2, t.y + t.height / 2, EDGE, INK.edgeLabel, { attrs: `data-e="${t.i}"` })),
    ];
    const heads = d.edges.some((e) => e.start === "arrow" || e.end === "arrow") ? DIA_kit.arrow(arrow, INK.edge) : "";
    return DIA_kit.svg(d.w, d.h, heads + parts.join(""));
  }

  const tone = (g) => INK.groups[g.depth % INK.groups.length];
  const rect = (x, y, w, h, r, fill) => `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" rx="${num(r)}" fill="${fill}"/>`;
  const card = (x, y, w, h, r, { fill, edge }) => rect(x + 0.5, y + 0.5, w - 1, h - 1, r, fill).replace("/>", ` stroke="${edge}"/>`);

  function groupSvg(b) {
    const { id, hue } = b.group, { lines } = b;
    const title = lines.length ? text(lines, b.x + PAD, b.y + 12 + tall(lines, TITLE) / 2, TITLE, HUES[hue]?.[0] || INK.groupTitle, { weight: 500, anchor: "start" }) : "";
    return `<g data-g="${esc(id)}">${rect(b.x, b.y, b.width, b.height, 16, tone(b))}${title}</g>`;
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

  async function nodeSvg(b, id) {
    const { node: n, x, y, width: w, height: h, lines } = b, look = tint(n.hue), { fill, edge } = look;
    const ink = `fill="${fill}" stroke="${edge}"`, seam = `fill="none" stroke="${edge}"`;
    const poly = (...p) => {   // corners with a radius of 5
      const near = ([a, b], [c, d]) => { const k = 5 / Math.hypot(c - a, d - b); return `${num(a + (c - a) * k)} ${num(b + (d - b) * k)}`; };
      return `<path d="${p.map((v, i) => `${i ? "L" : "M"}${near(v, p.at(i - 1))}Q${v.map(num).join(" ")} ${near(v, p[(i + 1) % p.length])}`).join("")}z" ${ink}/>`;
    };
    let shape, cy = y + h / 2;
    switch (n.shape) {
      case "class": return classSvg(b, look);
      case "start": shape = `<circle cx="${num(x + w / 2)}" cy="${num(cy)}" r="9" fill="${INK.edgeLabel}"/>`; break;
      case "end": shape = `<circle cx="${num(x + w / 2)}" cy="${num(cy)}" r="9" fill="none" stroke="${INK.edgeLabel}" stroke-width="1.5"/><circle cx="${num(x + w / 2)}" cy="${num(cy)}" r="5" fill="${INK.edgeLabel}"/>`; break;
      case "choice": shape = `<path d="M${num(x + w / 2)} ${num(y)}l14 14l-14 14l-14-14z" fill="${INK.edgeLabel}"/>`; break;
      case "bar": shape = rect(x, y, w, h, 3, INK.edgeLabel); break;
      case "note": return `<g data-n="${esc(n.id)}">${card(x, y, w, h, 6, { fill: INK.groups[1], edge: INK.neutral })}${text(lines, x + w / 2, cy, EDGE, INK.edgeLabel)}</g>`;
      case "diamond": case "hexagon": { const k = n.shape === "diamond" ? 24 : 12; shape = poly([x + k, y + 0.5], [x + w - k, y + 0.5], [x + w - 0.5, cy], [x + w - k, y + h - 0.5], [x + k, y + h - 0.5], [x + 0.5, cy]); break; }
      case "slant": shape = poly([x + 16, y + 0.5], [x + w - 0.5, y + 0.5], [x + w - 16, y + h - 0.5], [x + 0.5, y + h - 0.5]); break;
      case "circle": shape = `<circle cx="${num(x + w / 2)}" cy="${num(cy)}" r="${num(w / 2 - 0.5)}" ${ink}/>`; break;
      case "double": shape = `<circle cx="${num(x + w / 2)}" cy="${num(cy)}" r="${num(w / 2 - 0.5)}" ${ink}/><circle cx="${num(x + w / 2)}" cy="${num(cy)}" r="${num(w / 2 - 5)}" ${seam}/>`; break;
      case "cylinder": shape = `<path d="M${num(x)} ${num(y + 8)}a${num(w / 2)} 8 0 0 1 ${num(w)} 0v${num(h - 16)}a${num(w / 2)} 8 0 0 1 ${num(-w)} 0z" ${ink}/><path d="M${num(x)} ${num(y + 8)}a${num(w / 2)} 8 0 0 0 ${num(w)} 0" ${seam}/>`; cy += 5; break;
      case "subroutine": shape = card(x, y, w, h, 10, look) + `<path d="M${num(x + 11)} ${num(y)}v${num(h)}M${num(x + w - 11)} ${num(y)}v${num(h)}" ${seam}/>`; break;
      case "icon": shape = card(x, y, w, h, 10, look) + await icon(n.logo, x + w / 2, y + 12 + LOGO / 2, LOGO * 0.8, id, fill); cy = y + h - 12 - tall(lines, NODE) / 2; break;
      default: shape = card(x, y, w, h, n.shape === "stadium" ? Math.min(h / 2, 22) : 10, look);
    }
    let mid = x + w / 2;
    if (n.logo && n.shape !== "icon") {
      const wide = longest(lines, NODE, 500);
      shape += await icon(n.logo, mid - wide / 2 - 4, cy, MARK * 0.8, id, fill);
      mid += (MARK + 8) / 2;
    }
    return `<g data-n="${esc(n.id)}">${shape}${lines.length ? text(lines, mid, cy, NODE, look.title, { weight: 500, detail: look.detail }) : ""}</g>`;
  }

  const REACH = { arrow: 5, "triangle-open": 12, diamond: 16, "diamond-open": 16, circle: 8 };   // the part of a line that its head covers
  const STROKE = { solid: "", dotted: ' stroke-dasharray="4 4"', thick: ' stroke-width="2.6"' };

  function edgeSvg(e, at, arrow, names, under) {
    const heads = [];
    const d = e.routes.map((route) => {
      const p = route.map((q) => ({ ...q }));
      touch(p, 0, at.get(e.from)); touch(p, p.length - 1, at.get(e.to));
      heads.push(head(e.end, p.at(-2), p.at(-1), under), head(e.start, p[1], p[0], under));
      return bend(p, REACH[e.start] || 0, REACH[e.end] || 0, names);
    }).join("");
    const mark = (kind, side) => (kind === "arrow" ? ` marker-${side}="url(#${arrow})"` : "");
    return { path: `<path data-e="${e.i}" data-s="${e.start}" data-t="${e.end}" d="${d}"${STROKE[e.line]}${mark(e.start, "start")}${mark(e.end, "end")}/>`, heads };
  }

  // ELK ends an edge on the box of a node. Move the end onto the slanted or round side.
  function touch(p, i, box) {
    const near = i ? p[i - 1] : p[1], end = p[i];
    if (!box || near.y !== end.y) return;
    const off = Math.abs(end.y - box.y - box.height / 2), half = box.height / 2, { shape } = box.node;
    const round = (r) => { const past = off - (half - r); return past > 0 ? r - Math.sqrt(Math.max(0, r * r - past * past)) : 0; };
    const gap = shape === "diamond" || shape === "hexagon" ? (shape === "diamond" ? 22 : 10) * (off / half) : shape === "slant" ? 7 : shape === "stadium" ? round(Math.min(half, 22)) : shape === "circle" || shape === "double" || shape === "start" || shape === "end" ? round(half) : round(10);
    end.x += end.x > near.x ? gap : -gap;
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
    if (kind === "circle") return `<circle cx="-4" r="4" ${at} fill="${INK.edge}"/>`;
    const d = kind === "triangle-open" ? "M0 0L-12-7V7z" : "M0 0L-8-5L-16 0L-8 5z";
    return `<path d="${d}" ${at} fill="${kind === "diamond" ? INK.edge : under((from.x + tip.x) / 2, (from.y + tip.y) / 2)}"/>`;
  }
})();
