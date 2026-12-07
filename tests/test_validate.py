"""validate.py must say what the editor (expand.ts) says: same errors, paths and messages.

tests/validation_cases.json is written by frontend/model/validation.test.ts from the
TypeScript rules; regenerate it there after changing a rule.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from custom_components.homeslice.validate import errors

CASES = json.loads((Path(__file__).parent / "validation_cases.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_same_errors_as_the_editor(case) -> None:
    got = [{"path": i["path"], "message": i["message"]} for i in errors(case["house"])]
    assert got == case["errors"]


FROZEN = sorted((Path(__file__).parent / "frozen").glob("*/*.yaml"))


@pytest.mark.parametrize("path", FROZEN, ids=[f"{p.parent.name}/{p.name}" for p in FROZEN])
def test_houses_saved_by_earlier_releases_still_pass(path: Path) -> None:
    """The beta's promise: what a release saved (tests/frozen/<version>/), later ones accept."""
    import yaml

    assert errors(yaml.safe_load(path.read_text(encoding="utf-8"))) == []


def test_info_with_dates_as_home_assistant_reads_them() -> None:
    """Home Assistant reads YAML 1.1: an unquoted 2027-05-01 is a date, not text; the rules still pass."""
    import yaml

    house = yaml.safe_load(
        """
schema: 2
outline: auto
levels:
  - id: g
    rooms:
      - id: hall
        rect: [0, 0, 4, 4]
        furniture:
          - type: shelf
            at: [1, 1]
            info:
              name: Main water shutoff
              facts: {installed: 2019-04-01}
              tasks:
                - {task: Warranty ends, date: 2027-05-01}
                - {task: Winterize the spigots, every: 11-01}
"""
    )
    piece = house["levels"][0]["rooms"][0]["furniture"][0]["info"]
    assert not isinstance(piece["tasks"][0]["date"], str), "YAML 1.1 should have made it a date"
    assert errors(house) == []
