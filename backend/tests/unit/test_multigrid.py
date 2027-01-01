import numpy as np
import pytest

from engine.fem.simulation import Hold, Push, Simulation
from engine.fem.solver import conjugate_gradient
from tests.support.shapes import block, triangles_of
from tests.support.structures import PLASTIC, WEIGHT, held_bracket, on_its_shelf, side


@pytest.fixture(scope="module")
def simulated():
    """Small, but on several levels all the same."""
    return held_bracket(6000, direct_below=1500)


def test_the_cycle_is_symmetric(simulated):
    """The conjugate gradient needs it."""
    grids, random = simulated.grids, np.random.default_rng(2)
    one, other = (
        np.where(grids.levels[0].live, random.random(grids.levels[0].inverse.shape), 0) for _ in range(2)
    )
    forth, back = np.vdot(grids.cycle(one).copy(), other), np.vdot(one, grids.cycle(other))
    assert forth == pytest.approx(back, rel=1e-9)


def test_the_product_is_the_assembled_matrix(simulated):
    random = np.random.default_rng(2)
    for level in simulated.grids.levels:
        matrix, live = level.assembled()
        field = np.zeros(level.inverse.shape)
        field.reshape(-1)[live] = random.random(len(live))
        out = np.empty_like(field)
        level.multiply(field, out)
        product = matrix @ field.reshape(-1)[live]
        np.testing.assert_allclose(out.reshape(-1)[live], product, atol=1e-5 * abs(product).max())


def test_the_last_level_is_solved_exactly(simulated):
    last = simulated.grids.levels[-1]
    matrix, live = last.assembled()
    wanted = np.zeros(last.inverse.shape)
    wanted.reshape(-1)[live] = np.random.default_rng(2).random(len(live))
    found = simulated.grids.solve_last(wanted)
    np.testing.assert_allclose(matrix @ found.reshape(-1)[live], wanted.reshape(-1)[live], atol=1e-7)
    assert (found.reshape(-1)[np.setdiff1d(np.arange(found.size), live)] == 0).all()


@pytest.mark.parametrize("cells", [6000, 20_000])
def test_small_holes_do_not_slow_it_down(cells):
    """More than 60 iterations without the blocks under the supports."""
    simulated = held_bracket(cells, direct_below=3000)
    response = simulated.solve([on_its_shelf()])
    assert len(simulated.grids.levels) >= 2
    assert response.iterations < 25


def test_a_thin_plate_does_not_slow_it_down():
    solid = block(100, 60, 2)
    simulated = Simulation(triangles_of(solid), 0.9, PLASTIC, [Hold(side(solid, 0, 0))], direct_below=3000)
    assert simulated.solve([Push(side(solid, 0, 100), WEIGHT / 50)]).iterations < 60


def test_nodes_without_matter_do_not_move(simulated):
    response = simulated.solve([on_its_shelf()])
    assert (response.displacement[:, ~simulated.grids.levels[0].live] == 0).all()


def test_no_force_gives_no_displacement(simulated):
    force = np.zeros(simulated.grids.levels[0].inverse.shape)
    displacement, iterations = conjugate_gradient(simulated.grids, force)
    assert iterations == 0
    assert (displacement == 0).all()


def test_progress_grows_up_to_the_end(simulated):
    from engine.progress import RunContext

    seen = []
    simulated.solve(
        [on_its_shelf()], RunContext(report=lambda fraction, stage: seen.append((fraction, stage)))
    )
    fractions = [fraction for fraction, _stage in seen]
    assert fractions == sorted(fractions)
    assert 0 <= fractions[0] < 0.2 < 0.8 < fractions[-1] <= 1
    assert {stage for _fraction, stage in seen} == {"solving"}
