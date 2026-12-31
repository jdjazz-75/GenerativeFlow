"""Volumes of what is preserved and forbidden, compared with a calculation by hand (SC-007)."""

import json
import math
from pathlib import Path

import build123d as bd
import pytest

from engine.geometry.holes import Hole
from engine.geometry.layers import Zones, cylinder_ends, solid_mesh
from engine.study import Box, Cylinder, PreservedRegion
from tests.support.engine_parts import faces_where, opened

PLACES = json.loads((Path(__file__).parents[1] / "fixtures" / "obstacles.json").read_text(encoding="utf-8"))
MESH_ERROR = 0.02


def keep(*faces: int, on: float = 3) -> PreservedRegion:
    return PreservedRegion("k", tuple(faces), on)


def kept_volume(part, *regions: PreservedRegion) -> float:
    return Zones(part).kept(regions).volume()


@pytest.fixture
def drilled(part_of):
    """A plate of 40 x 40 x 20 with a hole of 5 mm."""
    return part_of(bd.Box(40, 40, 20) - bd.Cylinder(2.5, 20))


def test_the_matter_around_a_hole_is_a_tube(drilled):
    tube = math.pi * (5.5**2 - 2.5**2) * 20
    assert kept_volume(drilled, keep(*drilled.holes[0].faces)) == pytest.approx(tube, rel=MESH_ERROR)


def test_the_matter_under_a_plane_goes_around_the_hole(drilled):
    top = faces_where(drilled, "plane", up=1)
    slab = (40 * 40 - math.pi * 2.5**2) * 2
    assert kept_volume(drilled, keep(*top, on=2)) == pytest.approx(slab, rel=MESH_ERROR)


def test_shared_matter_counts_once(drilled):
    top, hole = faces_where(drilled, "plane", up=1), drilled.holes[0].faces
    slab, tube = (40 * 40 - math.pi * 2.5**2) * 3, math.pi * (5.5**2 - 2.5**2) * 17
    assert kept_volume(drilled, keep(*top), keep(*hole)) == pytest.approx(slab + tube, rel=MESH_ERROR)
    assert kept_volume(drilled, keep(*top, *hole)) == pytest.approx(slab + tube, rel=MESH_ERROR)


def test_the_thickest_wins_on_a_face_chosen_twice(drilled):
    hole = drilled.holes[0].faces
    assert kept_volume(drilled, keep(*hole, on=1), keep(*hole, on=4), keep(*hole, on=2)) == pytest.approx(
        math.pi * (6.5**2 - 2.5**2) * 20, rel=MESH_ERROR
    )


def test_nothing_is_kept_outside_the_part(drilled):
    top = faces_where(drilled, "plane", up=1)
    whole = drilled.solid.volume()
    assert kept_volume(drilled, keep(*top, on=1000)) == pytest.approx(whole, rel=1e-6)
    assert kept_volume(drilled, keep(*drilled.holes[0].faces, on=1000)) == pytest.approx(whole, rel=1e-3)


def test_no_face_means_nothing(drilled):
    assert kept_volume(drilled) == 0
    assert len(solid_mesh(Zones(drilled).kept([])).triangles) == 0


@pytest.mark.parametrize("thickness", [0.5, 3])
def test_a_fillet_smaller_than_the_thickness(part_of, thickness):
    """A quarter of a circle of 1 mm on the edge of a cube of 20 mm."""
    cube = bd.Solid.make_box(20, 20, 20)
    part = part_of(cube.fillet(1, cube.edges()[:1]))
    rounded = next(number for number, face in enumerate(part.faces) if face.kind == "cylinder")
    # Towards the centre: a ring, that becomes the whole quarter, then goes on in a wedge past it.
    if thickness < 1:
        area = math.pi / 4 * (1 - (1 - thickness) ** 2)
    else:
        area = math.pi / 4 * (1 + (thickness - 1) ** 2)
    assert kept_volume(part, keep(rounded, on=thickness)) == pytest.approx(area * 20, rel=0.05)


