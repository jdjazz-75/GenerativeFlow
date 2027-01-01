"""Every test part, analysed: what holds it must push back exactly as much as what loads it (SC-004)."""

import numpy as np
import pytest

from engine.fem.analysis import analyse
from engine.geometry.part import Part
from engine.material import Material
from engine.progress import EngineError, RunContext
from engine.study import Direction, Load, LoadCase, Study, Support
from engine.validation.checking import check_study
from tests.fixtures.make_parts import NOT_SOLID, SHAPES

PREVIEW = 25_000
"""The coarsest quality offered: the hardest one for thin walls."""
REFUSED = {
    "thin_sheet": "part_free",  # an edge of 0.01 mm holds it as a hinge would
    "tiny": "preserved_too_heavy",  # any support keeps at least 1 mm of matter: more than the whole part
}
"""What the checks say of the parts that cannot be analysed."""
SOUND = {*SHAPES, "inches"} - NOT_SOLID
"""A shape added to make_parts.py is analysed here without a word."""


def held_by_one_end(part: Part) -> Study:
    """Its two opposite flat faces that are the furthest apart: one holds, the other is pushed two ways."""
    flat = [number for number, face in enumerate(part.faces) if face.direction is not None]

    def distance(pair: tuple[int, int]) -> float:
        one, other = (part.faces[number] for number in pair)
        across = np.array(one.direction)
        if across @ np.array(other.direction) > -0.99:
            return 0
        return float(across @ (np.array(one.center) - np.array(other.center)))

    held, pushed = max(((one, other) for one in flat for other in flat), key=distance)
    ways = {"down": Direction("z", None, True), "aside": Direction("vector", (1, 1, 0), False)}
    return Study(
        target_fraction=0.3,
        supports=(Support("end", (held,), False, 1),),
        load_cases=tuple(
            LoadCase(name, 1, (Load(f"push {name}", (pushed,), 20, way, 1),)) for name, way in ways.items()
        ),
        preserved=(),
        obstacles=(),
    )


@pytest.fixture
def run(known_part, tmp_path_factory, tmp_path):
    """The folder of a part and its study, then the analysis itself."""

    def prepare(name: str):
        study = held_by_one_end(known_part(name))
        folder = str(tmp_path_factory.getbasetemp() / "known0" / name)
        plastic = Material(2000, 0.35)
        return folder, study, lambda: analyse(RunContext(), folder, str(tmp_path), study, plastic, PREVIEW)

    return prepare


@pytest.mark.parametrize("name", sorted(SOUND - REFUSED.keys()))
def test_the_reactions_of_every_part_balance_its_forces(run, name):
    _, _, analysed = run(name)
    result = analysed()
    assert [case["case_id"] for case in result["cases"]] == ["down", "aside"]
    for case in result["cases"]:
        print(f"\n{name}, {case['case_id']}: {case['imbalance_percent']:.1e} %", end="")
        assert case["imbalance_percent"] <= 0.1
        assert case["max_displacement_mm"] > 0


@pytest.mark.parametrize("name", REFUSED)
def test_the_other_parts_are_refused_with_a_reason(run, name):
    folder, study, analysed = run(name)
    checks = check_study(RunContext(), folder, study)["checks"]
    assert [check["code"] for check in checks if check["is_blocking"]] == [REFUSED[name]]
    with pytest.raises(EngineError, match="study_not_ready"):
        analysed()
