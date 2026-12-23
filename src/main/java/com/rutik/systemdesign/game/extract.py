#!/usr/bin/env python3
"""
extract.py - Build the game's question bank from the repo's Markdown.

Walks every sibling content section (java/, hld/, llm/, ...), parses the
"## 12. Interview Questions" Q&A blocks out of every module page AND its
deep-dive sub-files (e.g. llm/advanced_rag/graph_rag.md), and emits per-section
question files the static game loads. Case studies are excluded. No third-party deps.

Sub-files are grouped under their parent directory's module, so all of
advanced_rag/*.md count toward the "Advanced Rag" topic in the picker.

Q&A format handled (all four variants seen in the repo):
    **Q1: full question text?**          <- numbered, question inside the bold
    **Q1:** full question text?          <- numbered, only the label is bold
    **Q: full question text?**           <- unnumbered "Q:" label (ml/)
    **full question text?**              <- no Q marker, whole question bold (database/, backend/, llm/)
Strategy: scope to the interview-questions section(s) (every heading matching
INTERVIEW_HDR is unioned in file order), then treat any fully-bold line (or
**Q...:** line) as a question and the plain paragraph(s) beneath it as the
answer. This keys on the template's structure, not on the inconsistent
surface "Q" convention.

MCQ construction:
    correct option   = the authored **Short:** line, else the answer's first
                       sentence trimmed to SHORT_MAX (make_short)
    3 distractors    = other questions' options, same module first, widening to
                       the section, ranked by IDF-weighted overlap
Case studies are excluded from the main bank and written to case_questions/.

Run from anywhere; paths are resolved relative to this file.
"""

import hashlib
import json
import math
import os
import random
import re
import sys
from datetime import datetime, timezone

from build_common import (
    BASE_DIR,
    GAME_DIR,
    SHORT_MAX,
    SHORT_MIN,
    SKIP_PATH_PARTS,
    SKIP_SECTIONS,
    STUDY_ORDER_RE,
    STUDY_PATHS_RE,
    _section_arrays,
)
# The technology bank and index moved to build_tech.py on 2026-07-31 -- this file builds
# the QUESTION bank and nothing else. in_tech_bank is imported because the Q&A walk below
# must skip the bank directory by exact path; the other two are called once each in main().
from build_tech import build_tech_bank, build_tech_index, in_tech_bank
from build_career import build_career

OUT_DIR = os.path.join(GAME_DIR, "questions")  # per-section files + index.json



# The case-studies learning-path INDEX inside <section>/case_studies/. Named for its
# folder like every other page since 2026-07-30 (it was case_studies/README.md). It
# carries the tier markers AND the curated order, and it is not itself a case study.
CS_INDEX_NAME = "case_studies.md"


# An AUTHORED one-line summary, written directly under the question:
#
#     **Q: <question>?**
#     **Short:** <one self-contained sentence>
#
#     <the full answer, unchanged>
#
# When present it becomes the MCQ option instead of the make_short() derivation,
# which trims a long first sentence at a clause boundary and mangles answers that
# open with a code fence. It is stripped from the answer text, so answerFull never
# contains it and the post-answer reveal is unaffected; the reader hides the line
# behind a toggle. Files without one keep working unchanged -- this is a per-Q&A
# opt-in, so the migration can run section by section.
SHORT_LABEL = re.compile(r"^\*\*Short:\*\*\s*(.+?)\s*$", re.I)

# Authored shorts outside [SHORT_MIN, SHORT_MAX], collected so --strict can fail
# the build. An unbounded authored line is worse than the fallback it replaced.
SHORT_VIOLATIONS = []

# --- lexical model for picking RELATED distractors (no ML deps) ---
TOKEN_RE = re.compile(r"[a-z0-9]+")
STOPWORDS = frozenset("""
a an and the of to in for on with is are be by as at it its this that these those or
not no if then else when while do does done can could should would may might will
you your they them their we our he she his her from into over under than so such
each per via use used using uses what why how which who whom where whose
between within across about after before during because both either neither only also
more most less least very much many few some any all one two three first second
data system systems model models value values case cases example examples type types
""".split())


def tokenize(text):
    return [t for t in TOKEN_RE.findall(text.lower()) if len(t) > 2 and t not in STOPWORDS]

# Abbreviations that must NOT end a sentence during first-sentence splitting.
ABBREV = {
    "e.g.", "i.e.", "etc.", "vs.", "approx.", "cf.", "al.", "Inc.", "Ltd.",
    "Dr.", "Mr.", "Ms.", "no.", "No.", "fig.", "Fig.", "eq.", "Eq.",
}

# A numbered Q label at the very start, e.g. "**Q1:", "**Q12.", "**Q:".
Q_LABEL = re.compile(r"^\*\*Q\s*(\d*)\s*[:.]")
# A line that is entirely wrapped in bold, e.g. "**...question?**" (optional trailing :).
FULLY_BOLD = re.compile(r"^\*\*.+\*\*[:.]?$")
# Detects the interview-questions section header (number may vary; match by title).
INTERVIEW_HDR = re.compile(r"^##\s+.*interview\s+q", re.IGNORECASE)
# Case studies (11-section principal template) hold their Q&As under "Interview
# Discussion Points" and/or "Additional Interview Questions" — match both. Used
# ONLY for the separate case-study reader-quiz pool, never the main bank.
CASE_HDR = re.compile(r"^##\s+.*interview\s+(?:q|discussion)", re.IGNORECASE)


def is_question_line(stripped):
    """True if a line inside the interview section starts a question heading
    (single-line bold, Q-label, or an opening bold that wraps to later lines)."""
    if not stripped.startswith("**"):
        return False
    if Q_LABEL.match(stripped) or FULLY_BOLD.match(stripped):
        return True
    return stripped.count("**") == 1  # opening bold not closed on this line -> wraps


def strip_markdown(text):
    """Reduce inline Markdown to readable plain text for options/answers."""
    text = text.replace("\n", " ")
    text = re.sub(r"`([^`]*)`", r"\1", text)          # `code` -> code
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)  # [t](url) -> t
    text = text.replace("**", "").replace("__", "")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def md_inline(text, keep_bold):
    """Markdown-preserving reduction: keep inline `code` (and optionally **bold**),
    unwrap links to their text, collapse whitespace. The reader renders these."""
    text = text.replace("\n", " ")
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)  # [t](url) -> t
    if not keep_bold:
        text = text.replace("**", "").replace("__", "")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def clean_question(line):
    """Turn a raw Q line into just the question text."""
    line = line.strip()
    # Remove the bold markers, then the leading "Qn:" / "Qn." label.
    line = line.replace("**", "")
    line = re.sub(r"^Q\s*\d*\s*[:.]\s*", "", line)  # strip "Qn:" / "Q:" label if present
    return strip_markdown(line)


def clean_question_md(line):
    """Display variant of a Q line: drop the bold wrapper + Qn label, but keep
    inline `code`. (Question bold is just the Q&A wrapper, so it is not preserved.)"""
    line = line.strip().replace("**", "")
    line = re.sub(r"^Q\s*\d*\s*[:.]\s*", "", line)
    return md_inline(line, keep_bold=False)


def first_sentence(text):
    """Return the first sentence, guarding against abbreviation false splits."""
    # Candidate sentence ends: . ! ? followed by space + capital/backtick, or EOL.
    pos = 0
    while True:
        m = re.search(r"[.!?](?=\s|$)", text[pos:])
        if not m:
            return text.strip()
        end = pos + m.start() + 1
        candidate = text[:end].strip()
        # Did we stop right after a known abbreviation? If so, keep going.
        # Strip leading brackets/quotes so "(e.g." still matches "e.g.".
        last_word = candidate.split()[-1] if candidate.split() else ""
        last_word = last_word.lstrip("([{\"'“‘")
        if last_word in ABBREV or last_word.lower() in ABBREV or len(candidate) < 25:
            pos = end + 1
            if pos >= len(text):
                return text.strip()
            continue
        return candidate


