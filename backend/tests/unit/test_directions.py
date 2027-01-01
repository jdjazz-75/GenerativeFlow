"""The interface follows the same rule: frontend/src/lib/study/direction.test.ts reads the same cases."""

import json
from pathlib import Path

import pytest

from engine.study import Direction
from engine.validation.directions import Surface, force_direction, surfaces_of
from tests.support.engine_parts import faces_where

CASES = json.loads((Path(__file__).parents[1] / "fixtures" / "directions.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("case", CASES, ids=lambda case: case["name"])
def test_the_direction_of_a_load(case):
    surfaces = [
        Surface(one["kind"], one["direction"] and tuple(one["direction"])) for one in case["surfaces"]
    ]
    direction = case["direction"]
    vector = direction.get("vector")
    wanted = Direction(direction["kind"], vector and tuple(vector), direction.get("is_reversed", False))
    found = force_direction(wanted, surfaces)
    if case["expected"] is None:
        assert found is None
    else:
        assert found == pytest.approx(case["expected"], abs=1e-9)


def test_the_surfaces_come_from_the_part(known_part):
    part = known_part("bracket")
    hole, plate = part.holes[0], faces_where(part, "plane", up=1, near_z=8)
    assert surfaces_of(part, hole.faces) == [Surface("hole", hole.axis)] * len(hole.faces)
    assert surfaces_of(part, plate) == [Surface("plane", (0, 0, 1))]


def test_a_cylinder_that_is_not_a_hole_has_no_axis_to_follow(known_part):
    part = known_part("fillets")
    rounded = next(number for number, face in enumerate(part.faces) if face.kind == "cylinder")
    assert surfaces_of(part, [rounded]) == [Surface("other", None)]
