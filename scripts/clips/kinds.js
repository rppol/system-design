// The objects of a clip. Each kind sets its size, its texts and svg(), which gives its drawing.
(() => {
  const { num, INK, measure, text, picture, icon } = DIA_kit;
  const RAIL = "#2b3855", BED = "#1b2947";
  const TINT = 'style="fill:color-mix(in srgb,currentColor 24%,#000)" stroke="currentColor"';   // opaque, so nothing shows through a cell

  window.CLIP_kinds = (s) => {
    const { W, NAME, SMALL, fault, to } = s;
    const inked = (o, body) => `<g id="${o.art}">${body}</g>`;
    const rect = (x, y, w, h, r, rest) => `<rect x="${num(x - w / 2)}" y="${num(y - h / 2)}" width="${num(w)}" height="${num(h)}" rx="${num(r)}" ${rest}/>`;
    const inside = (x) => 2 * Math.min(x, W - x) - 4;   // the widest centred text that stays on the stage

    // An arc of a ring or a curve on a plot. "trace" draws it.
    function stroke(o, d, wide) {
      o.draw = s.track(o.art, "strokeDashoffset", o.hidden ? 1 : 0);
      o.svg = () => `<path id="${o.art}" d="${d}" pathLength="1" stroke-dasharray="1 1" fill="none" stroke="currentColor" stroke-width="${wide}" stroke-linejoin="round"/>`;
    }

    function points(rule, [from, to]) {
      if (!rule.includes("x")) return rule.split(/\s+/).map((p) => p.split(",").map(Number));
      if (/[^\d.x+\-*/() ]/.test(rule)) fault(`"${rule}" is not a rule for x`);
      const f = Function("x", `"use strict";return ${rule}`);
      return Array.from({ length: 49 }, (_, i) => from + (to - from) * i / 48).map((x) => [x, f(x)]);
    }

    const LINES = {
      arc(o, base, spec) {
        const [a, b] = (spec || "").split("..").map(Number), at = (deg) => { const { x, y } = s.place(`${base}:${deg}`); return `${num(x)} ${num(y)}`; }, r = s.find(base).radius;
        if (!(b > a && b - a < 360)) fault("an arc needs a range such as R:210..250");
        stroke(o, `M${at(a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${at(b)}`, 6);
      },
      curve(o, base, _, w) {
        const plot = s.find(base);
        if (!plot.value) fault(`"${base}" is not a plot`);
        o.points = points(w.texts[0] || fault("a curve needs its points or its rule in quotes"), plot.span).map(([x, y]) => plot.value(x, y));
        stroke(o, `M${o.points.map((p) => p.map(num).join(" ")).join("L")}`, 3);
      },
    };

    const SHAPES = {
      ring(o, w) {
        o.radius = +w.opt("r", 80);
        const top = o.y - o.radius, zero = w.texts[0];
        o.svg = () => `<circle cx="${num(o.x)}" cy="${num(o.y)}" r="${o.radius}" fill="none" stroke="${RAIL}" stroke-width="3"/>${zero ? `<path d="M${num(o.x)} ${num(top - 6)}v12" stroke="${INK.edge}" stroke-width="2"/>${text([zero], o.x, top - 14, SMALL, INK.detail)}` : ""}`;
      },
      plot(o, w) {
        const wide = +w.opt("w", 300), high = +w.opt("h", 150), range = (k) => w.opt(k, "0..1").split("..").map(Number), left = o.x - wide / 2, low = o.y + high / 2;
        const [x0, x1] = range("x"), [y0, y1] = range("y"), tick = +w.opt("tick", 0), first = Math.floor(x0 / tick) + 1, marks = tick ? Array.from({ length: Math.floor(x1 / tick) - first + 1 }, (_, i) => (first + i) * tick) : [];
        o.span = [x0, x1];
        o.value = (x, y) => [left + (x - x0) / (x1 - x0) * wide, low - (y - y0) / (y1 - y0) * high];
        const label = (words, x, y, anchor) => (words ? text([words], x, y, SMALL, INK.detail, { anchor }) : "");
        o.svg = () => `<path d="M${num(left)} ${num(low - high)}V${num(low)}H${num(left + wide)}${marks.map((v) => `M${num(o.value(v, y0)[0])} ${num(low)}v5`).join("")}" fill="none" stroke="${INK.edge}" stroke-width="2"/>${label(w.texts[0], left + wide, low + 15, "end")}${label(w.texts[1], left, low - high - 12, "start")}`;
      },
      cells(o, w) {
        const grid = (w.texts[0] || fault("cells need their values in quotes")).split("|").map((r) => r.trim().split(/\s+/)), most = Math.max(...grid.map((r) => r.length));
        const side = +w.opt("side", Math.min(34, (W - 12) / most - 4)), tall = +w.opt("tall", Math.min(side, 34)), below = w.flag("below");
        const fit = Math.max(...grid.flat().map((v) => measure(v, 10, 500))) / 10, size = Math.max(SMALL, Math.min(15, tall * 0.42, (side - 5) / fit));
        o.half = [most * (side + 4) / 2, grid.length * (tall + 4) / 2];
        o.cells = grid.map((row, r) => row.map((v, c) => {
          const cell = { id: s.id(), art: s.id(), home: o, hue: o.hue, half: [side / 2, tall / 2], dx: 0, dy: 0, texts: {}, x: o.x + (c - (most - 1) / 2) * (side + 4), y: o.y + (r - (grid.length - 1) / 2) * (tall + 4) };
          cell.color = s.track(cell.art, "color", s.COLOURS[o.hue]);
          cell.fade = s.track(cell.id, "opacity", 1);
          s.slot(cell, "tag", 0, 0, { size, room: side - 5, fill: "#fff", weight: 500 });
          if (v !== "_") s.say(cell, "tag", v);
          return cell;
        }));
        s.slot(o, "tag", 0, (below ? 1 : -1) * (o.half[1] + 10), { room: inside(o.x), fill: INK.detail });
        s.say(o, "tag", w.texts[1] ?? "");
        o.svg = () => o.cells.flat().map((c) => `<g id="${c.id}">${inked(c, rect(c.x, c.y, side, tall, Math.min(side, tall) / 6, `${TINT} stroke-width="1.5"`))}${c.texts.tag.all.join("")}</g>`).join("");
      },
      // A quantity from 0 to 1, with its name before it and its value after it.
      bar(o, w) {
        const wide = +w.opt("w", 180), el = s.id(), side = { weight: 500, fill: "#fff" }, share = s.share(w.take((v) => /^[\d.]+(\/\d+)?$/.test(v)) ?? 0);
        o.half = [wide / 2, 6];
        o.level = s.track(el, "transform", s.level(share));
        o.some = s.track(el, "opacity", share ? 1 : 0);
        o.svg = () => inked(o, `${rect(o.x, o.y, wide, 12, 6, `fill="${BED}"`)}<g transform="translate(${num(o.x - wide / 2)} ${num(o.y)})"><g id="${el}">${rect(wide / 2, 0, wide, 12, 6, 'fill="currentColor"')}</g></g>`);
        s.slot(o, "name", -wide / 2 - 8, 0, { ...side, anchor: "end", room: o.x - wide / 2 - 10 });
        s.slot(o, "tag", wide / 2 + 8, 0, { fill: INK.edgeLabel, anchor: "start", room: W - o.x - wide / 2 - 10 });
        s.say(o, "name", w.texts[0] ?? "");
        s.say(o, "tag", w.texts[1] ?? "");
      },
      text(o, w) {
        const anchor = w.flag("right") ? "end" : w.flag("left") ? "start" : "middle";
        s.slot(o, "tag", 0, 0, { size: NAME, weight: 500, fill: INK.edgeLabel, anchor, room: { end: o.x - 2, start: W - o.x - 2, middle: inside(o.x) }[anchor] });
        s.say(o, "tag", w.texts[0] ?? "");
      },
      mark(o, w) {
        o.svg = () => inked(o, `<path d="M${num(o.x)} ${num(o.y + 22)}l6 9h-12z" fill="currentColor"/>`);
        s.slot(o, "tag", 0, 40, { room: 90, fill: "#fff", weight: 500 });
        s.say(o, "tag", w.texts[0] ?? "");
      },
      dot(o, w) {
        o.half = [8, 8];
        o.svg = () => inked(o, `<circle cx="${num(o.x)}" cy="${num(o.y)}" r="7" fill="currentColor" stroke="#000" stroke-width="2"/>`);
        const [dx, dy] = o.out ? [o.out[0] * -Math.max(20, measure(w.texts[0] ?? "", SMALL, 500) / 2 + 10), o.out[1] * -17] : [0, -17];
        s.slot(o, "tag", dx, dy, { room: 150, fill: "#fff", weight: 500 });
        if (o.out) { o.words = s.id(); o.swing = s.track(o.words, "transform", to(0, 0)); }
        s.say(o, "tag", w.texts[0] ?? "");
      },
      value(o, w) {
        const words = w.texts[0] || fault("a value needs its text in quotes"), wide = Math.max(32, measure(words, NAME, 500) + 18);
        o.half = [wide / 2, 16];
        o.svg = () => inked(o, rect(o.x, o.y, wide, 32, 16, `${TINT} stroke-width="2"`));
        s.slot(o, "tag", 0, 0, { size: NAME, room: wide - 8, fill: "#fff", weight: 500 });
        s.say(o, "tag", words);
      },
    };

    // A scene, an icon or a logo ("logos:redis"), with its texts below it or beside it. On a ring it stands outside, with a notch at its place.
    async function part(o, kind, w) {
      const h = +w.opt("h", o.out ? 34 : 42), logo = kind.includes(":") && await icon(kind, 0, 0, h, `${o.art}-`, "#000000");
      const art = !logo && (await picture(kind) || (DIA_scene.names.includes(kind) && await picture(`scene:${kind}`)));
      if (!logo && !art) fault(`no picture "${kind}"`);
      const wide = art ? art.w * h / art.h : h, beside = w.flag("beside"), [ox, oy] = o.out || [0, 0], notch = `M${num(o.x - ox * 5)} ${num(o.y - oy * 5)}L${num(o.x + ox * 9)} ${num(o.y + oy * 9)}`;
      o.half = [wide / 2 + 2, h / 2 + 2];
      o.lift = o.out || beside ? 0 : 16;
      o.x += ox * (wide / 2 + 11);
      o.y += oy * (h / 2 + 11) - o.lift;
      if (o.out) { o.notch = s.id(); o.stand = s.track(o.notch, "opacity", 1); }
      o.svg = () => inked(o, `${o.out ? `<path id="${o.notch}" d="${notch}" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>` : ""}<g data-pic="${o.name}">${logo ? `<g transform="translate(${num(o.x)} ${num(o.y)})">${logo}</g>` : `<svg x="${num(o.x - wide / 2)}" y="${num(o.y - h / 2)}" width="${num(wide)}" height="${h}" viewBox="${art.box}">${art.body}</svg>`}</g>`);
      const [name, tag] = w.texts, side = beside ? 1 : Math.abs(ox) > 0.3 ? Math.sign(ox) : 0, dx = side * (wide / 2 + 7), two = tag !== undefined;
      const dy = side ? (two ? -8 : 0) : oy < 0 ? -h / 2 - (two ? 27 : 10) : h / 2 + 10;
      const place = { anchor: ["end", "middle", "start"][side + 1], room: side ? (side > 0 ? W - o.x - dx : o.x + dx) - 2 : Math.min(inside(o.x), o.out ? 120 : W / s.cols - 2) };
      s.slot(o, "name", dx, dy, { ...place, size: NAME, fill: "#fff", weight: 500 });
      s.slot(o, "tag", dx, dy + 17, { ...place, fill: INK.detail });
      s.say(o, "name", name ?? "");
      s.say(o, "tag", tag ?? "");
    }

    return async (name, [kind, ref, ...rest]) => {
      if (s.objects.has(name)) fault(`two objects have the name "${name}"`);
      if (typeof kind !== "string" || typeof ref !== "string") fault("an object needs a name, a kind and a place, such as: a server 1,2");
      s.objects.set(name, null);
      const w = s.read(rest), at = LINES[kind] ? {} : s.place(ref);
      const o = s.add(name, { name, hue: w.colour() || "blue", hidden: w.flag("hidden"), svg: () => "", ...at });
      if (!LINES[kind] && !(o.x >= 0 && o.x <= W && o.y >= 0 && o.y <= s.rows * s.tall)) fault(`${name} is outside the stage`);
      o.fade = s.track(o.id, "opacity", o.hidden ? 0 : 1);
      o.place = s.track(o.id, "transform", to(0, 0));
      o.color = s.track(o.art, "color", s.COLOURS[o.hue]);
      const [base, range] = ref.split(":");
      if (LINES[kind]) LINES[kind](o, base, range, w);
      else if (SHAPES[kind]) SHAPES[kind](o, w);
      else await part(o, kind, w);
      w.done();
    };
  };
})();
