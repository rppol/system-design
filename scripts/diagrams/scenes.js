// Small drawings of ideas, on a canvas 48 high. The picture that uses one gives it its hue.
(() => {
  const HUE = "currentColor", GREY = "#8d96a8", DIM = "#59637a";

  const n = (v) => +v.toFixed(1);
  const dot = (x, y, r = 4.5, fill = GREY) => `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${fill}"/>`;
  const line = (d, width = 2, { o, dash, c = HUE } = {}) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${o ? ` stroke-opacity="${o}"` : ""}${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
  const area = (d, o, c = HUE) => `<path d="${d}" fill="${c}" fill-opacity="${o}"/>`;
  const cell = (x, y, w, h, o = 1, r = 2, c = HUE) => `<rect x="${n(x)}" y="${n(y)}" width="${w}" height="${h}" rx="${r}" fill="${c}" fill-opacity="${o}"/>`;
  const box = (x, y, w, h, o = 0.2, r = 3, c = HUE, dash = "") => `<rect x="${n(x)}" y="${n(y)}" width="${w}" height="${h}" rx="${r}" fill="${c}" fill-opacity="${o}" stroke="${c}" stroke-width="2"${dash && ` stroke-dasharray="${dash}"`}/>`;
  const head = (x, y, turn = 0, c = HUE) => `<path d="M-4-4.4L3.5 0L-4 4.4z" fill="${c}" transform="translate(${x} ${y})${turn ? ` rotate(${turn})` : ""}"/>`;
  const list = (count, f) => Array.from({ length: count }, (_, i) => f(i)).join("");
  const grid = (cols, rows, f) => list(rows, (r) => list(cols, (c) => f(c, r)));
  const around = (count, x, y, r) => Array.from({ length: count }, (_, i) => { const a = (i / count) * 2 * Math.PI - Math.PI / 2; return [n(x + r * Math.cos(a)), n(y + r * Math.sin(a))]; });
  const first = (points, [r1, c1], [r, c]) => points.map(([x, y], i) => (i ? dot(x, y, r, c) : dot(x, y, r1, c1))).reverse().join("");
  const links = (pairs, width, o) => line(pairs.map(([a, b]) => `M${a}L${b}`).join(""), width, { o });
  const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1-${2 * r} 0z`;
  // The parts have the weight of the icon set: a stroke near 3 and a fill of .3.
  const part = (d, o = 0.3, width = 2.8, c = HUE) => `<path d="${d}" fill="${c}" fill-opacity="${o}" stroke="${c}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const clear = (d, width = 9) => `<path d="${d}" fill="#000" stroke="#000" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const round = (x, y, w, h, r = 4) => `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${n(h - 2 * r)}a${r} ${r} 0 0 1-${r} ${r}h-${n(w - 2 * r)}a${r} ${r} 0 0 1-${r}-${r}v-${n(h - 2 * r)}a${r} ${r} 0 0 1 ${r}-${r}z`;
  const drum = (x, y, w, h, { o = 0.3, c, width, band = 0 } = {}) => {
    const e = n(Math.min(w / 6, 7)), arc = (v, turn) => `M${x} ${n(v)}a${w / 2} ${e} 0 0 ${turn} ${w} 0`;
    return part(`${arc(y + e, 1)}v${n(h - 2 * e)}a${w / 2} ${e} 0 0 1-${w} 0z`, o, width, c) + part(arc(y + e, 0) + (band ? arc(y + e + band, 0) : ""), 0, width, c);
  };
  const rack = (x, y, w, h) => part(round(x, y, w, h)) + line(`M${x + 7} ${n(y + h / 2)}h${n(w * 0.3)}`, 2.8) + dot(x + w - 7.5, y + h / 2, 2.4, HUE);
  const mail = (x, y, w, h, o = 0.3) => part(round(x, y, w, h, 2), o, 2.4) + line(`M${x + 1.5} ${y + 2}l${n(w / 2 - 1.5)} ${n(h * 0.45)}l${n(w / 2 - 1.5)}-${n(h * 0.45)}`, 2.2, { c: o === 1 ? "#000" : HUE });
  const block = (x, y, side = 14, o = 1) => part(round(x, y, side, side, 2.5), o, 2.4);
  const arrow = (x1, x2, y) => line(`M${x1} ${y}H${x2}`, 3.2) + part(x2 > x1 ? `M${x2} ${y - 5.5}l7 5.5l-7 5.5z` : `M${x2} ${y - 5.5}l-7 5.5l7 5.5z`, 1, 2);
  const funnel = (from, to) => part(`M17 ${24 - from}L47 ${24 - to}V${24 + to}L17 ${24 + from}z`);
  const column = (x, count) => list(count, (i) => cell(x, 24 - count * 4.5 + i * 9 + 0.8, 7.4, 7.4, 1, 1.8));
  const shade = (i) => [0.45, 0.8, 0.6, 1, 0.5, 0.7, 0.9, 0.4, 0.65, 0.85][i % 10];
  const axes = line("M4 4V43H53", 2, { c: DIM });

  // name: [width, drawing]
  const SCENES = {
    // the parts of a system: one drum, one rack unit, one block
    server: () => [48, rack(3, 4.5, 42, 17) + rack(3, 26.5, 42, 17)],
    vm: () => [48, rack(3, 29, 42, 15.5) + line(round(7, 3.5, 34, 20), 2.8, { dash: "5.2 5" }) + cell(16, 9.5, 16, 8, 1, 2)],
    container: () => [56, part(round(3, 8, 50, 32, 3)) + line("M12.5 15V33M20.3 15V33M28 15V33M35.8 15V33M43.5 15V33", 2.8)],
    service: () => [60, line("M8 24H52", 3) + clear(round(15, 9, 30, 30, 6), 0) + part(round(15, 9, 30, 30, 6)) + block(3, 19.5, 9) + block(48, 19.5, 9) + cell(24.5, 18.5, 11, 11, 1, 2.5)],
    api: () => [60, line("M3 17H14M3 31H14", 3.6) + part(round(15, 5, 42, 38, 6)) + line("M31 14C26 14 29.5 23 25 24C29.5 25 26 34 31 34M41 14C46 14 42.5 23 47 24C42.5 25 46 34 41 34", 3)],
    worker: () => [80, line("M3 42.5H77", 2.8, { c: DIM }) + block(3.5, 25, 13, 0.12) + part(round(24, 5, 32, 34, 5)) + line(circle(40, 22, 8.6), 3.6, { dash: "2.6 4.15" }) + line(circle(40, 22, 5.8), 2.8) + block(63.5, 25, 13)],
    cache: () => { const bolt = "M38 14L25.5 31H34L31 45L45 27H36.5z"; return [48, drum(3, 5, 32, 36, { band: 11 }) + clear(bolt, 7) + part(bolt, 1, 1.6)]; },
    "leader-db": () => [48, drum(6, 19, 36, 27, { band: 9 }) + part("M12.5 14L10 4.5L18 9L24 2.5L30 9L38 4.5L35.5 14z", 1, 2)],
    "replica-db": () => [48, `<g opacity=".6">${drum(3, 4, 34, 36, { o: 0.15, band: 11 })}</g>` + clear(circle(34.5, 33.5, 11), 5) + line("M26 31.5A9 9 0 0 1 42 28.5M43 35.5A9 9 0 0 1 27 38.5", 3) + head(42.4, 29.6, 62) + head(26.6, 37.4, 242)],
    vectordb: () => [48, drum(4, 3, 40, 42, { o: 0.2 }) + links([["14 24", "23 33"], ["23 33", "34 26"], ["23 33", "25 20.5"], ["34 26", "25 20.5"]], 1.8, 0.7) + [[14, 24], [23, 33], [34, 26], [25, 20.5], [34.5, 36], [13, 34]].map(([x, y]) => dot(x, y, 3, HUE)).join("")],
    searchindex: () => [48, drum(3, 4, 34, 36, { band: 11 }) + clear("M41.5 41.5L45 45", 9) + clear(circle(32, 32, 9), 7) + part(circle(32, 32, 8.5)) + line("M38.5 38.5L45 45", 4)],
    warehouse: () => [68, drum(3, 3, 62, 42, { o: 0.2 }) + [[12, 24, 14], [21, 21, 18], [30, 27, 13], [39, 20, 20], [48, 25, 13]].map(([x, y, h]) => cell(x + 0.5, y, 6, h, 1, 1.5)).join("")],
    featurestore: () => [60, drum(11, 3, 38, 42, { o: 0.2 }) + clear(round(3, 20, 54, 13, 2), 5) + list(4, (i) => cell(3 + i * 14, 20, 12, 13, [1, 0.45, 0.8, 0.3][i], 2.5))],
    bucket: () => [48, block(12, 4, 10) + dot(32, 9, 5.8, HUE) + clear("M5 17H43L39 45H9z", 0) + part("M5.5 17.5H42.5L38 42.6A3 3 0 0 1 35 45H13A3 3 0 0 1 10 42.6z") + line("M3 17.5H45", 3)],
    balancer: () => [72, line("M10 24H37M20 24C28 24 26 7.5 37 7.5M20 24C28 24 26 40.5 37 40.5", 2.8) + dot(8, 24, 5.5, HUE) + [2, 18.5, 35].map((y) => part(round(43, y, 27, 11, 3), 0.3, 2.6) + dot(63.5, y + 5.5, 1.9, HUE) + line(`M48.5 ${y + 5.5}h7`, 2.4)).join("")],
    gateway: () => [64, part("M4 5H60V14H54V45H43V14H21V45H10V14H4z") + clear("M4 31H56", 9) + arrow(3, 53, 31)],
    queue: () => [88, mail(2, 16, 20, 16) + mail(26, 16, 20, 16) + mail(50, 16, 20, 16, 1) + arrow(74, 78, 24)],
    broker: () => [68, [[4, 1], [2, 17], [3, 33]].map(([count, y]) => part(round(2, y + 0.5, 64, 13, 3.5), 0.12, 2.4) + list(count, (i) => cell(6.5 + i * 13.6, y + 4.3, 10.6, 5.4, 1, 1.5))).join("")],
    consumer: () => [80, mail(2, 17, 15, 13) + mail(21, 17, 15, 13) + part("M50 15V9A4 4 0 0 1 54 5H73A4 4 0 0 1 77 9V39A4 4 0 0 1 73 43H54A4 4 0 0 1 50 39V33") + arrow(41, 60, 24)],
    scheduler: () => [48, block(18, 2, 12) + line("M20 19L24 22.5L28 19", 2.6) + list(6, (i) => (i === 1 ? line(round(18.5, 27.4, 11, 8, 2), 2, { dash: "3 2.8" }) : cell(2 + (i % 3) * 15.5, 26.5 + (i > 2 ? 11.5 : 0), 13, 9.6, 0.6, 2.5)))],
    controller: () => [48, line("M6.7 16.5A19 19 0 0 1 40.5 14.5M41.3 31.5A19 19 0 0 1 7.5 33.5", 3) + part("M43.5 8V17.5H34z", 1, 2) + part("M4.5 40V30.5H14z", 1, 2) + block(16.5, 16.5, 15)],
    lambda: () => [48, part(round(4, 4, 40, 40, 7)) + line("M16.5 13.5H20.5L31.5 35H34M24 21.5L15.5 35", 3.6)],
    cdn: () => [52, part(circle(26, 24, 12.5)) + line("M13.5 24H38.5M26 11.5C20 18 20 30 26 36.5M26 11.5C32 18 32 30 26 36.5", 2.2) + around(6, 26, 24, 20.5).map(([x, y]) => clear(circle(x, y, 2), 5) + dot(x, y, 3.4, HUE)).join("")],
    autoscale: () => [72, block(3, 15.5, 17) + arrow(26, 35, 24) + [2, 18.2, 34.4].map((y, i) => block(51, y, 11.6, i === 1 ? 1 : 0.3)).join("")],
    eventloop: () => [80, line("M43 16A16 16 0 1 1 42.6 31", 3) + head(43.4, 30, 252) + [3, 21].map((x, i) => block(x, 18.5, 11, i ? 1 : 0.3)).join("") + block(52.5, 18.5, 11, 0.3)],
    request: () => [68, part(round(3, 4, 32, 40, 5)) + line("M11 14H27M11 22H22", 3) + clear("M22 33H56", 9) + arrow(20, 57, 33)],
    response: () => [68, part(round(33, 4, 32, 40, 5)) + line("M41 14H57M46 22H57", 3) + clear("M12 33H46", 9) + arrow(48, 11, 33)],
    prompt: () => [64, part(round(3, 7, 58, 34, 6)) + line("M12 17.5H50M12 31H34", 3.2) + line("M41 23.5V33", 3.4, { c: "#fff" })],
    registry: () => [60, line("M3 22H57M3 45H57", 3) + [[8, 6, 13], [27, 3, 16], [9, 27, 15], [29, 29, 13], [46, 31, 11]].map(([x, y, side]) => block(x, y, side - 1, 0.3) + cell(x + side / 2 - 3, y + 3.4, 5, 4, 1, 1)).join("")],
    component: () => [56, part(round(3, 4, 50, 40, 5), 0.16) + line("M3 14.5H53", 2.8) + dot(9.5, 9.4, 1.7, HUE) + dot(15, 9.4, 1.7, HUE) + cell(9.5, 20.5, 16, 17.5, 1, 2.5) + part(round(31, 21.5, 16, 5.5, 2), 0.3, 2.2) + part(round(31, 31.5, 16, 5.5, 2), 0.3, 2.2)],
    encoder: () => [64, column(3, 5) + funnel(20, 8) + column(53, 2)],
    decoder: () => [64, `<g transform="matrix(-1 0 0 1 64 0)">${column(3, 5) + funnel(20, 8) + column(53, 2)}</g>`],
    dataset: () => [56, part(round(3, 5, 50, 38, 4), 0.16) + cell(37, 6, 15, 36, 1, 2) + line("M3 17H37M3 30H37M20 5V43", 2.6) + line("M41 17H48M41 30H48", 2.6, { c: "#000" })],
    batch: () => [60, [[21, 3], [12, 11], [3, 19]].map(([x, y], i) => clear(round(x, y, 36, 26), 6) + part(round(x, y, 36, 26), [0.15, 0.3, 0.6][i])).join("")],
    modelserver: () => [48, rack(3, 30, 42, 15) + links([4, 14, 24].flatMap((y) => ["10 9", "10 19", "38 9", "38 19"].map((a) => [`24 ${y}`, a])), 1.6, 0.6) + [[10, 9], [10, 19], [24, 4], [24, 14], [24, 24], [38, 9], [38, 19]].map(([x, y]) => dot(x, y, 3.4, HUE)).join("")],
    gate: () => [56, part(round(4, 21, 11, 24, 3)) + part("M8.5 17.5L47 3L49 8.5L10.5 23z", 1, 2) + line("M24 11.5L26.5 17M35 7.3L37 12.8", 2.2, { c: "#000" }) + line("M26 34L33 41L47 26", 4.4)],

    // nodes and links
    mesh: () => { const p = around(6, 24, 25, 18.5); return [48, links(p.flatMap((a, i) => p.slice(i + 1).map((b) => [a, b])), 1.3, 0.45) + first(p, [6, HUE], [4, GREY])]; },
    ring: () => [50, line(circle(25, 25, 18.5), 2.2) + first(around(6, 25, 25, 18.5), [6, HUE], [4.2, GREY]) + head(35.6, 9.8, 34)],
    chain: () => [84, line("M8 24H66") + head(66, 24) + dot(8, 24, 5) + dot(30, 24, 7.5, HUE) + dot(52, 24, 5) + dot(76, 24, 5)],
    star: () => { const p = around(6, 28, 24, 19); return [56, links(p.map((a) => ["28 24", a]), 2, 0.6) + first([[28, 24], ...p], [8.5, HUE], [4, GREY])]; },
    leader: () => [68, links([9, 26, 42, 59].map((x) => ["34 13", `${x} 39`]), 1.8, 0.55) + first([[34, 12], [9, 40], [26, 40], [42, 40], [59, 40]], [9.5, HUE], [5, GREY])],
    groups: () => [76, [19.5, 56.5].map((x) => area(circle(x, 24, 17.5), 0.18) + line(circle(x, 24, 17.5), 1.8) + first(around(3, x, 25.5, 9), [5, HUE], [3.8, GREY])).join("")],
    tree: () => [68, links([["34 8", "18 24"], ["34 8", "50 24"], ["18 24", "9 41"], ["18 24", "27 41"], ["50 24", "41 41"], ["50 24", "59 41"]], 1.8, 0.6) + dot(34, 8, 6.5, HUE) + [18, 50].map((x) => dot(x, 24, 5, HUE)).join("") + [9, 27, 41, 59].map((x) => dot(x, 41, 4)).join("")],
    pqueue: () => [64, links([["32 10", "16 25"], ["32 10", "48 25"], ["16 25", "8 41"], ["16 25", "24 41"], ["48 25", "40 41"]], 1.8, 0.6) + [[16, 25, 5.5], [48, 25, 5.5], [8, 41, 4.5], [24, 41, 4.5], [40, 41, 4.5]].map(([x, y, r]) => area(circle(x, y, r), 1, "#000") + line(circle(x, y, r), 2, { c: GREY })).join("") + dot(32, 9.5, 8.5, HUE)],
    dag: () => [86, line("M8 24L23 13M8 24L23 35M32 9L45 18M32 39L45 30M54 24H67", 1.8, { o: 0.7 }) + head(23, 13.4, -35) + head(23, 34.6, 35) + head(45.5, 18.6, 35) + head(45.5, 29.4, -35) + head(69, 24) + first([[8, 24], [31, 8.5], [31, 39.5], [54, 24], [79, 24]], [6.5, HUE], [5, GREY])],
    net: () => {
      const col = (x, ys) => ys.map((y) => [x, y]), a = col(7, [10, 24, 38]), b = col(34, [5.5, 17.8, 30.2, 42.5]), c = col(61, [15, 33]), to = (p, q) => p.flatMap((s) => q.map((t) => [s, t]));
      return [68, links([...to(a, b), ...to(b, c)], 1.1, 0.42) + [...a, ...c].map(([x, y]) => dot(x, y, 4.2)).join("") + b.map(([x, y]) => dot(x, y, 4.8, HUE)).join("")];
    },
    states: () => [66, line("M17 30Q17 18 25 13M42 13Q50 18 50 29M42 41Q33 46 24 41", 2) + head(25, 13, -30) + head(50, 28, 84) + head(24, 41, 208) + dot(33.5, 8.5, 7, HUE) + [[14, 38], [52, 38]].map(([x, y]) => area(circle(x, y, 6), 0.2) + line(circle(x, y, 6), 2)).join("")],
    experts: () => [64, links([5, 17.6, 30.2, 42.8].map((y) => ["9 24", `42 ${y}`]), 1.8, 0.5) + dot(9, 24, 7, HUE) + [0, 1, 2, 3].map((i) => (i % 2 ? box(43, 1.6 + i * 12.4, 18, 7.4, 1, 2.5) : box(43, 1.6 + i * 12.4, 18, 7.4, 0.12, 2.5, DIM))).join("")],

    // cells and grids
    matrix: () => [48, grid(5, 5, (c, r) => cell(1 + c * 9.4, 1 + r * 9.4, 8, 8, [0.25, 0.95, 0.45, 0.7, 0.35, 0.8, 0.55][(r * 3 + c * 5 + ((r * c) % 4)) % 7]))],
    mask: () => [48, grid(5, 5, (c, r) => cell(1 + c * 9.4, 1 + r * 9.4, 8, 8, c < r ? 0.6 : c > r ? 0.4 : 1, 2, c > r ? DIM : HUE))],
    lowrank: () => [82, grid(2, 5, (c, r) => cell(2 + c * 9.4, 1 + r * 9.4, 8, 8, shade(r * 3 + c))) + line("M27 21l6 6m0-6l-6 6", 2, { c: GREY }) + grid(5, 2, (c, r) => cell(39 + c * 8.6, 15.3 + r * 9.4, 7.2, 8, n(shade(c * 3 + r + 1) * 0.8)))],
    vector: () => [80, list(8, (i) => cell(1 + i * 9.8, 14, 8.4, 20, [0.3, 0.9, 0.5, 0.7, 0.25, 1, 0.45, 0.75][i], 2.5))],
    array: () => [84, list(5, (i) => box(2 + i * 16.5, 15, 14, 18, 0.3))],
    slots: () => [84, list(6, (i) => (i < 4 ? cell(1.5 + i * 13.8, 12, 11, 24, 0.95, 3.5) : box(2.5 + i * 13.8, 13, 9, 22, 0, 3, GREY, "3 3.4")))],
    slotsfull: () => [84, list(6, (i) => cell(1.5 + i * 13.8, 12, 11, 24, 0.95, 3.5))],
    window: () => [88, list(8, (i) => cell(2 + i * 10.7, 17, 9, 14, i > 1 && i < 5 ? 1 : 0.6, 2.5, i > 1 && i < 5 ? HUE : DIM)) + box(19.6, 10, 37, 28, 0.16, 6)],
    racks: () => [100, grid(10, 5, (c, r) => cell(1 + c * 9.9, 0.4 + r * 9.6, 8.4, 8.4, shade(r * 7 + c * 3)))],
    bits: () => [84, list(6, (i) => { const on = [1, 0, 1, 1, 0, 0][i], x = 1.5 + i * 13.8; return cell(x, 12, 12, 24, on ? 1 : 0.35, 3, on ? HUE : DIM) + line(on ? `M${n(x + 4)} 20.5l2.5-2V29.5` : `M${n(x + 6)} 18.5c4 0 4 11 0 11s-4-11 0-11z`, 2, { c: on ? "#000" : GREY }); })],
    tile: () => [48, grid(5, 5, (c, r) => cell(1 + c * 9.4, 1 + r * 9.4, 8, 8, 0.6, 2, DIM)) + cell(8.8, 8.8, 21, 21, 1, 3, "#000") + grid(2, 2, (c, r) => cell(10.4 + c * 9.4, 10.4 + r * 9.4, 8.4, 8.4)) + line("M8 8H30.2V30.2H8z")],
    twopointers: () => [84, list(7, (i) => cell(1.5 + i * 11.8, 7, 10.2, 16, i % 6 ? 0.6 : 1, 2.5, i % 6 ? DIM : HUE)) + line("M6.6 42V33M77.4 42V33M14 42H27M70 42H57", 2.4) + head(6.6, 32, -90) + head(77.4, 32, -90) + head(28, 42) + head(56, 42, 180)],
    buckets: () => [72, line("M16 6.5H34M16 30H60", 1.8, { o: 0.7 }) + list(4, (i) => box(3, 2 + i * 11.7, 14, 9, i % 2 ? 0.12 : 0.9, 2, i % 2 ? DIM : HUE)) + [[34, 6.5], [34, 30], [58, 30]].map(([x, y]) => dot(x, y, 5)).join("")],
    btree: () => [84, line("M29 11L14 33M42 11V33M55 11L70 33", 1.8, { o: 0.6 }) + list(3, (i) => cell(23 + i * 13, 2, 12, 13, 1)) + list(3, (g) => list(3, (i) => cell(1.5 + g * 28 + i * 8.4, 33, 7.4, 12, 0.5)))],
    conv: () => [90, grid(4, 4, (c, r) => cell(1 + c * 11.8, 1 + r * 11.8, 10.6, 10.6, 0.5, 2, DIM)) + box(1, 1, 22.4, 22.4, 0.55, 3) + line("M52 24H61") + head(62, 24) + grid(2, 2, (c, r) => cell(68 + c * 11, 13 + r * 11, 9.8, 9.8, c + r ? 0.6 : 1, 2, c + r ? DIM : HUE))],
    attention: () => [84, [[8, 0.4, 1.6], [25, 1, 3], [59, 0.6, 2.2], [76, 0.35, 1.4]].map(([x, o, w]) => line(`M42 33Q${n((42 + x) / 2)} ${n(33 - Math.abs(42 - x) * 1.6)} ${x} 33`, w, { o })).join("") + list(5, (i) => cell(2 + i * 17, 36, 12, 9, 1, 3, i === 2 ? HUE : GREY))],
    tokens: () => [84, [[2, 24, 0.95], [29, 13, 0.55], [45, 36, 0.75]].map(([x, w, o]) => cell(x, 10, w, 12, o, 4)).join("") + [[2, 15, 0.6], [20, 32, 0.9], [55, 20, 0.5]].map(([x, w, o]) => cell(x, 26, w, 12, o, 4)).join("")],

    // stores and memory
    layers: () => [56, [24, 13, 2].map((y, i) => { const d = `M28 ${y}L52 ${y + 11}L28 ${y + 22}L4 ${y + 11}z`; return area(d, 1, "#000") + area(d, [0.18, 0.32, 0.6][i]) + line(d); }).join("")],
    replicas: () => [76, drum(2, 13, 20, 26, { c: GREY, width: 2.2 }) + drum(54, 13, 20, 26, { c: GREY, width: 2.2 }) + drum(25, 5, 26, 38, { width: 2.6, band: 11 })],
    shards: () => [68, list(3, (i) => drum(3 + i * 21.5, 5, 19, 38, { o: 0.15, width: 2.4 }) + cell(6.4 + i * 21.5, 14 + i * 8, 12.2, 7, 1, 1.5))],
    lsm: () => [84, [[11, 1], [22, 0.6], [38, 0.3]].map(([w, o], row) => [-w - 1.6, 1.6].map((x) => part(round(42 + x, 3 + row * 15.8, w, 10.5, 2.5), o, 2)).join("")).join("")],
    heap: () => [68, box(2, 3, 64, 42, 0.06, 4, GREY) + [[7, 8, 22, 13, 0.9], [32, 8, 9, 13, 0.6], [52, 8, 9, 13, 0.75], [7, 25, 11, 15, 0.55], [32, 25, 29, 15, 0.9]].map(([x, y, w, h, o]) => cell(x, y, w, h, o)).join("")],
    callstack: () => [56, list(4, (i) => (i ? box(5, 2.5 + i * 11.6, 34, 8.4, 0.12, 2.5, GREY) : box(5, 2.5, 34, 8.4, 1, 2.5))) + head(47, 6.7, 180) + line("M49 6.7H54")],
    pointer: () => [80, box(3, 14, 20, 20, 0.12, 3, GREY) + line("M13 24H46", 2.4) + dot(13, 24, 4, HUE) + head(48, 24) + box(56, 13, 21, 22, 0.85)],

    // software parts
    class: () => [52, box(3, 3, 46, 42, 0.1, 4) + cell(4, 4, 44, 11, 0.95) + line("M11 23H37M11 30.5H31M11 38H41", 2.4, { c: GREY })],
    pod: () => [54, area("M27 2L47.5 13V35L27 46L6.5 35V13z", 0.18) + line("M27 2L47.5 13V35L27 46L6.5 35V13z", 2.4) + cell(14.5, 17, 11, 14, 1, 2.5) + cell(28.5, 17, 11, 14, 0.55, 2.5)],
    sidecar: () => [66, box(3, 5, 36, 38, 0.25, 5) + line("M11 16H31M11 24H25", 2.4, { o: 0.7 }) + line("M39 24H46", 2.4) + box(46, 14, 17, 20, 0.95, 4)],
    pipeline: () => [86, list(3, (i) => area(`M${2 + i * 27} 10h18l11 14l-11 14h-18l10-14z`, [0.45, 0.7, 1][i]))],
    zones: () => [84, box(2, 3, 80, 42, 0.05, 6, GREY, "4 4.5") + [[9, 0.9], [46, 0.5]].map(([x, o]) => box(x, 10, 29, 28, 0.14, 4) + cell(x + 5, 16, 8, 16, o) + cell(x + 16, 16, 8, 16, o)).join("")],
    split: () => [80, area("M3 13H24C40 13 40 6 56 6H77V21H56C42 21 42 29 24 29H3z", 0.85) + line("M3 33H24C42 33 42 41 57 41H71", 3.4, { c: GREY }) + head(72, 41, 0, GREY)],
    warp: () => [84, list(8, (i) => { const off = [2, 5, 6].includes(i), x = n(5.7 + i * 10.4); return line(`M${x} 4V37`, 2.8, { c: off ? DIM : HUE, o: off ? 0.8 : 0 }) + head(x, 39, 90, off ? DIM : HUE); })],
    intervals: () => [84, cell(28, 3, 24, 37, 0.18) + [[4, 6, 48], [28, 17, 38], [16, 28, 36]].map(([x, y, w], i) => cell(x, y, w, 7, [1, 0.7, 0.45][i], 3.5)).join("") + line("M3 43.5H81", 2, { c: DIM })],
    threads: () => [54, [9, 27, 45].map((x, i) => line(`M${x} 3c9 7-9 14 0 21s-9 14 0 21`, 3.2, { o: [0.5, 1, 0.7][i] })).join("")],
    lanes: () => [80, [[2, 46, 1], [16, 60, 0.6], [8, 34, 0.8], [26, 52, 0.45]].map(([x, w, o], i) => cell(x, 3.5 + i * 11, w, 7.5, o, 3.75)).join("")],
    handshake: () => [60, line("M7 3V45M53 3V45", 2.4, { c: GREY }) + line("M7 8L46 14M53 21L14 27M7 34L46 40", 2.4) + head(47, 14.2, 9) + head(13, 27.2, 171) + head(47, 40.2, 9)],
    chunks: () => [48, line("M7 14V3H31L41 12V14", 2) + area("M7 3H31L41 12V14H7z", 0.3) + box(7, 18.5, 34, 11, 0.85) + box(7, 34.5, 34, 11, 0.3) + line("M13 9.5H24M13 40H33", 2, { o: 0.8 }) + line("M13 24H30", 2, { c: "#000" })],
    tokenbucket: () => [56, area("M9 18H47L41.5 45H14.5z", 0.2) + line("M7 18H49M9 18L14.5 45H41.5L47 18", 2.4) + [[21, 38], [30, 38], [38.5, 38], [25.5, 29.5], [34.5, 29.5]].map(([x, y]) => dot(x, y, 3.9, HUE)).join("") + dot(28, 6, 4.4, HUE) + line("M20 4v5M36 4v5", 1.8, { o: 0.5 })],
    timeline: () => [92, line("M3 24H82", 2.4, { c: DIM }) + head(85, 24, 0, DIM) + [8, 26, 44].map((x) => dot(x, 24, 4.8) + line(`M${x} 12v5`, 2, { c: DIM })).join("") + dot(64, 24, 7.5, HUE) + line("M64 8v5", 2.2)],

    // numbers and curves
    bars: () => [54, [[14, 0.5], [38, 1], [26, 0.75], [19, 0.6], [10, 0.45]].map(([h, o], i) => cell(3 + i * 10, 43 - h, 7.6, h, o)).join("") + line("M2 45.5H52", 2, { c: DIM })],
    rise: () => [56, axes + area("M8 39C28 38 42 28 47 9V39z", 0.2) + line("M8 39C28 38 42 28 47 9", 3) + dot(47, 8, 4.5, HUE)],
    fall: () => [56, axes + area("M9 6C13 27 26 35 48 36.5V39H9z", 0.2) + line("M9 6C13 27 26 35 48 36.5", 3) + dot(48, 36.5, 4.5, HUE)],
    bell: () => [68, area("M4 41C22 41 23 7 34 7S46 41 64 41z", 0.26) + line("M4 41C22 41 23 7 34 7S46 41 64 41", 3) + line("M34 14V40", 1.8, { dash: "1 5" }) + line("M2 45.5H66", 2, { c: DIM })],
    points: () => [66, area(circle(18, 15, 13.5), 0.14) + line(circle(18, 15, 13.5), 1.6, { dash: "2 4.3" }) + [[11, 13], [18, 8], [18, 17], [26, 14], [14, 21]].map(([x, y]) => dot(x, y, 3.2, HUE)).join("") + [[45, 8], [54, 13], [46, 18], [60, 6]].map(([x, y]) => dot(x, y, 3.2)).join("") + [[36, 35], [44, 41], [46, 32], [54, 37], [37, 44]].map(([x, y]) => dot(x, y, 3.2, DIM)).join("")],
    descent: () => [64, line("M4 5C12 55 50 55 60 5", 3, { c: GREY }) + line("M20 17Q24 26 29 30", 2, { dash: "1 4.5" }) + dot(15, 13.5, 6.5, HUE) + head(31, 31.5, 40)],
    quant: () => [64, line("M4 43C26 43 34 5 60 5", 2.4, { c: GREY }) + line("M4 41H17V32H27V22H37V12H48V5H60", 3)],
    noise: () => [96, list(8, (c) => list(4, (r) => { const off = Math.max(0, 5 - c), a = Math.sin(c * 12.9 + r * 78.2) * 1.5, b = Math.sin(c * 39.3 + r * 11.1) * 1.5; return dot(9 + c * 11.4 + a * off, 6.5 + r * 11.7 + (r % 3 ? b : Math.abs(b) * (r ? -1 : 1)) * off, c < 3 ? 2.4 : c < 5 ? 3 : 3.8, c < 3 ? GREY : HUE); }))],
    join: () => [68, area(circle(24, 24, 20), 0.2) + area(circle(44, 24, 20), 0.2) + area("M34 6.7A20 20 0 0 1 34 41.3A20 20 0 0 1 34 6.7z", 0.9) + line(circle(24, 24, 20) + circle(44, 24, 20), 2)],
    orderbook: () => [80, [16, 34, 25, 12].map((w, i) => cell(38 - w, 2.5 + i * 11.4, w, 9, [0.6, 1, 0.8, 0.5][i])).join("") + [28, 13, 20, 34].map((w, i) => cell(42, 2.5 + i * 11.4, w, 9, 0.75, 2, GREY)).join("")],
    candles: () => [72, [[9, 20, 34, 14, 43, 0], [23, 14, 29, 8, 36, 1], [37, 18, 32, 12, 40, 0], [51, 9, 24, 4, 30, 1], [65, 6, 16, 2, 23, 1]].map(([x, top, foot, high, low, up]) => line(`M${x} ${high}V${low}`, 2, { c: up ? HUE : GREY }) + cell(x - 4.5, top, 9, foot - top, 1, 1.5, up ? HUE : GREY)).join("")],
    ledger: () => [68, line("M3 9H65M34 9V45", 2.6) + [[8, 18, 0.95], [8, 27, 0.6]].map(([x, y, o], i) => cell(x, y, [20, 14][i], 5.4, o)).join("") + [[40, 18, 13], [40, 27, 20], [40, 36, 10]].map(([x, y, w]) => cell(x, y, w, 5.4, 0.8, 2, GREY)).join("")],
  };

  // Rows that leave the top and the foot of the canvas empty: [first line, height].
  const LOW = { queue: [13, 22], chain: [14, 20], vector: [12, 24], array: [12, 24], slots: [9, 30], window: [8, 32], tokens: [8, 32], timeline: [6, 36], service: [7, 34], pointer: [11, 26] };

  window.DIA_scene = (name) => {
    if (!Object.hasOwn(SCENES, name)) return null;
    const [w, body] = SCENES[name](), [y, h] = LOW[name] || [0, 48];
    return { w, h, box: `0 ${y} ${w} ${h}`, body };
  };
  DIA_scene.names = Object.keys(SCENES);
})();
