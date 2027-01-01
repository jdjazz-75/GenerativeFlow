"""Each compiled function against the same thing written simply."""

import itertools

import numba
import numpy as np
import pytest

from engine.fem import kernels
from engine.fem.cells import by_colour
from engine.fem.element import CORNERS, DEFORMATIONS, cube_blocks, cube_stiffness

SHAPE = (4, 6, 8)
NODES = (3, 5, 7, 9)
RANDOM = np.random.default_rng(3)


@pytest.fixture
def field() -> np.ndarray:
    return RANDOM.random(NODES)


def nodes_of(place) -> list[tuple[int, int, int, int]]:
    """The 24 unknowns of a cell, in the order of the matrices."""
    k, j, i = place
    return [(d, k + z, j + y, i + x) for x, y, z in CORNERS.astype(int) for d in range(3)]


def simply(field: np.ndarray, places, matrices) -> np.ndarray:
    out = np.zeros_like(field)
    for place, matrix in zip(places, matrices, strict=True):
        where = tuple(np.array(nodes_of(place)).T)
        np.add.at(out, where, matrix @ field[where])
    return out


def some_cells(count: int) -> np.ndarray:
    every = np.argwhere(np.ones(SHAPE, bool))
    return every[RANDOM.choice(len(every), count, replace=False)]


def test_full_cells(field):
    share = np.where(RANDOM.random(SHAPE) < 0.3, 0, RANDOM.random(SHAPE))
    share[1, 2] = 0
    out = np.full(NODES, 9.0)  # whatever was there
    kernels.add_full_cells(field, share, 2000 * cube_blocks(0.3), *kernels.live_ranges(share), out)
    places = np.argwhere(share > 0)
    cube = 2000 * cube_stiffness(0.3)
    expected = simply(field, places, [cube * share[tuple(place)] for place in places])
    np.testing.assert_allclose(out, expected, atol=1e-10)


@pytest.mark.parametrize("threads", [1, 4])
def test_cells_with_their_own_matrix(field, threads):
    matrices = RANDOM.random((90, 24, 24)).astype(np.float32)
    places, starts, order = by_colour(some_cells(90))
    out = np.zeros(NODES)
    before = numba.get_num_threads()
    numba.set_num_threads(min(threads, before))
    try:
        kernels.add_own_cells(field, places, starts, matrices[order], out)
    finally:
        numba.set_num_threads(before)
    np.testing.assert_allclose(out, simply(field, places, matrices[order]), rtol=1e-12)


def test_cut_cells(field):
    matrices = RANDOM.random((90, 18, 18)).astype(np.float32)
    places, starts, order = by_colour(some_cells(90))
    out = np.zeros(NODES)
    kernels.add_cut_cells(field, places, starts, matrices[order], out)
    whole = DEFORMATIONS.T @ matrices[order] @ DEFORMATIONS
    np.testing.assert_allclose(out, simply(field, places, whole), atol=1e-4)


def test_a_cut_cell_never_resists_a_rigid_move():
    """In single precision, and far from the origin: what went wrong with thin plates."""
    places, starts, _ = by_colour(some_cells(90))
    matrices = RANDOM.random((90, 18, 18)).astype(np.float32)
    z, y, x = np.meshgrid(*[np.arange(count) + 1000.0 for count in NODES[1:]], indexing="ij")
    for move in (np.stack([x * 0 + 7, y * 0, z * 0]), np.stack([-y, x, 0 * z]), np.stack([z, 0 * y, -x])):
        out = np.zeros(NODES)
        kernels.add_cut_cells(move, places, starts, matrices, out)
        np.testing.assert_allclose(out, 0, atol=1e-9)


def test_colours_never_share_a_corner():
    places, starts, order = by_colour(some_cells(120))
    assert sorted(order) == list(range(120))
    assert starts[0] == 0
    assert starts[-1] == 120
    for first, last in itertools.pairwise(starts):
        corners = [node for place in places[first:last] for node in nodes_of(place)[::3]]
        assert len(corners) == len(set(corners))


def interpolate(coarse: np.ndarray) -> np.ndarray:
    """Values halfway between two nodes are their mean, along each axis in turn."""
    for axis in (1, 2, 3):
        coarse = np.moveaxis(coarse, axis, 0)
        fine = np.empty((2 * len(coarse) - 1, *coarse.shape[1:]))
        fine[::2], fine[1::2] = coarse, (coarse[1:] + coarse[:-1]) / 2
        coarse = np.moveaxis(fine, 0, axis)
    return coarse