def make_short(text):
    """Bounded MCQ option derived from the answer's first sentence. Never drops on
    length: an over-long first sentence is trimmed to a clean boundary at or below
    SHORT_MAX (prefer a clause delimiter; fall back to a word boundary + ellipsis).
    Short first sentences are returned as-is. Returns "" only for empty input."""
    s = first_sentence(text).strip()
    if len(s) <= SHORT_MAX:
        return s
    cut = s[:SHORT_MAX]
    for delim in ("; ", " — ", " – ", ": ", ", "):
        idx = cut.rfind(delim)
        if idx >= 80:                      # keep a substantive, self-contained clause
            return cut[:idx].rstrip(" ,;:—–")
    idx = cut.rfind(" ")
    return (cut[:idx] if idx >= 80 else cut).rstrip() + "…"


def parse_md(path, section, module, hdr=INTERVIEW_HDR, source_file=None):
    """Yield per-question dicts from one .md file (a module page or deep-dive
    sub-file). Each dict carries both the stripped text (used for ids, options,
    and distractors) and, when they differ, markdown-preserving display variants.

    source_file is module-relative, so a file in a sub-directory of the module
    (lld/creational/prototype/prototype.md) carries "prototype/prototype.md" and
    the reader still resolves module + "/" + sourceFile to the real path."""
    source_file = source_file or os.path.basename(path)
    with open(path, encoding="utf-8") as fh:
        lines = fh.readlines()
    n = len(lines)

    # Scope to the interview-questions section(s): a file may contain more than
    # one heading matching INTERVIEW_HDR (e.g. an answer-less "Common Interview
    # Questions" list before the real "## 12. Interview Q&As") -- collect Q&As
    # from ALL of them, in order. Sections with no bold Q lines contribute nothing.
    spans = []
    idx = 0
    while idx < n:
        if hdr.match(lines[idx]):
            start = idx + 1
            end = n
            for j in range(start, n):
                if lines[j].startswith("## "):
                    end = j
                    break
            spans.append((start, end))
            idx = end          # a matching "## " terminator is re-tested as a new span
        else:
            idx += 1
    if not spans:
        return []

    results = []
    running = 0
    for start, end in spans:
        i = start
        while i < end:
            stripped = lines[i].strip()
            if not is_question_line(stripped):
                i += 1
                continue
            running += 1
            m = Q_LABEL.match(stripped)
            q_index = int(m.group(1)) if (m and m.group(1)) else running

            # Gather the question text, joining lines if the bold question wraps.
            q_parts = [stripped]
            answer_first = ""        # any answer text trailing the closing ** on its line
            k = i                    # last line consumed by the question
            if stripped.count("**") < 2:   # opening ** not closed on this line -> wraps
                k = i + 1
                while k < end:
                    ln = lines[k].rstrip("\n")
                    if "**" in ln:           # this line closes the bold question
                        cut = ln.rfind("**")
                        q_parts.append(ln[:cut])
                        answer_first = ln[cut + 2:].strip()
                        break
                    q_parts.append(ln.strip())
                    k += 1
            q_joined = " ".join(p.strip() for p in q_parts)
            question = clean_question(q_joined)
            question_md = clean_question_md(q_joined)

            # Collect answer lines (after the question's closing line) until the next boundary.
            j = k + 1
            answer_lines = [answer_first] if answer_first else []
            while j < end:
                if is_question_line(lines[j].strip()) or lines[j].strip() == "---":
                    break
                if lines[j].startswith("<!-- clip "):    # for the reader only
                    j += 1
                    continue
                # Drop a leading blockquote marker. Some answers are written as a quoted
                # "say it like this" block; the lines are flattened into one string below,
                # so the marker could never render as a blockquote anyway -- it would only
                # leak a literal "> " into the MCQ option.
                answer_lines.append(re.sub(r"^\s*>\s?", "", lines[j]))
                j += 1

            # Pull out an authored "**Short:**" line. It must be the FIRST non-blank
            # line of the answer -- anywhere else it is prose that happens to start
            # that way, and swallowing it would silently delete content.
            authored_short = None
            for s_idx, s_ln in enumerate(answer_lines):
                if not s_ln.strip():
                    continue
                m_short = SHORT_LABEL.match(s_ln.strip())
                if m_short:
                    authored_short = m_short.group(1).strip()
                    answer_lines.pop(s_idx)
                break

            answer_raw = " ".join(answer_lines)
            answer_full = re.sub(r"^A\s*[:.]\s*", "", strip_markdown(answer_raw))  # drop a leading "A:" label
            answer_full_md = re.sub(r"^\*{0,2}A\s*[:.]\*{0,2}\s*", "", md_inline(answer_raw, keep_bold=True))
            i = j

            if not question or not answer_full:
                continue
            if authored_short:
                short = strip_markdown(authored_short)
                short_md = md_inline(authored_short, keep_bold=False)
                if not (SHORT_MIN <= len(short) <= SHORT_MAX):
                    SHORT_VIOLATIONS.append((path, question[:70], len(short)))
            else:
                short = make_short(answer_full)
                # Display variants: emitted only when they differ from the stripped text.
                short_md = first_sentence(answer_full_md)
                if strip_markdown(short_md) != short:    # sentence split disagreed -> can't align
                    short_md = None
            if not short:
                continue
            results.append({
                "section": section,
                "module": module,
                "sourceFile": source_file,
                "qIndex": q_index,
                "question": question,
                "questionMd": question_md if question_md != question else None,
                "answerFull": answer_full,
                "answerFullMd": answer_full_md if answer_full_md != answer_full else None,
                "answerShort": short,
                "answerShortMd": short_md if (short_md is not None and short_md != short) else None,
                "shortAuthored": bool(authored_short),
            })
    return results


def difficulty(q_index):
    if q_index <= 5:
        return "core"
    if q_index <= 10:
        return "intermediate"
    return "advanced"


def qid(module, question):
    """Content-stable id: hashes module + STRIPPED question text, so re-extracting
    after unrelated content edits does NOT orphan spaced-repetition state. Used for
    both a question's own id and the distractorIds pointing back to source questions."""
    h = hashlib.md5(f"{module}|{question}".encode("utf-8")).hexdigest()[:12]
    return f"{module}#{h}"


# --- wiring guard: STUDY_ORDER / STUDY_PATHS in app.js must cover the bank ---


# The interview subset is a DUAL-SOURCE list: it lives in app.js (STUDY_PATHS, which
# drives the game's Study Full/Interview toggle) and in each section README's
# "### Interview-Specific Path (N modules)" table (what a human reads). Nothing used to
# reconcile them, so either could drift silently -- a module added to one and forgotten in
# the other shows up in the game but not the docs, or vice versa, with a green build.
# TIERS: the curated paths are now per level. `senior` is what `interview` used to be;
# `principal` is a DIFFERENT cut, not senior-plus-extras. The legacy heading is still
# accepted so a section can migrate its README independently of the app.js data.
TIERS = ("senior", "principal")
README_TIER_RE = {
    "senior": re.compile(r"^###\s+(?:Senior|Interview-Specific)\s+Path\s*\((\d+)\s+modules?\)\s*$", re.M | re.I),
    "principal": re.compile(r"^###\s+Principal(?:/Staff)?\s+Path\s*\((\d+)\s+modules?\)\s*$", re.M | re.I),
}
README_LEGACY_RE = re.compile(r"^###\s+Interview-Specific Path\s*\((\d+)\s+modules?\)\s*$", re.M)
README_LINK_RE = re.compile(r"\[[^\]]+\]\(([^)#]+)\)")

