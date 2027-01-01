"""An engine that goes wrong on a reference case: the verification fails, and says on which one."""

from dataclasses import replace

import pytest

from app.schemas.verification import ReferenceCheck
from engine.fem import reference, simulation
from engine.progress import Cancelled, EngineError, RunContext

CASES = {"beam": 1, "bar": 2, "plate": 3}


@pytest.fixture(autouse=True)
def coarse(monkeypatch):
    """Whether a case is accurate does not matter here: see tests/validation."""
    monkeypatch.setattr(reference, "FINE_MM", 2.5)


@pytest.fixture
def unsolved(monkeypatch):
    """Cases without any answer, by number."""

    def make(*numbers: int, error: Exception | None = None) -> None:
        solve, tried = simulation.conjugate_gradient, []

        def fail(*args):
            tried.append(1)
            if len(tried) in numbers:
                raise error or EngineError("no_convergence")
            return solve(*args)

        monkeypatch.setattr(simulation, "conjugate_gradient", fail)

    return make


@pytest.fixture
def unbalanced(monkeypatch):
    """The answer of one case is out of balance, by a moment only: the reaction itself looks right."""

    def make(number: int, error: float) -> None:
        read, tried = simulation.Simulation._balance, []

        def lose(self, *args):
            tried.append(1)
            balance = read(self, *args)
            return replace(balance, error=error) if len(tried) == number else balance

        monkeypatch.setattr(simulation.Simulation, "_balance", lose)

    return make


def verify() -> dict[str, dict]:
    checks = reference.verify(RunContext())["checks"]
    assert [check["code"] for check in checks] == list(reference.TOLERANCES)
    for check in checks:
        ReferenceCheck.model_validate(check)
    return {check["code"]: check for check in checks}


@pytest.mark.parametrize(
    ("case", "codes"),
    [("beam", {"beam_deflection", "beam_stress"}), ("bar", {"bar_elongation"}), ("plate", {"hole_stress"})],
)
def test_a_case_without_an_answer_is_a_failed_one(unsolved, case, codes):
    """FR-010. The other ones are still run, and give their values."""
    right = verify()
    unsolved(CASES[case])
    checks = verify()
    for code in codes | {"reactions"}:
        assert not checks[code]["is_passed"]
        assert (checks[code]["computed"], checks[code]["error_percent"]) == (None, None)
    for code in codes:
        assert checks[code]["expected"] == right[code]["expected"]
    for code in checks.keys() - codes - {"reactions"}:
        assert checks[code]["computed"] == pytest.approx(right[code]["computed"], rel=1e-3)


def test_forces_out_of_balance_are_a_failed_case(unbalanced):
    """FR-006: nothing else of that answer is given. But the gap itself is what this case looks for."""
    right = verify()["reactions"]
    assert right["is_passed"]
    unbalanced(CASES["bar"], 0.004)
    checks = verify()
    wrong = checks["reactions"]
    assert not wrong["is_passed"]
    assert wrong["error_percent"] == pytest.approx(0.4)
    assert wrong["expected"] == pytest.approx(300)
    assert wrong["computed"] == pytest.approx(300, rel=1e-3)
    bar = checks["bar_elongation"]
    assert (bar["computed"], bar["error_percent"], bar["is_passed"]) == (None, None, False)
    assert all(checks[code]["computed"] for code in ("beam_deflection", "beam_stress", "hole_stress"))


def test_a_missing_answer_hides_behind_no_other_gap(unsolved, unbalanced):
    unsolved(CASES["beam"])
    unbalanced(1, 0.5)  # the first one that gets an answer: the bar
    assert verify()["reactions"]["computed"] is None


def test_the_speed_is_the_one_of_a_case_that_went_well(unsolved, unbalanced):
    beam = reference.beam(reference.FINE_MM, reference.TURNED).response
    unsolved(CASES["plate"])
    unbalanced(CASES["bar"], 0.5)
    assert reference.verify(RunContext())["speed"]["cells"] == beam.speed["cells"]


def test_no_speed_without_any_answer(unsolved):
    unsolved(*CASES.values())
    found = reference.verify(RunContext())
    assert found["speed"] is None
    assert not any(check["is_passed"] for check in found["checks"])


@pytest.mark.parametrize("error", [Cancelled(), MemoryError()], ids=["cancelled", "no memory left"])
def test_what_says_nothing_about_the_engine_is_not_a_failed_case(unsolved, error):
    unsolved(CASES["bar"], error=error)
    with pytest.raises(type(error)):
        reference.verify(RunContext())
