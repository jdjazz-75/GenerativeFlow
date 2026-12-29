import math

import pytest

from engine.geometry.faces import cylinder_patches
from engine.geometry.holes import CylinderPatch, find_holes
from engine.geometry.step_reader import read_step


def holes_of(parts, name):
    return find_holes(cylinder_patches(read_step(parts / f"{name}.step").solids[0].shape.faces()))


BLOCK_HOLES = [(3, 8), (5, 17.124), (5, 20), (5, 20), (5.5, 16), (10, 4)]


@pytest.mark.parametrize(("name", "faces_per_hole"), [("drilled_block", 1), ("split_holes", 2)])
def test_every_hole_is_found_once_with_its_size(parts, name, faces_per_hole):
    holes = holes_of(parts, name)
    sizes = sorted((round(hole.diameter_mm, 6), round(hole.length_mm, 3)) for hole in holes)
    assert sizes == BLOCK_HOLES
    assert [hole.diameter_mm for hole in holes] == sorted(hole.diameter_mm for hole in holes)
    assert {len(hole.faces) for hole in holes} == {faces_per_hole}
    assert all(hole.axis == pytest.approx((0, 0, 1)) for hole in holes)


def test_a_hole_is_described_by_the_middle_of_its_axis(parts):
    [blind] = [hole for hole in holes_of(parts, "split_holes") if hole.diameter_mm == pytest.approx(3)]
    assert blind.center == pytest.approx((0, 10, 6))


def test_rounded_edges_slots_and_bosses_are_not_holes(parts):
    assert holes_of(parts, "fillets") == []


def test_the_two_arms_of_a_clevis_have_one_hole_each(parts):
    holes = holes_of(parts, "clevis")
    assert [round(hole.diameter_mm, 6) for hole in holes] == [6, 6]
    assert sorted(round(hole.center[0], 6) for hole in holes) == [-10, 10]
    assert all(hole.length_mm == pytest.approx(10) for hole in holes)


def test_holes_of_a_plate_are_all_found(parts):
    assert len(holes_of(parts, "plate_200")) == 196


def patch(face: int, start_deg: float, sweep_deg: float, start: float = 0, end: float = 10, **changes):
    values = {
        "face": face,
        "radius_mm": 2.5,
        "point": (1.0, 2.0, 0.0),
        "axis": (0.0, 0.0, 1.0),
        "start_mm": start,
        "end_mm": end,
        "start_angle": math.radians(start_deg),
        "sweep": math.radians(sweep_deg),
        "is_concave": True,
    }
    return CylinderPatch(**(values | changes))


def groups(*patches):
    return [hole.faces for hole in find_holes(list(patches))]


def test_only_a_complete_turn_makes_a_hole():
    assert groups(patch(0, 0, 350)) == []
    assert groups(patch(0, 0, 180), patch(1, 0, 180)) == []
    assert groups(patch(0, 90, 180), patch(1, 270, 180)) == [[0, 1]]
    assert groups(patch(0, 300, 120), patch(1, 60, 120), patch(2, 180, 120)) == [[0, 1, 2]]


def test_stacked_faces_are_one_hole_and_separated_ones_are_not():
    assert groups(patch(0, 0, 360, 0, 10), patch(1, 0, 360, 10, 20)) == [[0, 1]]
    assert groups(patch(0, 0, 360, 0, 10), patch(1, 0, 360, 12, 20)) == [[0], [1]]


def test_close_but_different_cylinders_are_not_mixed():
    assert groups(patch(0, 0, 180), patch(1, 180, 180, radius_mm=2.55)) == []
    assert groups(patch(0, 0, 180), patch(1, 180, 180, point=(1.1, 2.0, 0.0))) == []
    assert groups(patch(0, 0, 360, is_concave=False)) == []
