# Clip writer brief

A clip explains one idea of one page with moving parts and short captions. You write a text file, and the build draws it.

- Script: `SECTION/clips/NAME.clip`. No other clip in the repo has the same name.
- Marker: `<!-- clip NAME -->` alone in its line of the page, with an empty line above it.
- To replace a diagram, put `<!-- clip NAME instead -->` directly above its fence and keep the fence. Every label, number and link of the diagram must be in the clip.

## Complete example

```
# Two pointers: find two numbers that add up to 3
writer clips-07
page cs_fundamentals/dsa_patterns/two_pointers.md
stage 1 1.95 88
a cells 1,0.95 blue "-4 -1 0 1 2 3" side=40 "sorted numbers"
L mark a[0] orange hidden "left"
R mark a[5] green hidden "right"
s text 1,1.9 "6 numbers make 15 pairs"
r text 1,2.2 ""

> Find a pair with the sum 3. There are 15 pairs to try.
quote [ -4, -1,  0,  1,  2,  3 ]
math 6 * 5 / 2 = 15
expect 6 a blue

> The numbers are in order. Start with the smallest and the largest: sum -1.
quote L=0, R=5 -> sum = -1 (too small) -> L++
show L+R
paint a[0] orange
paint a[5] green
set s "-4 + 3 = -1"

> -4 + 3 is too small, and 3 is the largest number. So drop -4. Next sum: 2.
quote L=1, R=5 -> sum =  2 (too small) -> L++
quote need a bigger sum -> move left pointer right
quote need a smaller sum -> move right pointer left
set s ""
set r "too small: move the left mark, too large: the right"
dim a[0]
move L a[1]
then paint a[1] orange
set s "-1 + 3 = 2"
expect 1 a orange "-1"

> -1 + 3 is too small too. So drop -1 for the same reason. Next sum: 3.
quote L=2, R=5 -> sum =  3 (== target) -> record, move both
set s ""
dim a[1]
move L a[2]
then paint a[2] orange
set s "0 + 3 = 3"
expect 1 a orange "0"

> Found after 3 checks. Each miss removed one number for good.
quote -> sum =  3 (== target) -> record
paint a[2]+a[5] gold
set s "0 + 3 = 3, found with 3 checks"
set r ""
expect 2 a gold
```

## Syntax

`stage COLUMNS ROWS HEIGHT` sets the grid. The stage is 360 wide. Then come the objects, one in each line: `NAME KIND PLACE`, a colour, `hidden`, options, and texts in quotes. `>` starts a step, and `then` starts a motion when the one before it lands. `then` alone is a pause. You never write a time.

| Kind | Options and texts |
|---|---|
| picture (`server`, `pod`, `clock`, `logos:redis`) | `h=42` `beside` "name" "detail" |
| `cells` | `side=` `tall=` `below` "1 2 _\|3 4 5" "label". `_` is an empty cell, `\|` starts a row |
| `value`, `dot`, `mark`, `text` | "text". `text` also takes `left` or `right` |
| `bar` | `w=` and a share such as `5/18`, "name" "value" |
| `ring`, `arc` | ring: `r=84` "0". arc: place `R:210..250` |
| `plot`, `curve` | plot: `w=` `h=` `x=0..15` `y=0..62` `tick=1` "x axis" "y axis". curve: place `P`, "0,10 1,20" or "x*x" |

Places: `2,1` on the grid, `a[2]` or `t[1,0]` a cell, `R:210` degrees on a ring, `P:3,8` a value on a plot. `a+b` joins objects, and `a[0..4]` is a range.

| Verb | Use |
|---|---|
| `show A [from B]`, `hide A`, `dim A` | `show` also brings a dim part back |
| `move A PLACE [trail]`, `trace LINE`, `follow DOT CURVE` | `trail` leaves the way behind |
| `send A B "text" COLOUR` | A message. `lost` stops it half way, `late` holds it until `arrive A B`, `wait` keeps it at B until B answers. Without a text it runs along the link from A to B, and the link stays |
| `link A B "text"`, `unlink A B` | A line that stays |
| `set A "text"`, `name A "text"`, `count A 5..11 "# pairs"` | Changes a text |
| `paint A COLOUR`, `fill BAR 7/18`, `fail A`, `heal A` | Changes a state |
| `expect 6 k red "KV"` | At the end of the step the picture must have 6 such parts in full strength |

## Sources of facts

- `page PATH` names the page, and `quote TEXT` copies a part of it. Each step needs one quote or more. Bold, code marks and line breaks do not matter.
- Every number in the title, a caption or the picture needs a source: a quote, `math 5 + 6 = 11`, or `example 160 220 wait times inside the 150 to 300 ms of the page`.
- When a caption has a count, add `expect`.
- If the page is wrong or contradicts itself, stop and report it. Do not write around it.

## Script rules

- One idea: the problem, the idea in motion, the result. Two ideas make two clips. There is no time limit.
- A caption has 80 characters or less. It says why, and it explains a term at first use. The pictures and the captions must tell the same story.
- One path or part keeps one colour in the whole clip, bars included. Red means a fault, and green means a good answer.
- A result shows after the thing that brings it. Put `set` and `paint` of the target in a `then` line below the `send` or the `move`. The build refuses a label, an ID or a colour that comes earlier.
- The marks, the sum and the caption must agree in every frame. Clear the old value when the mark leaves, and set the new value when it lands. The caption must be true from the first frame to the last.
- When a fact is true for one variant only, name the variant: "TCP Reno adds one packet", "An NVIDIA GPU runs 32 threads".
- An arrow that must stay for more than one step is a `link`. The line of a `send` goes away at the next step.
- A new thing is a new object. A pod does not change its version, and a message does not vanish.
- If you go back in time, say so: "Go back." or "Start again".
- When a rule is one of several, write "one fix" and not "the fix". Say "in this example" for a value that you chose.
- The last frame holds the takeaway, because the reader sees it before the first play.

## Check your clip

1. Run `node scripts/build_clips.mjs PATH/NAME.clip --sheets DIR`. A fault names the file, the line and the reason.
2. Read the hints below the result. More than eight steps can mean two ideas. A step where only colour and text change can be a weak step.
3. Look at every frame of the contact sheet. Compare each caption with its END frame.
4. Run `node scripts/build_clips.mjs` to check the marker.

## Reviews

`writer NAME` is your agent name. You never review your own clip. One reviewer checks the facts and another one views the frames. `scripts/clips/reviews.json` keeps both verdicts with a hash of the script. A clip ships only when both say "right", so each change to the script needs both reviews again. Do not edit that file.

A reviewer runs `node scripts/clips/reviews.mjs give facts 30 > BATCH` (or `give view`), writes a verdict after each line, and runs `take facts BATCH RESULT by=REVIEWER`. The command refuses a result that misses a clip or names one twice.

## MORE SYNTAX NOTES
- `show` does nothing on a curve that is hidden: use `trace`.
- The label of a `send` must be shorter than its line; on a short line put the words beside it.
- Near 100 tracks: use one `cells` object for a row of boxes, not many boxes.
