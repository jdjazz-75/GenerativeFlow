from collections import Counter

import numpy as np
import pytest
from manifold3d import Manifold, Mesh64

from engine.geometry.sampling import Patch, centre, flat_patch, refine, spread
from tests.support.shapes import bracket, triangles_of


def test_the_points_of_a_face_share_its_area_and_its_centre():
    corners = np.array([[[0, 0, 0], [30, 0, 0], [0, 7, 0]], [[30, 0, 0], [30, 7, 0], [0, 7, 0]]], float)
    samples = spread(flat_patch(corners), 0.8)
    assert samples.areas.sum() == pytest.approx(210)
    np.testing.assert_allclose((samples.points * samples.areas[:, None]).sum(0) / 210, [15, 3.5, 0])
    np.testing.assert_allclose(samples.normals, np.tile([0, 0, 1], (len(samples.areas), 1)))
    assert samples.areas.max() < 0.8**2


def test_a_long_and_thin_triangle_is_not_cut_more_than_needed():
    """Around a hole, the triangles of the surface are often needles."""
    corners = np.array([[[0, 0, 0], [1000, 0, 0], [1000, 0.01, 0]], [[0, 0, 0], [0, 0, 1], [0, 1, 0]]], float)
    samples = spread(flat_patch(corners), 1.1)
    assert 1000 / 1.1 < len(samples.areas) < 1000
    assert samples.areas.sum() == pytest.approx(5.5)
    np.testing.assert_allclose(np.bincount(samples.triangles, samples.areas), [5, 0.5])


def test_the_centre_is_the_one_of_the_points():
    patch = flat_patch(triangles_of(bracket())[:40])
    samples = spread(patch, 1)
    np.testing.assert_allclose(centre(patch), np.average(samples.points, axis=0, weights=samples.areas))


def test_a_face_smaller_than_the_step_keeps_one_point_per_triangle():
    corners = np.array([[[0, 0, 0], [0.1, 0, 0], [0, 0.1, 0]]])
    samples = spread(flat_patch(corners), 5)
    assert len(samples.points) == 1
    assert samples.areas[0] == pytest.approx(0.005)


def test_the_normal_of_a_hole_goes_through_its_axis_even_between_two_corners():
    """Otherwise a hole held by a pin could not turn around it."""
    angles = np.radians([0, 40])
    ring = np.stack([2.5 * np.cos(angles), 2.5 * np.sin(angles), [0, 0]], axis=1)
    (a, b), (c, d) = ring, ring + np.array([0, 0, 9])
    corners = np.array([[a, b, d], [a, d, c]])
    samples = spread(Patch(corners, -corners * [1, 1, 0] / 2.5), 0.3)
    towards_axis = -samples.points * [1, 1, 0]
    np.testing.assert_allclose(np.cross(samples.normals, towards_axis), 0, atol=1e-12)
    np.testing.assert_allclose(np.linalg.norm(samples.normals, axis=1), 1)


@pytest.mark.parametrize("solid", [bracket(), Manifold.sphere(10, 24)], ids=["bracket", "ball"])
def test_neighbours_still_fit_together_once_refined(solid):
    """Each side belongs to two triangles, in opposite directions: the surface stays closed."""
    corners = triangles_of(solid)
    # As in the mesh of a part, each triangle has its own corners: only their places say who touches whom.
    points, triangles = refine(corners.reshape(-1, 3), np.arange(3 * len(corners)).reshape(-1, 3), 3.1)
    fine = points[triangles]
    sides = np.linalg.norm(fine - np.roll(fine, -1, axis=1), axis=2)
    assert sides.max() <= 3.1
    ends = [(tuple(a), tuple(b)) for one in fine for a, b in zip(one, one[[1, 2, 0]], strict=True)]
    count = Counter(ends)
    assert all(count[b, a] == count[a, b] for a, b in count)
    assert Manifold(mesh_of(points, triangles)).volume() == pytest.approx(solid.volume())


def mesh_of(points, triangles):
    places, number = np.unique(points, axis=0, return_inverse=True)
    return Mesh64(places, number.reshape(-1)[triangles].astype(np.uint64))


def test_values_between_two_corners_are_their_mean():
    values = np.array([[0, 0, 0, 10.0], [4, 0, 0, 30.0], [0, 1, 0, 50.0]])
    fine, triangles = refine(values, np.array([[0, 1, 2]]), 2.5)
    assert fine[:3].tolist() == values.tolist()
    middle = fine[np.flatnonzero((fine[:, :3] == [2, 0, 0]).all(1))[0]]
    assert middle[3] == 20
    a, b, c = fine[triangles][..., :3].swapaxes(0, 1)
    assert np.linalg.norm(np.cross(b - a, c - a), axis=1).sum() / 2 == pytest.approx(2)
