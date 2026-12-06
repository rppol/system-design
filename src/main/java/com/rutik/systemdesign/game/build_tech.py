"""Technology bank + technology index — everything behind the game's Technologies screen.

Split out of extract.py on 2026-07-31. extract.py's job is the QUESTION BANK; this file's
job is "what is each tool, and which modules teach it". They shared a file only because
they happened to be written by the same pass, and the coupling turned out to be one-way:
nothing here is called from the question extractor except three entry points in main().

Two artifacts come out of here, both GENERATED and gitignored, both rebuilt by CI on every
push exactly like questions/*.json:

  tech_index.json        the BANK — what each tool IS. Source: technologies/tech_bank/*.md
                         (a taxonomy file plus 19 tier shards), authored and committed.
  questions/tech.json    the INDEX — which module teaches which tool, with that module's
                         one-line purpose for it, plus a per-module tradeoff digest and the
                         precomputed search haystack the Technologies screen renders from.

The bank directory is excluded from BOTH repo walks by exact path (see TECH_BANK_DIR /
in_tech_bank, imported by extract.py for its own walk). That exclusion is load-bearing and
silent by design — as a plain module dir the bank becomes a phantom module that --strict
waves through. See technologies/CLAUDE.md for the full authoring contract.
"""

import os
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone

from build_common import (
    BASE_DIR,
    GAME_DIR,
    SHORT_MAX,
    SHORT_MIN,
    SKIP_PATH_PARTS,
    SKIP_SECTIONS,
    STUDY_ORDER_RE,
    _section_arrays,
)

# The technology KNOWLEDGE BANK: authored DATA, not study content. It lives inside a real
# bank section (technologies/ has STUDY_ORDER entries), so it must be excluded by EXACT
# relative path from BOTH walks -- main()'s Q&A/file-tree walk and build_tech_index()'s
# §11/§8 walk. Three hazards, all measured, all silent:
#   * as a plain module dir it passes --strict yet lands in index.files with
#     moduleCounts 0 -> a PHANTOM module in the reader tree, prev/next chain, command
#     palette and Study skill tree;
#   * a `## 11. Technologies & Tools` table inside it makes build_tech_index() index the
#     bank INTO ITSELF (3809/613 -> 3810/614, no error);
#   * at the section ROOT instead, one stray `## 12. Interview Questions` heading collapses
#     `module` to the 1-segment "technologies" and check_wiring() kills the deploy.
# An exact path, NOT a name in SKIP_PATH_PARTS: a name rule would silently swallow a
# directory called tech_bank in any section.
TECH_BANK_DIR = os.path.join("technologies", "tech_bank")


def in_tech_bank(rel):
    """True for the tech_bank directory itself and anything nested under it."""
    return rel == TECH_BANK_DIR or rel.startswith(TECH_BANK_DIR + os.sep)

# ---- technology KNOWLEDGE BANK (tech_index.json) ---------------------------
#
# What each tool IS and what problems it solves, independent of which module happens to
# teach it. The SOURCE is markdown -- technologies/tech_bank/*.md -- and tech_index.json
# is generated from it, gitignored, and rebuilt by CI exactly like the question banks,
# paths.json and the pre-rendered Mermaid assets. It used to be a committed blob because
# deriving a tool's roles needs a judgement pass; that judgement now lives in the markdown,
# so the blob is an artifact again.
#
# The record contract deliberately mirrors the Q&A `**Short:**` contract, bound included:
# the short line is the always-visible row text (so it must stand alone at 15-220 chars),
# and the prose beneath it is the reveal. Both are per-record opt-in, so the description
# pass can run shard by shard for as long as it takes without any intermediate state
# being broken.
TB_H2 = re.compile(r"^##\s+(.+?)\s*$")
TB_REC = re.compile(r"^###\s+(.+?)\s*$")
TB_SUB = re.compile(r"^####\s+(.+?)\s*$")
TB_FLD = re.compile(r"^\*\*([A-Za-z]+):\*\*\s*(.*?)\s*$")
TB_ROLE = re.compile(r"^(\S+/\S+)\s*@([123])$")
# A `## NN.` section-template heading is the signature of someone mistaking this data
# directory for study content. The exclusion from both walks is silent by design, which
# is exactly what makes it a trap -- so say so loudly instead.
TB_TEMPLATE_HDR = re.compile(r"^##\s+\d+[.)]\s")
# Descriptions are ESCAPED and rendered as <p>, with one backtick->code pass. Anything
# else would leak as literal characters, so reject it at build time rather than ship it.
# The `#{1,6} ` arm catches a markdown heading a bulk authoring pass drops in to organise
# a long description: `###` opens a new RECORD so it can never reach here, but `##` and
# below survive the parser and ship as a literal "## Overview" in the reader.
TB_BAD_DESC = re.compile(r"(?:```|~~~)|^\s*(?:[-*+]|\d+[.)])\s|^\s*\||\]\(|^\s*#{1,6}\s")
# Repo-wide rule: no emojis in any file. Descriptions are the one place a bulk authoring
# pass is tempted to add them, and the reader escapes rather than strips, so they ship.
# U+2713..U+2718 is carved OUT of the dingbats range on purpose: the repo rule is "use
# the/x marks, not the emoji ones", so banning the whole block would fail the build on
# content the style guide asks for. Typographic marks and box-drawing stay out entirely.
TB_EMOJI = re.compile("[\U0001F300-\U0001FAFF☀-✒✙-➿⬀-⯿️]")


def _tb_paragraphs(lines):
    """Hard-wrapped markdown prose -> the paragraph list app.js splits on "\\n\\n".
    Wrapped lines inside one paragraph are joined with a space; a blank line starts a
    new paragraph. Without the join the literal newlines survive into the escaped HTML
    and into the search haystack."""
    paras, cur = [], []
    for line in list(lines) + [""]:
        if line.strip():
            cur.append(line.strip())
        elif cur:
            paras.append(" ".join(cur))
            cur = []
    return paras


def _tb_taxonomy(path, errs):
    """tech_bank.md -> (langs, tiers, kinds). Order is file order, so the tier shelf and
    the kind/language selects render in the sequence the taxonomy was authored in."""
    kinds, langs, tiers = [], [], []
    sec, cur, role = None, None, None
    for n, line in enumerate(open(path, encoding="utf-8").read().split("\n"), 1):
        if TB_TEMPLATE_HDR.match(line):
            errs.append(f"tech_bank.md:{n} `## NN.` section-template heading -- "
                        f"tech_bank/ is DATA, not a study module")
        m = TB_SUB.match(line)
        if m:                                   # a role, under the open tier
            if sec == "Tiers" and cur is not None:
                role = {"id": m.group(1), "label": "", "def": "", "seeds": []}
                cur["roles"].append(role)
            continue
        m = TB_REC.match(line)
        if m:
            role = None
            if sec == "Kinds":
                cur = {"id": m.group(1), "label": "", "def": "", "default": False, "examples": []}
                kinds.append(cur)
            elif sec == "Languages":
                cur = {"id": m.group(1), "label": ""}
                langs.append(cur)
            elif sec == "Tiers":
                cur = {"id": m.group(1), "label": "", "blurb": "", "roles": []}
                tiers.append(cur)
            else:
                cur = None
            continue
        m = TB_H2.match(line)
        if m:
            sec, cur, role = m.group(1).strip(), None, None
            continue
        m = TB_FLD.match(line)
        if not m or cur is None:
            continue
        key, val = m.group(1).lower(), m.group(2)
        tgt = role if role is not None else cur
        if key == "label":
            tgt["label"] = val
        elif key == "blurb" and "blurb" in tgt:
            tgt["blurb"] = val
        elif key == "def" and "def" in tgt:
            tgt["def"] = val
        elif key == "default":
            tgt["default"] = val.strip().lower() in ("yes", "true")
        elif key == "examples" and "examples" in tgt:
            tgt["examples"] = [x.strip() for x in val.split(",") if x.strip()]
        elif key == "seeds" and role is not None:
            role["seeds"] = [x.strip() for x in val.split(",") if x.strip()]
        elif key in ("merged", "note") and role is not None:
            role[key] = val
    for t in tiers:
        if not t["roles"]:
            errs.append(f"tech_bank.md: tier '{t['id']}' declares no roles")
    if not kinds or not tiers or not langs:
        errs.append("tech_bank.md: taxonomy is missing a Kinds, Languages or Tiers section")
    return langs, tiers, kinds