# ---- generated tier tables -------------------------------------------------
# The section README's tier table used to be hand-maintained, which made it a THIRD
# source of path membership after the `<!-- study-paths -->` blocks and
# app.js. It drifted in 9 of 13 sections the first time the markers were re-curated
# -- including llm and ml, where the count stayed right and only the MEMBERS moved,
# which a count-only check waves through. It is generated now: `--write-paths`
# rewrites each block from the markers, and --strict fails when a block is stale.
# Rationale prose stays hand-written, but lives OUTSIDE the block and names no
# modules, so there is nothing left that can drift.
TIER_TITLE = {"senior": "Senior", "principal": "Principal"}
PATH_BLOCK_RE = {
    t: re.compile(r"^<!-- study-path-table " + t + r" -->\n.*?^<!-- /study-path-table -->",
                  re.M | re.S)
    for t in TIERS
}


def render_path_block(section, tier, cfg, order):
    """The exact generated block for one section+tier: marker, heading, table, marker.

    The `#` column is the module's position in the FULL path, not a re-numbering --
    so the gaps show at a glance which of the section's modules this tier skips.
    """
    arr = cfg.get(tier) or []
    fmap = cfg.get(tier + "Files") or {}
    seq = order.get(section, [])
    out = [f"<!-- study-path-table {tier} -->",
           f"### {TIER_TITLE[tier]} Path ({len(arr)} modules)",
           "",
           "| # | Module | Files |",
           "|---|--------|-------|"]
    for mod in arr:
        name = mod.split("/", 1)[1]
        pos = seq.index(mod) + 1 if mod in seq else "?"
        # absent from the Files map means the module has exactly one file: build_paths
        # only records an entry when `len(real) > 1`, i.e. when there was a choice
        n = len(fmap.get(mod) or [_module_page(mod)])
        # Link the module PAGE, not the directory. `[name](name/)` used to work only
        # because GitHub falls back to a README.md inside a folder; with the module page
        # renamed to <folder>.md there is no README to fall back to, so a bare directory
        # link now renders as a file listing.
        out.append(f"| {pos} | [{name}]({name}/{_module_page(mod)}) | "
                   f"{'module page only' if n == 1 else f'{n} files'} |")
    # The deferred list was hand-written and went stale the same way the table did --
    # every section that GAINED a module still listed it as deferred. It is exactly
    # `full - tier`, so generate it rather than maintain it.
    skipped = [m for m in seq if m not in set(arr)]
    if skipped:
        names = ", ".join(f"`{m.split('/', 1)[1]}`" for m in skipped)
        out += ["", f"**Not in this path** ({len(skipped)} of {len(seq)}): {names}"]
    out.append("<!-- /study-path-table -->")
    return "\n".join(out)


def write_path_tables(derived, order):
    """Fill every `<!-- study-path-table <tier> -->` block found in a section README.

    Only UPDATES blocks that already exist -- placement is an editorial decision, so
    adding a tier to a section means pasting the empty marker pair by hand once.
    Returns (files_changed, [complaint, ...])."""
    changed, problems = [], []
    for sec, cfg in sorted(derived.items()):
        rp = os.path.join(BASE_DIR, sec, "README.md")
        if not os.path.exists(rp):
            continue
        text = orig = open(rp, encoding="utf-8").read()
        for tier in TIERS:
            if not cfg.get(tier):
                continue
            m = PATH_BLOCK_RE[tier].search(text)
            if not m:
                problems.append(f"{sec}/README.md: no '<!-- study-path-table {tier} -->' block to fill")
                continue
            text = text[:m.start()] + render_path_block(sec, tier, cfg, order) + text[m.end():]
        if text != orig:
            open(rp, "w", encoding="utf-8").write(text)
            changed.append(f"{sec}/README.md")
    return changed, problems


def _readme_tier_path(section, tier):
    """(declared_count, [slug, ...]) from a section README's `### <Tier> Path (N modules)`
    TABLE, or None when that heading is absent.

    Only the table's Modules column is read. The prose that follows the table links
    modules too -- and in hld those are the modules DELIBERATELY EXCLUDED from the
    path -- so a section-wide link scan would invert the check's meaning.
    """
    path = os.path.join(BASE_DIR, section, "README.md")
    try:
        text = open(path, encoding="utf-8").read()
    except OSError:
        return None
    m = README_TIER_RE[tier].search(text)
    if not m:
        return None
    body = text[m.end():]
    nxt = re.search(r"^###?\s", body, re.M)     # table ends at the next heading
    if nxt:
        body = body[:nxt.start()]
    rows = [ln for ln in body.split("\n") if ln.startswith("|")]
    rows = [ln for ln in rows if not re.match(r"^\|[\s:|-]+\|", ln)][1:]  # drop separator, then header
    slugs = []
    for row in rows:
        cells = row.split("|")
        if len(cells) < 4:
            continue
        for target in README_LINK_RE.findall(cells[2]):
            # "http://"/"https://", NOT bare "http" -- backend/http_protocols is a real module
            if target.startswith(("../", "http://", "https://", "#")):
                continue
            slug = f"{section}/{target.strip().split('/')[0]}"
            if slug not in slugs:
                slugs.append(slug)
    return int(m.group(1)), slugs


# TIER BLOCK -- the single source of truth for curated-path membership and the file
# inventory: one `<!-- study-paths -->` block in <section>/README.md (format in
# _section_inventory). ORDER still comes from STUDY_ORDER in app.js. The block says
# WHETHER, never WHERE.
TIER_MARK = re.compile(r"^<!--\s*study-paths\s*\n(.*?)^-->\s*$", re.M | re.S)
TIER_LINE = re.compile(r"^\s*([a-z]+)\s*:\s*(.+?)\s*$", re.M)


AREA_HDR = re.compile(r"^@([a-z][a-z0-9_]*)(?:\s+(\S.*?))?\s*$")
AREA_TAG = re.compile(r"\s@(\S*)$")
AREA_IDS = re.compile(r"[a-z][a-z0-9_]*(?:,[a-z][a-z0-9_]*)*")


def _section_inventory(section):
    """_parse_inventory() of the ONE `<!-- study-paths -->` block in `<section>/README.md`."""
    path = os.path.join(BASE_DIR, section, "README.md")
    try:
        text = open(path, encoding="utf-8").read()
    except OSError:
        text = ""
    m = TIER_MARK.search(text)
    return _parse_inventory(m.group(1) if m else "")


