"""Builds index["career"] from career/README.md and the career pages.

career/CLAUDE.md defines the page format.
"""

import os
import posixpath
import re
from datetime import date

from build_common import BASE_DIR

LEVELS = {"base": "Base", "entry": "New graduate", "mid": "Mid", "senior": "Senior",
          "staff": "Staff", "principal": "Principal"}
LEVEL_IDS = {label: level for level, label in LEVELS.items()}
KINDS = ("build", "timed", "work", "stories", "mock")
RULES = {"AI on": {"ai": True}, "AI off": {"ai": False}, "needs a network": {"net": True},
         "scored by another person": {"by": "other"}}
ROUNDS = "career/base/rounds.md"
START = "career/start/start.md"
MAX_WORDS = 900
MAX_TASKS = 8
MAX_LINKS = 3
STALE_DAYS = 180

BLOCK_RE = re.compile(r"<!-- career-path -->(.*?)<!-- /career-path -->", re.S)
LINK_RE = re.compile(r"\[([^\]]+)\]\(([^)\s]+)\)")
ID_RE = re.compile(r"`([a-z0-9-]+)`\s*(.*)")
TASK_RE = re.compile(r"\*\*(.+?)\*\* \((?:(\d+) hours?|at work)\):\s*(.*)")
WEEK_RE = re.compile(r'\*\*Every week(?: until "(.+?)" passes)?\*\* \((\d+) hours?\): (.+)')
PLACE_RE = re.compile(r"(.+): \*\*(.+)\*\*")
MONTH_RE = re.compile(r"\([^()]+, (\d{4})-(0[1-9]|1[0-2])\)")


def build_career(base_dir=BASE_DIR, today=None):
    """Returns (career, errors, warnings)."""
    errs, warns = [], []
    texts = _read_pages(base_dir, errs)
    steps, proofs, shared, tracks, sides, placement = {}, {}, {}, {}, [], []

    for rel, text in texts.items():
        err = lambda msg: errs.append(f"{rel}: {msg}")
        folder, stem = posixpath.split(rel[len("career/"):-3])
        _check_links(base_dir, rel, text, err)
        _check_sources(text, today or date.today(), err, lambda msg: warns.append(f"{rel}: {msg}"))
        words = len(re.findall(r"\w[\w'.,-]*", LINK_RE.sub(r"\1", text)))
        if words > MAX_WORDS:
            err(f"{words} words, the limit is {MAX_WORDS}")

        found = _shared_proofs(rel, text, err) if rel == ROUNDS else [
            p for p in (_proof(rel, head, body, "", err) for head, body in _sections(text, "## ")) if p]
        limit = 6 if folder == "side" else 3
        if rel != ROUNDS and len(found) > limit:
            err(f"{len(found)} proofs, the limit is {limit}")
        for pid, proof in found:
            if pid in proofs:
                err(f"proof id '{pid}' is also in {proofs[pid]['page']}")
            proofs[pid] = proof
        ids = [pid for pid, _ in found]

        if rel == ROUNDS:
            for pid in ids:
                shared.setdefault(pid.rsplit("-", 1)[1], []).append(pid)
        elif rel == START:
            placement = _placement(text, err)
        elif folder == "side":
            sides.append((stem, rel, text, ids))
        elif folder != "start":
            level = "base" if folder == "base" else stem
            allowed = {"base": ["base"], "top": ["staff", "principal"]}.get(folder, ["entry", "mid", "senior"])
            if level not in allowed:
                err(f"the file name must be one of {', '.join(allowed)}")
                continue
            key = level if folder in ("base", "top") else f"{folder}/{level}"
            step = steps.setdefault(key, {"level": level, "pages": [], "weekly": [], "proofs": []})
            step["pages"].append(rel)
            step["weekly"] += _weekly(rel, text, err)
            step["proofs"] += ids
            if key != level:
                tracks.setdefault(folder, {"id": folder, "label": _title(text).split(":")[0]})

    _resolve_names(texts, steps, proofs, shared, errs)
    for tid, track in tracks.items():
        track["steps"] = [k for lv in LEVELS for k in (lv, f"{tid}/{lv}") if k in steps]
    for side in sides:
        _add_side_track(side, tracks, steps, proofs, errs)
    return {"levels": [{"id": k, "label": v} for k, v in LEVELS.items()],
            "placement": placement, "tracks": list(tracks.values()), "steps": steps,
            "shared": shared, "proofs": proofs,
            "titles": {rel: _title(text) for rel, text in texts.items()}}, errs, warns