def build_tech_bank():
    """technologies/tech_bank/*.md -> the tech_index.json payload, plus the validation
    errors that --strict turns into a failed build and the never-fatal warnings.
    Returns (bank, errors, warnings); (None, [...], []) when the directory is absent."""
    root = os.path.join(BASE_DIR, TECH_BANK_DIR)
    errs, warns = [], []
    if not os.path.isdir(root):
        return None, [f"missing {TECH_BANK_DIR}/ -- the technology bank has no source"], []
    tax = os.path.join(root, "tech_bank.md")
    if not os.path.isfile(tax):
        return None, [f"missing {TECH_BANK_DIR}/tech_bank.md -- no taxonomy"], []
    langs, tiers, kinds = _tb_taxonomy(tax, errs)
    role_ids = {f"{t['id']}/{r['id']}" for t in tiers for r in t["roles"]}
    kind_ids = {k["id"] for k in kinds}
    lang_ids = {L["id"] for L in langs}

    # RECURSIVE, so a shard someone files under a sub-directory is parsed and validated
    # rather than silently ignored. Both extract.py walks already treat everything under
    # tech_bank/ as inert; this pass is the only thing that reads it, so it has to be the
    # thing that notices.
    shard_files = []
    for r, dn, files in os.walk(root):
        dn.sort()
        for fn in sorted(files):
            if not fn.endswith(".md") or fn == "CLAUDE.md":
                continue
            rel = os.path.relpath(os.path.join(r, fn), root)
            if rel != "tech_bank.md":
                shard_files.append(rel)

    tools, where = {}, {}
    for fn in shard_files:
        shard_tier = os.path.basename(fn)[:-3]
        lines = open(os.path.join(root, fn), encoding="utf-8").read().split("\n")

        # The preamble -- `# <Tier> — technology bank`, the tier marker, and the paragraph
        # saying what the shard holds -- is the only thing telling a human reader what this
        # file is. `shard_tier` comes from the FILENAME, so losing the preamble does not
        # even downgrade the tier check to warnings: it is completely silent.
        #
        # It nearly went. A bulk description pass that rebuilds a shard from its `### `
        # records drops everything above the first one, and one agent did exactly that
        # before catching it in `git diff --stat`. The next one may not look.
        if not (lines and lines[0].startswith("# ")):
            errs.append(f"{fn}:1 lost its `# <Tier> — technology bank` heading -- a bulk "
                        f"pass that rebuilds from `### ` records drops the preamble")
        if not any(l.startswith("<!-- tech-bank tier:") for l in lines[:12]):
            errs.append(f"{fn}:1 lost its `<!-- tech-bank tier: -->` marker")

        i, cur, cur_line = 0, None, 0

        def close(cur, cur_line, desc):
            if cur is None:
                return
            name = cur["n"]
            paras = _tb_paragraphs(desc)
            if "s" not in cur:
                # The short line IS the row. A description with nothing above it renders
                # as a bare name, so this is fatal whether or not prose follows.
                errs.append(f"{fn}:{cur_line} '{name}' has no **Short:** line")
            elif not (SHORT_MIN <= len(cur["s"]) <= SHORT_MAX):
                errs.append(f"{fn}:{cur_line} '{name}' short line {len(cur['s'])} chars "
                            f"({SHORT_MIN}-{SHORT_MAX})")
            if cur.get("k") not in kind_ids:
                errs.append(f"{fn}:{cur_line} '{name}' unknown **Kind:** {cur.get('k')!r}")
            for tok in cur.get("l") or []:
                if tok not in lang_ids:
                    errs.append(f"{fn}:{cur_line} '{name}' unknown language token {tok!r}")
            if not cur.get("l"):
                errs.append(f"{fn}:{cur_line} '{name}' has no **Lang:** token")
            if not cur.get("r"):
                # facetWeight() returns null with no roles -> invisible under every facet.
                errs.append(f"{fn}:{cur_line} '{name}' has no roles")
            for rid, _w in cur.get("r") or []:
                if rid not in role_ids:
                    errs.append(f"{fn}:{cur_line} '{name}' unknown role {rid!r}")
            if name in where:
                errs.append(f"{fn}:{cur_line} duplicate record '{name}' "
                            f"(already in {where[name]}) -- last write would win silently")
            where[name] = fn
            if cur.get("r") and cur["r"][0][0].split("/")[0] != shard_tier:
                warns.append(f"{fn}: '{name}' primary role is "
                             f"{cur['r'][0][0].split('/')[0]}, not this shard's {shard_tier}")
            for ln in desc:
                if TB_BAD_DESC.search(ln):
                    errs.append(f"{fn}:{cur_line} '{name}' description carries a fence, "
                                f"list, table, link or heading -- it is escaped, not rendered")
                    break
            for ln in desc:
                if TB_EMOJI.search(ln):
                    errs.append(f"{fn}:{cur_line} '{name}' description carries an emoji")
                    break
            # NOT checked here, deliberately: whether the description merely restates the
            # short line above it. Word-overlap between the short line and the first
            # paragraph was tried at several thresholds and does not separate -- the house
            # style opens by recapping the tool and then expands, so every record scores
            # like the one genuine offender. It stayed silent as a warning nobody could act
            # on, which is worse than no check. Catch it in review, not here.
            out = {"k": cur.get("k", ""), "r": cur.get("r", []),
                   "l": cur.get("l", []), "s": cur.get("s", "")}
            if paras:
                out["d"] = "\n\n".join(paras)
            if cur.get("w"):
                out["w"] = cur["w"]
            tools[name] = out

        desc = []
        while i < len(lines):
            line = lines[i]
            if TB_TEMPLATE_HDR.match(line):
                errs.append(f"{fn}:{i + 1} `## NN.` section-template heading -- "
                            f"tech_bank/ is DATA, not a study module")
            m = TB_REC.match(line)
            if not m:
                if cur is not None:
                    desc.append(line)
                i += 1
                continue
            close(cur, cur_line, desc)
            cur, cur_line, desc = {"n": m.group(1)}, i + 1, []
            i += 1
            # The field block is CONTIGUOUS and starts on the very next line, so a bolded
            # sentence inside a description can never be mistaken for a field.
            while i < len(lines):
                f = TB_FLD.match(lines[i])
                if not f:
                    break
                key, val = f.group(1).lower(), f.group(2)
                if key == "short":
                    cur["s"] = val
                elif key == "kind":
                    cur["k"] = val
                elif key == "lang":
                    cur["l"] = [x.strip() for x in val.split(",") if x.strip()]
                elif key == "roles":
                    rs = []
                    for part in val.split(","):
                        rm = TB_ROLE.match(part.strip())
                        if not rm:
                            errs.append(f"{fn}:{i + 1} '{cur['n']}' bad role "
                                        f"{part.strip()!r} (want 'tier/role @1|2|3')")
                            continue
                        rs.append([rm.group(1), int(rm.group(2))])
                    cur["r"] = rs
                elif key == "link":
                    if not val.startswith("https://"):
                        errs.append(f"{fn}:{i + 1} '{cur['n']}' **Link:** must be an https:// URL")
                    cur["w"] = val
                else:
                    errs.append(f"{fn}:{i + 1} '{cur['n']}' unknown field **{f.group(1)}:**")
                i += 1
        close(cur, cur_line, desc)

    if not tools:
        errs.append(f"{TECH_BANK_DIR}/ parsed zero tools")
    bank = {"generatedAt": datetime.now(timezone.utc).isoformat(),
            "langs": langs, "tiers": tiers, "kinds": kinds, "tools": tools}
    return bank, errs, warns


# ---- technologies index (questions/tech.json) ------------------------------
#
# Two sections of the 14-section module template are pure REFERENCE material that
# the Q&A bank throws away: "## 11. Technologies & Tools" (a table of the tools a
# module teaches) and "## 8. Tradeoffs" (comparison tables). Read inside a single
# module they answer "what does this page use"; read across the whole repo they
# answer a question no screen could previously ask -- "where is Kafka taught, and
# what is the decision each of those pages makes me weigh".
#
# So this pass inverts them: an index BY TECHNOLOGY (name -> every module that
# covers it, with that module's one-line purpose for it) plus a per-module
# tradeoff digest. Both deep-link into the reader at the exact heading, using the
# same slug() the reader's mdRender computes for heading ids.
#
# Emitted as questions/tech.json -- a section-INDEPENDENT artifact like index.json
# and paths.json, so it must also be declared in scripts/build_banks.sh's
# `want_banks` and counted in the APK smoke test, or both deploys go red.
TECH_HDR = re.compile(r"^##\s+(?:\d+[.)]\s*)?.*\btechnolog\w*\b.*\btools?\b.*$", re.I)
TRADE_HDR = re.compile(r"^##\s+(?:\d+[.)]\s*)?trade[\s-]?offs?\b.*$", re.I)

# A §11 table whose FIRST column is a grouping label, not a product: the tools then
# live in the second column as a comma-separated list ("| Async messaging | Kafka,
# RabbitMQ, SQS |"). Taking column 0 there would index "Async messaging" as a
# technology and lose all three real ones.
CATEGORY_HEADS = {"category", "concern", "dimension", "capability", "layer", "area",
                  "aspect", "phase", "stage", "use case", "need", "task", "problem",
                  "requirement", "when", "scenario", "goal", "purpose", "job", "role",
                  # "step" and "component" were missing, and the cost was not symmetric:
                  # the phantom label got indexed AND the row's real products were thrown
                  # away. `| Step | Tools | Notes |` in ml/ml_system_design/design_framework
                  # and `| Component | Options | Notes |` in llm/.../tool_selection_at_scale
                  # are textbook grouped tables -- Feast, Tecton, FAISS, Triton, Qdrant,
                  # Weaviate, DistilBERT and 9 others were being discarded while
                  # "Feature store", "Orchestration" and "Vector index" were indexed as
                  # technologies. Any word added here must be a word no PRODUCT is called.
                  "step", "component"}

# The TRANSPOSED case, and the reason the set above is not enough on its own. A feature
# matrix puts the comparison axis in column 0 and the PRODUCTS across the header row:
#
#     | Capability          | AWS              | GCP            | Azure             |
#     | Run generators on   | ECS/Fargate, EKS | GKE, Cloud Run | AKS, Container Apps |
#
# "Capability" is already a CATEGORY_HEAD, but there is no tool-list column for the
# grouped branch to read, so it fell through to "column 0 is the tool" and indexed
# `Run generators on`, `gRPC support`, `Production readiness` and `Explicit in signature`
# as technologies. Six such tables exist; between them they were the bulk of the records
# whose own short line has to say "comparison-table cell, not a product".
#
# The >= 4 column floor (axis + at least three alternatives) is doing real work, not
# tidiness: `technologies/intel_openvino` has `| Feature | Hardware | Accelerates |`,
# whose column 0 is AVX-512 VNNI / AMX / XMX / NPU -- genuine tools. Three columns is a
# normal table that happens to start with a comparison word; you do not build a matrix
# to compare two things. A two-product matrix is therefore missed, which is the safe
# direction to be wrong in.
COMPARISON_HEADS = {"comparison", "capability", "feature", "criterion", "criteria",
                    "dimension", "aspect", "metric", "property", "attribute", "factor",
                    "characteristic"}

# A math DECODER block -- `| Symbol | What it is |` -- explaining the variables in a formula.
# The repo asks authors to write these (see the decoder-block convention), and when one sits
# inside §11 its first column is symbols: `c x N`, `m * T`, `fail_under = 80`, `omit`. All
# get indexed as technologies, and two of them ended up with bank records opening "Not a
# tool". The markdown is CORRECT here, so the fix belongs in the reader of it, not in three
# content files. Two columns only: a third column means it is probably a real tool table.
SYMBOL_HEADS = {"symbol", "term", "variable", "notation", "abbreviation", "acronym"}
TOOLLIST_HEADS = {"tools", "tool", "options", "option", "technologies", "technology",
                  "examples", "example", "libraries", "library", "choices", "products",
                  "stack", "tooling", "tool / library"}

