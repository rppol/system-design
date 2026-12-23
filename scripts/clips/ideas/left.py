"""left.py SECTION...: the strength A ideas that have no clip yet and were not dropped."""
import re, sys
from pathlib import Path

here = Path(__file__).parent
pages = here.parents[2] / "src/main/java/com/rutik/systemdesign"
done = {p.stem for p in pages.glob("*/clips/*.clip")} | {l.split(" | ")[0] for l in (here / "dropped.md").read_text().splitlines()}
idea = re.compile(r"^(?:- |#### |\d+\. )?\*\*`?([a-z0-9][a-z0-9-]+)`?\*\*:?\s*\(?(?:strength )?A\b")

for section in sys.argv[1:]:
    page, left = "", {}
    for line in (here / f"{section}.md").read_text().splitlines():
        if line.startswith("## "):
            page = line[3:].strip("` ")
        elif (m := idea.match(line)) and m[1] not in done:
            left.setdefault(m[1], page)
    print(f"{section}: {len(left)} left", *(f"  {name}  {page}" for name, page in left.items()), sep="\n")