def _read_pages(base_dir, errs):
    """{path below base_dir: text}, in the order of the README block."""
    index = "career/README.md"
    readme = _read(base_dir, index)
    _check_links(base_dir, index, readme, lambda msg: errs.append(f"{index}: {msg}"))
    block = BLOCK_RE.search(readme)
    if not block:
        errs.append(f"{index}: no <!-- career-path --> block")
    listed = [_repo_path(index, target) for _, target in LINK_RE.findall(block.group(1))] if block else []
    disk = {os.path.relpath(os.path.join(d, f), base_dir).replace(os.sep, "/")
            for d, _, files in os.walk(os.path.join(base_dir, "career")) for f in files if f.endswith(".md")}
    disk -= {index, "career/CLAUDE.md"}
    errs += [f"{p}: on disk, but not in the README block" for p in sorted(disk - set(listed))]
    errs += [f"{p}: in the README block, but not on disk" for p in listed if p not in disk]
    return {rel: _read(base_dir, rel) for rel in listed if rel in disk}


def _read(base_dir, rel):
    with open(os.path.join(base_dir, rel), encoding="utf-8") as fh:
        return fh.read()


def _check_links(base_dir, rel, text, err):
    for _, target in LINK_RE.findall(text):
        path = _repo_path(rel, target)
        if path != target and not os.path.isfile(os.path.join(base_dir, path.split("#")[0])):
            err(f"link has no file: {target}")


def _repo_path(rel, target):
    """A link target as a path below systemdesign/. Links to a website or a heading stay as they are."""
    if target.startswith(("http", "#")):
        return target
    return posixpath.normpath(posixpath.join(posixpath.dirname(rel), target))


def _check_sources(text, today, err, warn):
    for line in _bullets(text, "Sources"):
        if not MONTH_RE.search(line):
            err(f"source needs a label and a month, such as (official, 2026-12): {line[:60]}")
    old = [f"{y}-{m}" for y, m in MONTH_RE.findall(text) if (today - date(int(y), int(m), 1)).days > STALE_DAYS]
    if old:
        warn(f"{len(old)} source(s) older than {STALE_DAYS} days, oldest {min(old)}")


def _shared_proofs(rel, text, err):
    found = []
    for group, body in _sections(text, "## "):
        tasks = body.split("\n### ")[0]
        for head, part in _sections(body, "### "):
            if head not in LEVEL_IDS:
                err(f"'{head}' is not a level name")
                continue
            got = _proof(rel, f"{group}, {head.lower()}", part, tasks, err)
            if got and not got[0].endswith("-" + LEVEL_IDS[head]):
                err(f"proof id '{got[0]}' must end with -{LEVEL_IDS[head]}")
            elif got:
                found.append(got)
    return found


def _proof(rel, label, body, shared_tasks, err):
    lines = body.strip().split("\n")
    m = ID_RE.match(lines[0])
    if not m:
        if any(line.startswith(("Pass when", "Tasks:")) for line in lines):
            err(f"proof '{label}' has no id")
        return None
    pid, rules = m.group(1), [r.strip() for r in m.group(2).split(",")]
    kind, page_err = rules[0], err
    err = lambda msg: page_err(f"proof '{pid}' {msg}")
    proof = {"label": label, "page": rel, "kind": kind, "by": "other" if kind == "mock" else "any"}
    if kind not in KINDS:
        err(f"has no kind, use one of {', '.join(KINDS)}")
    for rule in rules[1:]:
        if rule in RULES:
            proof.update(RULES[rule])
        elif m := re.fullmatch(r"(\d+) minutes", rule):
            proof["minutes"] = int(m.group(1))
        elif m := re.fullmatch(r"replaces `(.+)`", rule):
            proof.setdefault("replaces", []).append(m.group(1))
        else:
            err(f"has an unknown rule: {rule}")
    if kind == "timed" and not {"minutes", "ai"} <= proof.keys():
        err("is timed, so it needs minutes and 'AI on' or 'AI off'")
    proof["pass"] = [_plain(i) for i in _items(_after(body, "Pass when"), "- ")]
    if not proof["pass"]:
        err("has no pass line")
    tasks = _items(_after(body, "Tasks:") or _after(shared_tasks, "Tasks:"), r"\d+\. ")
    if not 1 <= len(tasks) <= MAX_TASKS:
        err(f"has {len(tasks)} tasks, the limit is 1 to {MAX_TASKS}")
    proof["tasks"] = [t for t in (_task(rel, line, kind, err) for line in tasks) if t]
    ids = [t["id"] for t in proof["tasks"]]
    if len(ids) != len(set(ids)):
        err("has two tasks with one label")
    return pid, proof