# Row labels that are table furniture, not products.
TECH_NOISE = re.compile(
    r"^(n/?a|none|-+|—|–|\.{2,}|tbd|various|others?|etc\.?|notes?|purpose|example|"
    r"typical use case|use case|when to use|best for|pros|cons|summary|total|"
    r"description|comments?)$", re.I)

# Split a name cell into the products it actually names. Spaced " / " and " + "
# are compounds ("htop / top", "Micrometer + Actuator"); an unspaced slash is part
# of the name and must survive ("TCP/IP", "AWS SQS/SNS", "HTTP/2").
NAME_SPLIT_RE = re.compile(r"\s+(?:/|\+|&amp;)\s+")
# How much of a module's own description of a tool to keep. This was a bare 90, which
# put 1,015 of 5,825 blurbs (17%) at EXACTLY the cap -- a cliff, not a distribution --
# cutting them mid-word ("... Single-threaded Lua execution guarante"). The blurb is the
# richest signal in the index: it is the citing module's own statement of what the tool is
# FOR, and it is what any role/'"'"'what problem does this solve'"'"' derivation reads. Truncating it
# was silently degrading that input. 220 matches the MCQ short-answer ceiling used elsewhere.
BLURB_MAX = 220

LIST_SPLIT_RE = re.compile(r"\s*(?:,|;)\s+")
MD_TABLE_SEP = re.compile(r"^\|[\s:|-]+\|?\s*$")


# Only REAL html tags may be stripped. A blanket <[^>]+> also ate placeholders that
# are part of the content -- "/proc/<pid>/sched" came out as "/proc//sched".
HTML_TAG_RE = re.compile(
    r"</?(?:br|b|i|u|em|strong|sub|sup|code|kbd|samp|var|span|div|p|a|img|small|"
    r"ul|ol|li|table|thead|tbody|tr|td|th|details|summary|hr|pre|blockquote)\b[^>]*/?>",
    re.I)


def tech_strip_md(text):
    """Table cells hold links, code spans, bold and <br> -- reduce to plain text."""
    text = re.sub(r"<br\s*/?>", " ", text, flags=re.I)
    text = HTML_TAG_RE.sub("", text)
    text = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    text = text.replace("`", "").replace("**", "").replace("__", "")
    text = text.replace("&amp;", "&").replace("\\|", "|")
    return re.sub(r"\s+", " ", text).strip()


def reader_slug(text):
    """Port of the reader's `slug()`/`stripMd()` pair in app.js, so the anchor we emit
    is the id mdRender() will actually put on that heading. Diverge and every deep
    link lands at the top of the page instead of the section, silently. Kept
    character-for-character equivalent -- note it strips ` * _ like the JS does,
    which `tech_strip_md` deliberately does not.

    Not modelled: mdRender's `-2` suffix for a second heading that slugs the same
    within one file. No module has two §11/§8 headings, and if one ever does the
    link still lands on the first of the pair."""
    base = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    base = re.sub(r"[`*_]", "", base).lower()
    base = re.sub(r"[^\w\s-]", "", base).strip()
    return re.sub(r"\s+", "-", base)[:80] or "section"


def md_tables(body_lines):
    """[(header_cells, [row_cells, ...]), ...] for every pipe table in a block."""
    out, cur = [], []
    for line in list(body_lines) + [""]:
        s = line.strip()
        if s.startswith("|"):
            cur.append(s)
            continue
        if cur:
            if len(cur) >= 3 and MD_TABLE_SEP.match(cur[1]):
                cells = lambda r: [c.strip() for c in r.strip().strip("|").split("|")]
                out.append((cells(cur[0]), [cells(r) for r in cur[2:]]))
            cur = []
    return out


# A bare version or model-size token ("3.5", "3.6)", "3B", "9B", "1.x", "v2"). These
# fall out of a split inside a cell and are never a product on their own.
VERSION_TOKEN_RE = re.compile(r"^v?\d+(?:\.\d+)*(?:\.x)?\s*[BbMmKk]?[)\].,;:]?$")
# A name may start with any Unicode letter or digit -- "2captcha" and the Greek-lead
# "τ²-bench" are both real -- or with @ / . _ when a letter follows: "@Bean",
# "@modelcontextprotocol/sdk", "/actuator/beans", ".NET" and Elasticsearch's
# "_cat/indices" are all real API names in this repo. A blanket ban on a leading @ or
# / would delete ~95 genuine Spring annotations and scoped npm packages to remove
# three fragments. Anything else leading IS a fragment ("$ tracking)", "(m - 1) * T").
NAME_START_RE = re.compile(r"^(?:[^\W_]|[@/._][^\W_])")


def clean_tech_name(raw):
    """A product name, or None when the cell is prose/furniture rather than a tool."""
    name = tech_strip_md(raw)
    name = re.sub(r"\s*\[\d+(?:\.\d+)*\+?\]\s*$", "", name)   # go/ release badge "testing/synctest [1.25]"
    name = re.sub(r"\s*\([^()]*\)\s*$", "", name).strip()   # drop a trailing parenthetical
    name = re.sub(r"[\s,]+etc\.?$", "", name, flags=re.I)   # "@ai-sdk/anthropic etc"
    name = name.strip(" .,:;*\"'")
    # No ASCII LETTER at all -> a number, a percentage or an expression ("<1%", "3.5",
    # "(m - 1) * T"), never a product.
    if not name or TECH_NOISE.match(name) or not re.search(r"[A-Za-z]", name):
        return None
    # Deliberately NOT a 3-character minimum: the two-character names in this repo are
    # overwhelmingly real (k6, jq, yq, ss, nc, nm, uv, Nx, Z3, H2, S3, TF, RQ, E5, re,
    # ip) and only "3B"/"9B" were junk -- VERSION_TOKEN_RE removes those precisely,
    # without costing 16 genuine tools.
    if not (2 <= len(name) <= 42) or name.count(" ") > 5:
        return None
    if VERSION_TOKEN_RE.match(name):        # bare "3.5" / "3B" / "1.x" / "Boot 3)"-style tail
        return None
    if re.search(r"\.\s+[A-Z]", name):                      # a sentence, not a name
        return None
    # An unmatched closing bracket means a split landed mid-parenthetical, so this is
    # the tail of a cell rather than a name ("Boot 3)", "reactive streams)", "ICU4J)").
    if (name.endswith(")") and "(" not in name) or (name.endswith("]") and "[" not in name):
        return None
    # ...and the symmetric case. An unmatched OPENER means a split landed mid-parenthetical
    # and this is the HEAD of the cell ("ICU (ICU4C", "Gemini 3.x (3.1"). Only the closer
    # was guarded, so every such head shipped as a mangled name while its tail was dropped.
    if ("(" in name and ")" not in name) or ("[" in name and "]" not in name):
        return None
    # A CLI flag is documentation of a tool, not a tool. Triton's §11 has a whole
    # flags-reference table; indexing "--model-repository" as a technology buries the
    # products the same section actually names.
    if name.startswith("-") or not NAME_START_RE.match(name):
        return None
    return name


