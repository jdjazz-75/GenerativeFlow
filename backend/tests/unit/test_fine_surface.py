"""The surface that carries the values: as fine as the cells, and still the one of the part."""

from functools import lru_cache

import build123d as bd
import numpy as np
import pytest

from engine.geometry import fine_surface as module
from engine.geometry.fine_surface import fine_surface
from engine.geometry.part import weld

PARTS = ["bracket", "drilled_block", "fillets", "split_holes", "clevis"]


@pytest.fixture(scope="module")
def surface_of(known_part):
    """The surface of a known part. It is made once for all the tests, which only read it."""
    return lru_cache(maxsize=None)(lambda name, step=0.6: fine_surface(known_part(name), step))


def open_sides(points, triangles) -> int:
    """Sides without a neighbour that goes the other way: none on a closed surface."""
    places, corners = weld(points, triangles)
    sides = np.stack([corners, np.roll(corners, -1, axis=1)], axis=2).reshape(-1, 2)
    count = len(places)
    one_way, other_way = sides[:, 0] * count + sides[:, 1], sides[:, 1] * count + sides[:, 0]
    return int(np.count_nonzero(~np.isin(one_way, other_way)))


def volume(points, triangles) -> float:
    a, b, c = points[triangles].swapaxes(0, 1)
    return float((a * np.cross(b, c)).sum() / 6)


def area(points, triangles) -> float:
    a, b, c = points[triangles].swapaxes(0, 1)
    return float(np.linalg.norm(np.cross(b - a, c - a), axis=1).sum() / 2)


@pytest.mark.parametrize("step", [0.6, 2.5])
@pytest.mark.parametrize("name", PARTS)
def test_it_stays_closed_and_keeps_the_shape_of_the_part(known_part, surface_of, name, step):
    part, surface = known_part(name), surface_of(name, step)
    assert open_sides(surface.points, surface.triangles) == 0
    assert volume(surface.points, surface.triangles) == pytest.approx(part.volume_mm3, rel=2e-3)
    assert area(surface.points, surface.triangles) == pytest.approx(
        sum(face.area_mm2 for face in part.faces), rel=3e-3
    )


@pytest.mark.parametrize("name", PARTS)
def test_it_is_as_fine_as_the_cells_without_needles_by_the_thousand(known_part, surface_of, name):
    part, step = known_part(name), 0.6
    surface = surface_of(name, step)
    corners = surface.points[surface.triangles]
    assert np.linalg.norm(corners - np.roll(corners, -1, axis=1), axis=2).max() < 2 * step
    useful = 2 * sum(face.area_mm2 for face in part.faces) / step**2
    assert len(surface.triangles) < 2 * useful + 2 * len(part.mesh.triangles)


@pytest.mark.parametrize("name", PARTS)
def test_normals_look_outwards(surface_of, name):
    surface = surface_of(name)
    a, b, c = surface.points[surface.triangles].swapaxes(0, 1)
    across = np.cross(b - a, c - a)
    sides = np.einsum("tcx,tx->tc", surface.normals[surface.triangles], across)
    assert (sides > 0).all()
    np.testing.assert_allclose(np.linalg.norm(surface.normals, axis=1), 1)


def test_a_cylinder_keeps_its_radius_and_the_normals_of_its_axis(known_part, surface_of):
    part, surface = known_part("bracket"), surface_of("bracket")
    hole = part.holes[0]
    axis, center = np.array(hole.axis), np.array(hole.center) - part.origin
    spokes = surface.points - center
    spokes -= np.outer(spokes @ axis, axis)
    is_inside = (abs(np.linalg.norm(spokes, axis=1) - 2.5) < 0.02) & (abs(surface.normals @ axis) < 1e-6)
    assert np.count_nonzero(is_inside) > 200
    towards_axis = -spokes[is_inside] / np.linalg.norm(spokes[is_inside], axis=1, keepdims=True)
    np.testing.assert_allclose(surface.normals[is_inside], towards_axis, atol=0.02)


def test_edges_are_cut_at_the_points_of_the_surface(surface_of):
    """Otherwise they would leave it once deformed."""
    surface = surface_of("bracket")
    places = {tuple(point) for point in surface.points}
    assert all(tuple(point) in places for point in surface.edges)
    segments = surface.edges.reshape(-1, 2, 3)
    assert np.linalg.norm(segments[:, 0] - segments[:, 1], axis=1).max() <= 0.6


def test_a_face_that_cannot_be_filled_is_cut_as_it_is(known_part, monkeypatch):
    part = known_part("bracket")
    monkeypatch.setattr(module, "_between_sides", lambda *_: None)
    surface = fine_surface(part, 2)
    assert open_sides(surface.points, surface.triangles) == 0
    assert volume(surface.points, surface.triangles) == pytest.approx(part.volume_mm3, rel=1e-3)


def test_a_wall_as_thin_as_a_sheet(part_of):
    """A ring of 0.05 mm: points inside would all be too close to its border."""
    part = part_of(bd.Cylinder(20, 10) - bd.Cylinder(19.95, 10))
    surface = fine_surface(part, 1)
    assert open_sides(surface.points, surface.triangles) == 0
    assert volume(surface.points, surface.triangles) == pytest.approx(part.volume_mm3, rel=0.05)