def test_from_a_coarse_grid_to_a_fine_one(field):
    coarse = RANDOM.random((3, 3, 4, 5))
    live = RANDOM.random(NODES[1:]) < 0.7
    out = field.copy()
    kernels.add_interpolated(coarse, live, out)
    np.testing.assert_allclose(out, field + interpolate(coarse) * live, rtol=1e-12)


def test_going_back_is_the_exact_transpose(field):
    """Otherwise the conjugate gradient does not converge."""
    coarse = RANDOM.random((3, 3, 4, 5))
    down = np.empty_like(coarse)
    kernels.restrict(field, down)
    assert np.vdot(down, coarse) == pytest.approx(np.vdot(field, interpolate(coarse)), rel=1e-12)


def test_operations_on_vectors():
    one, other, inverse = RANDOM.random((3, 5000))
    assert kernels.dot(one, other) == pytest.approx(one @ other)

    left = one.copy()
    kernels.subtract_from(other, left)
    np.testing.assert_allclose(left, other - one)

    relaxed = one.copy()
    kernels.relax(relaxed, inverse, other)
    np.testing.assert_allclose(relaxed, one + inverse * other)

    place, rest = one.copy(), other.copy()
    squares = kernels.advance(place, rest, inverse, other, 0.5)
    np.testing.assert_allclose(place, one + 0.5 * inverse)
    np.testing.assert_allclose(rest, other / 2)
    assert squares == pytest.approx(rest @ rest)

    way = one.copy()
    kernels.follow(way, other, 0.25)
    np.testing.assert_allclose(way, other + 0.25 * one)


def test_a_point_belongs_to_the_nearest_cell_that_has_matter():
    share = np.zeros(SHAPE)
    share[1, 2, 3] = 1
    points = np.array([[3.5, 2.5, 1.5], [4.0, 2.5, 1.5], [3.5, 2.5, 2.0], [4.6, 1.7, 0.9], [3.0, 2.0, 1.0]])
    np.testing.assert_array_equal(kernels.nearest_cells(points, share), np.tile([1, 2, 3], (5, 1)))


def test_a_point_outside_the_grid_still_has_a_cell():
    share = np.ones(SHAPE)
    points = np.array([[8.0, 6.0, 4.0], [-1e-12, 0, 0]])
    np.testing.assert_array_equal(kernels.nearest_cells(points, share), [[3, 5, 7], [0, 0, 0]])


def test_forces_keep_their_sum_and_their_moment_even_next_to_their_cell():
    points = np.array([[3.2, 2.7, 1.1], [4.3, 2.5, 1.9]])
    cells = np.array([[1, 2, 3], [1, 2, 3]])
    forces = np.array([[1.0, 2, 3], [-4, 5, 6]])
    out = np.zeros(NODES)
    kernels.add_forces(points, cells, forces, out)
    np.testing.assert_allclose(out.reshape(3, -1).sum(1), forces.sum(0))
    z, y, x = (values.ravel() for values in np.indices(NODES[1:]))
    moment = np.cross(np.stack([x, y, z], 1), out.reshape(3, -1).T).sum(0)
    np.testing.assert_allclose(moment, np.cross(points, forces).sum(0))


def test_springs():
    points, cells = np.array([[3.2, 2.7, 1.1], [3.9, 2.1, 1.5]]), np.array([[1, 2, 3], [1, 2, 3]])
    stiffness, normals = np.array([10.0, 20]), np.array([[0, 0, 1.0], [0.6, 0.8, 0]])
    for is_sliding in (False, True):
        matrices = np.zeros((1, 24, 24))
        kernels.add_springs(
            points, np.zeros(2, int), cells, stiffness, normals, np.full(2, is_sliding), matrices
        )
        move = RANDOM.random(24)
        energy = 0.0
        for point, k, normal in zip(points, stiffness, normals, strict=True):
            t = point - [3, 2, 1]
            weights = np.where(CORNERS == 1, t, 1 - t).prod(1)
            there = weights @ move.reshape(8, 3)
            energy += k * (there @ normal) ** 2 if is_sliding else k * there @ there
        assert move @ matrices[0] @ move == pytest.approx(energy)


def test_small_systems():
    half = RANDOM.random((12, 10))
    system, values = half.T @ half, RANDOM.random((10, 6))
    expected = np.linalg.solve(system, values)
    kernels._solve(system, values)
    np.testing.assert_allclose(values, expected, rtol=1e-6)
