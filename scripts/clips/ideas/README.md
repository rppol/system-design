# Clip ideas

Each `SECTION.md` file lists ideas for the short reader clips of that section. The entries follow the pages of the section.

- Strength A: the page is hard to understand without the clip. Only these ideas become clips.
- Strength B: the clip helps, but the page works without it.
- Stills: diagrams that the page does not have.
- Page faults: claims that looked wrong to the reader of the page. Nobody checked them against a source, so check one before you correct a page.

`dropped.md` holds the ideas that a writer rejected, with the reason. `WRITE.md` is the syntax guide for a `.clip` script.

## Continue the work

1. Run `python3 scripts/clips/ideas/left.py SECTION`. It prints the A ideas that have no clip and no line in `dropped.md`.
2. Read the entry of the idea in `SECTION.md`, then the page.
3. Write `src/main/java/com/rutik/systemdesign/SECTION/clips/NAME.clip`, and put `<!-- clip NAME -->` in the page.
4. Run `node scripts/build_clips.mjs PATH/NAME.clip --sheets DIR`. Look at each frame in the contact sheet.
5. Get two reviews, one of the facts and one of the picture. The writer and the two reviewers must be three different people or agents.
6. Record both reviews with `node scripts/clips/reviews.mjs`. The strict build fails on a clip that has no review.

If you reject an idea, add `NAME | reason` to `dropped.md`.