# Two hand-kept exception tables. Both exist because vendor naming is not a rule you can
# derive: stripping a leading vendor word would fold "Grafana Loki" into "Loki" correctly
# but "Google Cloud Storage" into "Cloud Storage" wrongly, and no suffix rule separates
# "Redis Cluster" (deliberately its own entry) from "Envoy Proxy" (the same product).
# So these are enumerated, small, and reviewed -- not inferred.
TECH_ALIASES = {                       # written this way -> indexed as this
    "envoy proxy": "envoy",
    "grafana loki": "loki",
    "huggingface transformers": "transformers",
    "hugging face transformers": "transformers",
    # Triton is TWO unrelated NVIDIA/OpenAI products and the repo says so in
    # technologies/CLAUDE.md, but modules still wrote the bare word for both. A homonym
    # entry cannot separate them -- both products are taught inside ml/ -- so the two
    # ml/ tables that meant the inference server now say "NVIDIA Triton" outright, and
    # the bare word is aliased to the kernel DSL, which is what every remaining
    # citation means.
    "triton": "openai triton",
    "triton inference server": "nvidia triton",
    # Vault: the bare word only ever meant HashiCorp Vault here, but two §11 cells
    # manufactured it anyway -- "External Secrets Operator / Vault" split on the " / ",
    # and "Vault (HashiCorp)" had its trailing parenthetical stripped. Both cells now say
    # "HashiCorp Vault" outright and the duplicate `### Vault` record is gone; this alias
    # is the safety net so the next one does not re-split the product in two. Safe because
    # "Ansible Vault" and "Azure Key Vault" are their own keys, not this one.
    "vault": "hashicorp vault",
    # The bare "triton inference server" was already aliased; the VENDOR-PREFIXED form was
    # not, so ml/pytorch_deep_dive writing NVIDIA's own full product name minted a second
    # key beside the eight modules citing "NVIDIA Triton". Alias both -- a future author
    # reaching for the official name should not have to know which half we indexed.
    "nvidia triton inference server": "nvidia triton",
    "amazon rds aurora": "aurora",
    # Maxwell is DELIBERATELY NOT ALIASED, though it looks like the same case. The CDC
    # daemon's bare name collides with NVIDIA's Maxwell GPU architecture, which cuda/
    # discusses at length -- an alias would silently turn a future cuda §11 "Maxwell"
    # into a MySQL binlog reader. The single citation (java/microservices_patterns) was
    # changed to "Maxwell's Daemon" and the duplicate record deleted instead. Fix the
    # citation, not the key, whenever the bare word is genuinely ambiguous.
    # --- 2026-07-31 classification pass -------------------------------------------
    # 94 merges from a reviewed pass over 134 heuristic candidate groups. The bar was
    # "err heavily toward KEEP; a false merge fuses two distinct tools forever" -- 32
    # groups were kept apart on that basis (Redis/redis-cli, Terraform/Terraform Cloud,
    # Kafka/Spring Kafka, OpenTelemetry API vs SDK, MCP CLI vs mcp-cli, and the rest).
    # Each entry maps a written form onto the canonical key; TECH_LABELS below then
    # forces the display name, because the surviving vote is often the ambiguous form.
    "amazon aurora": "aurora",
    "amazon dynamodb": "dynamodb",
    "amazon sqs": "sqs",
    "anthropic computer use api": "anthropic computer use",
    "anthropic message batches api": "anthropic message batches",
    "anthropic sdk": "anthropic",
    "antlr 4": "antlr",
    "api gateway": "aws api gateway",
    "argo cd": "argocd",
    "autovalue": "google autovalue",
    "aws bedrock guardrails": "bedrock guardrails",
    "aws cdk": "cdk",
    "aws cloudformation": "cloudformation",
    "aws cloudwatch": "cloudwatch",
    "aws sns": "sns",
    "aws sqs": "sqs",
    "aws step functions": "step functions",
    "blackbox exporter": "blackbox_exporter",
    "bouncy castle": "bouncycastle",
    "browser use": "browser-use",
    "bytebuddy": "byte buddy",
    "claude api": "claude",
    "cohere embed api": "cohere embed",
    "cohere rerank api": "cohere rerank",
    "flash attention": "flashattention",
    "flash-attention": "flashattention",
    "flash_attn": "flashattention",
    "gemini live api": "gemini live",
    "git-lfs": "git lfs",
    "google pub/sub": "pub/sub",
    "google spanner": "spanner",
    "google vertex ai": "vertex ai",
    "google/re2": "re2",
    "gpt-4o api": "gpt-4o",
    "graalvm native-image": "native-image",
    "graalvm reachability metadata repository": "reachability metadata repository",
    "grafana k6 cloud": "k6 cloud",
    "hashicorp raft library": "hashicorp/raft",
    "helm 3": "helm",
    "httpx asyncclient": "httpx.asyncclient",
    "hugging face peft": "peft",
    "hugging face trainer": "huggingface trainer",
    "huggingface": "hugging face",
    "huggingface datasets": "datasets",
    "huggingface diffusers": "diffusers",
    "huggingface peft": "peft",
    "huggingface tgi": "tgi",
    "huggingface tokenizers": "tokenizers",
    "intel openvino": "openvino",
    "junit 5.10": "junit 5",
    "key vault": "azure key vault",
    "lm-eval harness": "lm-eval-harness",
    "mcp sdk": "mcp",
    "micrometer-tracing": "micrometer tracing",
    "microsoft entra id": "entra id",
    "microsoft graphrag": "graphrag",
    "microsoft semantic kernel": "semantic kernel",
    "microsoft.semantickernel": "semantic kernel",
    "mysql/innodb": "mysql innodb",
    "nvidia cudnn": "cudnn",
    "nvidia nsight compute": "nsight compute",
    "nvidia nsight systems": "nsight systems",
    "nvidia transformer engine": "transformer engine",
    "nvidia transformerengine": "transformer engine",
    "onnxruntime": "onnx runtime",
    "openai agents sdk": "openai-agents",
    "openai embeddings api": "openai embeddings",
    "openai sdk": "openai",
    "oracle database": "oracle",
    "oracle db": "oracle",
    "private link": "privatelink",
    "rabbitmq_stomp plugin": "rabbitmq stomp plugin",
    "rank-bm25": "rank_bm25",
    "reactor test": "reactor-test",
    "ruff linter": "ruff",
    "rxjava 3": "rxjava",
    "scipy stats": "scipy.stats",
    "secrets manager": "aws secrets manager",
    "semantic-kernel": "semantic kernel",
    "sentencetransformers": "sentence-transformers",
    "slf4j api": "slf4j",
    "spring @async": "@async",
    "spring @httpexchange": "@httpexchange",
    "spring @scheduled": "@scheduled",
    "spring @scope": "@scope",
    "spring applicationeventpublisher": "applicationeventpublisher",
    "spring restclient": "restclient",
    "spring state machine": "spring statemachine",
    "spring-boot-actuator": "spring boot actuator",
    "spring-kafka": "spring kafka",
    "spring-security-oauth2-resource-server": "spring security oauth2 resource server",
    "spring-websocket": "spring websocket",
    "tavily search api": "tavily search",
    # One product, two written forms: `technologies/temporal_durable_execution` is the
    # canonical page and writes `Temporal`, while database/ wrote `Temporal.io`. Merged
    # 2026-08-04 by aliasing the DNS-shaped form and folding its record into `Temporal`.
    "temporal.io": "temporal",
    "vmstat 1": "vmstat",
    "sklearn": "scikit-learn",
    # --- 2026-07-31 second pass --------------------------------------------------
    # 87 further merges from 207 candidates generated by patterns the first pass did
    # not use: an invocation whose first word is a record (curl / curl -v), a bare name
    # vs its fully-qualified twin (TreeMap / java.util.TreeMap), a version suffix, and a
    # punctuation-insensitive collision. 119 groups were KEPT apart, including two the
    # "strong merge" patterns would have fused wrongly: `Proxy` is the GoF pattern, not
    # java.lang.reflect.Proxy, and `DataLoader` is GraphQL's N+1 batcher, not PyTorch's.
    "### cache": "functools.cache",
    "### functools.cache": "functools.cache",
    "### python functools.cache": "functools.cache",
    "@functools.lru_cache": "functools.lru_cache",
    "anyio 4.x": "anyio",
    "arize ai": "arize",
    "array module": "array",
    "asyncio.taskgroup [3.11]": "asyncio.taskgroup",
    "bisect module": "bisect",
    "cache": "functools.cache",
    "catboost 1.2+": "catboost",
    "chars": "string.chars",
    "cilium ebpf": "cilium",
    "claude 3.5 api": "claude 3.5 sonnet",
    "claude thinking": "claude extended thinking",
    "cohere rerank 3.5": "cohere rerank",
    "compute-sanitizer racecheck": "compute-sanitizer --tool racecheck",
    "concurrent.futures.processpoolexecutor": "processpoolexecutor",
    "consul service mesh": "consul connect",
    "cuobjdump --dump-sass": "cuobjdump",
    "cuobjdump --resource-usage <binary>": "cuobjdump",
    "curl --http3": "curl",
    "curl -n --no-buffer": "curl",
    "curl -v": "curl",
    "curl -v --http2": "curl",
    "cursor ide": "cursor",
    "dataclasses [3.7]": "dataclasses",
    "datadog llm": "datadog llm obs",
    "dcgm exporter pairing": "dcgm exporter",
    "dcgm visibility caveat": "dcgm",
    "envoy as edge proxy": "envoy",
    "executors": "java.util.concurrent.executors",
    "explain analyze": "explain",
    "fastapi 0.140+": "fastapi",
    "filterchain": "jakarta.servlet.filterchain",
    "flashattention and flashinfer": "flashattention",
    "flyway community 10.x": "flyway",
    "gaia benchmark": "gaia",
    "gguf format": "gguf",
    "graalvm ce": "graalvm",
    "h2 database": "h2",
    "iperf3 -c server": "iperf3",
    "java.util.arraydeque": "arraydeque",
    "java.util.concurrent.locks.reentrantlock": "reentrantlock",
    "java.util.stream.collectors": "collectors",
    "java.util.treemap": "treemap",
    "javac --module-path": "javac",
    "javac -g": "javac",
    "javac -xdiags:verbose": "javac",
    "javac -xlint:all": "javac",
    "jcmd <pid> vm.native_memory summary.diff": "jcmd <pid> vm.native_memory",
    "jdbc java.sql": "jdbc",
    "jfr event jdk.virtualthreadpinned": "jfr jdk.virtualthreadpinned",
    "jfr jdk.virtualthreadpinned event": "jfr jdk.virtualthreadpinned",
    "jmap -clstats <pid>": "jmap",
    "jmap -dump:format=b,file=heap.dmp": "jmap",
    "jstack <pid>": "jstack",
    "jstat -gcutil": "jstat",
    "jstat -gcutil <pid> 1s": "jstat",
    "kong api gateway": "kong",
    "lightgbm 4.0+": "lightgbm",
    "liquibase oss 4.x": "liquibase",
    "lru_cache": "functools.lru_cache",
    "lsof -i": "lsof",
    "mcp python sdk": "mcp",
    "mlflow 2.10+": "mlflow",
    "mockito and other test doubles": "mockito",
    "mysql 8+": "mysql",
    "netstat -s": "netstat",
    "nmap --scan-flags syn": "nmap",
    "nvcc --ptxas-options=-v": "nvcc",
    "nvcc -rdc=true": "nvcc",
    "openai python sdk": "openai",
    "optuna 3.3+": "optuna",
    "perf stat -e dtlb-load-misses": "perf",
    "pg_dump --schema-only": "pg_dump",
    "priorityqueue": "java.util.priorityqueue",
    "prometheus and grafana": "prometheus",
    "py-spy record --gil": "py-spy",
    "pydantic-settings 2.x": "pydantic-settings",
    "python functools.cache": "functools.cache",
    "python functools.lru_cache": "functools.lru_cache",
    "pytorch 2.x": "pytorch",
    "re module": "re",
    "redis-py 6+": "redis-py",
    "ruler benchmark": "ruler",
    "seldon core": "seldon",
    "serviceloader": "java.util.serviceloader",
    "shap 0.44+": "shap",
    "sockjs client": "sockjs",
    "sorteddict": "sortedcontainers.sorteddict",
    "sqlalchemy 2.0": "sqlalchemy",
    "sqlalchemy 2.x": "sqlalchemy",
    "ss -tan": "ss",
    "ss -tn": "ss",
    "struct module": "struct",
    "tcpdump -i eth0 port 5432": "tcpdump",
    "terraform cli": "terraform",
    "testcontainers 1.20.x": "testcontainers",
    "tf": "tensorflow",
    "tf privacy": "tensorflow privacy",
    "trio 0.33": "trio",
    "typing.protocol [3.8]": "typing.protocol",
    "weakref module": "weakref",
    "xgboost 2.0+": "xgboost",
    # --- 2026-08-04 post-audit renames ---------------------------------------------
    # The devops/cuda/cs_fundamentals factual audit renamed tools in ~40 §11 rows. Most
    # were fixed by renaming the bank record, which keeps the authored description. These
    # three are the cases where the OLD written form still exists somewhere in the repo,
    # so the merge needs an alias as well -- and note the survivor is aliased where its
    # own key would otherwise not be reached ("rootless buildkit" is what every remaining
    # citation says, so the label below forces the product name back).
    "rootless buildkit": "buildkit",
    "helm 4": "helm",                     # sibling of the existing "helm 3" entry
    "grafana cloud k6": "k6 cloud",       # backend/ still writes the old "Grafana k6 Cloud"
    "cloud spanner": "spanner",
    "avalara": "avalara avatax",
    # --- written forms merged by the 2026-12 tech-bank audit ---
    "dcgm-exporter": "dcgm exporter",
    "go tool pprof": "pprof",
    "google cloud storage": "gcs",
    "jdk flight recorder": "jfr",
    "criterion.rs": "criterion",
    "google.golang.org/grpc": "grpc-go",
    "kubernetes gateway api": "gateway api",
    "lm studio bionic": "lm studio",
    "openapi-generator-cli": "openapi generator",
    "otel ebpf profiler": "opentelemetry ebpf profiler",
    "sigstore cosign": "cosign",
    "agent-framework-azure-ai": "microsoft agent framework",
    "agent-framework-copilotstudio": "microsoft agent framework",
    "agent-framework-foundry": "microsoft agent framework",
    "agentskills.io standard": "agent skills",
    "agentskills.io/specification": "agent skills",
    "apple foundation models framework": "apple foundation models",
    "argo cd image updater": "argocd image updater",
    "azure durable functions": "durable functions",
    "backstage catalog": "backstage",
    "cloudevents sdks": "cloudevents",
    "clusterprofile": "cluster inventory api",
    "compute optimizer": "aws compute optimizer",
    "connectrpc.com/connect/v2": "connect-go",
    "diagrams.net": "draw.io",
    "ec2 capacity blocks for ml": "ec2 capacity blocks",
    "eleutherai lm-evaluation-harness": "lm-evaluation-harness",
    "envoy ext_proc": "ext_proc",
    "eventbridge api destinations": "aws eventbridge api destinations",
    "flyway community 12.x": "flyway",
    "focus 1.4": "focus",
    "git bisect run": "git bisect",
    "golang.org/x/perf/cmd/benchstat": "benchstat",
    "golangci-lint contextcheck": "contextcheck",
    "google/wire": "github.com/google/wire",
    "graalvm for jdk 25": "graalvm",
    "grafana continuous profiling": "grafana pyroscope",
    "grpc-java 1.85.0": "grpc-java",
    "hibernate": "hibernate 7.x",
    "jackson 3 jackson-databind": "tools.jackson.core:jackson-databind",
    "jcmd <pid> thread.print": "jcmd thread.print",
    "jcmd <pid> vm.native_memory summary": "jcmd <pid> vm.native_memory",
    "jdk aot cache": "aot cache",
    "jmoiron/sqlx": "github.com/jmoiron/sqlx",
    "junit jupiter 6.0.x": "junit jupiter",
    "kong gateway": "kong",
    "kubecost 3.0": "kubecost",
    "kubectl describe pod": "kubectl",
    "kubectl get resourceslices": "kubectl",
    "kubectl rollout history": "kubectl rollout",
    "kubernetes gateway api inference extension": "gateway api inference extension",
    "langchain_anthropic": "langchain-anthropic",
    "langchain_openai": "langchain-openai",
    "liquibase community 5.x": "liquibase",
    "llada 1.5": "llada",
    "ml kit genai apis": "ml kit genai",
    "nvidia dynamo 1.0": "nvidia dynamo",
    "ollama ps": "ollama",
    "openai gpt-live-1": "gpt-live 1",
    "openai gpt-live-transcribe": "gpt-live-transcribe",
    "openapi-generator": "openapi generator",
    "opentelemetry go sdk": "go.opentelemetry.io/otel/sdk",
    "opentelemetry semantic conventions spec": "semantic conventions",
    "org.cyclonedx.bom": "gradle org.cyclonedx.bom",
    "org.wiremock:wiremock-standalone 3.13.x": "wiremock",
    "ort genai": "onnx runtime genai",
    "otel genai semconv": "opentelemetry genai semantic conventions",
    "podcertificaterequest": "kubernetes pod certificates",
    "prometheus openmetrics exposition": "openmetrics",
    "pyroscope": "grafana pyroscope",
    "quartz scheduler": "quartz",
    "rds proxy": "aws rds proxy",
    "runtime/pprof block profile": "block profile",
    "sd-jwt libraries": "sd-jwt",
    "spring ai 1.0.x": "spring ai",
    "spring boot 4.0.x": "spring boot",
    "spring boot 4.1.x": "spring boot",
    "spring boot @configurationproperties": "@configurationproperties",
    "spring framework 7.0.x": "spring framework",
    "spring security 7.1": "spring security 7.x",
    "spring.threads.virtual.enabled": "spring.threads.virtual.enabled=true",
    "standard webhooks tooling": "standard webhooks",
    "stream.gather": "java.util.stream.gatherers",
    "testcontainers 2.0.x": "testcontainers",
    "testcontainers 2.x": "testcontainers",
    "tomcat 11": "tomcat",
    "uber-go/automaxprocs": "go.uber.org/automaxprocs",
    "volcano 1.15": "volcano",
    "vpc lattice": "amazon vpc lattice",
    "google bigquery": "bigquery",
    "amazon s3": "s3",
    "amazon cloudfront": "cloudfront",
    "databricks-tecton": "tecton",
    "amazon eventbridge": "eventbridge",
    "databricks unity catalog": "unity catalog",
    "acorn-1": "acorn",
    "alibaba sentinel": "sentinel",
    "amazon api gateway": "aws api gateway",
    "amazon ec2": "ec2",
    "amazon iam": "iam",
    "amazon kinesis data streams": "amazon kinesis",
    "amazon rds": "rds",
    "amazon route 53": "route 53",
    "amazon sagemaker": "aws sagemaker",
    "amd smi": "amd-smi",
    "anyio pytest plugin": "anyio",
    "astronomer": "astronomer astro",
    "aws s3 tables": "amazon s3 tables",
    "azure blob storage": "blob storage",
    "azure workload identity": "workload identity",
    "cilium hubble": "hubble",
    "cognito": "aws cognito",
    "databricks photon": "photon",
    "datadog llm observability": "datadog llm obs",
    "dbt core": "dbt",
    "dxc": "directxshadercompiler",
    "dynamodb accelerator": "aws dax",
    "evidently": "evidently ai",
    "firestore listeners": "firestore",
    "gitlab ci/cd": "gitlab ci",
    "google cloud run": "cloud run",
    "google cloud spanner": "spanner",
    "hashicorp consul": "consul",
    "hf tokenizers": "tokenizers",
    "horizontal pod autoscaler": "kubernetes hpa",
    "hubble relay": "hubble",
    "hubble ui": "hubble",
    "interpreterpoolexecutor": "concurrent.futures.interpreterpoolexecutor",
    "knative serving": "knative",
    "kubernetes cluster autoscaler": "cluster autoscaler",
    "label studio ml backend": "label studio",
    "memorydb": "amazon memorydb",
    "metal framework": "metal",
    "metal performance shaders graph": "mpsgraph",
    "milvus cost-based filter planner": "milvus",
    "mlc llm": "mlc-llm",
    "mongodb server": "mongodb",
    "mps control daemon": "nvidia-cuda-mps-control",
    "nemo rl": "nemo-rl",
    "neo4j vector index": "neo4j",
    "netflix chaos monkey": "chaos monkey",
    "nvidia dcgm": "dcgm",
    "nvidia k8s-device-plugin": "nvidia device plugin",
    "nvidia merlin": "merlin",
    "nvidia-cutlass-dsl": "cute dsl",
    "open quantum safe": "liboqs",
    "perfetto ui": "perfetto",
    "prometheus-client": "prometheus_client",
    "py_webauthn": "webauthn",
    "qdrant filterable hnsw": "qdrant",
    "react aria components": "react aria",
    "react developer tools": "react devtools",
    "react devtools profiler": "react devtools",
    "redis probabilistic data types": "redis",
    "s2 geometry": "google s2geometry",
    "sagemaker batch transform": "aws sagemaker",
    "sagemaker serverless inference": "aws sagemaker",
    "stripe node library": "stripe",
    "trino server": "trino",
    "trino web ui": "trino",
    "uber h3": "h3",
    "weaviate acorn": "acorn",
    "xcode gpu tools": "xcode",
    "zod mini": "zod",
    "zstandard": "zstd",
    "chrome ux report": "crux",
    "material ui": "mui",
    "radix ui": "radix primitives",
}
# The reverse problem: ONE name, two unrelated products. tech_key merges by name, so a
# homonym silently fuses them and the entry describes neither. Disambiguated by the section
# that teaches it. Medusa is the Cassandra backup tool in database/, and the
# speculative-decoding method in llm/.
TECH_HOMONYMS = {
    "medusa": {"llm": "Medusa (speculative decoding)"},
    # Stanford's HELM benchmark vs Helm the Kubernetes package manager. tech_key lowercases,
    # so `| **HELM** | Holistic evaluation | Stanford; multi-scenario |` in
    # llm/evaluation_and_benchmarks landed on the k8s tool's row -- which then shipped titled
    # "Helm", described as a package manager, carrying a Stanford-eval citation. Verified
    # section-separable before adding this: the only llm/ mentions of Helm-the-k8s-tool are
    # prose in a bullet and two case studies, none of which the §11 walk indexes.
    "helm": {"llm": "HELM (Stanford)"},
    # Python's bisect module vs `git bisect`. The bank record papered over it in prose.
    "bisect": {"devops": "git bisect"},
    # Flux CD vs FLUX the text-to-image model. That record literally opens
    # "Name collision:", which is the tell that a homonym entry was missing.
    "flux": {"llm": "FLUX (text-to-image)"},
    # YaRN, the RoPE context-extension method, vs Apache YARN, the Hadoop resource manager.
    # tech_key strips "apache ", so both land on "yarn". Outside these sections the bare
    # word is the JavaScript package manager.
    "yarn": {"llm": "YaRN (context extension)", "technologies": "Apache YARN",
             "database": "Apache YARN", "hld": "Apache YARN", "ml": "Apache YARN",
             "mlops": "Apache YARN"},
    # Apache AGE, the Postgres graph extension, vs age, the file encryption tool.
    "age": {"database": "Apache AGE"},
    # Fiddler AI, the model-monitoring SaaS, vs Fiddler, the HTTP debugging proxy.
    "fiddler": {"ml": "Fiddler AI", "mlops": "Fiddler AI", "llm": "Fiddler AI"},
}
# The DISPLAY name is normally voted on from the surface forms the modules actually wrote.
# Two cases need that vote overridden, and both fail the same way without it: the row keeps
# the ambiguous name AND, because the bank lookup is keyed on display name, it collects the
# wrong record -- a wrong answer wearing the costume of a duplicate.
#   1. A homonym, where both halves were written identically ("Medusa").
#   2. A merge whose winning form is the ambiguous one: five modules wrote bare "Triton"
#      for the kernel DSL, so the vote would re-elect the very word being disambiguated.
# Whatever is forced here MUST match a `###` record name in the bank, or the record orphans
# and its description silently stops rendering. The coverage line catches that.
TECH_LABELS = {
    "openai triton": "OpenAI Triton",
    "nvidia triton": "NVIDIA Triton",
    "@async": "@Async",
    "@httpexchange": "@HttpExchange",
    "@scheduled": "@Scheduled",
    "@scope": "@Scope",
    "anthropic": "anthropic",
    "anthropic computer use": "Anthropic Computer Use API",
    "anthropic message batches": "Anthropic Message Batches API",
    "antlr": "ANTLR",
    "applicationeventpublisher": "ApplicationEventPublisher",
    "argocd": "ArgoCD",
    "aurora": "Aurora",
    "aws api gateway": "AWS API Gateway",
    "aws secrets manager": "AWS Secrets Manager",
    "azure key vault": "Azure Key Vault",
    "bedrock guardrails": "AWS Bedrock Guardrails",
    "blackbox_exporter": "blackbox_exporter",
    "bouncycastle": "Bouncy Castle",
    "browser-use": "browser-use",
    "byte buddy": "Byte Buddy",
    "cdk": "AWS CDK",
    # PINNED, not cosmetic. "Lucene" and "Apache Lucene" are the same key, and the display
    # name is VOTED over surface forms with shortest-wins-ties -- so the tie that used to
    # resolve to "Lucene" flipped the moment database/elasticsearch_internals added a third
    # "Apache Lucene" citation. A flipped display name stops matching the `### Lucene`
    # heading in search-retrieval.md, and the record silently becomes an orphan while the
    # tool is still taught. Pin every name whose bank record could lose this vote.
    "lucene": "Lucene",
    # Same vote hazard, opposite direction: the bank record is lowercase `### safetensors`
    # and two modules write the camel-case brand form, so the label flipped and orphaned it.
    "safetensors": "safetensors",
    "claude": "Claude",
    "cloudformation": "AWS CloudFormation",
    "cloudwatch": "AWS CloudWatch",
    "cohere embed": "Cohere Embed API",
    "cohere rerank": "Cohere Rerank",
    "cudnn": "cuDNN",
    "datasets": "datasets",
    "diffusers": "diffusers",
    "dynamodb": "DynamoDB",
    "entra id": "Microsoft Entra ID",
    "flashattention": "FlashAttention",
    "gemini live": "Gemini Live API",
    "git lfs": "Git LFS",
    "google autovalue": "Google AutoValue",
    "gpt-4o": "GPT-4o",
    "graphrag": "Microsoft GraphRAG",
    "hashicorp/raft": "hashicorp/raft",
    # Pins the display name against the `vault` alias above: the vote is by surface form
    # with shortest-wins-ties, so one future bare "Vault" would otherwise flip the label
    # and orphan the `### HashiCorp Vault` record. Must match that heading exactly.
    "hashicorp vault": "HashiCorp Vault",
    "helm": "Helm",
    "httpx.asyncclient": "httpx.AsyncClient",
    "hugging face": "Hugging Face",
    "huggingface trainer": "Hugging Face Trainer",
    "junit 5": "JUnit 5",
    "k6 cloud": "Grafana Cloud k6",
    "lm-eval-harness": "LM-Eval Harness",
    "mcp": "mcp",
    "micrometer tracing": "Micrometer Tracing",
    "mysql innodb": "MySQL InnoDB",
    "native-image": "GraalVM native-image",
    "nsight compute": "Nsight Compute",
    "nsight systems": "Nsight Systems",
    "onnx runtime": "ONNX Runtime",
    "openai": "openai",
    "openai embeddings": "OpenAI Embeddings API",
    "openai-agents": "openai-agents",
    "openvino": "OpenVINO",
    "oracle": "Oracle Database",
    "peft": "PEFT",
    "privatelink": "PrivateLink",
    "pub/sub": "Google Pub/Sub",
    "rabbitmq stomp plugin": "RabbitMQ STOMP plugin",
    "rank_bm25": "rank_bm25",
    "re2": "RE2",
    "reachability metadata repository": "GraalVM Reachability Metadata Repository",
    "reactor-test": "Reactor Test",
    "restclient": "RestClient",
    "ruff": "ruff",
    "rxjava": "RxJava",
    "scipy.stats": "scipy.stats",
    "semantic kernel": "Semantic Kernel",
    "sentence-transformers": "sentence-transformers",
    "slf4j": "SLF4J",
    "sns": "AWS SNS",
    "spanner": "Google Spanner",
    "spring boot actuator": "Spring Boot Actuator",
    "spring kafka": "Spring Kafka",
    "spring security oauth2 resource server": "Spring Security OAuth2 Resource Server",
    "spring statemachine": "Spring Statemachine",
    "spring websocket": "Spring WebSocket",
    "sqs": "AWS SQS",
    "step functions": "AWS Step Functions",
    "tavily search": "Tavily Search",
    "tgi": "HuggingFace TGI",
    "tokenizers": "tokenizers",
    "transformer engine": "Transformer Engine",
    "vertex ai": "Vertex AI",
    "vmstat": "vmstat",
    "anyio": "anyio",
    "arize": "Arize",
    "array": "array",
    "arraydeque": "ArrayDeque",
    "asyncio.taskgroup": "asyncio.TaskGroup",
    "bisect": "bisect",
    "catboost": "CatBoost",
    "cilium": "Cilium",
    "claude 3.5 sonnet": "Claude 3.5 Sonnet",
    "claude extended thinking": "Claude extended thinking",
    "collectors": "Collectors",
    "compute-sanitizer --tool racecheck": "compute-sanitizer --tool racecheck",
    "consul connect": "Consul Connect",
    "cuobjdump": "cuobjdump",
    "curl": "curl",
    "cursor": "Cursor IDE",
    "dataclasses": "dataclasses",
    "datadog llm obs": "Datadog LLM Obs",
    "dcgm": "DCGM",
    "dcgm exporter": "DCGM exporter",
    "envoy": "Envoy",
    "explain": "EXPLAIN",
    "fastapi": "FastAPI",
    "aws rds proxy": "AWS RDS Proxy",
    "amazon memorydb": "Amazon MemoryDB",
    "astronomer astro": "Astronomer Astro",
    "cloudfront": "CloudFront",
    "ec2": "EC2",
    "gcs": "GCS",
    "hibernate 7.x": "Hibernate 7.x",
    "onnx runtime genai": "ONNX Runtime GenAI",
    "openapi generator": "OpenAPI Generator",
    "grpc-go": "grpc-go",
    "langchain-anthropic": "langchain-anthropic",
    "pprof": "pprof",
    "tools.jackson.core:jackson-databind": "tools.jackson.core:jackson-databind",
    "opentelemetry ebpf profiler": "OpenTelemetry eBPF profiler",
    "cluster inventory api": "Cluster Inventory API",
    "aws eventbridge api destinations": "AWS EventBridge API destinations",
    "github.com/google/wire": "github.com/google/wire",
    "github.com/jmoiron/sqlx": "github.com/jmoiron/sqlx",
    "go.opentelemetry.io/otel/sdk": "go.opentelemetry.io/otel/sdk",
    "gradle org.cyclonedx.bom": "Gradle org.cyclonedx.bom",
    "opentelemetry genai semantic conventions": "OpenTelemetry GenAI semantic conventions",
    "kubernetes pod certificates": "Kubernetes pod certificates",
    "java.util.stream.gatherers": "java.util.stream.Gatherers",
    "go.uber.org/automaxprocs": "go.uber.org/automaxprocs",
    "amazon s3 tables": "Amazon S3 Tables",
    "directxshadercompiler": "DirectXShaderCompiler",
    "concurrent.futures.interpreterpoolexecutor": "concurrent.futures.InterpreterPoolExecutor",
    "nvidia-cuda-mps-control": "nvidia-cuda-mps-control",
    "google s2geometry": "Google s2geometry",
    "flyway": "Flyway",
    "functools.cache": "functools.cache",
    "functools.lru_cache": "functools.lru_cache",
    "gaia": "GAIA",
    "gguf": "GGUF",
    "graalvm": "GraalVM",
    "h2": "H2 Database",
    "iperf3": "iperf3",
    "jakarta.servlet.filterchain": "jakarta.servlet.FilterChain",
    "java.util.concurrent.executors": "java.util.concurrent.Executors",
    "java.util.priorityqueue": "java.util.PriorityQueue",
    "java.util.serviceloader": "java.util.ServiceLoader",
    "javac": "javac",
    "jdbc": "JDBC",
    "jfr jdk.virtualthreadpinned": "JFR jdk.VirtualThreadPinned",
    "jmap": "jmap",
    "jstack": "jstack",
    "jstat": "jstat",
    "kong": "Kong",
    "lightgbm": "LightGBM",
    "liquibase": "Liquibase",
    "lsof": "lsof",
    "mlflow": "MLflow",
    "mockito": "Mockito",
    "mysql": "MySQL",
    "netstat": "netstat",
    "nmap": "nmap",
    "nvcc": "nvcc",
    "optuna": "Optuna",
    "perf": "perf",
    "pg_dump": "pg_dump",
    "processpoolexecutor": "ProcessPoolExecutor",
    "prometheus": "Prometheus",
    "py-spy": "py-spy",
    "pydantic-settings": "pydantic-settings",
    "pytorch": "PyTorch",
    "re": "re",
    "redis-py": "redis-py",
    "reentrantlock": "ReentrantLock",
    "ruler": "RULER",
    "seldon": "Seldon Core",
    "shap": "SHAP",
    "sockjs": "SockJS",
    "sortedcontainers.sorteddict": "sortedcontainers.SortedDict",
    "sqlalchemy": "SQLAlchemy",
    "ss": "ss",
    "string.chars": "String.chars",
    "struct": "struct",
    "tcpdump": "tcpdump",
    "tensorflow": "TensorFlow",
    "tensorflow privacy": "TensorFlow Privacy",
    "terraform": "Terraform",
    "testcontainers": "Testcontainers",
    "treemap": "TreeMap",
    "trio": "trio",
    "typing.protocol": "typing.Protocol",
    "weakref": "weakref",
    "xgboost": "XGBoost",
    # 2026-08-04: the audit left "rootless BuildKit" as the ONLY written form, so the
    # vote would elect a mode of the product rather than the product.
    "buildkit": "BuildKit",
    "avalara avatax": "Avalara AvaTax",
}
TECH_LABELS.update({v.lower(): v for m in TECH_HOMONYMS.values() for v in m.values()})


