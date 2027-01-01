"""The computation against itself, and against another way to solve the same equations."""

import numpy as np
import pytest
import scipy.sparse.linalg
from manifold3d import Manifold

from engine.fem.simulation import Hold, Push, Simulation
from engine.fem.stress import von_mises
from engine.geometry.sampling import Patch
from engine.geometry.voxels import cell_size
from engine.material import Material
from tests.support.shapes import block, bracket, quarter_turn, triangles_of
from tests.support.structures import PLASTIC, WEIGHT, held_bracket, on_its_shelf, round_side, side

TIP = np.array([[60, 20, 4.0], [60, 1, 4.0]])


@pytest.fixture(scope="module")
def simulated():
    return held_bracket(12_000)


@pytest.fixture(scope="module")
def response(simulated):
    return simulated.solve([on_its_shelf()])


def test_a_direct_solver_gives_the_same_displacements():
    """Same equations, written in full, without the multigrid nor the fast product."""
    solid = block(9, 5, 4).rotate((10, 20, 30)) - Manifold.cylinder(20, 1.2, 1.2, 24, center=True).translate(
        (4, 4, 0)
    )
    triangles = triangles_of(solid)
    middle = triangles.mean(axis=1)[:, 0]
    left, right = (
        Patch(chosen, np.ones_like(chosen)) for chosen in (triangles[middle < 0.5], triangles[middle > 6.5])
    )
    simulation = Simulation(triangles, 0.6, PLASTIC, [Hold(left)], direct_below=300)
    assert len(simulation.grids.levels) > 1
    response = simulation.solve([Push(right, np.array([1.0, 5, -3]))])
    matrix, live = simulation.grids.levels[0].assembled()
    force = simulation.force_on_nodes([Push(right, np.array([1.0, 5, -3]))])
    exact = scipy.sparse.linalg.spsolve(matrix, force.reshape(-1)[live])
    np.testing.assert_allclose(response.displacement.reshape(-1)[live], exact, atol=1e-5 * abs(exact).max())


def test_twice_the_force_gives_twice_the_displacement_and_the_stress(simulated, response):
    """SC-005"""
    twice = simulated.solve([on_its_shelf(2 * WEIGHT)])
    np.testing.assert_allclose(twice.displacement_at(TIP), 2 * response.displacement_at(TIP), rtol=1e-3)
    up = np.array([[0, 0, 1.0]])
    place = np.array([[20, 20, 8.0]])
    np.testing.assert_allclose(
        twice.stress_at(place, up), 2 * response.stress_at(place, up), rtol=1e-3, atol=1e-3
    )


def test_two_forces_together_add_up(simulated, response):
    pull = Push(side(bracket(), 0, 60), np.array([30.0, 50, 0]))
    alone, both = simulated.solve([pull]), simulated.solve([on_its_shelf(), pull])
    added = alone.displacement_at(TIP) + response.displacement_at(TIP)
    np.testing.assert_allclose(both.displacement_at(TIP), added, rtol=1e-3, atol=1e-4)


def test_a_turned_part_behaves_the_same(response):
    """FR-005"""
    solid = bracket()
    turned = lambda patch: Patch(quarter_turn(patch.corners), quarter_turn(patch.normals))  # noqa: E731
    holds = [Hold(turned(round_side(solid, 0, (y, 35), 2.5))) for y in (8, 32)]
    simulation = Simulation(
        quarter_turn(triangles_of(solid)), cell_size(solid.volume(), 12_000), PLASTIC, holds
    )
    push = on_its_shelf()
    other = simulation.solve([Push(turned(push.patch), quarter_turn(push.force))])
    expected = quarter_turn(response.displacement_at(TIP))
    np.testing.assert_allclose(other.displacement_at(quarter_turn(TIP)), expected, rtol=1e-4, atol=1e-5)


