// The motions of a clip. Each verb writes keys on the tracks of its objects.
(() => {
  const { num, INK, measure, text } = DIA_kit;
  window.CLIP_verbs = (s) => {
    const { MS, COLOURS, SMALL, fault, to } = s;
    const travel = (far) => Math.round(Math.min(900, Math.max(500, far * 6)));
    const swap = (list, v, ms) => list.filter(Boolean).forEach((k) => s.go(k, s.now(), ms, v));
    const colour = (hue) => (COLOURS[hue] ? hue : fault(`no colour "${hue?.text ?? hue ?? ""}"`));
    const paint = (o, hue) => { o.hue = colour(hue); s.go(o.color, s.now(), MS.state, COLOURS[hue]); };
    const fade = (v, ms) => (...refs) => refs.flatMap(s.many).forEach((o) => swap([o.fade, ...(o.trail || [])], v, ms));

    function show(...refs) {
      const from = refs.indexOf("from"), source = from > 0 && s.find(refs[from + 1]);
      (from > 0 ? refs.slice(0, from) : refs).flatMap(s.many).forEach((o) => {
        if (s.step && o.place && !s.last(o.fade)) enter(o, source);
        swap([o.fade, ...(o.trail || [])], 1, MS.enter);
      });
    }
    // It comes from a source, or rises 8px.
    function enter(o, source) {
      const [x, y] = s.at(o), [a, b] = source ? s.at(source) : [x, y + 8], ms = source ? travel(Math.hypot(a - x, b - y)) : MS.enter, at = s.now();
      o.place.keys.push([at, s.last(o.place)], [at, to(a - o.x, b - o.y)], [at + ms, to(o.dx, o.dy)]);
      s.end = Math.max(s.end, at + ms);
      if (o.texts.name && o.texts.tag.now) s.change(o, `"${o.texts.tag.now}"`, at, true);
    }

    function move(ref, where, ...rest) {
      const w = s.read(rest), trail = w.flag("trail");
      w.done();
      s.many(ref).forEach((o) => {
        if (!o.place) fault("a cell cannot move. Make it an object of its own");
        if (o.links) fault("unlink a part before you move it");
        const { x, y, grid, out, on } = s.place(where), dx = x - o.x, dy = y - o.y - (grid ? o.lift || 0 : 0), [a, b] = s.at(o), ms = travel(Math.hypot(dx - o.dx, dy - o.dy));
        s.go(o.place, s.now(), ms, to(dx, dy));
        if (on) s.land(on, s.now() + ms);
        Object.assign(o, { dx, dy });
        if (o.swing && out) s.go(o.swing, s.now(), ms, to(out[0] * -20 - o.texts.tag.dx, out[1] * -17 - o.texts.tag.dy));
        if (trail) leaveTrail(o, a, b, ms);
      });
    }
    // The way behind a moving object: a small dot where it was, and a line that grows with it.
    function leaveTrail(o, a, b, ms) {
      const el = s.id(), path = s.id(), k = s.track(el, "opacity", 0), draw = s.track(path, "strokeDashoffset", 1);
      s.go(k, s.now(), 1, 1);
      s.go(draw, s.now(), ms, 0);
      (o.trail ||= []).push(k);
      o.under = `${o.under || ""}<g id="${el}"><circle cx="${num(a)}" cy="${num(b)}" r="3.5" fill="${COLOURS[o.hue]}"/><path id="${path}" d="M${num(a)} ${num(b)}L${num(o.x + o.dx)} ${num(o.y + o.dy)}" pathLength="1" stroke-dasharray="1 1" stroke="${COLOURS[o.hue]}" stroke-width="2" fill="none"/></g>`;
    }

    // How far a line from the middle of an object runs until it is past the picture and the texts of the object.
    function past(o, u, v) {
      const areas = [[-o.half[0], o.half[0], -o.half[1], o.half[1]]];
      for (const p of Object.values(o.texts)) if (p.now) {
        const x = p.dx - { start: 0, middle: p.wide / 2, end: p.wide }[p.anchor], up = p.size * 0.62;
        areas.push([x, x + p.wide, p.dy - up, p.dy + up]);
      }
      const cross = (d, lo, hi) => (Math.abs(d) < 1e-6 ? (lo < 0 && hi > 0 ? [-1e9, 1e9] : [1, 0]) : [lo / d, hi / d].sort((p, q) => p - q));
      const room = 7;
      return Math.max(room, ...areas.map(([x0, x1, y0, y1]) => {
        const [a, b] = cross(u, x0 - room, x1 + room), [c, d] = cross(v, y0 - room, y1 + room), out = Math.min(b, d);
        return Math.max(a, c) < out && out > 0 ? out : 0;
      }));
    }

    // A line from p to q. Its text stands in a gap of the line, or beside a line that is too short for it.
    function wire(p, q, words = "", hue, { head = true, lost } = {}) {
      if ((/^yes\b/i.test(words) && hue === "red") || (/^no\b/i.test(words) && hue === "green")) fault(`"${words}" has the colour of its opposite`);
      for (const o of [p, q]) if (!s.seen(o)) fault("one end of this line is hidden");
      const [a, b] = s.at(p), [c, d] = s.at(q), far = Math.hypot(c - a, d - b) || 1, u = (c - a) / far, v = (d - b) / far;
      const from = past(p, u, v), full = far - past(q, -u, -v) - (head ? 4 : 0), end = lost ? from + (full - from) * 0.62 : full, xy = (z) => [a + u * z, b + v * z], at = (z) => xy(z).map(num).join(" ");
      if (full - from < 16) fault("the two parts are too near for a line between them");
      const wide = words ? measure(words, SMALL) : 0, gap = Math.min((wide + 8) / Math.abs(u || 1e-9), 19 / Math.abs(v || 1e-9)), mid = (from + end) / 2 - (head && !lost ? 2 : 0), split = words && end - from - gap >= 22, [x, y] = xy(mid);
      const el = s.id(), line = s.track(el, "opacity", s.step ? 0 : 1), tracks = [line], tint = COLOURS[hue] || INK.edge, name = hue || "plain";
      const cross = () => { const [i, j] = xy(end + 9); return `<path d="M${num(i - 5)} ${num(j - 5)}l10 10m0-10l-10 10" stroke="${COLOURS.red}" stroke-width="3" stroke-linecap="round" fill="none"/>`; };
      s.heads.add(name);
      s.wires.push(`<g id="${el}"><path data-e="" d="${split ? `M${at(from)}L${at(mid - gap / 2)}M${at(mid + gap / 2)}L${at(end)}` : `M${at(from)}L${at(end)}`}" stroke="${tint}" stroke-width="2" stroke-linecap="round" fill="none"${head && !lost ? ` marker-end="url(#h-${name})"` : ""}/>${lost ? cross() : ""}</g>`);
      if (words) {   // the black plate hides the dot while it passes behind the text
        const rise = (half, along, across) => Math.min(half / Math.abs(along), (end - from) / 2) * Math.abs(across);   // how far a sloping line comes towards its text
        const plate = s.id(), say = (x, y, anchor) => text([words], x, y, SMALL, INK.edgeLabel, { anchor });
        tracks.push(s.track(plate, "opacity", s.step ? 0 : 1));
        s.labels.push(`<g id="${plate}">${split ? `<rect x="${num(x - wide / 2 - 4)}" y="${num(y - 9)}" width="${num(wide + 8)}" height="18" fill="#000"/>${say(x, y, "middle")}` : Math.abs(u) > Math.abs(v) ? say(x, y - Math.max(12, 9 + rise(wide / 2, u, v)), "middle") : say(x + Math.max(9, 4 + rise(8, v, u)), y, "start")}</g>`);
      }
      swap(tracks, 1, MS.enter);
      const early = Math.min(from + (end - from) * 0.3, split ? mid - gap / 2 - 9 : Infinity);   // where a late dot waits: before the text
      return { p, q, words, tracks, from: xy(from), end: xy(end), early: xy(Math.max(from + 5, early)), ms: travel(end - from) };
    }

    function link(a, b, ...rest) {
      const w = s.read(rest), hue = w.colour(), head = !w.flag("plain");
      w.done();
      for (const p of s.many(a)) for (const q of s.many(b)) {
        if (p.links?.has(q)) fault("these two have a link");
        const line = wire(p, q, w.texts[0], hue, { head });
        (p.links ||= new Map()).set(q, line);
        (q.links ||= new Map()).set(p, line);
      }
    }
    function unlink(a, b) {
      for (const p of s.many(a)) for (const q of s.many(b)) {
        swap((p.links?.get(q) || fault(`no link between ${a} and ${b}`)).tracks, 0, MS.leave);
        for (const [o, end] of [[p, q], [q, p]]) { o.links.delete(end); if (!o.links.size) delete o.links; }
      }
    }

    // A message: a line comes and a dot runs along it. The line stays until the step ends, so each step ends as a diagram.
    // Without words the dot takes the link that is there, and the link stays.
    // "lost" stops half way. "late" stops on its way and "wait" stops at the end: both stay until an answer comes back, or "arrive".
    function send(a, b, ...rest) {
      if (!s.step) fault("a message needs a step");
      const w = s.read(rest), hue = w.colour(), lost = w.flag("lost"), late = w.flag("late"), wait = w.flag("wait"), words = w.texts[0] ?? "";
      w.done();
      for (const q of s.many(b)) for (const p of s.many(a)) {
        const key = `${p.id}>${q.id}`, road = !words && !lost && !late && !wait && p.links?.get(q), linked = road?.p === p;
        const old = linked ? road : s.sent.get(key), again = linked || (old && old.words === words && !old.stays);
        drop(`${q.id}>${p.id}`);
        if (old && !again) drop(key);
        const line = again ? old : wire(p, q, words, hue, { lost }), el = s.id(), at = s.now() + (again ? 0 : 210);
        if (!linked) s.sent.set(key, line);
        if (!lost && !late) s.land(q, at + line.ms);
        s.dots.push(`<circle id="${el}" r="5" fill="${COLOURS[hue || (p.hue === "grey" ? "blue" : p.hue)]}"/>`);
        const seen = s.track(el, "opacity", 0), spot = s.track(el, "transform", to(...line.from));
        s.go(seen, at, 60, 1);
        s.go(spot, at, line.ms, to(...(late ? line.early : line.end)));
        if (late || wait) { line.stays = { seen, spot, late }; line.tracks.push(seen); }
        else s.go(seen, at + line.ms - 40, 40, 0);
      }
    }
    function arrive(a, b) {
      for (const q of s.many(b)) for (const p of s.many(a)) {
        const line = s.sent.get(`${p.id}>${q.id}`);
        if (!line?.stays?.late) fault(`no late message from ${a} to ${b}`);
        const { seen, spot } = line.stays;
        s.land(q, s.now() + line.ms);
        s.go(spot, s.now(), line.ms, to(...line.end));
        s.go(seen, s.now() + line.ms - 40, 40, 0);
        line.tracks = line.tracks.filter((k) => k !== seen);
        delete line.stays;
      }
    }
    function drop(key) {
      const line = s.sent.get(key);
      if (line) swap(line.tracks, 0, MS.leave);
      s.sent.delete(key);
    }

    const bend = (x) => {   // the curve of a move, at a share of its time
      const at = (a, b, z) => 3 * a * z * (1 - z) ** 2 + 3 * b * z * z * (1 - z) + z ** 3;
      let low = 0, high = 1;
      for (let i = 0; i < 24; i++) { const mid = (low + high) / 2; if (at(0.77, 0.175, mid) < x) low = mid; else high = mid; }
      return at(0, 1, low);
    };
    const trace = (...refs) => refs.flatMap(s.many).forEach((o) => { s.go(o.fade, s.now(), 1, 1); s.go(o.draw || fault("only an arc or a curve can be traced"), s.now(), MS.draw, 0); });
    // An object runs along a curve while the curve draws itself.
    function follow(ref, line) {
      const o = s.find(ref), { points = fault("only a curve can be followed") } = s.find(line), [x, y] = s.at(o), run = [0];
      if (Math.hypot(points[0][0] - x, points[0][1] - y) > 3) fault("the object is not at the start of the curve");
      points.slice(1).forEach(([x, y], i) => run.push(run[i] + Math.hypot(x - points[i][0], y - points[i][1])));
      o.place.keys.push([s.now(), s.last(o.place)]);
      for (let k = 1; k <= 16; k++) {
        const far = bend(k / 16) * run.at(-1), i = Math.max(1, run.findIndex((v) => v >= far - 1e-6)), part = (far - run[i - 1]) / (run[i] - run[i - 1] || 1), [dx, dy] = [0, 1].map((n) => points[i - 1][n] + (points[i][n] - points[i - 1][n]) * part - [o.x, o.y][n]);
        o.place.keys.push([s.now() + MS.draw * k / 16, to(dx, dy), "linear"]);
        Object.assign(o, { dx, dy });
      }
      trace(line);
    }

    function count(ref, range, form) {
      const [a, b] = String(range).split("..").map(Number), n = Math.abs(b - a);
      if (!(n > 0 && n <= 20)) fault("count needs a range of 1 to 20 steps, such as 5..18");
      if (!form?.text?.includes("#")) fault('count needs its text with a #, such as "# pairs"');
      s.many(ref).forEach((o) => { for (let i = 0; i <= n; i++) s.say(o, "tag", form.text.replace("#", a + Math.sign(b - a) * i), { at: s.now() + i * MS.count, fast: true }); });
    }

    function fail(ref) {
      s.many(ref).forEach((o) => {
        paint(o, "grey");
        if (!o.cross) { const el = s.id(); o.cross = s.track(el, "opacity", 0); o.over = `<path id="${el}" d="M${num(o.x - 14)} ${num(o.y - 14)}l28 28m0-28l-28 28" stroke="${COLOURS.red}" stroke-width="5" stroke-linecap="round" fill="none"/>`; }
        swap([o.cross], 1, MS.state);
        swap([o.stand], 0, MS.state);
      });
    }
    const heal = (ref, hue = "blue") => s.many(ref).forEach((o) => { swap([o.cross || fault("this object did not fail")], 0, MS.leave); swap([o.stand], 1, MS.state); paint(o, hue); });

    // Counts what a reader sees at the end of the step: full strength, and with this colour and text when they are given.
    function expect(n, refs, ...rest) {
      const w = s.read(rest), hue = w.colour(), words = w.texts[0], line = s.line;
      w.done();
      if (!/^\d+$/.test(n) || !refs) fault('expect needs a number and objects, such as: expect 6 k red "KV"');
      const all = s.many(refs).flatMap((o) => o.cells?.flat() || [o]);
      s.checks.push(() => {
        const got = all.filter((o) => s.last(o.fade) === 1 && (!o.home || s.last(o.home.fade) === 1) && (!hue || o.hue === hue) && (words === undefined || Object.values(o.texts).some((p) => p.now === words))).length;
        return got !== +n && { line, why: `${n} ${[hue, words && `"${words}"`].filter(Boolean).join(" ") || "in full strength"} expected at the end of the step, the picture has ${got}` };
      });
    }

    return {
      show, hide: fade(0, MS.leave), dim: fade(0.35, MS.state), move, link, unlink, send, arrive, trace, follow, count, fail, heal, expect,
      paint: (ref, hue) => s.many(ref).forEach((o) => { if (o.hue !== hue) s.change(o, `the colour ${hue}`); paint(o, hue); }),
      set: (ref, words) => s.many(ref).forEach((o) => s.say(o, "tag", words?.text)),
      name: (ref, words) => s.many(ref).forEach((o) => s.say(o, "name", words?.text)),
      fill: (ref, part) => s.many(ref).forEach((o) => {
        const share = s.share(part);
        s.go(o.level || fault("only a bar can be filled"), s.now(), MS.fill, s.level(share));
        s.go(o.some, s.now(), 1, share ? 1 : 0);   // an empty bar shows no line of colour
      }),
    };
  };
})();