def tech_key(name, section=None):
    """Merge key. "Apache Kafka"/"Kafka" and "Pydantic v2"/"Pydantic" are one tool;
    "Redis"/"Redis Cluster" are deliberately not. `section` disambiguates homonyms."""
    key = re.sub(r"^apache\s+", "", name.lower())
    key = re.sub(r"\s+v\d[\d.]*$", "", key)
    key = re.sub(r"\s+", " ", key).strip(" .")
    key = TECH_ALIASES.get(key, key)
    if section and key in TECH_HOMONYMS:
        return TECH_HOMONYMS[key].get(section, key).lower()
    return key


def _split_outside_parens(cell):
    """Split on the separators, but NEVER inside brackets.

    `ICU (ICU4C / ICU4J)` is ONE tool whose parenthetical happens to contain a slash.
    Splitting blind produced 'ICU (ICU4C' (kept -- the guard below only caught an
    unmatched CLOSER) and 'ICU4J)' (dropped), i.e. one real tool turned into one
    mangled name. Same shape for 'Gemini 3.x (3.1, 3.0)' and
    'MongoDB Java Driver (sync / reactive)'. 20 entries in the shipped index."""
    depth, buf, out = 0, [], []
    i = 0
    while i < len(cell):
        ch = cell[i]
        if ch in "([":
            depth += 1
        elif ch in ")]":
            depth = max(0, depth - 1)
        if depth == 0:
            mo = NAME_SPLIT_RE.match(cell, i)
            if mo:
                out.append("".join(buf)); buf = []
                i = mo.end(); continue
        buf.append(ch); i += 1
    out.append("".join(buf))
    return out


