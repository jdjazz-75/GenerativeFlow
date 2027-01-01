import numpy as np
import pytest

from engine.fem.element import (
    CORNERS,
    DEFORMATIONS,
    cube_blocks,
    cube_stiffness,
    cut_stiffness,
    elasticity,
)

NU = 0.35
MEAN = np.array([1 / ((a + 1) * (b + 1) * (c + 1)) for a in range(3) for b in range(3) for c in range(3)])
"""Moments of a full cell."""


def nodal(gradient: np.ndarray) -> np.ndarray:
    """Displacement of the corners in a linear field."""
    return (CORNERS @ gradient.T).reshape(-1)


def rigid_moves() -> list[np.ndarray]:
    shifts = [np.tile(axis, 8) for axis in np.eye(3)]
    turns = [nodal(np.cross(np.eye(3), axis)) for axis in np.eye(3)]
    return [*shifts, *turns]


def half_cell() -> np.ndarray:
    """Moments of the matter below z = 1/2."""
    return np.array(
        [0.5 ** (c + 1) / ((a + 1) * (b + 1) * (c + 1)) for a in range(3) for b in range(3) for c in range(3)]
    )


def test_the_cube_resists_everything_but_rigid_moves():
    cube = cube_stiffness(NU)
    np.testing.assert_allclose(cube, cube.T, atol=1e-14)
    for move in rigid_moves():
        np.testing.assert_allclose(cube @ move, 0, atol=1e-14)
    assert (np.linalg.eigvalsh(cube) > 1e-3).sum() == 18


def test_a_uniform_strain_costs_its_exact_energy():
    gradient = np.array([[0.01, 0.02, 0], [0.005, -0.01, 0.003], [0, 0.001, 0.004]])
    strain = np.array([0.01, -0.01, 0.004, 0.025, 0.004, 0])
    wanted = strain @ elasticity(NU) @ strain
    move = nodal(gradient)
    assert move @ cube_stiffness(NU) @ move == pytest.approx(wanted)
    half = DEFORMATIONS.T @ cut_stiffness(half_cell()[None], NU, 0)[0] @ DEFORMATIONS
    assert move @ half @ move == pytest.approx(wanted / 2)


def test_the_cube_bends_without_locking():
    """A plain cube with 8 corners is half as stiff again in bending."""
    x, _y, z = (CORNERS - 0.5).T
    bending = np.stack([x * z, 0 * x, 0 * x], axis=1).reshape(-1)
    exact = 1 / 12 / (1 - NU**2)  # energy of a wide strip: its width cannot change
    assert bending @ cube_stiffness(NU) @ bending == pytest.approx(exact, rel=0.1)


def test_the_blocks_are_the_cube_seen_through_sums_and_differences():
    signs = np.array([[(-1) ** (a & b).bit_count() for b in range(8)] for a in range(8)])
    change = np.kron(signs, np.eye(3))
    rebuilt = np.zeros((24, 24))
    for number, block in enumerate(cube_blocks(NU)):
        rows = [3 * (number ^ (1 << axis)) + axis for axis in range(3)]
        rebuilt[np.ix_(rows, rows)] = block
    np.testing.assert_allclose(change.T @ rebuilt @ change, cube_stiffness(NU), atol=1e-14)


def test_deformations_ignore_rigid_moves_exactly():
    assert np.linalg.matrix_rank(DEFORMATIONS) == 18
    for move in rigid_moves():
        np.testing.assert_array_equal(DEFORMATIONS @ move, 0)


def test_a_cut_cell_that_is_full_is_a_cube():
    full = DEFORMATIONS.T @ cut_stiffness(MEAN[None], NU, 0)[0] @ DEFORMATIONS
    np.testing.assert_allclose(full, cube_stiffness(NU), atol=1e-6)


def test_no_corner_of_a_cut_cell_is_loose():
    """Even the ones that have no matter around them."""
    thin = np.array([[1e-3 ** (c + 1) / ((a + 1) * (b + 1) * (c + 1)) for a, b, c in np.ndindex(3, 3, 3)]])
    full = np.linalg.eigvalsh(cut_stiffness(MEAN[None], NU, 0)[0].astype(np.float64)).min()
    for moments in (half_cell()[None], thin):
        backed = cut_stiffness(moments, NU, 1e-3)[0].astype(np.float64)
        assert np.linalg.eigvalsh(backed).min() > 0.4e-3 * full