def _parse_inventory(block):
    """(inv, areas, case_areas, problems) from a study-paths block body.

    inv is {module_key: {file: [tier, ...]}}, plus the pseudo-module `case_studies`.
    areas is [{id, label, modules: [module_key, ...]}] in header order; case_areas is
    {case_file: [area_id, ...]} for tagged case lines only.

    The section README is the single source of truth for BOTH the file inventory and tier
    membership. Content files carry no structural metadata: a deep-dive sub-file holds its
    topic and nothing else. Format is indentation-based --

        supervised_learning
          supervised_learning.md   senior
          decision_trees.md        senior
          bayesian_methods.md      -

    -- so a module line sits at column 0 and each of its files is indented, followed by
    the tiers that file belongs to or `-` for Full path only. A column-0 `@id  Label`
    line opens an area that owns every module stanza below it until the next header. A
    case_studies file line may end with `@id[,id...]`. Untagged cases are shared.
    """
    out, areas, case_areas, problems = {}, [], {}, []
    owner, cur, area = {}, None, None
    for raw in block.split("\n"):
        if not raw.strip():
            continue
        if raw[0].isspace():
            if cur is None:                      # an indented line before any module: the
                continue                         # header prose, which is documentation
            line = raw.strip()
            tag = AREA_TAG.search(line)
            if tag:
                line = line[:tag.start()].strip()
            parts = line.rsplit("  ", 1)
            if len(parts) == 1:
                fn, tiers = parts[0].strip(), ""
            else:
                fn, tiers = parts[0].strip(), parts[1].strip()
            out[cur][fn] = [t.strip() for t in tiers.split(",")
                            if t.strip() and t.strip() in TIERS]
            if "@" in raw:
                ids = tag.group(1) if tag else ""
                if cur != "case_studies":
                    problems.append(f"'{fn}' under '{cur}' carries an area tag -- only "
                                    f"case_studies lines take one")
                elif not AREA_IDS.fullmatch(ids):
                    problems.append(f"case_studies['{fn}']: malformed area tag '@{ids}'")
                else:
                    case_areas[fn] = ids.split(",")
        elif raw.startswith("@"):
            cur = None
            h = AREA_HDR.match(raw)
            if not h:
                problems.append(f"malformed area header '{raw.strip()}' -- use '@id  Label'")
                continue
            if any(a["id"] == h.group(1) for a in areas):
                problems.append(f"duplicate area id '{h.group(1)}'")
            if not h.group(2):
                problems.append(f"area header '@{h.group(1)}' has no label")
            area = {"id": h.group(1), "label": h.group(2) or "", "modules": []}
            areas.append(area)
        else:
            cur = raw.strip()
            out.setdefault(cur, {})
            if cur == "case_studies":
                continue
            aid = area["id"] if area else None
            if owner.setdefault(cur, aid) != aid:
                problems.append(f"module '{cur}' is under two area headers "
                                f"('{owner[cur]}' and '{aid}')")
            elif area and cur not in area["modules"]:
                area["modules"].append(cur)
    mods = [k for k in out if k != "case_studies"]
    if mods and not areas:
        problems.append("no area header -- every module stanza must sit under an "
                        "'@id  Label' line")
    elif areas:
        problems += [f"module '{k}' sits above the first area header"
                     for k in mods if owner[k] is None]
        problems += [f"area '{a['id']}' has no module" for a in areas if not a["modules"]]
        known = {a["id"] for a in areas}
        for fn, ids in case_areas.items():
            problems += [f"case_studies['{fn}']: unknown area '{i}'"
                         for i in ids if i not in known]
    return out, areas, case_areas, problems


def _module_page(module):
    """The module's own content page. Since 2026-07-30 a module page is named for its
    folder (llm/advanced_rag/advanced_rag.md), not README.md -- only the SECTION
    landing pages are still called README.md. The study-paths marker lives in this file
    and every tier must list it, so this is the one filename the tier machinery resolves
    by convention rather than by being told."""
    return os.path.basename(module.rstrip("/")) + ".md"


def build_paths_from_markers(order):
    """Derive {section: {senior, principal, seniorFiles, principalFiles, cases, areas,
    caseAreas}} from each section README's inventory block. A section is emitted when it
    has a tier or an area. Ordering is imposed by STUDY_ORDER, so the result is
    an ordered subset by construction and cannot drift out of order."""
    out, problems = {}, []
    for sec, mods in order.items():
        inv, areas, case_areas, parse_problems = _section_inventory(sec)
        problems += [f"{sec}/README.md study-paths: {p}" for p in parse_problems]
        cfg = {t: [] for t in TIERS}
        cfg.update({t + "Files": {} for t in TIERS})
        cfg["cases"] = {t: [] for t in TIERS}
        cfg["caseAreas"] = {}
        seen_keys = set()
        for mod in mods:
            key = mod.split("/", 1)[1]
            page = _module_page(mod)
            real = _module_sourcefiles(mod)
            if real is None:                       # module dir does not exist yet
                continue
            listed = inv.get(key)
            if listed is None:
                if real:
                    problems.append(f"{sec}/README.md study-paths: module '{key}' is in "
                                    f"STUDY_ORDER with {len(real)} file(s) on disk but is "
                                    f"absent from the inventory block")
                continue
            seen_keys.add(key)
            # the block IS the inventory, so both directions are errors
            for fn in sorted(set(listed) - real):
                problems.append(f"{sec}/README.md study-paths[{key}]: '{fn}' is listed but "
                                f"no such file exists")
            for fn in sorted(real - set(listed)):
                problems.append(f"{sec}/README.md study-paths[{key}]: '{fn}' exists on disk "
                                f"but is not listed -- every file a module owns must appear")
            for tier in TIERS:
                keep = [f for f in listed if tier in listed[f] and f in real]
                if not keep:
                    continue
                cfg[tier].append(mod)
                if page not in keep:
                    problems.append(f"{sec}/README.md study-paths[{key}]: '{page}' must "
                                    f"carry '{tier}' -- the module page is never optional "
                                    f"when any of its files is in a tier")
                if len(real) > 1:                  # only record when there is a choice
                    cfg[tier + "Files"][mod] = keep
        for key in sorted(set(inv) - seen_keys - {"case_studies"}):
            problems.append(f"{sec}/README.md study-paths: '{key}' is in the inventory "
                            f"block but not in STUDY_ORDER.{sec}")
        for fn, tiers in inv.get("case_studies", {}).items():
            rel = os.path.join(sec, "case_studies", fn)
            if any(p in CS_EXCLUDE_DIRS for p in rel.split(os.sep)):
                problems.append(f"{sec}/README.md study-paths[case_studies]: '{fn}' is under "
                                f"an excluded dir")
            elif not os.path.isfile(os.path.join(BASE_DIR, rel)):
                problems.append(f"{sec}/README.md study-paths[case_studies]: no such case "
                                f"study '{fn}'")
            else:
                for t in tiers:
                    cfg["cases"][t].append(rel)
                if fn in case_areas:
                    cfg["caseAreas"][rel] = case_areas[fn]
        cfg["areas"] = [{**a, "modules": [m for m in mods if m.split("/", 1)[1] in a["modules"]]}
                        for a in areas]
        if any(cfg[t] for t in TIERS) or areas:
            out[sec] = cfg
    return out, problems


def _module_sourcefiles(module):
    """Every sourceFile under a module, in the form extract.py emits (incl. nested
    `<pattern>/<pattern>.md`). None when the directory does not exist."""
    root = os.path.join(BASE_DIR, module)
    if not os.path.isdir(root):
        return None
    out = []
    for dp, dn, fs in os.walk(root):
        dn[:] = [d for d in dn if d not in SKIP_PATH_PARTS]
        out += [os.path.relpath(os.path.join(dp, f), root) for f in fs if f.endswith(".md")]
    return set(out)


def _tier_objects(body, key):
    """{section: {module: [sourceFile, ...]}} for a `<tier>Files` map, or {section: [paths]}
    for `cases`. These are OBJECTS, not arrays -- the ordered-subset logic must never see
    them, which is why they are parsed separately rather than by _section_arrays()."""
    out = {}
    for m in re.finditer(r"\n  ([a-z_]+):\s*\{", body):
        sec, i, depth = m.group(1), m.end() - 1, 0
        for j in range(i, len(body)):
            if body[j] == "{": depth += 1
            elif body[j] == "}":
                depth -= 1
                if depth == 0: break
        blob = body[i:j + 1]
        km = re.search(r"\b" + key + r":\s*\{", blob)
        if not km:
            continue
        k, d = km.end() - 1, 0
        for j2 in range(k, len(blob)):
            if blob[j2] == "{": d += 1
            elif blob[j2] == "}":
                d -= 1
                if d == 0: break
        inner, sub = blob[k:j2 + 1], {}
        for em in re.finditer(r'"([^"]+)":\s*\[(.*?)\]', inner, re.S):
            sub[em.group(1)] = re.findall(r'"([^"]+)"', em.group(2))
        out[sec] = sub
    return out