def _tech_names(cell):
    for part in _split_outside_parens(cell):
        got = clean_tech_name(part)
        if got:
            yield got


# Not every §11 is a table. Two bold-lead bullet shapes carry real products, and the
# three hand-written technologies/ deep dives use them almost exclusively -- the
# Airflow card read "0 tools" until this pass existed.
#
#   labelled:  - **Metadata DB:** **PostgreSQL** (recommended for HA) or **MySQL 8+**
#              -> the first bold is the LABEL (it ends in a colon); the tools follow
#   dashed:    - **perf_analyzer** — sweeps concurrency, reporting **throughput** ...
#              -> the first bold IS the tool; later bolds are prose emphasis, not tools
#
# A bullet matching NEITHER shape is prose that happens to contain bold, and is
# skipped: taking its bold spans indexes sentence fragments ("Always front Triton
# with a gateway") as if they were products.
BULLET_RE = re.compile(r"^\s*[-*+]\s+(.*)$")
BOLD_SPAN_RE = re.compile(r"\*\*([^*]+)\*\*")
DASH_LEAD_RE = re.compile(r"^\s*[—–-]\s")


def tech_from_bullets(body):
    out = []
    for line in body:
        m = BULLET_RE.match(line)
        if not m:
            continue
        text = m.group(1)
        spans = BOLD_SPAN_RE.findall(text)
        if not spans:
            continue
        first = spans[0].rstrip()
        if first.endswith(":"):
            names, blurb = spans[1:], first.rstrip(":").strip()
        elif DASH_LEAD_RE.match(text[text.index("**" + spans[0] + "**") + len(spans[0]) + 4:]):
            names, blurb = spans[:1], tech_strip_md(re.sub(r"^\s*[—–-]\s*", "", text.split("**", 2)[-1]))
        else:
            continue
        for span in names:
            for name in _tech_names(span):
                out.append((name, blurb[:BLURB_MAX]))
    return out


