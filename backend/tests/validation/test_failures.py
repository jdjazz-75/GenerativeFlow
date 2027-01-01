"""A computation that cannot be trusted ends as a failure, and gives no value (SC-009)."""

from dataclasses import replace

import numpy as np
import pytest

from engine.fem import simulation as chain
from engine.fem import solver
from engine.fem.simulation import Hold, Push, Simulation
from engine.material import Material
from engine.progress import Cancelled, EngineError, RunContext
from tests.support.shapes import block, triangles_of
from tests.support.structures import PLASTIC, held_bracket, on_its_shelf, side


def code_of(run) -> str:
    with pytest.raises(EngineError) as error:
        run()
    return error.value.code


def test_a_part_cut_in_two():
    solid = block(10, 10, 10) + block(10, 10, 10).translate((15, 0, 0))
    assert (
        code_of(lambda: Simulation(triangles_of(solid), 1, PLASTIC, [Hold(side(solid, 0, 0))])) == "part_cut"
    )


def test_a_wall_too_thin_for_the_cells():
    """Two blocks joined by a film of a hundred-thousandth of a cell."""
    solid = block(10, 10, 10) + block(10, 10, 10).translate((15, 0, 0)) + block(20, 10, 1e-5)
    assert (
        code_of(lambda: Simulation(triangles_of(solid), 1, PLASTIC, [Hold(side(solid, 0, 0))])) == "part_cut"
    )


def test_a_computation_stopped_before_its_end(monkeypatch):
    monkeypatch.setattr(solver, "MAX_ITERATIONS", 3)
    simulated = held_bracket(3000, direct_below=300)
    assert code_of(lambda: simulated.solve([on_its_shelf()])) == "no_convergence"


def test_a_part_that_is_free_to_move():
    solid = block(20, 10, 10)
    simulated = Simulation(
        triangles_of(solid), 1, PLASTIC, [Hold(side(solid, 0, 0), is_sliding=True)], direct_below=300
    )
    assert (
        code_of(lambda: simulated.solve([Push(side(solid, 2, 10), np.array([0, 5.0, 0]))]))
        == "no_convergence"
    )


def test_reactions_that_do_not_balance(monkeypatch):
    """Whatever the solver believes, the supports have the last word."""
    simulated = held_bracket(3000)
    right = chain.Simulation._balance

    def weaker(self, *args):
        balance = right(self, *args)
        return replace(balance, error=balance.error + 0.002)

    monkeypatch.setattr(chain.Simulation, "_balance", weaker)
    assert code_of(lambda: simulated.solve([on_its_shelf()])) == "no_convergence"


@pytest.mark.parametrize("material", [Material(0, 0.3), Material(2000, 0.5), Material(float("nan"), 0.3)])
def test_a_material_that_cannot_exist(material):
    solid = block(10, 10, 10)
    with pytest.raises(ValueError, match="material"):
        Simulation(triangles_of(solid), 1, material, [Hold(side(solid, 0, 0))])


def test_the_user_can_cancel_between_two_iterations():
    asked = []

    def is_cancelled() -> bool:
        asked.append(1)
        return len(asked) > 4

    simulated = held_bracket(3000, direct_below=300)
    with pytest.raises(Cancelled):
        simulated.solve([on_its_shelf()], RunContext(is_cancelled=is_cancelled))
    assert len(asked) == 5
