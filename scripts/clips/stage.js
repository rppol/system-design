// The state of one clip while its script runs: the clock, the tracks, the objects and the places on the stage.
(() => {
  const { num, HUES, measure, text } = DIA_kit;
  const W = 360, NAME = 13, SMALL = 12.5;
  const MS = { enter: 300, leave: 200, state: 250, draw: 900, fill: 700, count: 110 };
  const COLOURS = { ...Object.fromEntries(Object.entries(HUES).map(([k, [hex]]) => [k, hex])), grey: "#7d879b" };

  const fault = (why, more) => { throw Object.assign(new Error(why), { fault: true, ...more }); };
  const to = (x, y) => `translate(${num(x)}px,${num(y)}px)`;

  // The words of a line after its name or verb. done() refuses a word that nothing took.
  function read(words) {
    const texts = words.filter((w) => w.text !== undefined).map((w) => w.text), left = words.filter((w) => w.text === undefined);
    const take = (test) => { const i = left.findIndex(test); return i < 0 ? undefined : left.splice(i, 1)[0]; };
    return {
      texts, take,
      flag: (word) => !!take((w) => w === word),
      opt: (key, or) => take((w) => w.startsWith(`${key}=`))?.slice(key.length + 1) ?? or,
      colour: () => take((w) => COLOURS[w]),
      done: () => { if (left.length) fault(`"${left[0]}" means nothing here`); },
    };
  }

  window.CLIP_stage = () => {
    const s = { W, NAME, SMALL, MS, COLOURS, fault, to, read, cols: 3, rows: 2, tall: 96, objects: new Map(), tracks: [], step: null, start: 0, beat: 0, end: 0, changes: [], landings: [] };
    let ids = 0;
    s.id = () => `c${ids++}`;
    s.now = () => s.start + s.beat;

    // A track moves one property of one element: keys of [time, value, curve?]. Before the first step a change is the start state.
    s.track = (el, prop, first) => { const k = { el, prop, keys: [[0, first]] }; s.tracks.push(k); return k; };
    s.last = (k) => k.keys.at(-1)[1];
    s.go = (k, at, ms, v) => {
      if (!s.step) { k.keys = [[0, v]]; return; }
      const [from, was] = k.keys.at(-1), start = Math.max(at, from);
      if (was !== v) k.keys.push([start, was], [start + ms, v]);
      s.end = Math.max(s.end, start + ms);
    };

    s.add = (name, o) => { s.objects.set(name, o); return Object.assign(o, { id: s.id(), art: s.id(), half: [0, 0], dx: 0, dy: 0, texts: {} }); };

    // References: "a", "a[2]", "a[1,2]", "a[0..2]", joined with "+".
    s.find = (ref) => {
      const [, name, i, j] = String(ref).match(/^([\w-]+)(?:\[(\d+)(?:,(\d+))?\])?$/) || [], o = s.objects.get(name);
      if (o === null) fault("", { silent: true });   // its own line has the fault
      if (!o) fault(`no object "${ref?.text ?? ref ?? ""}"`);
      if (i === undefined) return o;
      return (j === undefined ? o.cells?.flat()[i] : o.cells?.[i]?.[j]) || fault(`no cell "${ref}"`);
    };
    s.many = (refs) => String(refs?.text ?? refs ?? "").split("+").flatMap((ref) => {
      const [, name, a, b] = ref.match(/^([\w-]+)\[(\d+)\.\.(\d+)\]$/) || [];
      return name ? Array.from({ length: Math.max(1, b - a + 1) }, (_, i) => s.find(`${name}[${+a + i}]`)) : [s.find(ref)];
    });
    s.share = (v) => { const [a, b = 1] = String(v).split("/").map(Number), part = a / b; return part >= 0 && part <= 1 ? part : fault("a bar takes a share from 0 to 1, such as 0.4 or 2/5"); };
    s.level = (share) => `scaleX(${Math.max(0.0001, share)})`;   // at 0 the browser cannot turn a place on the screen into one in the bar
    s.at = (o) => [o.x + o.dx + (o.home?.dx || 0), o.y + o.dy + (o.home?.dy || 0)];
    s.seen = (o) => s.last(o.fade) > 0 && (!o.home || s.last(o.home.fade) > 0);

    // Places: "2,1" on the grid, "R:40" an angle on a ring, "P:3,8" a value on a plot, "a[2]" an object. `out` points away from the ring.
    s.place = (ref) => {
      const [, base, a, b] = String(ref).match(/^(?:([\w-]+):)?(-?[\d.]+)(?:,(-?[\d.]+))?$/) || [];
      if (a !== undefined && !base && b !== undefined) return { x: (a - 0.5) * W / s.cols, y: (b - 0.5) * s.tall, grid: true };
      if (base && b === undefined) {
        const o = s.find(base), turn = a * Math.PI / 180, out = [Math.sin(turn), -Math.cos(turn)];
        return { x: o.x + (o.radius || fault(`"${base}" is not a ring`)) * out[0], y: o.y + o.radius * out[1], out };
      }
      if (base) { const [x, y] = (s.find(base).value || fault(`"${base}" is not a plot`))(+a, +b); return { x, y }; }
      const on = s.find(ref), [x, y] = s.at(on);
      return { x, y, on };
    };

    // What a part shows, and when a message or a part lands on it. early() compares the two.
    s.change = (o, what, at = s.now(), enters = false) => { if (s.step) s.changes.push({ o, what, at, enters, line: s.line }); };
    s.land = (on, at) => s.landings.push({ on, from: s.now(), at });
    s.early = () => {
      const found = s.landings.flatMap(({ on, from, at }) => {
        const during = s.changes.filter((c) => [c.o, c.o.home].includes(on) || c.o === on.home).filter((c) => c.at >= from && c.at < at), last = s.changes.findLast((c) => c.o === on && c.at < from);
        return last?.enters ? [...during, last] : during;
      });
      s.changes = []; s.landings = [];
      return [...new Map(found.map((c) => [c.line, c])).values()].map(({ line, what }) => ({ line, why: `${what} shows before the message or the part that brings it lands. Set it in a "then" line below the send or the move` }));
    };

    // The place of a text at an object: `key` is "name" or "tag".
    s.slot = (o, key, dx, dy, { size = SMALL, room, fill, weight = 400, anchor = "middle" }) => { o.texts[key] = { dx, dy, size, room, fill, weight, anchor, now: "", all: [] }; };
    // The old text goes before the next one comes, so they never overlap. `fast` is for a count.
    s.say = (o, key, words, { at = s.now(), fast } = {}) => {
      const p = o.texts[key] || fault(`this object has no ${key === "name" ? "name" : "text"} to change`);
      if (words === undefined) fault("a text in quotes is missing");
      if (words === p.now) return;
      if (words) s.change(o, `"${words}"`, at);
      // 5% more than the room passes: Linux measures the same text about 2% wider than a Mac.
      const wide = words && measure(words, p.size, p.weight), out = fast ? 1 : 150;
      if (wide > p.room * 1.05) fault(`"${words}" is ${Math.ceil(wide)} wide, its place has ${Math.floor(p.room)}`);
      if (!s.step) p.all = [];
      else if (p.now) s.go(p.track, at, out, 0);
      const wait = p.now ? out : 0;
      Object.assign(p, { now: words, wide });
      if (!words) return;
      const el = s.id();
      p.track = s.track(el, "opacity", s.step ? 0 : 1);
      if (s.step) s.go(p.track, at + wait, fast ? 1 : MS.state, 1);
      p.all.push(`<g id="${el}">${text([words], o.x + p.dx, o.y + p.dy, p.size, p.fill, { weight: p.weight, anchor: p.anchor })}</g>`);
    };
    return s;
  };
})();
