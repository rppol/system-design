// Reads the lines of a clip script: { n, verb, args, text }. The build uses it in node, the compiler in the page.
globalThis.CLIP_lines = (src) => src.split("\n").flatMap((raw, i) => {
  const line = raw.trim(), n = i + 1;
  if (!line || line.startsWith("//")) return [];
  if (/^[#>] /.test(line)) return [{ n, verb: line[0], args: [], text: line.slice(2).trim() }];
  const [verb, ...args] = [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => (m[1] === undefined ? m[2] : { text: m[1] }));
  return [{ n, verb: verb.text ?? verb, args, text: line.replace(/^\S+\s*/, "") }];
});
// Lines for the checks. They draw nothing.
globalThis.CLIP_NOTES = ["writer", "page", "quote", "math", "example"];
