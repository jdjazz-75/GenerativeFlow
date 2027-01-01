"""Where the matter is thin: known before any computation, and the same whatever its quality."""

import build123d as bd
import numpy as np
import pytest

from engine.geometry.part import Part
from engine.progress import Cancelled, RunContext
from engine.validation.walls import thinnest_wall
from tests.support.engine_parts import opened

REACH = 5.0


def thickness(part: Part, reach_mm: float = REACH) -> float | None:
    found = thinnest_wall(part, reach_mm)
    return None if found is None else found.thickness_mm


def triangle(length: float, height: float) -> bd.Shape:
    """A wedge: its faces meet at a sharp edge."""
    return bd.extrude(bd.make_face(bd.Polyline((0, 0), (length, 0), (length, height), close=True)), 20)


def test_a_plate_is_as_thin_as_its_faces_are_close(part_of):
    found = thinnest_wall(part_of(bd.Pos(100, 50, 7) * bd.Box(40, 30, 1.2)), REACH)
    assert found.thickness_mm == pytest.approx(1.2, abs=1e-3)
    # On one of its sides, where the STEP file has it.
    assert found.place[2] == pytest.approx(7 + 0.6 * found.outwards[2], abs=1e-3)
    assert np.abs(found.outwards) == pytest.approx([0, 0, 1])
    assert (np.abs(np.array(found.place[:2]) - (100, 50)) <= (20, 15)).all()


def test_a_rib_is_found_on_a_thick_part(part_of):
    part = part_of(bd.Box(60, 40, 10) + bd.Pos(12, 0, 10) * bd.Box(1.5, 40, 10))
    found = thinnest_wall(part, REACH)
    assert found.thickness_mm == pytest.approx(1.5, abs=1e-3)
    assert found.place[0] == pytest.approx(12 + 0.75 * found.outwards[0], abs=1e-3)
    # Shown in its middle, and not in the corner where the first ray went.
    assert abs(found.place[1]) < 2
    assert 8 < found.place[2] < 12


def test_a_small_tab_is_not_missed_on_a_large_part(part_of):
    part = part_of(bd.Box(300, 200, 40) + bd.Pos(0, 0, 21) * bd.Box(0.8, 3, 2))
    assert thickness(part) == pytest.approx(0.8, abs=1e-3)


def test_a_tube_is_as_thin_as_its_wall(part_of):
    part = part_of(bd.Cylinder(12, 30) - bd.Cylinder(10.5, 30))
    assert thickness(part) == pytest.approx(1.5, abs=0.06)  # the mesh is at 0.05 mm


def test_a_hole_that_comes_close_to_a_face_leaves_a_thin_wall(part_of):
    part = part_of(bd.Box(40, 20, 20) - bd.Pos(0, 7, 0) * bd.Cylinder(2, 20))
    found = thinnest_wall(part, REACH)
    assert found.thickness_mm == pytest.approx(1, abs=0.06)
    assert found.place[1] in (pytest.approx(9, abs=0.06), pytest.approx(10, abs=1e-3))


@pytest.mark.parametrize("turn", [(0, 30, 0), (17, 31, 43)])
def test_a_slanted_wall_is_measured_across_and_not_along_an_axis(part_of, turn):
    assert thickness(part_of(bd.Rotation(*turn) * bd.Box(40, 30, 2))) == pytest.approx(2, abs=1e-3)


def test_a_wall_with_a_draft_is_measured_where_it_is_the_thinnest(part_of):
    """Each side leans by 3 degrees, as on a moulded part."""
    part = part_of(bd.Box(40, 40, 10) + bd.Pos(0, 0, 5) * bd.extrude(bd.Rectangle(3, 30), 15, taper=3))
    assert thickness(part) == pytest.approx(3 - 2 * 15 * np.tan(np.radians(3)), abs=0.1)


def test_a_block_has_no_wall(part_of):
    part = part_of(bd.Box(30, 20, 10))
    assert thickness(part) is None
    assert thickness(part, 11) == pytest.approx(10, abs=1e-3)


@pytest.mark.parametrize("angle", [30, 45, 60])
def test_a_sharp_edge_is_not_a_wall(part_of, angle):
    """The matter is as thin as one likes near any edge: there would be a warning on every part."""
    assert thickness(part_of(triangle(40, 40 * np.tan(np.radians(angle))))) is None


def test_a_wedge_so_flat_that_it_looks_like_a_plate_is_a_wall(part_of):
    assert thickness(part_of(triangle(60, 6))) < 1


def test_chamfers_countersinks_and_fillets_are_not_walls(known_part):
    for name in ("drilled_block", "fillets", "bracket"):
        assert thickness(known_part(name), 3) is None, name


def test_a_rounded_rod_is_as_thin_as_its_diameter(part_of):
    assert thickness(part_of(bd.Cylinder(1, 30))) == pytest.approx(2, abs=0.06)


def test_a_part_that_is_not_closed_says_nothing(known_part):
    """Nothing tells its inside from its outside."""
    assert thinnest_wall(opened(known_part("thin_sheet")), REACH) is None


@pytest.mark.parametrize(("name", "expected"), [("tiny", 0.2), ("thin_sheet", 0.01), ("huge", 500)])
def test_the_size_of_the_part_does_not_matter(known_part, name, expected):
    assert thickness(known_part(name), 1.5 * expected) == pytest.approx(expected, rel=1e-3)


def test_it_stops_when_it_is_cancelled(known_part):
    with pytest.raises(Cancelled):
        thinnest_wall(known_part("bracket"), REACH, RunContext(is_cancelled=lambda: True))
