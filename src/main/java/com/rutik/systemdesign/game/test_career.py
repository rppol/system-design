"""Run from game/: python3 test_career.py"""
import os
import tempfile
from datetime import date

from build_career import build_career

ENTRY = """\
# Backend: new graduate

You finished the base. Plan 300 to 600 hours.

**Every week until "Coding, new graduate" passes** (6 hours): solve four problems. Follow the [plan](../../hld/plan/plan.md).

## Service in public

`be-service` build, AI on

Pass when both are true:

- It ran for 30 days, and
  two people used it.
- You explained [each file](../../hld/plan/plan.md).

Tasks:

1. **Put it online** (12 hours): each push deploys it. Read the [Plan](../../hld/plan/plan.md#cost) and [CI](https://example.com).
2. **Watch it** (1 hour): add one alert.

## Lead it

`be-lead` work, scored by another person

Pass when it is true:

- Two engineers built it.

Tasks:

1. **Ship it** (at work): move traffic in steps.

## The same in every track

- [Coding, new graduate](../base/rounds.md): `coding-entry`

## Sources

- [Guide](https://example.com) (guide, 2026-12)
"""

FILES = {
    "hld/plan/plan.md": "",
    "career/CLAUDE.md": "[not checked](missing.md)",
    "career/README.md": """\
<!-- career-path -->
- [Start](start/start.md)
- [First program](base/first_program.md)
- [Rounds](base/rounds.md)
- [Entry](backend/entry.md)
- [Data](side/data.md)
<!-- /career-path -->
""",
    "career/start/start.md": """\
# Start

## What is the largest thing that you did?

- I do not write code yet: **Base**
- I took a feature from design to launch: **Senior**
""",
    "career/base/first_program.md": """\
# First program

## A program

`base-program` build

Pass when it is true:

- It runs.

Tasks:

1. **Write it** (10 hours): one file that runs.
""",
    "career/base/rounds.md": """\
# Rounds

## Coding

Tasks:

1. **Learn one pattern** (4 hours): solve three problems.

### Base

`coding-base` timed, 35 minutes, AI off, needs a network

Pass when it is true:

- One problem.

### New graduate

`coding-entry` timed, 45 minutes, AI off

Pass when it is true:

- One problem and a follow-up.

## Mock

### New graduate

`mock-entry` mock

Pass when it is true:

- Two rounds.

Tasks:

1. **Find a partner** (2 hours): one date.
""",
    "career/backend/entry.md": ENTRY,
    "career/side/data.md": """\
# Data engineer

SQL and pipelines.

Parent: `backend`

## Pipeline

`data-pipeline` build, replaces `be-service`

Pass when it is true:

- It runs each day.

Tasks:

1. **Build it** (20 hours): one table.
""",
}


def build(changes=(), today=date(2026, 12, 22)):
    """`changes` is (path, old, new). An old value of None replaces the file, a new one of None deletes it."""
    files = dict(FILES)
    for path, old, new in changes:
        if old is not None:
            assert old in files[path], (path, old)
            new = files[path].replace(old, new, 1)
        files[path] = new
    with tempfile.TemporaryDirectory() as tmp:
        for rel, body in files.items():
            if body is not None:
                os.makedirs(os.path.dirname(os.path.join(tmp, rel)), exist_ok=True)
                with open(os.path.join(tmp, rel), "w", encoding="utf-8") as fh:
                    fh.write(body)
        return build_career(tmp, today)


def test_valid():
    career, errs, warns = build()
    assert errs == [] and warns == [], (errs, warns)
    assert career["placement"] == [{"text": "I do not write code yet", "level": "base"},
                                   {"text": "I took a feature from design to launch", "level": "senior"}]
    assert career["tracks"] == [
        {"id": "backend", "label": "Backend", "steps": ["base", "backend/entry"]},
        {"id": "data", "label": "Data engineer", "parent": "backend", "steps": ["base", "data/entry"]}]
    assert career["shared"] == {"base": ["coding-base"], "entry": ["coding-entry", "mock-entry"]}
    step = career["steps"]["backend/entry"]
    assert step["proofs"] == ["be-service", "be-lead"]
    assert step["weekly"] == [{"until": "coding-entry", "hours": 6, "text": "solve four problems. Follow the plan.",
                               "links": [{"label": "plan", "path": "hld/plan/plan.md"}]}]
    side = career["steps"]["data/entry"]
    assert side["proofs"] == ["data-pipeline", "be-lead"]
    assert side["pages"] == ["career/backend/entry.md", "career/side/data.md"]
    proofs = career["proofs"]
    assert proofs["be-service"] == {
        "label": "Service in public", "page": "career/backend/entry.md", "kind": "build", "by": "any", "ai": True,
        "pass": ["It ran for 30 days, and two people used it.", "You explained each file."],
        "tasks": [{"id": "put-it-online", "label": "Put it online", "hours": 12, "output": "each push deploys it.",
                   "links": [{"label": "Plan", "path": "hld/plan/plan.md#cost"},
                             {"label": "CI", "path": "https://example.com"}]},
                  {"id": "watch-it", "label": "Watch it", "hours": 1, "output": "add one alert.", "links": []}]}
    assert proofs["be-lead"]["by"] == proofs["mock-entry"]["by"] == "other"
    assert proofs["be-lead"]["tasks"][0]["hours"] is None
    coding = proofs["coding-base"]
    assert (coding["label"], coding["minutes"], coding["ai"], coding["net"]) == ("Coding, base", 35, False, True)
    assert coding["tasks"] == proofs["coding-entry"]["tasks"] and coding["tasks"][0]["id"] == "learn-one-pattern"


