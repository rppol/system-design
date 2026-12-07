"""Run from game/: python3 test_study_areas.py"""
import os
import tempfile

import extract

BLOCK = """\
     Prose above the first header is documentation.
     It may mention @id  Label without opening an area.
@gpu  NVIDIA CUDA
kernels
  kernels.md  senior, principal
  tiling.md  -
memory
  memory.md  senior, principal
@amd  AMD ROCm
hip
  hip.md  principal
case_studies
  port.md  - @amd
  both.md  principal @gpu,amd
  shared.md  senior, principal
"""


def has(probs, text):
    return any(text in p for p in probs)


def test_valid_block():
    inv, areas, case_areas, probs = extract._parse_inventory(BLOCK)
    assert probs == [], probs
    assert inv["kernels"] == {"kernels.md": ["senior", "principal"], "tiling.md": []}
    assert inv["hip"] == {"hip.md": ["principal"]}
    assert inv["case_studies"] == {"port.md": [], "both.md": ["principal"],
                                   "shared.md": ["senior", "principal"]}
    assert areas == [{"id": "gpu", "label": "NVIDIA CUDA", "modules": ["kernels", "memory"]},
                     {"id": "amd", "label": "AMD ROCm", "modules": ["hip"]}], areas
    assert case_areas == {"port.md": ["amd"], "both.md": ["gpu", "amd"]}, case_areas


def test_no_headers():
    inv, areas, _, probs = extract._parse_inventory("kernels\n  kernels.md  senior\n")
    assert inv == {"kernels": {"kernels.md": ["senior"]}} and areas == []
    assert has(probs, "no area header"), probs


def test_strict_errors():
    cases = {
        "kernels\n  kernels.md  -\n@a  A\nhip\n  hip.md  -\n": "above the first area header",
        "@a  A\nk\n  k.md  -\n@b  B\nk\n  k2.md  -\n": "under two area headers",
        "@a  A\nk\n  k.md  -\n@a  Again\nh\n  h.md  -\n": "duplicate area id 'a'",
        "@a\nk\n  k.md  -\n": "has no label",
        "@a  A\nk\n  k.md  -\n@b  B\n": "area 'b' has no module",
        "@a  A\nk\n  k.md  -\n@b  B\ncase_studies\n  c.md  -\n": "area 'b' has no module",
        "@a  A\nk\n  k.md  -\ncase_studies\n  c.md  - @zz\n": "unknown area 'zz'",
        "@a  A\nk\n  k.md  -\ncase_studies\n  c.md  - @A,\n": "malformed area tag",
        "@a  A\nk\n  k.md  - @a\n": "only case_studies lines take one",
        "@Bad Label\nk\n  k.md  -\n": "malformed area header",
    }
    for block, want in cases.items():
        probs = extract._parse_inventory(block)[3]
        assert has(probs, want), (want, block, probs)


def test_tag_does_not_leak_into_tiers():
    inv = extract._parse_inventory("@a  A\nk\n  k.md  -\ncase_studies\n  c.md  @a\n")[0]
    assert inv["case_studies"] == {"c.md": []}, inv


def test_build_paths():
    files = {
        "sec/README.md": "# Sec\n\n<!-- study-paths\n" + BLOCK + "-->\n",
        "sec/kernels/kernels.md": "", "sec/kernels/tiling.md": "",
        "sec/memory/memory.md": "", "sec/hip/hip.md": "",
        "sec/case_studies/port.md": "", "sec/case_studies/both.md": "",
        "sec/case_studies/shared.md": "",
        "flat/README.md": "<!-- study-paths\nk\n  k.md  -\n-->\n", "flat/k/k.md": "",
        "half/README.md": "<!-- study-paths\nk\n  k.md  -\n@a  A\nh\n  h.md  -\n-->\n",
        "half/k/k.md": "", "half/h/h.md": "",
    }
    order = {"sec": ["sec/hip", "sec/memory", "sec/kernels"], "flat": ["flat/k"],
             "half": ["half/k", "half/h"]}
    old = extract.BASE_DIR
    with tempfile.TemporaryDirectory() as tmp:
        for rel, body in files.items():
            os.makedirs(os.path.dirname(os.path.join(tmp, rel)), exist_ok=True)
            open(os.path.join(tmp, rel), "w").write(body)
        extract.BASE_DIR = tmp
        try:
            out, probs = extract.build_paths_from_markers(order)
        finally:
            extract.BASE_DIR = old
    sec = out["sec"]
    assert sec["areas"] == [
        {"id": "gpu", "label": "NVIDIA CUDA", "modules": ["sec/memory", "sec/kernels"]},
        {"id": "amd", "label": "AMD ROCm", "modules": ["sec/hip"]}], sec["areas"]
    assert sec["caseAreas"] == {"sec/case_studies/port.md": ["amd"],
                                "sec/case_studies/both.md": ["gpu", "amd"]}, sec["caseAreas"]
    assert sec["principal"] == ["sec/hip", "sec/memory", "sec/kernels"]
    assert sec["cases"]["senior"] == ["sec/case_studies/shared.md"]
    # an untiered section is emitted once it has areas; without them it is not
    assert out["half"]["areas"] == [{"id": "a", "label": "A", "modules": ["half/h"]}]
    assert "flat" not in out
    assert has(probs, "flat/README.md study-paths: no area header"), probs
    assert has(probs, "half/README.md study-paths: module 'k' sits above the first area header"), probs
    assert not any(p.startswith("sec/") for p in probs), probs


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("OK")