def check_wiring(questions, strict):
    """Fail (under --strict) if a bank module is missing from STUDY_ORDER, if a curated
    tier array stops being an ordered subset of its section's STUDY_ORDER, if a
    `<tier>Files` sub-file allowlist names something that does not exist, or if a section
    README's tier table disagrees with app.js.

    `senior` and `principal` are validated INDEPENDENTLY. The old guard unioned every slug
    array it found in a section, which is exactly what would false-fail once a second array
    exists (see the NOTE above STUDY_ORDER in app.js).

    Warn-only without --strict. Reads app.js as text (stdlib only)."""
    app = open(os.path.join(GAME_DIR, "app.js"), encoding="utf-8").read()
    errors, warns = [], []
    mo = STUDY_ORDER_RE.search(app)
    if not mo:
        errors.append("cannot locate the STUDY_ORDER literal in app.js -- guard cannot run")
    else:
        order = _section_arrays(mo.group(1))
        wired = {s for arr in order.values() for s in arr}
        counts = {}
        for q in questions:
            counts[q["module"]] = counts.get(q["module"], 0) + 1
        for mod in sorted(counts):
            if mod not in wired:
                errors.append(f"STUDY_ORDER gap: {mod} has {counts[mod]} questions but no entry (falls to the 9999 sort -- dead-last in Study)")
        for slug in sorted(wired):
            if counts.get(slug, 0) == 0:
                warns.append(f"STUDY_ORDER dead entry: {slug} extracted 0 questions (Q&A format broken?)")
        # Tier membership is DERIVED from the `<!-- study-paths -->` blocks, not read from a
        # literal in app.js. Ordering is imposed by STUDY_ORDER during derivation, so the
        # ordered-subset property holds by construction -- what remains worth checking is
        # that every block line names a real file and tier, that a curated module lists its page,
        # and that the section READMEs still describe what the blocks say.
        derived, _derive_problems = build_paths_from_markers(order)
        if derived:
            tier_arrays = {t: {s: c[t] for s, c in derived.items()} for t in TIERS}
            tier_files = {t: {s: c[t + "Files"] for s, c in derived.items()} for t in TIERS}
            cases_map = {s: c["cases"] for s, c in derived.items()}
            path_secs = sorted(derived)

            # a study-paths block naming a missing file, an unknown tier, or omitting
            # the module page is a silent no-op otherwise -- surface it
            errors.extend(_derive_problems)

            for sec in path_secs:
                o = order.get(sec, [])
                for tier in TIERS:
                    arr = tier_arrays[tier].get(sec)
                    # A section may declare no module at a tier. There is no path to
                    # document then, so do not demand a heading for it.
                    if not arr:
                        continue
                    # (1) each tier is an ordered subset of STUDY_ORDER, independently
                    bad = [x for x in arr if len(x.split("/")) != 2]
                    if bad:
                        errors.append(f"STUDY_PATHS.{sec}.{tier}: module id must be 2 segments: {bad}")
                    idxs = [o.index(x) if x in o else -1 for x in arr]
                    missing = [x for x, i in zip(arr, idxs) if i < 0]
                    if missing:
                        errors.append(f"STUDY_PATHS.{sec}.{tier} not a subset of STUDY_ORDER: {missing}")
                    elif idxs != sorted(idxs):
                        errors.append(f"STUDY_PATHS.{sec}.{tier} order deviates from STUDY_ORDER")

                    # (2-4) sub-file allowlist: keys in-tier, files real, module page present
                    fmap = tier_files[tier].get(sec, {})
                    for mod, lst in fmap.items():
                        if mod not in arr:
                            errors.append(f"STUDY_PATHS.{sec}.{tier}Files: '{mod}' is not in {tier}")
                        real = _module_sourcefiles(mod)
                        if real is None:
                            errors.append(f"STUDY_PATHS.{sec}.{tier}Files: no such module dir '{mod}'")
                            continue
                        for fn in lst:
                            if fn not in real:
                                errors.append(f"STUDY_PATHS.{sec}.{tier}Files['{mod}']: '{fn}' not on disk")
                        if _module_page(mod) not in lst:
                            errors.append(f"STUDY_PATHS.{sec}.{tier}Files['{mod}']: missing "
                                          f"'{_module_page(mod)}' -- the module page is never optional")
                    # (5) a tiered module with sub-files and no allowlist silently
                    #     re-inflates the path the next time a deep-dive is added
                    for mod in arr:
                        real = _module_sourcefiles(mod) or set()
                        if len(real) > 1 and mod not in fmap:
                            warns.append(f"STUDY_PATHS.{sec}.{tier}: '{mod}' has {len(real)-1} sub-file(s) but no {tier}Files entry -- all of them are in the path")

                    # The README tier table is GENERATED from the same markers this
                    # tier came from, so "reconciliation" is now a freshness check:
                    # regenerate in memory and demand a byte match. Membership, order
                    # and the heading's (N modules) are all covered at once, because
                    # all three are inside the block.
                    #
                    # Checked here rather than written here on purpose: CI would
                    # otherwise mutate content files it never commits, so Pages would
                    # serve a table GitHub does not show -- drift again, but invisible.
                    rp = os.path.join(BASE_DIR, sec, "README.md")
                    text = open(rp, encoding="utf-8").read() if os.path.exists(rp) else ""
                    m = PATH_BLOCK_RE[tier].search(text)
                    if not m:
                        errors.append(
                            f"{sec}/README.md has no '<!-- study-path-table {tier} -->' block "
                            f"but the markers declare {len(arr)} {tier} modules"
                            + (" (still on the legacy Interview-Specific Path heading)"
                               if README_LEGACY_RE.search(text) else ""))
                    elif m.group(0) != render_path_block(sec, tier, derived[sec], order):
                        errors.append(
                            f"{sec}/README.md {tier} table is STALE -- regenerate with "
                            f"`python3 extract.py --write-paths`")

                # case-study tiering: paths must resolve, and cross_cutting/ is excluded
                # from index.caseStudies so it can never be addressed here
                for tier, lst in (cases_map.get(sec) or {}).items():
                    for c in lst:
                        if any(p in CS_EXCLUDE_DIRS for p in c.split("/")):
                            errors.append(f"STUDY_PATHS.{sec}.cases.{tier}: '{c}' is under an excluded dir -- it never enters index.caseStudies")
                        elif not os.path.exists(os.path.join(BASE_DIR, c)):
                            errors.append(f"STUDY_PATHS.{sec}.cases.{tier}: no such file '{c}'")

            for sec in sorted(order):
                for tier in TIERS:
                    if not tier_arrays[tier].get(sec) and _readme_tier_path(sec, tier) is not None:
                        errors.append(
                            f"{sec}/README.md documents a {tier.title()} Path but there is no "
                            f"STUDY_PATHS.{sec}.{tier} -- the game will not offer that tab")
    for w in warns:  print(f"WIRING WARNING: {w}", file=sys.stderr)
    for e in errors: print(f"WIRING ERROR: {e}", file=sys.stderr)
    if errors and strict: sys.exit(1)
    if not errors: print("wiring check: OK")