def _study_order():
    """{section: [module slug, ...]} read out of app.js's STUDY_ORDER literal, in file
    order -- so a Python dict's insertion order matches JS `Object.keys(STUDY_ORDER)`.
    Returns {} if app.js cannot be read; callers must degrade, never crash."""
    try:
        app_src = open(os.path.join(GAME_DIR, "app.js"), encoding="utf-8").read()
        return _section_arrays(STUDY_ORDER_RE.search(app_src).group(1))
    except Exception:
        return {}


# ---- deep dives pinned on the Technologies screen ---------------------------
#
# The screen pins the hand-written product deep dives above the derived index. This used
# to be `m["m"].startswith("technologies/")`, which was correct when technologies/ was the
# only place a product page could live -- and silently wrong the moment the placement rule
# ("a product lives in the section owning its DOMAIN; technologies/ is for the homeless
# ones") put Kafka in backend/, Redis in database/ and PyTorch in ml/. Nine product deep
# dives existed and the screen showed none of them.
#
# The list is AUTHORED, not derived, because the filename is not a safe rule. Ten pages
# match `*_deep_dive` or `*_internals` and are CONCEPT pages -- caching strategies, TCP/IP,
# character encoding, indexing -- which have no business on a screen about tools. Naming
# them explicitly in CONCEPT_DEEP_DIVES is what lets the guard below tell "deliberately
# excluded" apart from "someone forgot", which is the distinction this repo keeps losing.
#
# Key is "<module id>/<source file>", so a deep-dive SUB-FILE addresses fine.
# Anything under technologies/ is pinned automatically and needs no entry.
PRODUCT_DEEP_DIVES = {
    "backend/kafka_deep_dive/kafka_deep_dive.md",
    "backend/rabbitmq_deep_dive/rabbitmq_deep_dive.md",
    "database/dynamodb_deep_dive/dynamodb_deep_dive.md",
    "database/elasticsearch_internals/elasticsearch_internals.md",
    "database/mongodb_internals/mongodb_internals.md",
    "database/mysql_innodb_internals/mysql_innodb_internals.md",
    "database/postgresql_internals/postgresql_internals.md",
    "database/redis_internals/redis_internals.md",
    "devops/observability_tracing_and_otel/opentelemetry_deep_dive.md",
    "fastapi/pydantic_v2_deep_dive/pydantic_v2_deep_dive.md",
    "java/jvm_internals/jvm_internals.md",
    "llm/faiss_deep_dive/faiss_deep_dive.md",
    "llm/vllm_deep_dive/vllm_deep_dive.md",
    "ml/mlflow_deep_dive/mlflow_deep_dive.md",
    "ml/pytorch_deep_dive/pytorch_deep_dive.md",
    "mlops/model_serving_platforms/kserve_deep_dive.md",
    "rust/async_runtimes_and_executors/tokio_deep_dive.md",
}
# Matches the same filename pattern but teaches a CONCEPT, not a product. Listed so the
# guard stays silent about them and loud about anything new.
CONCEPT_DEEP_DIVES = {
    "backend/caching_strategies_deep_dive/caching_strategies_deep_dive.md",
    "backend/connection_pooling_deep_dive/connection_pooling_deep_dive.md",
    "backend/database_types_deep_dive/database_types_deep_dive.md",
    "backend/tcp_ip_deep_dive/tcp_ip_deep_dive.md",
    "cs_fundamentals/character_encoding_deep_dive/character_encoding_deep_dive.md",
    "database/indexing_deep_dive/indexing_deep_dive.md",
    "database/storage_engines_internals/storage_engines_internals.md",
    "java/collections_internals/collections_internals.md",
    "llm/browser_agents_deep_dive/browser_agents_deep_dive.md",
    "ml/natural_language_processing/tokenization_deep_dive.md",
    "python/asyncio_and_event_loop/event_loop_internals.md",
}
DEEP_NAME_RE = re.compile(r"(?:_deep_dive|_internals)\.md$")


def _deep_dive_pins(modules, tools_in):
    """([[moduleIdx, toolCount], ...], [error, ...]) -- the pinned cards, plus a FATAL
    complaint about any deep-dive-shaped page in neither list. Without the complaint the
    next product page is simply absent from the screen, with a green build and nothing to
    read: the exact failure this file's other guards exist to prevent."""
    deep, errs = [], []
    for i, m in enumerate(modules):
        path = f"{m['m']}/{m['f']}"
        in_tech_section = m["m"].startswith("technologies/")
        if in_tech_section or path in PRODUCT_DEEP_DIVES:
            deep.append([i, tools_in.get(i, 0)])
        elif DEEP_NAME_RE.search(m["f"]) and path not in CONCEPT_DEEP_DIVES:
            errs.append(
                f"{path} looks like a deep dive but is in neither PRODUCT_DEEP_DIVES nor "
                f"CONCEPT_DEEP_DIVES in build_tech.py -- add it to one. A product page "
                f"left out is invisible on the Technologies screen; a concept page left "
                f"in would be filed as a tool.")
    return deep, errs