def test_each_error():
    readme, start, rounds, entry, side = ("career/README.md", "career/start/start.md", "career/base/rounds.md",
                                          "career/backend/entry.md", "career/side/data.md")
    program = "career/base/first_program.md"
    proof = "\n\n## P{0}\n\n`be-p{0}` build\n\nPass when it is true:\n\n- Yes.\n\nTasks:\n\n1. **Do** (1 hour): it.\n"
    task = "2. **Watch it** (1 hour): add one alert.\n"
    cases = {
        "on disk, but not in the README block": [("career/backend/mid.md", None, "# Backend: mid\n")],
        "in the README block, but not on disk": [(entry, None, None)],
        "no <!-- career-path --> block": [(readme, "<!-- /career-path -->", "")],
        "link has no file: ../../hld/none.md": [(entry, "You finished", "[x](../../hld/none.md) finished")],
        "link has no file: ../hld/none.md": [(readme, "- [Start]", "[x](../hld/none.md)\n- [Start]")],
        "has no id": [(entry, "`be-service` build, AI on", "build, AI on")],
        "has no kind": [(entry, "`be-service` build, AI on", "`be-service` AI on")],
        "has no pass line": [(entry, "- Two engineers built it.\n", "")],
        "is also in career/backend/entry.md": [(entry, "`be-lead`", "`be-service`")],
        "is also in career/base/first_program.md": [(entry, "`be-lead`", "`base-program`")],
        "words, the limit is 900": [(entry, "You finished", "word " * 900)],
        "4 proofs, the limit is 3": [(entry, "## The same", proof.format(3) + proof.format(4) + "\n## The same")],
        "has 9 tasks": [(entry, task, "".join(f"{n}. **T{n}** (1 hour): it.\n" for n in range(2, 10)))],
        "has 0 tasks": [(entry, "1. **Ship it** (at work): move traffic in steps.\n", "")],
        "has 21 hours, the limit is 20": [(entry, "(12 hours)", "(21 hours)")],
        "has 11 hours, the limit is 10": [(program, "(10 hours)", "(11 hours)")],
        "has 4 links, the limit is 3": [(entry, "add one alert.", "[a](https://a) " * 4)],
        "is at work, but the proof is not": [(entry, "(1 hour)", "(at work)")],
        "has a task that is not": [(entry, "(1 hour)", "(one hour)")],
        "has no output": [(entry, "add one alert.", "Read [Plan](../../hld/plan/plan.md).")],
        "two tasks with one label": [(entry, "**Watch it**", "**Put it online**")],
        "has an unknown rule: AI maybe": [(entry, "AI on", "AI maybe")],
        "is timed, so it needs minutes": [(rounds, "timed, 35 minutes, AI off", "timed, AI off")],
        "is not a level name": [(rounds, "### Base", "### Intern")],
        "must end with -base": [(rounds, "`coding-base`", "`coding-intern`")],
        "the file name must be one of entry": [("career/backend/junior.md", None, "# B\n"),
                                               (readme, "- [Data]", "- [J](backend/junior.md)\n- [Data]")],
        "weekly line is not": [(entry, "(6 hours)", "(six hours)")],
        "weekly line names an unknown proof": [(entry, '"Coding, new graduate"', '"Coding, junior"')],
        "is not a shared proof of level entry": [(entry, "`coding-entry`", "`coding-base`")],
        "source needs a label and a month": [(entry, "(guide, 2026-12)", "(guide)")],
        "placement line needs a level name": [(start, "**Base**", "**Intern**")],
        "no placement lines": [(start, "## What is", "## Which is")],
        "needs a line 'Parent": [(side, "Parent: `backend`", "Parent: `front`")],
        "replaces nothing": [(side, ", replaces `be-service`", "")],
        "backend has no such proof": [(side, "replaces `be-service`", "replaces `be-none`")],
    }
    for want, changes in cases.items():
        errs = build(changes)[1]
        assert any(want in e for e in errs), (want, errs)


def test_old_fact_only_warns():
    assert build(today=date(2027, 5, 30))[1:] == ([], [])
    _, errs, warns = build(today=date(2027, 5, 31))
    assert errs == [] and warns == ["career/backend/entry.md: 1 source(s) older than 180 days, oldest 2026-12"], warns


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("OK")