# Order a module's deep-dive files by the LEARNING sequence, not alphabetically.
# The module page links its sub-files in pedagogical order (e.g. dsa_patterns'
# numbered 1..25 pattern table), so first-link-appearance in that page is the
# curated order. The module page always leads; any file it never links falls
# back to the alphabetical tail so nothing is dropped.
#
# The module page is `<folder>.md` since 2026-07-30 (see _module_page). Matching
# "readme.md" here would find nothing, the page would lose its guaranteed first
# slot, _SUBLINK_RE would never be run over it, and EVERY multi-file module's
# sub-files would collapse to the alphabetical tail -- reordering the reader's
# left tree, the Study fan-out and the sub-file picker.
_SUBLINK_RE = re.compile(r"\(\.?/?([a-z0-9_]+\.md)(?:#[^)]*)?\)")
def order_md_files(module_root, md_files):
    page = _module_page(module_root)
    readme = next((f for f in md_files if f == page), None)
    rest = [f for f in md_files if f != readme]
    ordered, seen = [], set()
    if readme:
        try:
            text = open(os.path.join(module_root, readme), encoding="utf-8").read()
        except OSError:
            text = ""
        for m in _SUBLINK_RE.finditer(text):
            fn = m.group(1)
            if fn in rest and fn not in seen:
                seen.add(fn)
                ordered.append(fn)
    tail = sorted(f for f in rest if f not in seen)   # unlinked files: stable alpha tail
    return ([readme] if readme else []) + ordered + tail


# Case studies live in <section>/case_studies/ and are EXCLUDED from the Q&A bank
# (SKIP_PATH_PARTS) and from file_tree. This separate pass indexes them so the game
# can surface a READ-ONLY "Case Studies" study track (a third path beside Full and
# Interview). Two shapes coexist: a flat page (design_x.md) and a per-study directory
# (design_x/design_x.md, historically linked in the index as `design_x/`). Order +
# display names come from the case-studies index page (case_studies.md) "Full Learning
# Path" links (index-curated, same philosophy as order_md_files); orphans not linked
# there are an alpha tail so nothing is dropped. cross_cutting/ reference notes and
# dot-dirs are not case studies.
#
# The link shape must tolerate all three historical forms -- `design_x.md`,
# `design_x/`, `design_x/README.md` -- plus the post-rename `design_x/design_x.md`.
# Miss the last one and every slug falls through to the orphan alpha tail, losing both
# the curated order and the index-authored display name.
CS_LINK_RE = re.compile(
    r"\[([^\]]+)\]\((?:\./)?([a-z0-9_]+)(?:\.md|/(?:README\.md|\2\.md)?)(?:#[^)]*)?\)")
CS_EXCLUDE_DIRS = {"cross_cutting"}


def collect_case_studies(section, base_dir):
    cs_root = os.path.join(base_dir, section, "case_studies")
    if not os.path.isdir(cs_root):
        return []
    universe = {}   # slug -> reader path (relative to base_dir, forward slashes)
    for name in sorted(os.listdir(cs_root)):
        if name.startswith("."):
            continue
        full = os.path.join(cs_root, name)
        if os.path.isdir(full):
            # A directory-shaped case study's page is named for its folder.
            if name not in CS_EXCLUDE_DIRS and os.path.isfile(os.path.join(full, name + ".md")):
                universe[name] = f"{section}/case_studies/{name}/{name}.md"
        elif name.endswith(".md") and name.lower() not in (CS_INDEX_NAME.lower(), "readme.md"):
            # CS_INDEX_NAME is the learning-path INDEX for this directory, not a case
            # study -- index it as one and the track grows a phantom "Case Studies" entry.
            universe[name[:-3]] = f"{section}/case_studies/{name}"
    if not universe:
        return []
    # Order + names from the index page's "Full Learning Path" section (fall back to
    # the whole index page if that heading is absent).
    text = ""
    readme = os.path.join(cs_root, CS_INDEX_NAME)
    if os.path.isfile(readme):
        try:
            text = open(readme, encoding="utf-8").read()
        except OSError:
            text = ""
    scope = text
    m = re.search(r"^#{2,}\s+.*Full Learning Path.*$", text, re.M | re.I)
    if m:
        nxt = re.search(r"^##\s", text[m.end():], re.M)
        scope = text[m.end(): m.end() + nxt.start()] if nxt else text[m.end():]
    ordered, names, seen = [], {}, set()
    for lm in CS_LINK_RE.finditer(scope):
        slug = lm.group(2)
        if slug in universe and slug not in seen:
            seen.add(slug)
            ordered.append(slug)
            txt = lm.group(1).strip()
            # Some READMEs (e.g. llm) use the filename itself as link text; fall
            # back to a titleized slug so the track shows readable names.
            if txt.lower().endswith(".md") or txt.lower() == slug:
                txt = slug.replace("_", " ").title()
            names[slug] = txt
    for slug in sorted(universe):                     # orphans -> alpha tail (nothing dropped)
        if slug not in seen:
            ordered.append(slug)
            names[slug] = slug.replace("_", " ").title()
    return [{"file": universe[s], "name": names[s]} for s in ordered]



def build_questions(raw, rng):
    """raw parsed Q&As -> MCQ entries (dedup + IDF-related distractors). Called
    for BOTH the main bank and the separate case-study reader-quiz pool; each pool
    computes its own IDF and draws distractors only from within itself."""
    # Drop exact repeats of the same question within a module (module page vs sub-file
    # overlap) so the bank and the spaced-repetition ids stay collision-free.
    seen_q = set()
    deduped = []
    for q in raw:
        key = (q["module"], q["question"].strip().lower())
        if key in seen_q:
            continue
        seen_q.add(key)
        deduped.append(q)
    if len(deduped) != len(raw):
        print(f"Deduped {len(raw) - len(deduped)} repeated questions")
    raw = deduped

    # ---- lexical model: pick distractors that are topically RELATED ----
    ans_toks = [set(tokenize(q["answerShort"])) for q in raw]
    q_toks = [set(tokenize(q["question"])) for q in raw]
    n_docs = len(raw)
    df = {}
    for ts in ans_toks:
        for t in ts:
            df[t] = df.get(t, 0) + 1
    idf = {t: math.log(n_docs / (1 + c)) + 1.0 for t, c in df.items()}
    # vague lead-in answers make poor MCQ options -> skip them as distractors.
    JUNK_LEAD = re.compile(r"^(yes|no|sure|correct|right|exactly|true|false|maybe|both|it depends)\b", re.I)

    by_module, by_section = {}, {}
    for i, q in enumerate(raw):
        by_module.setdefault(q["module"], []).append(i)
        by_section.setdefault(q["section"], []).append(i)

    # Map a distractor TEXT back to its source question (first occurrence within
    # the section, deterministic), so every distractor can carry a distractorId and
    # a markdown display variant — including last-resort pool fills.
    text2j = {}
    for j, q in enumerate(raw):
        text2j.setdefault(q["section"], {}).setdefault(q["answerShort"], j)

    def jaccard(a, b):
        return len(a & b) / len(a | b) if (a or b) else 0.0

    questions = []
    for idx, q in enumerate(raw):
        correct = q["answerShort"]
        signature = q_toks[idx] | ans_toks[idx]  # the question's topic fingerprint

        # Candidates from the SAME MODULE first (tightest topical match); widen to
        # the section only if the module is too small. (Whole-section ranking was
        # tested and diluted relatedness, so we keep the module-first pool.)
        cand_ids = [j for j in by_module[q["module"]] if j != idx]
        if len({raw[j]["answerShort"] for j in cand_ids}) < 6:
            cand_ids = list(dict.fromkeys(cand_ids + [j for j in by_section[q["section"]] if j != idx]))

        # score each distinct candidate by IDF-weighted overlap with the signature
        scored, seen = [], {correct}
        for j in cand_ids:
            text = raw[j]["answerShort"]
            if text in seen:
                continue
            seen.add(text)
            if JUNK_LEAD.match(text):
                continue  # vague "Yes, ..." style answers make poor options
            if jaccard(ans_toks[idx], ans_toks[j]) > 0.7:
                continue  # too close to the correct answer -> could read as also-correct
            score = sum(idf.get(t, 1.0) for t in (signature & ans_toks[j]))
            scored.append((score, text, j))
        scored.sort(key=lambda x: (-x[0], x[1]))  # tie-break on text -> fully deterministic

        related = [t for s, t, j in scored if s > 0]
        if len(related) >= 3:
            # sample from the most-related band so replays vary but stay on-topic
            distractors = rng.sample(related[: max(3, min(8, len(related)))], 3)
        else:
            distractors = related[:]
            for _, t, j in scored:                 # fill from any same-pool candidate
                if len(distractors) >= 3:
                    break
                if t not in distractors:
                    distractors.append(t)
            pool = [raw[j]["answerShort"] for j in by_section[q["section"]] if j != idx]
            rng.shuffle(pool)
            for t in pool:                          # last resort: keep it a valid 4-option MCQ
                if len(distractors) >= 3:
                    break
                if t != correct and t not in distractors:
                    distractors.append(t)

        if len(distractors) < 3:
            continue  # cannot form a clean 4-option MCQ
        module_name = q["module"].split("/")[-1].replace("_", " ")

        # Per-distractor: id of the source question and its markdown variant (if any),
        # aligned with the distractors list order.
        sec_map = text2j.get(q["section"], {})
        distractor_ids, distractors_md = [], []
        for d in distractors:
            sj = sec_map.get(d)
            if sj is None:
                distractor_ids.append(None)
                distractors_md.append(None)
                continue
            src = raw[sj]
            distractor_ids.append(qid(src["module"], src["question"]))
            smd = src.get("answerShortMd")
            distractors_md.append(smd if (smd and smd != d) else None)

        # Top concepts: question + answer tokens ranked by IDF, ties alphabetical.
        concepts = sorted(q_toks[idx] | ans_toks[idx], key=lambda t: (-idf.get(t, 1.0), t))[:6]

        entry = {
            "id": qid(q["module"], q["question"]),
            "section": q["section"],
            "module": q["module"],
            "moduleName": module_name,
            "sourceFile": q["sourceFile"],
            "difficulty": difficulty(q["qIndex"]),
            "question": q["question"],
            "answerFull": q["answerFull"],
            "correct": correct,
            "distractors": distractors,
            "distractorIds": distractor_ids,
            "concepts": concepts,
        }
        # Markdown display variants — emitted only when they differ (size discipline).
        if q.get("questionMd"):
            entry["questionMd"] = q["questionMd"]
        if q.get("answerShortMd"):
            entry["correctMd"] = q["answerShortMd"]
        if q.get("answerFullMd"):
            entry["answerFullMd"] = q["answerFullMd"]
        if any(x is not None for x in distractors_md):
            entry["distractorsMd"] = distractors_md
        questions.append(entry)
    return questions