def build_tech_index(bank=None):
    """{anchors, modules, tech, trade, secs, deep} -- the whole-repo technology +
    tradeoff index, with everything the Technologies screen used to recompute on EVERY
    render precomputed here instead (see the `h`/`s`/`secs`/`deep` notes at the bottom).
    `bank` is the parsed tech_bank, folded into the search haystack so the authored
    summary and description are searchable without the browser touching them."""
    anchors, anchor_ids = [], {}
    modules, module_ids = [], {}
    tech = {}            # key -> {"forms": Counter-ish dict, "uses": [(modIdx, blurb)]}
    trade = []

    def anchor_idx(heading):
        a = reader_slug(heading)
        if a not in anchor_ids:
            anchor_ids[a] = len(anchors)
            anchors.append(a)
        return anchor_ids[a]

    def module_idx(module, source_file, title):
        key = (module, source_file)
        if key not in module_ids:
            module_ids[key] = len(modules)
            modules.append({"m": module, "f": source_file, "t": title, "a": [-1, -1]})
        return module_ids[key]

    for root, dirs, files in os.walk(BASE_DIR):
        dirs.sort()
        rel = os.path.relpath(root, BASE_DIR)
        if rel == ".":
            continue
        parts = rel.split(os.sep)
        section = parts[0]
        if section in SKIP_SECTIONS or SKIP_PATH_PARTS.intersection(parts) or in_tech_bank(rel):
            continue
        # Same module-id rule as the bank: 2 segments, 3 for book. A file deeper than
        # that folds into its parent module and carries the rest in source_file.
        depth = 3 if section == "book" else 2
        if len(parts) < depth:
            continue
        module = "/".join(parts[:depth])
        sub = "/".join(parts[depth:])
        for fn in sorted(files):
            if not fn.endswith(".md") or fn == "CLAUDE.md":
                continue
            source_file = f"{sub}/{fn}" if sub else fn
            try:
                lines = open(os.path.join(root, fn), encoding="utf-8").read().split("\n")
            except OSError:
                continue
            i11 = next((i for i, l in enumerate(lines) if TECH_HDR.match(l)), None)
            i8 = next((i for i, l in enumerate(lines) if TRADE_HDR.match(l)), None)
            if i11 is None and i8 is None:
                continue
            title = next((tech_strip_md(l[2:]) for l in lines[:40] if l.startswith("# ")), None)
            mi = module_idx(module, source_file, title)

            if i11 is not None:
                modules[mi]["a"][0] = anchor_idx(lines[i11][3:])
                body = []
                for l in lines[i11 + 1:]:
                    if l.startswith("## "):
                        break
                    body.append(l)
                found = []
                for hdr, rows in md_tables(body):
                    h0 = tech_strip_md(hdr[0]).lower() if hdr else ""
                    h1 = tech_strip_md(hdr[1]).lower() if len(hdr) > 1 else ""
                    grouped = h0 in CATEGORY_HEADS and h1 in TOOLLIST_HEADS
                    # A transposed feature matrix: the axis is in column 0 and the
                    # products are the remaining HEADER cells. Skip it outright rather
                    # than harvesting those header products -- they are already indexed
                    # from the module's real tool table, and reading them here would
                    # invent index entries ("gunicorn + uvicorn-worker", "uvicorn 0.51+")
                    # that no bank record covers. Dropping a matrix costs nothing; the
                    # only thing in its first column is the comparison axis.
                    if not grouped and h0 in COMPARISON_HEADS and len(hdr) >= 4:
                        continue
                    if h0 in SYMBOL_HEADS and len(hdr) == 2:
                        continue
                    for row in rows:
                        if not row or not row[0].strip():
                            continue
                        if grouped:
                            listing = re.sub(r"\([^)]*\)", "", tech_strip_md(row[1] if len(row) > 1 else ""))
                            names = [n for part in LIST_SPLIT_RE.split(listing) for n in _tech_names(part)]
                            blurb = tech_strip_md(row[0])
                        else:
                            names = list(_tech_names(row[0]))
                            blurb = " — ".join(tech_strip_md(c) for c in row[1:3] if c.strip())
                        found += [(name, blurb[:BLURB_MAX]) for name in names]
                # Merged, not fallback: the technologies/ deep dives carry BOTH a flags
                # table and the bullet prose that names the actual products, so a
                # table-first-wins rule indexed Triton as 19 CLI flags and no tools.
                found += tech_from_bullets(body)
                for name, blurb in found:
                    # section-aware so a homonym taught in two worlds stays two entries
                    entry = tech.setdefault(tech_key(name, module.split("/")[0]), {"forms": {}, "uses": []})
                    entry["forms"][name] = entry["forms"].get(name, 0) + 1
                    entry["uses"].append([mi, blurb])

            if i8 is not None:
                modules[mi]["a"][1] = anchor_idx(lines[i8][3:])
                body = []
                for l in lines[i8 + 1:]:
                    if l.startswith("## "):
                        break
                    body.append(l)
                tabs = md_tables(body)
                if tabs:
                    # The FIRST table is the module's headline decision table; the rest
                    # are drill-downs the reader already renders. Digest, don't mirror.
                    hdr, rows = tabs[0]
                    head = [tech_strip_md(c)[:36] for c in hdr][:3]
                    digest = []
                    for row in rows[:5]:
                        cells = [tech_strip_md(c)[:72] for c in row][:3]
                        while cells and not cells[-1]:
                            cells.pop()
                        if cells and cells[0]:
                            digest.append(cells)
                    if digest:
                        trade.append({"i": mi, "h": head, "r": digest})

    # ---- everything below here is PRECOMPUTE, not indexing ----------------------
    # The Technologies screen used to rebuild all of this inside renderTech(), on every
    # render, from data that never depends on user state: a 574,532-character lowercase
    # haystack across 3,809 rows, a Set of sections per row, a whole-index pass to count
    # the tools in each hand-written deep dive, and a 607-row map+sort for the tradeoff
    # tab. None of it can change between renders, so none of it belongs in the browser --
    # the same reason scripts/build_diagrams.mjs pre-renders Mermaid to static SVG.
    order = _study_order()
    sec_pos = {s: i for i, s in enumerate(order)}
    def sec_rank(s):
        return sec_pos.get(s, 998) + 1

    # techName(m) in app.js = m.t || fileLabel(m.f) || prettyMod(m.m). All 613 modules
    # carry a title today; the fallback exists so a future untitled page still gets a
    # searchable string rather than "None".
    def mod_title(m):
        return m["t"] or os.path.basename(m["f"])[:-3].replace("_", " ") or m["m"]

    # Display name = the most common surface form (shortest wins a tie), so a tool
    # written five ways in five sections still reads as one entry.
    tech_out = []
    for key, entry in tech.items():
        name = max(entry["forms"].items(), key=lambda kv: (kv[1], -len(kv[0]), kv[0]))[0]
        if key in TECH_LABELS:
            name = TECH_LABELS[key]
        # One module may list the same tool in two tables — keep the first blurb only.
        seen, uses = set(), []
        for mi, blurb in entry["uses"]:
            if mi in seen:
                continue
            seen.add(mi)
            uses.append([mi, blurb] if blurb else [mi])
        tech_out.append({"n": name, "u": uses})
    # Broadest coverage first: the tools worth learning are the ones many modules reach for.
    tech_out.sort(key=lambda t: (-len(t["u"]), t["n"].lower()))
    # Catalogue rows: records no module cites yet but that carry a **Link:**. A record with
    # neither stays out and is reported as an orphan, since that is usually extractor debris.
    btools = (bank or {}).get("tools") or {}
    cited = {t["n"] for t in tech_out}
    role_mods = defaultdict(Counter)
    for t in tech_out:
        if t["n"] in btools:
            role_mods[btools[t["n"]]["r"][0][0]].update(u[0] for u in t["u"])
    for name in sorted(btools, key=str.lower):
        b = btools[name]
        if name not in cited and b.get("w"):
            # `x`: the modules that teach this tool's primary role most.
            tech_out.append({"n": name, "u": [],
                             "x": [m for m, _ in role_mods[b["r"][0][0]].most_common(3)]})

    # `h` -- the SEARCH HAYSTACK, lowercased and pre-joined. It carries the tool name,
    # every citing module's title and that module's own blurb for it, PLUS the bank's
    # authored short line and description. The short line was never searchable before
    # (renderTech built the haystack from name + provenance only), so 404,755 characters
    # of the best text in the index were displayed and invisible to the search box.
    # Folding the description in here is also what makes a description-only artifact
    # split pointless: a copy of the prose has to live in the haystack either way.
    # `s` -- the row's sections, in first-appearance order, for the section filter.
    for t in tech_out:
        secs, seen_s = [], set()
        for u in t["u"]:
            s = modules[u[0]]["m"].split("/")[0]
            if s not in seen_s:
                seen_s.add(s)
                secs.append(s)
        b = btools.get(t["n"]) or {}
        parts = [t["n"]]
        for u in t["u"]:
            parts.append(mod_title(modules[u[0]]))
            parts.append(u[1] if len(u) > 1 else "")
        parts.append(b.get("s", ""))
        parts.append(b.get("d", ""))
        t["s"] = secs
        t["h"] = " ".join(p for p in parts if p).lower()

    # Tradeoff cards come out in the order you LEARN the material: section order first,
    # then the module's STUDY_ORDER position. app.js applied the same comparator on every
    # render; emitting the array already sorted makes that sort a no-op (Array.sort is
    # stable), so it stays correct whether or not the runtime keeps sorting.
    def so_index(mod_id):
        sec = mod_id.split("/")[0]
        for i, slug in enumerate(order.get(sec, [])):
            if mod_id == slug or mod_id.startswith(slug + "/"):
                return i
        return 9999
    # NOT precomputed, deliberately: the tradeoff tab's own search haystack. It was
    # measured at +53,531 bytes GZIP -- gzip cannot dedupe it against the cells it copies
    # because the copy is lowercased -- to save one pass over 607 rows / ~220 K chars,
    # about 1.7 ms per render of a tab that is not even the default. The per-tool haystack
    # is 3,809 rows and carries text that exists nowhere else in the file; this one is
    # neither. Leaving it at runtime is the cheaper side of the trade.
    trade.sort(key=lambda t: (sec_rank(modules[t["i"]]["m"].split("/")[0]),
                              so_index(modules[t["i"]]["m"]),
                              modules[t["i"]]["m"], modules[t["i"]]["f"]))

    # Sections present in the index, already in the app's canonical order.
    secs_present = sorted({m["m"].split("/")[0] for m in modules}, key=sec_rank)
    # The hand-written product deep dives, pinned above the derived index, each with the
    # number of indexed tools in its stack. That count used to cost a full pass over every
    # tool's every use (~5,800 pairs) to label the cards.
    tools_in = {}
    for t in tech_out:
        for u in t["u"]:
            tools_in[u[0]] = tools_in.get(u[0], 0) + 1
    deep, deep_errs = _deep_dive_pins(modules, tools_in)
    return {"generatedAt": datetime.now(timezone.utc).isoformat(),
            "anchors": anchors, "modules": modules, "tech": tech_out, "trade": trade,
            "secs": secs_present, "deep": deep, "deepErrs": deep_errs}

