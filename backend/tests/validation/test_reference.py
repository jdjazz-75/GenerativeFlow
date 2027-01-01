"""The computation against problems whose answer is known. Never widen a tolerance: look for the cause."""

import numpy as np
import pytest
from manifold3d import Manifold

from app.schemas.verification import ReferenceCode, ReferenceUnit
from engine.fem import reference
from engine.progress import RunContext

TURNS = {"aligned": (0, 0, 0), "slightly turned": (8, 5, 11), "turned": (20, 35, 15)}


@pytest.fixture(scope="module")
def verified() -> dict[str, dict]:
    """What the user gets from the panel « About »."""
    return {check["code"]: check for check in reference.verify(RunContext())["checks"]}


@pytest.mark.parametrize("code", reference.TOLERANCES)
def test_each_reference_case_is_within_its_tolerance(verified, code):
    check = verified[code]
    print(
        f"\n{code}: {check['computed']:.4g} {check['unit']}, theory {check['expected']:.4g}"
        f" ({check['error_percent']:+.2f} %, limit {check['tolerance_percent']} %)"
    )
    assert abs(check["error_percent"]) <= check["tolerance_percent"]
    assert check["is_passed"]


def test_the_interface_knows_every_case_and_every_unit():
    assert list(reference.TOLERANCES) == list(reference.UNITS) == list(ReferenceCode)
    assert set(reference.UNITS.values()) == set(ReferenceUnit)


def test_the_tolerances_are_those_of_the_specification():
    assert reference.TOLERANCES == {
        "beam_deflection": 5,
        "beam_stress": 5,
        "bar_elongation": 2,
        "hole_stress": 5,
        "reactions": 0.1,
    }


def assert_within_tolerance(trial: reference.Trial, *codes: str) -> None:
    checks = [check for check in trial.checks if not codes or check.code in codes]
    for check in checks:
        print(f"\n{check.code}: {check.error_percent:+.2f} %", end="")
    assert [check.code for check in checks if not check.is_passed] == []


@pytest.mark.parametrize("turn", TURNS.values(), ids=TURNS)
def test_the_stress_of_a_beam_is_right_from_four_cells_through_its_thickness(turn):
    """FR-003. Nothing is promised there for the deflection: see the two next tests."""
    trial = reference.beam(reference.BEAM_THICKNESS / 4, turn)
    assert_within_tolerance(trial, "beam_stress", "reactions")


@pytest.mark.parametrize("turn", TURNS.values(), ids=TURNS)
@pytest.mark.parametrize("cells", [6.3, 9])
def test_a_beam_is_right_whatever_its_direction(cells, turn):
    assert_within_tolerance(reference.beam(reference.BEAM_THICKNESS / cells, turn))


def test_a_beam_across_the_cells_gets_right_with_smaller_ones():
    """Its error is the one of any grid: it must fall as fast as the square of the size of the cells."""
    errors = [
        reference.beam(reference.BEAM_THICKNESS / cells, TURNS["turned"]).checks[0].error_percent
        for cells in (4, 12)
    ]
    print(f"\n{errors[0]:+.2f} % with 4 cells, {errors[1]:+.2f} % with 12")
    straight = -1.2  # its fixed end cannot get thinner, which the theory ignores
    assert abs(errors[0]) < 8
    assert abs(errors[1] - straight) < abs(errors[0] - straight) / 6


@pytest.mark.parametrize("turn", TURNS.values(), ids=TURNS)
@pytest.mark.parametrize("cells", [2.3, 4, 7.1])
def test_a_bar_is_right_whatever_its_size_in_cells(cells, turn):
    assert_within_tolerance(reference.bar(reference.BAR_THICKNESS / cells, turn))


@pytest.mark.parametrize(
    "turn",
    [TURNS["aligned"], (0, 0, 13), (3, 4, 20), TURNS["turned"]],
    ids=["aligned", "flat", "slightly turned", "turned"],
)
@pytest.mark.parametrize("cells", [12, 17.3, 24])
def test_a_hole_is_right_from_twelve_cells_across(cells, turn):
    assert_within_tolerance(reference.drilled_plate(reference.HOLE_DIAMETER / cells, turn))


def test_the_theory_itself():
    """A few values from books, in case a formula is mistyped."""
    assert reference.hole_concentration(0) == pytest.approx(3)
    assert reference.hole_concentration(0.5) == pytest.approx(4.25)  # 2.125 on the section that is left
    assert Manifold.cube((1, 1, 1)).volume() == 1
    assert np.isclose(
        reference.beam_deflection(100, 200, 10, 10, 2000, 0.35),
        100 * 200**3 / (3 * 2000 * 10**4 / 12),
        rtol=0.01,
    )
