import { test } from "node:test";
import assert from "node:assert/strict";
import { checkFacts, numbers } from "../facts.mjs";

const PAGE = "The **quorum** is `floor(5/2) + 1`\nand a leader needs 3 votes of 5 servers.<br/>A timeout is 150-300 ms.";
const page = (path) => (path === "hld/raft.md" ? PAGE : null);
const GOOD = `# Raft: who leads?
writer w1
page hld/raft.md
example 160 a wait time inside the range of the page
a server 1,1 "A" "waits 160 ms"
> A leader needs 3 votes of 5.
quote a leader needs 3 votes of 5 servers. A timeout
set a "3 of 5"
> So 3 is a majority.
quote quorum is floor(5/2) + 1 and a leader
math floor(5/2) + 1 = 3`;
const whys = (src) => checkFacts(src, page).faults.map((f) => `${f.line}: ${f.why}`).join("\n");

test("a clip with quotes and sources passes, and markup in the page does not matter", () => assert.equal(whys(GOOD), ""));

const BROKEN = {
  "a quote that is not in the page": [["3 votes of 5 servers. A", "4 votes of 5 servers. A"], /^7: not in the page/m],
  "a quote that says nothing": [["quote quorum is floor(5/2) + 1 and a leader", "quote quorum"], /^10: the quote is shorter/m],
  "a step without a quote": [["quote quorum is floor(5/2) + 1 and a leader\n", ""], /^9: this step has no quote/m],
  "a page that does not exist": [["hld/raft.md", "hld/rafts.md"], /^3: no page/m],
  "a clip without a page": [["page hld/raft.md\n", ""], /^6: a quote needs a page/m],
  "a clip without a writer": [["writer w1\n", ""], /^1: a clip names its writer/m],
  "a number of nobody in a caption": [["So 3 is", "So 4 is"], /^9: the number 4 is in no quote/m],
  "a number of nobody in the title": [["who leads?", "7 leaders?"], /^1: the number 7/m],
  "a number of nobody in the picture": [['"waits 160 ms"', '"waits 170 ms"'], /^5: the number 170/m],
  "a number of nobody at the end of a count": [['set a "3 of 5"', 'count a 3..9 "# votes"'], /^8: the number 9/m],
  "a wrong sum": [["+ 1 = 3", "+ 1 = 4"], /^11: .* is 3, not 4/m],
  "a sum that is no sum": [["math floor(5/2) + 1 = 3", "math 3 = 3"], /^11: math needs a sum/m],
  "code in a sum": [["math floor(5/2) + 1 = 3", "math process.exit() + 1 = 3"], /^11: math can use/m],
  "an example without a reason": [["example 160 a wait time inside the range of the page", "example 160 wait"], /^4: example needs/m],
};
for (const [name, [[from, to], why]] of Object.entries(BROKEN)) test(`refused: ${name}`, () => {
  assert.ok(GOOD.includes(from));
  assert.match(whys(GOOD.replace(from, to)), why);
});

test("numbers reads signs, ranges, thousands and names", () => {
  const cases = { "-4 + 3 = -1": "-4,3,-1", "lanes 0-15": "0,15", "65,536 bytes": "65536", "1.0000": "1", "v1 and K2": "", "5000-7-2": "5000,7,2", "150–300ms": "150,300", "99.9%": "99.9" };
  for (const [words, want] of Object.entries(cases)) assert.equal(numbers(words).join(), want, words);
});
