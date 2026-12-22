// The checks of a clip script that need no picture: its quotes stand in the page, and each number has a source.
import "./lines.js";

const flat = (s) => s.replace(/<br\s*\/?>/g, " ").replace(/[*`]/g, "").replace(/\s+/g, " ").trim();
const SHORTEST = 12;

// Returns { faults: [{ line, why }], title, writer, steps, own }. `page` gives the text of a page, or null.
export function checkFacts(src, page) {
  const faults = [], known = new Set(), shown = [], steps = [], own = [], said = { title: "", writer: "" };
  let text = null;
  const fault = (line, why) => faults.push({ line, why });
  const show = (line, words) => shown.push(...numbers(words).map((value) => ({ line, value })));

  const NOTES = {
    writer(n, words) { said.writer = words; },
    page(n, path) {
      text = page(path);
      if (text === null) fault(n, `no page "${path}". Write the path from the folder of the sections`);
      text = text && flat(text);
    },
    quote(n, words) {
      const quote = flat(words);
      numbers(quote).forEach((v) => known.add(v));
      if (steps.length) steps.at(-1).quotes++;
      if (quote.length < SHORTEST) fault(n, `the quote is shorter than ${SHORTEST} characters`);
      else if (text === null) fault(n, "a quote needs a page line above it");
      else if (text && !text.includes(quote)) fault(n, `not in the page: "${quote}"`);
    },
    math(n, words) {
      const why = wrongSum(words);
      if (why) fault(n, why);
      numbers(words).forEach((v) => known.add(v));
      own.push(`${n}: math ${words}`);
    },
    example(n, words) {
      const [values, reason] = words.match(/^([-\d.,\s]+)\s(\D.*)$/)?.slice(1) || [], [from, to] = values?.match(/^(\d+)\.\.(\d+)$/)?.slice(1).map(Number) || [];
      if (!values || reason.split(" ").length < 3) return fault(n, "example needs its numbers and then the reason, such as: example 160 220 wait times inside the 150 to 300 ms of the page");
      (to ? Array.from({ length: to - from + 1 }, (_, i) => String(from + i)) : numbers(values)).forEach((v) => known.add(v));
      own.push(`${n}: example ${words}`);
    },
  };

  for (const { n, verb, args, text: words } of CLIP_lines(src)) {
    if (NOTES[verb]) { NOTES[verb](n, words); continue; }
    if (verb === "#") { said.title = words; show(n, words); continue; }
    if (verb === ">") { steps.push({ line: n, text: words, quotes: 0, verbs: new Set() }); show(n, words); continue; }
    if (args[0] !== "curve") args.filter((a) => a.text).forEach((a) => show(n, a.text));   // the points of a curve are a drawing
    if (steps.length) steps.at(-1).verbs.add(verb === "then" ? String(args[0] ?? "then") : verb);
    const range = [verb, args[0]].includes("count") && args.find((a) => /^\d+\.\.\d+$/.test(a));
    if (range) show(n, range.replace("..", " "));
  }

  if (!said.writer) fault(1, "a clip names its writer: writer NAME");
  for (const s of steps) if (!s.quotes) fault(s.line, "this step has no quote from the page");
  for (const { line, value } of shown) if (!known.has(value)) fault(line, `the number ${value} is in no quote, math or example line`);
  return { faults, ...said, steps, own };
}

// "65,536" is 65536 and "1.0000" is 1. A digit after a letter belongs to a name, such as v1. The minus of "0-15" and "(2)-3" is not a sign.
const SIZE = /\d+(?:,\d{3})*(?:\.\d+)?/.source;
const NUMBER = new RegExp(`(?<![\\p{L}\\d_.)])-${SIZE}|(?<![\\p{L}\\d_.])${SIZE}`, "gu");
export const numbers = (words) => [...words.replace(/\u2212/g, "-").matchAll(NUMBER)].map(([v]) => String(+v.replace(/,/g, "")));

// "5 + 6 + 7 = 18": both sides must agree to half a unit of the last decimal of the result.
function wrongSum(words) {
  const [, left, right] = words.match(/^(.+?)=\s*(-?[\d.,]+)%?$/) || [];
  if (!right || !/[-+*/%^]|mod/.test(left.trim().slice(1))) return "math needs a sum and its result, such as: math 5 + 6 + 7 = 18";
  const sum = left.replace(/(?<=\d),(?=\d{3})/g, "").replace(/\bmod\b/g, "%").replace(/\^/g, "**").replace(/\bfloor\b/g, "Math.floor");
  if (/[^\d.+\-*/%() ]/.test(sum.replaceAll("Math.floor", ""))) return `math can use + - * / ^ mod floor and brackets, not "${left.trim()}"`;
  let got;
  try { got = Function(`"use strict";return ${sum}`)(); } catch { return `"${left.trim()}" is not a sum`; }
  const want = +right.replace(/,/g, ""), slack = 0.5 * 10 ** -(right.split(".")[1]?.length || 0);
  return Math.abs(got - want) <= slack + 1e-9 ? "" : `${left.trim()} is ${+got.toFixed(4)}, not ${right}`;
}
