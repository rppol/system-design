// Draws the six chart types. This file reads a block into a model; the charts-*.js files draw it.
(() => {
  const { INK, parse, plain, measure, wrap, svg, text, lead } = window.DIA_kit;
  const SERIES = ["blue", "orange", "purple", "green", "gold", "teal"].map((h) => window.DIA_kit.HUES[h][0]);
  const READ = { xychart: readXY, quadrantChart: readQuadrant, pie: readPie, timeline: readTimeline, sankey: readSankey, gantt: readGantt };

  window.DIA_chart = async (src, { width }) => {
    const { type, ...m } = await read(src);
    const { body, w, h } = window.DIA_charts[type](m, width);
    return { svg: svg(w, h, body), w: Math.ceil(w), h: Math.ceil(h), t: 12 };
  };
  window.DIA_chartModel = async (src) => {
    const { texts, values } = await read(src);
    return { texts, values };
  };
  window.DIA_charts = { ...window.DIA_charts, SERIES, put, stack, head, grouped };

  function grouped(raw) { return raw.replace(/^-?\d+/, (n) => n.replace(/\B(?=(\d{3})+$)/g, ",")); }

  async function read(src) {
    const { type, db } = await parse(src), kind = Object.keys(READ).find((k) => type.startsWith(k));
    if (!kind) throw new Error(`no chart drawing for ${type}`);
    const texts = [], values = [];
    const name = (label) => {
      const s = plain(label);
      return s ? { s, x: texts.push(s) - 1 } : null;
    };
    const value = (series, label, raw) => ({ raw, n: +raw, v: values.push({ series, label, value: raw }) - 1 });
    const lines = src.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("%%"));
    const find = (re) => lines.map((l) => re.exec(l)).find(Boolean) || [];
    return { type: kind, texts, values, ...READ[kind]({ lines, find, name, value, db }) };
  }

  const bare = (s) => s?.trim().replace(/^"(.*)"$/, "$1");
  const list = (s) => [...s.matchAll(/\s*("[^"]*"|[^,]+)\s*(?:,|$)/g)].map((x) => bare(x[1]));
  const RANGE = "(-?[\\d.]+)\\s*-->\\s*(-?[\\d.]+)";

  function readXY({ lines, find, name, value }) {
    const axis = (k) => {
      const [, title, rest] = find(new RegExp(`^${k}-axis\\s*("[^"]*"|[^\\s["\\d-][^["]*?)?\\s*(\\[.*\\]|${RANGE})?$`));
      return { title: name(bare(title)), list: rest?.startsWith("[") && list(rest.slice(1, -1)), range: rest?.match(RANGE)?.slice(1).map(Number) };
    };
    const title = name(bare(find(/^title\s+(.*)$/)[1])), x = axis("x"), y = axis("y"), cats = x.list && x.list.map(name);
    const series = lines.map((l) => /^(bar|line)\s*("[^"]*"|[^["]+?)?\s*\[(.*)\]$/.exec(l)).filter(Boolean).map(([, type, label, nums], k, all) => {
      const own = name(bare(label)), raw = list(nums);
      if (cats && cats.length !== raw.length) throw new Error(`${raw.length} values for ${cats.length} categories`);
      const at = (i) => (cats ? cats[i].s : String(+(x.range[0] + (i * (x.range[1] - x.range[0])) / (raw.length - 1)).toFixed(4)));
      return { type, name: own, vals: raw.map((v, i) => value(own?.s || (all.length > 1 ? `#${k + 1}` : ""), at(i), v)) };
    });
    const nums = series.flatMap((s) => s.vals.map((v) => v.n)), given = y.range || [Math.min(0, ...nums), Math.max(...nums)];
    return { title, xTitle: x.title, yTitle: y.title, cats, xRange: x.range, range: [Math.min(given[0], ...nums), Math.max(given[1], ...nums)], series };
  }

  function readQuadrant({ lines, find, name, value }) {
    const title = name(bare(find(/^title\s+(.*)$/)[1]));
    const ends = (k) => (find(new RegExp(`^${k}-axis\\s+(.*)$`))[1] || "").split(/\s*-->\s*/).map((s) => name(bare(s)));
    const x = ends("x"), y = ends("y"), quads = [1, 2, 3, 4].map((q) => name(bare(find(new RegExp(`^quadrant-${q}\\s+(.*)$`))[1])));
    const points = lines.map((l) => /^("[^"]*"|[^"]*?)\s*:\s*\[\s*([\d.]+)\s*,\s*([\d.]+)\s*\]/.exec(l)).filter(Boolean).map(([, label, px, py]) => {
      const own = name(bare(label));
      return { name: own, x: +px, y: +py, ...value("", own.s, `${px},${py}`) };
    });
    return { title, x, y, quads, points };
  }

  function readPie({ lines, find, name, value }) {
    const title = name(bare(find(/^(?:pie\s+)?(?:showData\s+)?title\s+(.*)$/)[1]));
    const slices = lines.map((l) => /^("[^"]*")\s*:\s*([\d.]+)$/.exec(l)).filter(Boolean).map(([, label, raw]) => {
      const own = name(bare(label));
      return { name: own, ...value("", own.s, raw) };
    });
    return { title, slices };
  }

  function readTimeline({ name, db }) {
    const title = name(db.getCommonDb().getDiagramTitle()), sections = [];
    for (const task of db.getTasks()) {
      if (sections.at(-1)?.key !== task.section) sections.push({ key: task.section, name: name(task.section), steps: [] });
      sections.at(-1).steps.push({ name: name(task.task), events: task.events.map(name).filter(Boolean) });
    }
    return { title, sections };
  }

  function readSankey({ name, value, db }) {
    const nodes = new Map();
    const node = (n) => nodes.get(n.ID) || nodes.set(n.ID, { name: name(n.ID), in: [], out: [] }).get(n.ID);
    const links = db.getLinks().map((l) => {
      const link = { from: node(l.source), to: node(l.target), ...value(plain(l.source.ID), plain(l.target.ID), String(l.value)) };
      link.from.out.push(link);
      link.to.in.push(link);
      return link;
    });
    for (const n of nodes.values()) n.sum = Math.max(...[n.in, n.out].map((ls) => ls.reduce((a, l) => a + l.n, 0)));
    return { nodes: [...nodes.values()], links };
  }

  function readGantt({ name, value, db }) {
    const day = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, "0")).join("-");
    const title = name(db.getDiagramTitle()), sections = [];
    for (const t of db.getTasks()) {
      if (sections.at(-1)?.key !== t.section) sections.push({ key: t.section, name: name(t.section), tasks: [] });
      sections.at(-1).tasks.push({ name: name(t.task), start: t.startTime, end: t.endTime, point: !!t.milestone, ...value(t.section, plain(t.task), `${day(t.startTime)}/${day(t.endTime)}`) });
    }
    return { title, sections };
  }

  // One text of the model, centred on y. Lines default to the whole label.
  function put(item, x, y, size, fill, { lines = [item.s], ...rest } = {}) {
    return text(lines, x, y, size, fill, { ...rest, attrs: `data-x="${item.x}"` });
  }

  // A wrapped text that starts at the top y. Returns its drawing and its size.
  function stack(item, x, top, size, fill, max, { anchor = "start", weight = 400 } = {}) {
    if (!item) return { body: "", w: 0, h: 0 };
    const lines = wrap(item.s, size, max, weight), h = lines.length * lead(size);
    return { body: put(item, x, top + h / 2, size, fill, { lines, anchor, weight }), h, w: Math.max(...lines.map((l) => measure(l, size, weight))) };
  }

  // The title and the line under it. h is where the drawing can start.
  function head(title, sub, width) {
    const a = stack(title, 0, 0, 15, INK.onNeutral, width, { weight: 500 }), from = a.h && a.h + 4;
    const b = stack(sub, 0, from, 12, INK.groupTitle, width);
    const h = b.h ? from + b.h : a.h;
    return { body: a.body + b.body, h: h && h + 14, w: Math.max(a.w, b.w) };
  }
})();