@pytest.mark.parametrize("cells_through", [1.6, 2.2, 2.6])
def test_a_wide_and_thin_plate_bends_as_it_should(cells_through):
    """Small rounding errors in the matrices of the cells once changed the sign of this result.

    Without the effect of Poisson, a wide plate bends exactly as a beam.
    """
    length, width, thickness = 120.0, 40.0, 2.0
    solid = block(length, width, thickness)
    simulation = Simulation(
        triangles_of(solid), thickness / cells_through, Material(2000, 0), [Hold(side(solid, 0, 0))]
    )
    response = simulation.solve([Push(side(solid, 0, length), np.array([0, 0, -5.0]))])
    bending = 5 * length**3 / (3 * 2000 * width * thickness**3 / 12)
    at_the_end = response.displacement_at(np.array([[length, y, 1.0] for y in (1, 20, 39)]))[:, 2]
    np.testing.assert_allclose(at_the_end, -bending, rtol=0.02)


def test_a_sliding_support_only_holds_across_its_surface():
    solid = block(20, 10, 10)
    holds = [Hold(side(solid, axis, 0), is_sliding=True) for axis in range(3)]
    response = Simulation(triangles_of(solid), 0.93, PLASTIC, holds).solve(
        [Push(side(solid, 0, 20), np.array([500.0, 0, 0]))]
    )
    strain = 500 / 100 / 2000
    far = response.displacement_at(np.array([[20, 10, 10.0]]))[0]
    np.testing.assert_allclose(far, [20 * strain, -0.35 * 10 * strain, -0.35 * 10 * strain], rtol=0.01)


def test_a_hole_on_a_pin_can_turn():
    """Its triangles are flat, but its normals are those of the real cylinder."""
    solid = block(30, 10, 5) - Manifold.cylinder(9, 3, 3, 24).translate((5, 5, -2))
    pin = Hold(round_side(solid, 2, (5, 5), 3), is_sliding=True)
    flat = Hold(side(solid, 2, 0), is_sliding=True)
    end = Hold(side(solid, 0, 30), is_sliding=True)
    # Pushed sideways at its end, the arm turns around the pin until something else holds it.
    simulation = Simulation(triangles_of(solid), 1, PLASTIC, [pin, flat, Hold(side(solid, 1, 10), True)])
    response = simulation.solve([Push(side(solid, 1, 0), np.array([0, 10.0, 0]))])
    assert response.balance.error < 1e-3
    assert end.is_sliding


def test_a_squeezed_part_needs_no_reaction():
    solid = block(20, 10, 10)
    simulation = Simulation(triangles_of(solid), 1.1, PLASTIC, [Hold(side(solid, 2, 0))])
    squeeze = [
        Push(side(solid, 0, 0), np.array([80.0, 0, 0])),
        Push(side(solid, 0, 20), np.array([-80.0, 0, 0])),
    ]
    response = simulation.solve(squeeze)
    assert np.linalg.norm(response.balance.reaction) < 0.08
    assert response.balance.error < 1e-3
    assert response.displacement_at(np.array([[20, 5, 9.0]]))[0, 0] < 0


def test_faces_smaller_than_a_cell_still_hold_and_push():
    solid = block(30, 10, 10) + block(0.5, 0.5, 1).translate((28, 5, 10))
    solid -= Manifold.cylinder(20, 0.4, 0.4, 24).translate((3, 3, -5))
    solid -= Manifold.cylinder(20, 0.4, 0.4, 24).translate((3, 7, -5))
    holds = [Hold(round_side(solid, 2, (3, y), 0.4)) for y in (3, 7)]
    simulation = Simulation(triangles_of(solid), 1.3, PLASTIC, holds)
    response = simulation.solve([Push(side(solid, 2, 11), np.array([0, 0, -20.0]))])
    np.testing.assert_allclose(response.balance.reaction, [0, 0, 20], atol=0.02)
    assert response.displacement_at(np.array([[30, 5, 5.0]]))[0, 2] < 0


def test_reactions_balance_the_forces(response):
    """SC-004"""
    np.testing.assert_allclose(response.balance.reaction, -WEIGHT, atol=0.0981)
    assert response.balance.error < 1e-3


def test_the_bracket_works_where_it_should(response):
    """It bends down, and its inner corner is pulled."""
    assert (response.displacement_at(TIP)[:, 2] < -0.5).all()
    inner = response.stress_at(np.array([[9, 20, 8.0]]), np.array([[0, 0, 1.0]]))[0]
    assert inner[0] > 1
    assert (
        von_mises(inner[None])[0]
        > von_mises(response.stress_at(np.array([[58, 20, 8.0]]), np.array([[0, 0, 1.0]])))[0]
    )