def _task(rel, line, kind, err):
    m = TASK_RE.match(line)
    if not m:
        err(f"has a task that is not '**Label** (H hours): output': {line[:60]}")
        return None
    label, hours, rest = m.groups()
    limit = 10 if rel.startswith("career/base/") else 20
    if hours and int(hours) > limit:
        err(f"task '{label}' has {hours} hours, the limit is {limit}")
    if not hours and kind != "work":
        err(f"task '{label}' is at work, but the proof is not a work proof")
    links = _links(rel, rest)
    if len(links) > MAX_LINKS:
        err(f"task '{label}' has {len(links)} links, the limit is {MAX_LINKS}")
    output = _plain(re.sub(r"\bRead (the )?\[.*", "", rest))
    if not output:
        err(f"task '{label}' has no output")
    return {"id": re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-"), "label": label,
            "hours": int(hours) if hours else None, "output": output, "links": links}


def _weekly(rel, text, err):
    out = []
    for line in re.findall(r"^\*\*Every week.*$", text, re.M):
        m = WEEK_RE.match(line)
        if m:
            out.append({"until": m.group(1), "hours": int(m.group(2)), "text": _plain(m.group(3)),
                        "links": _links(rel, m.group(3))})
        else:
            err(f"weekly line is not '**Every week** (H hours): practice': {line[:60]}")
    return out


def _placement(text, err):
    out = []
    for line in _bullets(text, "What is the largest thing that you did?"):
        m = PLACE_RE.fullmatch(line)
        if m and m.group(2) in LEVEL_IDS:
            out.append({"text": m.group(1), "level": LEVEL_IDS[m.group(2)]})
        else:
            err(f"placement line needs a level name in bold at the end: {line[:60]}")
    if not out:
        err("no placement lines")
    return out


def _add_side_track(side, tracks, steps, proofs, errs):
    tid, rel, text, ids = side
    m = re.search(r"^Parent: `(.+)`$", text, re.M)
    parent = tracks.get(m.group(1)) if m else None
    if not parent or "parent" in parent:
        errs.append(f"{rel}: needs a line 'Parent: `TRACK`' with a track that has step pages")
        return
    swap = {old: pid for pid in ids for old in proofs[pid].get("replaces", [])}
    own = {p for k in parent["steps"] if "/" in k for p in steps[k]["proofs"]}
    errs += [f"{rel}: proof '{pid}' replaces nothing" for pid in ids if not proofs[pid].get("replaces")]
    errs += [f"{rel}: replaces '{old}', but {parent['id']} has no such proof" for old in swap if old not in own]
    track = {"id": tid, "label": _title(text), "parent": parent["id"], "steps": []}
    for key in parent["steps"]:
        step = steps[key]
        mine = list(dict.fromkeys(swap.get(p, p) for p in step["proofs"]))
        if mine != step["proofs"]:
            key = f"{tid}/{step['level']}"
            steps[key] = {**step, "pages": step["pages"] + [rel], "proofs": mine}
        track["steps"].append(key)
    tracks[tid] = track


def _resolve_names(texts, steps, proofs, shared, errs):
    """Turns the proof name in a weekly line into an id, and checks the shared ids on each page."""
    for step in steps.values():
        level_ids = shared.get(step["level"], [])
        names = {proofs[p]["label"]: p for p in level_ids + step["proofs"]}
        for week in step["weekly"]:
            if week["until"] and week["until"] not in names:
                errs.append(f"{step['pages'][0]}: weekly line names an unknown proof: {week['until']}")
            week["until"] = names.get(week["until"])
        for rel in step["pages"]:
            for pid in re.findall(r"`([^`]+)`", _section(texts[rel], "The same in every track")):
                if pid not in level_ids:
                    errs.append(f"{rel}: '{pid}' is not a shared proof of level {step['level']}")


def _sections(text, mark):
    parts = re.split(rf"^{mark}(.+)$", text, flags=re.M)
    return [(h.strip(), b) for h, b in zip(parts[1::2], parts[2::2])]


def _section(text, name):
    return next((body for head, body in _sections(text, "## ") if head == name), "")


def _bullets(text, name):
    return re.findall(r"^- (.+)$", _section(text, name), re.M)


def _after(body, start):
    """The text below the first line that starts with `start`."""
    m = re.search(rf"^{start}.*$", body, re.M)
    return body[m.end():] if m else ""


def _items(text, mark):
    """The items of the first list in `text`. A wrapped line joins the item above it."""
    items, blank = [], True
    for line in text.split("\n"):
        m = re.match(mark, line)
        if m:
            items.append(line[m.end():].strip())
        elif items and line.strip() and (line[0] == " " or not blank):
            items[-1] += " " + line.strip()
        elif line.strip():
            break
        blank = not line.strip()
    return items


def _links(rel, text):
    return [{"label": label, "path": _repo_path(rel, target)} for label, target in LINK_RE.findall(text)]


def _plain(text):
    return LINK_RE.sub(r"\1", text).strip()


def _title(text):
    return text.split("\n", 1)[0].lstrip("# ").strip()
