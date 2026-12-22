// Turns a clip script into { clip } or { faults }. The drawing holds the last frame, so it is complete without a script.
// The tracks play over it: [element, property, keys of [ms, value, curve?], curve].
(() => {
  const { num, svg, arrow } = DIA_kit;
  const LEAD = 600, PAUSE = 600, LONG = 80;
  // The curves of DESIGN.md: a move, an entrance, and a change of colour.
  const MOVE = "cubic-bezier(0.77, 0, 0.175, 1)", CURVES = { transform: MOVE, strokeDashoffset: MOVE, opacity: "cubic-bezier(0.22, 1, 0.36, 1)", color: "ease" };
  window.CLIP_build = async (src) => {
    const s = Object.assign(CLIP_stage(), { heads: new Set(), wires: [], labels: [], dots: [], sent: new Map(), checks: [], line: 1 });
    const add = CLIP_kinds(s), verbs = CLIP_verbs(s), steps = [], faults = [];
    let title = "";

    // The caption comes first and the motion follows. A step lasts long enough to read its caption twice.
    function begin(caption) {
      if (caption.length > LONG) s.fault(`the caption has ${caption.length} characters, the limit is ${LONG}`);
      s.step = { t: s.start, text: caption };
      steps.push(s.step);
      s.beat = LEAD;
    }
    function close(last) {
      faults.push(...s.checks.map((check) => check()).filter(Boolean));
      s.checks = [];
      faults.push(...s.early());
      for (const [name, o] of s.objects) if (o?.links && !s.seen(o)) { faults.push({ line: s.line, why: `${name} is hidden, but its link is not. Unlink it` }); delete o.links; }
      if (!s.step) return;
      s.start = Math.round(Math.max(s.start + Math.max(2000, 400 + s.step.text.length * 84), s.end + 700));
      if (!last) for (const [key, line] of s.sent) if (!line.stays) { line.tracks.forEach((k) => s.go(k, s.start, s.MS.leave, 0)); s.sent.delete(key); }
      s.end = s.start;
    }

    const READ = {
      "#": ({ text }) => { title = text; },
      ">": ({ text }) => { close(); begin(text); },
      stage: ({ args }) => {
        const [cols, rows, tall = 96] = args.map(Number);
        if (!(cols > 0 && rows > 0 && tall > 0)) s.fault("stage needs columns, rows and the height of a row, such as: stage 3 3 96");
        Object.assign(s, { cols, rows, tall });
      },
      // The next motion starts when the last one lands. Alone in its line it is a pause.
      then: async ({ args }) => {
        s.beat = Math.max(s.beat, s.end - s.start) + (args.length ? 0 : PAUSE);
        s.end = Math.max(s.end, s.now());
        if (args.length) await run({ verb: args[0], args: args.slice(1) });
      },
    };
    async function run(line) {
      if (READ[line.verb]) return READ[line.verb](line);
      if (Object.hasOwn(verbs, line.verb)) return verbs[line.verb](...line.args);
      if (s.step) s.fault(`no verb "${line.verb}"`);
      try { await add(line.verb, line.args); } catch (e) { s.objects.set(line.verb, null); throw e; }
    }

    for (const line of CLIP_lines(src)) {
      if (CLIP_NOTES.includes(line.verb)) continue;
      s.line = line.n;
      try { await run(line); } catch (e) { if (!e.silent) faults.push({ line: line.n, why: e.fault ? e.message : String(e.stack || e) }); }
    }
    close(true);
    if (!title) faults.push({ line: 1, why: "a clip needs a title: # Subject: the question" });
    if (steps.length < 2) faults.push({ line: 1, why: "a clip needs two steps or more" });
    return faults.length ? { faults } : { clip: finish(s, title, steps) };
  };

  function finish(s, title, steps) {
    const still = {}, live = [], rest = new Set(["opacity:1", `transform:${s.to(0, 0)}`, "transform:scaleX(1)", "strokeDashoffset:0"]);
    for (const { el, prop, keys } of s.tracks) {
      const last = keys.at(-1)[1];
      if (keys.length > 1) { if (keys.at(-1)[0] < s.start) keys.push([s.start, last]); live.push([el, prop, keys, CURVES[prop]]); }
      if (!rest.has(`${prop}:${last}`)) (still[el] ||= []).push(`${prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:${last}`);
    }
    const said = (o) => Object.values(o.texts).flatMap((p) => p.all).join("");
    const body = [...s.objects.values()].map((o) => `${o.under || ""}<g id="${o.id}">${o.svg()}${o.over || ""}${o.words ? `<g id="${o.words}">${said(o)}</g>` : said(o)}</g>`).join("");
    const defs = [...s.heads].map((h) => arrow(`h-${h}`, h === "plain" || h === "grey" ? null : h)).join(""), moved = new Set(live.map(([el]) => el));
    const h = num(s.rows * s.tall), all = `<defs>${defs}</defs>${body}${s.wires.join("")}${s.dots.join("")}${s.labels.join("")}`;
    const drawn = svg(s.W, h, all).replace(/ id="(c\d+)"/g, (_, el) => (moved.has(el) ? ` id="${el}"` : "") + (still[el] ? ` style="${still[el].join(";")}"` : ""));
    return { w: s.W, h: Math.ceil(h), dur: s.start, title, steps, tracks: live.filter(([el]) => drawn.includes(` id="${el}"`)), svg: drawn };
  }
})();
