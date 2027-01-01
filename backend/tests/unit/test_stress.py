import numpy as np
import pytest

from engine.fem.element import elasticity
from engine.fem.simulation import Hold, Push, Simulation
from engine.fem.stress import strongest_pull, von_mises
from engine.geometry.sampling import flat_patch, spread
from tests.support.shapes import block, bracket, triangles_of
from tests.support.structures import PLASTIC, held_bracket, side

CASES = {
    # xx, yy, zz, xy, yz, zx: von Mises, then the strongest pull or push
    "pulled": ([10, 0, 0, 0, 0, 0], 10, 10),
    "pushed": ([0, -10, 0, 0, 0, 0], 10, -10),
    "sheared": ([0, 0, 0, 10, 0, 0], 10 * 3**0.5, 10),
    "under water": ([-10, -10, -10, 0, 0, 0], 0, -10),
    "pulled and pushed": ([30, -50, 0, 0, 0, 0], 70, -50),
    "at rest": ([0, 0, 0, 0, 0, 0], 0, 0),
}


@pytest.mark.parametrize("name", CASES)
def test_known_stresses(name):
    stress, mises, pull = CASES[name]
    stresses = np.array([stress], float)
    assert von_mises(stresses)[0] == pytest.approx(mises)
    assert strongest_pull(stresses)[0] == pytest.approx(pull)


def test_the_axes_do_not_matter():
    random = np.random.default_rng(1)
    turn = np.linalg.qr(random.random((3, 3)))[0]
    tensor = np.diag([30.0, -50, 5])
    turned = turn @ tensor @ turn.T
    stress = turned[[0, 1, 2, 0, 1, 2], [0, 1, 2, 1, 2, 0]][None]
    assert von_mises(stress)[0] == pytest.approx(von_mises(np.array([[30.0, -50, 5, 0, 0, 0]]))[0])
    assert strongest_pull(stress)[0] == pytest.approx(-50)


def test_a_uniform_strain_is_found_everywhere_on_the_surface():
    """Even in the corners, along the edges and in the small holes."""
    simulated = held_bracket(4000)
    gradient = np.array([[3, 1, 0], [-2, 4, 5], [0, 1, -6]]) * 1e-3
    z, y, x = np.indices(simulated.grids.levels[0].live.shape) * simulated.matter.grid.cell_mm
    displacement = np.einsum("da,akji->dkji", gradient, np.stack([x, y, z]))
    samples = spread(flat_patch(triangles_of(bracket())), 3)
    stress = simulated.stress(displacement, samples.points, samples.normals)
    strain = gradient[[0, 1, 2, 0, 1, 2], [0, 1, 2, 1, 2, 0]]
    strain[3:] += gradient[[1, 2, 0], [0, 1, 2]]
    np.testing.assert_allclose(
        stress, np.tile(PLASTIC.young_mpa * elasticity(PLASTIC.poisson) @ strain, (len(stress), 1)), atol=1e-3
    )


@pytest.mark.parametrize("gap", [1.3, 2.1, 3.4])
def test_a_wall_does_not_feel_the_one_on_the_other_side_of_a_slot(gap):
    """Two arms, whose thickness is less than twice a cell. Only one is pulled."""
    cell, thick = 0.5, 0.8
    arms = block(20, 5, thick) + block(20, 5, thick).translate((0, 0, thick + gap * cell))
    solid = arms + block(4, 5, 2 * thick + gap * cell).translate((-4, 0, 0))
    simulation = Simulation(triangles_of(solid), cell, PLASTIC, [Hold(side(solid, 0, -4))])
    top = 2 * thick + gap * cell
    tip = triangles_of(solid)
    tip = tip[(abs(tip[:, :, 0] - 20) < 1e-9).all(axis=1) & (tip[:, :, 2] > top - thick - 1e-9).all(axis=1)]
    response = simulation.solve([Push(flat_patch(tip), np.array([40.0, 0, 0]))])
    up = np.array([[0, 0, 1.0]])
    places = {"pulled": ([12, 2.5, top], up), "pulled, in the slot": ([12, 2.5, top - thick], -up)}
    places |= {"at rest, in the slot": ([12, 2.5, thick], up), "at rest": ([12, 2.5, 0], -up)}
    for name, (place, normal) in places.items():
        stress = von_mises(response.stress_at(np.array([place]), normal))[0]
        assert stress == pytest.approx(10 if name.startswith("pulled") else 0, abs=0.7), name