def main():
    rng = random.Random(42)  # reproducible distractor choices
    raw = []
    file_tree = {}   # "section/module" -> sorted list of .md filenames (for the sidebar tree)
    for root, dirs, files in os.walk(BASE_DIR):
        dirs.sort()  # deterministic traversal on every filesystem -> stable output
        rel = os.path.relpath(root, BASE_DIR)
        if rel == ".":
            continue
        parts = rel.split(os.sep)
        section = parts[0]
        if section in SKIP_SECTIONS:
            continue
        if SKIP_PATH_PARTS.intersection(parts):
            continue  # exclude case studies etc.
        if in_tech_bank(rel):
            continue  # the technology knowledge bank is DATA, never a study module
        # A module key is ALWAYS "<section>/<module>" -- exactly two segments. A file living
        # deeper (lld/creational/prototype/prototype.md) folds into its parent module the same
        # way a deep-dive sub-file does, carrying the extra path inside source_file. `book`
        # is the one section that genuinely nests three deep (book/<book>/<chapter>) and is
        # the only section STUDY_ORDER expects to be 3-segment.
        depth = 3 if section == "book" else 2
        module = "/".join(parts[:depth])
        sub = "/".join(parts[depth:])          # "" when this directory IS the module
        md_files = order_md_files(root, [fn for fn in files if fn.endswith(".md") and fn != "CLAUDE.md"])
        rel_names = [f"{sub}/{fn}" if sub else fn for fn in md_files]
        if md_files and len(parts) >= 2:      # skip section root dirs (depth==1)
            file_tree.setdefault(module, []).extend(rel_names)
        for fn, rel_name in zip(md_files, rel_names):
            raw.extend(parse_md(os.path.join(root, fn), section, module, source_file=rel_name))

    questions = build_questions(raw, rng)
    if not questions:
        print("ERROR: no questions parsed", file=sys.stderr)
        sys.exit(1)

    # Group per section and write one file per section + a small index manifest.
    per_section = {}
    for q in questions:
        per_section.setdefault(q["section"], []).append(q)

    os.makedirs(OUT_DIR, exist_ok=True)
    # Clear stale section files so a removed section never lingers.
    for name in os.listdir(OUT_DIR):
        if name.endswith(".json"):
            os.remove(os.path.join(OUT_DIR, name))

    for sec, qlist in per_section.items():
        with open(os.path.join(OUT_DIR, f"{sec}.json"), "w", encoding="utf-8") as fh:
            json.dump(qlist, fh, ensure_ascii=False, separators=(",", ":"))

    mod_counts = {}
    for q in questions:
        mod_counts[q["module"]] = mod_counts.get(q["module"], 0) + 1
    # Case-studies index (read-only "Case Studies" study track). Separate walk of
    # the top-level section dirs; excluded from the bank + file_tree above.
    case_studies_map = {}
    for section in sorted(os.listdir(BASE_DIR)):
        if section in SKIP_SECTIONS or not os.path.isdir(os.path.join(BASE_DIR, section)):
            continue
        cs = collect_case_studies(section, BASE_DIR)
        if cs:
            case_studies_map[section] = cs

    # Separate case-study Q&A pool: parse each indexed case study's "Interview
    # Discussion Points"/"Questions" (CASE_HDR) with module = its parent dir, build
    # MCQs from WITHIN the case pool (distractors drawn from other case studies), and
    # write questions/case_studies/<section>.json. This feeds ONLY the reader's
    # bottom-of-file "Quiz this topic" on a case-study page — it is NEVER merged into
    # the main bank, so case studies stay out of Study blitzes/flashcards/gauntlet.
    case_raw = []
    for section, entries in case_studies_map.items():
        for e in entries:
            module = os.path.dirname(e["file"])       # forward-slash relative parent dir
            case_raw.extend(parse_md(os.path.join(BASE_DIR, e["file"]), section, module, CASE_HDR))
    case_questions = build_questions(case_raw, rng)
    # Sibling of questions/ (NOT under it) so questions/*.json stays exactly the
    # section banks + index — the APK smoke test globs questions/*.json.
    cs_out = os.path.join(GAME_DIR, "case_questions")
    os.makedirs(cs_out, exist_ok=True)
    for name in os.listdir(cs_out):                   # clear stale pools
        if name.endswith(".json"):
            os.remove(os.path.join(cs_out, name))
    cs_per_section = {}
    for q in case_questions:
        cs_per_section.setdefault(q["section"], []).append(q)
    for sec, qlist in cs_per_section.items():
        with open(os.path.join(cs_out, f"{sec}.json"), "w", encoding="utf-8") as fh:
            json.dump(qlist, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote {len(case_questions)} case-study questions -> {cs_out}/<section>.json")

    career, career_errs, career_warns = build_career()
    index = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "total": len(questions),
        "sections": {s: len(per_section[s]) for s in sorted(per_section)},
        "files": file_tree,
        # additive: per-module bank counts (0 for reader-only dirs); consumed by the
        # game to scope the Codex/quests to capturable modules only.
        "moduleCounts": {m: mod_counts.get(m, 0) for m in sorted(set(file_tree) | set(mod_counts))},
        # additive: per-section ordered case studies (reader path + display name) for
        # the read-only Case Studies track; NOT in the bank/file_tree/moduleCounts.
        "caseStudies": case_studies_map,
        "career": career,
    }
    with open(os.path.join(OUT_DIR, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(index, fh, ensure_ascii=False, indent=2)

    # Curated tier membership, DERIVED from each section README's `<!-- study-paths -->`
    # block and ordered by STUDY_ORDER. Generated like the banks (gitignored, CI
    # regenerates), so app.js holds no hand-maintained copy to drift from.
    try:
        app_src = open(os.path.join(GAME_DIR, "app.js"), encoding="utf-8").read()
        _order = _section_arrays(STUDY_ORDER_RE.search(app_src).group(1))
        _paths, _ = build_paths_from_markers(_order)
        with open(os.path.join(OUT_DIR, "paths.json"), "w", encoding="utf-8") as fh:
            json.dump(_paths, fh, ensure_ascii=False, indent=1)
        _nf = sum(len(v[t + "Files"].get(m, [1])) if v[t + "Files"].get(m) else 1
                  for v in _paths.values() for t in TIERS for m in v[t])
        print(f"Wrote tier paths -> {OUT_DIR}/paths.json  "
              f"({len(_paths)} sections, "
              f"{sum(len(v['senior']) for v in _paths.values())} senior + "
              f"{sum(len(v['principal']) for v in _paths.values())} principal modules, "
              f"{sum(len(v['areas']) for v in _paths.values())} areas in "
              f"{sum(1 for v in _paths.values() if v['areas'])} sections)")
        if "--write-paths" in sys.argv[1:]:
            _changed, _probs = write_path_tables(_paths, _order)
            for c in _changed:
                print(f"  regenerated tier table(s) -> {c}")
            for p in _probs:
                print(f"  WRITE-PATHS: {p}", file=sys.stderr)
            print(f"--write-paths: {len(_changed)} README(s) updated, {len(_probs)} unplaced block(s)")
    except Exception as exc:                                   # never block the bank build
        print(f"WARNING: could not derive tier paths: {exc}", file=sys.stderr)

    strict = "--strict" in sys.argv[1:]

    print(f"Wrote career path -> {OUT_DIR}/index.json  ({len(career['tracks'])} tracks, "
          f"{len(career['steps'])} steps, {len(career['proofs'])} proofs)")
    for w in career_warns:
        print(f"  career WARNING: {w}", file=sys.stderr)
    if career_errs:
        print(f"ERROR: {len(career_errs)} career page error(s)", file=sys.stderr)
        for e in career_errs:
            print(f"  {e}", file=sys.stderr)
        if strict:
            sys.exit(1)

    # The technology KNOWLEDGE BANK, parsed from technologies/tech_bank/*.md into
    # game/tech_index.json. Built BEFORE the derived index so the authored short line and
    # description can be folded into that index's precomputed search haystack.
    bank, bank_errs, bank_warns = build_tech_bank()
    if bank:
        with open(os.path.join(GAME_DIR, "tech_index.json"), "w", encoding="utf-8") as fh:
            json.dump(bank, fh, ensure_ascii=False, separators=(",", ":"))
        n_desc = sum(1 for v in bank["tools"].values() if v.get("d"))
        print(f"Wrote technology bank -> {GAME_DIR}/tech_index.json  "
              f"({len(bank['tools'])} tools, {len(bank['tiers'])} tiers, "
              f"{sum(len(t['roles']) for t in bank['tiers'])} roles, "
              f"{len(bank['kinds'])} kinds)")
        print(f"authored descriptions: {n_desc} of {len(bank['tools'])} bank records")
    for w in bank_warns[:20]:
        print(f"  tech-bank WARNING: {w}", file=sys.stderr)

    # Whole-repo technology + tradeoff index (the Technologies screen). Generated and
    # gitignored like the banks. Never blocks the bank build: the screen degrades to an
    # empty state, but a broken quiz would be a broken app.
    try:
        tech_index = build_tech_index(bank)
        # A deep-dive-shaped page in neither pin list is FATAL under --strict, for the
        # same reason an out-of-bounds **Short:** is: the page ships either way, and the
        # only symptom of getting it wrong is a card that is quietly not there.
        bank_errs.extend(tech_index.pop("deepErrs", []))
        with open(os.path.join(OUT_DIR, "tech.json"), "w", encoding="utf-8") as fh:
            json.dump(tech_index, fh, ensure_ascii=False, separators=(",", ":"))
        print(f"Wrote technologies index -> {OUT_DIR}/tech.json  "
              f"({len(tech_index['tech'])} technologies, "
              f"{len(tech_index['modules'])} module files, "
              f"{len(tech_index['trade'])} tradeoff tables)")
        # Coverage, both directions. Neither is fatal: an orphan record simply never
        # renders (renderTech iterates the DERIVED index and looks the bank up by name),
        # and an uncovered tool is the designed degradation to a plain one-line row.
        if bank:
            derived = {t["n"] for t in tech_index["tech"] if t["u"]}
            catalogue = sum(1 for t in tech_index["tech"] if not t["u"])
            orphans = sorted(set(bank["tools"]) - {t["n"] for t in tech_index["tech"]})
            uncovered = sorted(derived - set(bank["tools"]))
            print(f"bank coverage: {len(derived) - len(uncovered)} of {len(derived)} indexed "
                  f"tools have a record; {catalogue} catalogue records (linked, no module "
                  f"cites them yet); {len(orphans)} bank records with no citation and no link")
            for n in orphans[:10]:
                print(f"  tech-bank WARNING: orphan record '{n}' -- no module teaches it",
                      file=sys.stderr)
    except Exception as exc:
        print(f"WARNING: could not build the technologies index: {exc}", file=sys.stderr)

    if bank_errs:
        # Same rule as an out-of-bounds authored **Short:**: a bad value ships to the
        # user either way, so fail the build rather than the screen.
        print(f"ERROR: {len(bank_errs)} technology-bank validation error(s)", file=sys.stderr)
        for e in bank_errs[:25]:
            print(f"  {e}", file=sys.stderr)
        if strict:
            sys.exit(1)

    print(f"Wrote {len(questions)} questions -> {OUT_DIR}/<section>.json")
    print("Per-section counts:")
    for sec, cnt in index["sections"].items():
        print(f"  {sec:16s} {cnt}")
    # Migration progress. Counted from the parsed Q&As, not the emitted bank, since
    # the flag is a build-time signal and does not need to ship in questions/*.json.
    n_short = sum(1 for q in raw if q.get("shortAuthored"))
    if n_short:
        print(f"authored **Short:** summaries: {n_short} of {len(raw)} parsed Q&As")
    if SHORT_VIOLATIONS:
        # An authored short outside the bounds is worse than the fallback it
        # replaced -- it ships as the MCQ option either way, so fail loudly.
        print(f"ERROR: {len(SHORT_VIOLATIONS)} authored **Short:** lines outside "
              f"{SHORT_MIN}-{SHORT_MAX} chars", file=sys.stderr)
        for path, q, n in SHORT_VIOLATIONS[:20]:
            print(f"  {n:4d} chars  {os.path.relpath(path, BASE_DIR)}  {q}", file=sys.stderr)
        if strict:
            sys.exit(1)
    check_wiring(questions, strict)


if __name__ == "__main__":
    main()