@pytest.mark.parametrize(("thickness", "kept"), [(1, 1 - (9 / 10) ** 3), (3, 1 - (7 / 10) ** 3)])
def test_a_ball_is_kept_under_its_skin(part_of, thickness, kept):
    part = part_of(bd.Sphere(10))
    whole = 4 / 3 * math.pi * 10**3
    assert kept_volume(part, keep(0, on=thickness)) == pytest.approx(kept * whole, rel=0.05)


def test_a_part_far_from_the_origin(known_part):
    part = known_part("far_away")
    top = faces_where(part, "plane", up=1)
    assert kept_volume(part, keep(*top)) == pytest.approx(10 * 20 * 3, rel=1e-6)


def test_a_part_that_is_not_closed_is_still_measured(drilled):
    zones = Zones(opened(drilled))
    tube = math.pi * (5.5**2 - 2.5**2) * 20
    assert zones.kept([keep(*drilled.holes[0].faces)]).volume() == pytest.approx(tube, rel=MESH_ERROR)
    assert zones.available([Box("b", (0, 0, 0), (5, 5, 5))]) == drilled.volume_mm3


@pytest.mark.parametrize("case", PLACES, ids=lambda case: case["name"])
def test_the_place_of_a_cylinder(case):
    given = case["hole"]
    hole = Hole([0], 5, tuple(given["axis"]), tuple(given["center"]), given["length_mm"])
    start, end = cylinder_ends(Cylinder("o", (0,), **case["obstacle"]), hole)
    assert tuple(start) == pytest.approx(case["start"])
    assert tuple(end) == pytest.approx(case["end"])


def test_a_cylinder_takes_its_volume_out_of_the_part(known_part):
    """Along the upper hole of the bracket, across the plate: 5 mm of radius in 8 mm of matter."""
    part = known_part("bracket")
    hole = next(hole for hole in part.holes if hole.axis == pytest.approx((0, 0, 1)))
    through = Cylinder("o", tuple(hole.faces), False, -8, 10, 8)
    ring = math.pi * (5**2 - 2.5**2) * 8
    assert part.volume_mm3 - Zones(part).available([through]) == pytest.approx(ring, rel=MESH_ERROR)
    outside = Cylinder("o", tuple(hole.faces), True, 0, 10, 100)
    assert Zones(part).available([outside]) == part.volume_mm3


def test_a_box_takes_its_volume_out_of_a_part_far_away(known_part):
    part = known_part("far_away")
    x, y, z = part.origin
    corner = Box("b", (x + 5, y + 10, z + 15), (4, 4, 4))
    assert part.volume_mm3 - Zones(part).available([corner]) == pytest.approx(2**3, rel=1e-3)
    assert Zones(part).available([corner, corner]) == pytest.approx(Zones(part).available([corner]))


def test_an_enormous_obstacle_stays_precise(drilled):
    half = Box("b", (0, 0, 5e6), (1e7, 1e7, 1e7))
    assert Zones(drilled).available([half]) == pytest.approx(drilled.volume_mm3 / 2, rel=1e-3)


def test_overlaps_are_measured_beyond_the_error_of_the_mesh(known_part):
    part = known_part("bracket")
    hole = next(hole for hole in part.holes if hole.axis == pytest.approx((0, 0, 1)))
    region, zones = keep(*hole.faces), Zones(part)

    def obstacle(offset: float, diameter: float) -> Cylinder:
        return Cylinder("o", tuple(hole.faces), False, offset, diameter, 20)

    assert not zones.overlap(obstacle(0, 10), region)  # against the edge
    assert not zones.overlap(obstacle(-20, 5), region)  # against the wall, inside the hole
    assert zones.overlap(obstacle(-1, 10), region)
    assert zones.overlap(obstacle(-20, 6), region)
    assert not zones.overlap(Box("b", (-50, 0, 0), (10, 10, 10)), region)
