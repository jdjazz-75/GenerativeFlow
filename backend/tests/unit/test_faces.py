import math

import pytest

from engine.geometry.faces import describe_faces
from engine.geometry.step_reader import read_step


def faces_of(parts, name):
    return describe_faces(read_step(parts / f"{name}.step").solids[0].shape.faces())


def test_faces_have_a_type_an_area_and_a_place(parts):
    faces = faces_of(parts, "bracket")
    kinds = [face.kind for face in faces]
    assert kinds.count("cylinder") == 4
    assert set(kinds) == {"plane", "cylinder"}

    [bottom] = [f for f in faces if f.kind == "plane" and f.direction == pytest.approx((0, 0, -1))]
    assert bottom.area_mm2 == pytest.approx(60 * 40 - 2 * math.pi * 2.5**2)
    assert bottom.center[2] == pytest.approx(0)
    assert bottom.radius_mm is None


def test_the_normal_of_a_plane_points_outwards(parts):
    for face in faces_of(parts, "far_away"):
        outwards = [c - o for c, o in zip(face.center, (100_000, -50_000, 20_000), strict=True)]
        length = math.hypot(*outwards)
        assert face.direction == pytest.approx([value / length for value in outwards])


def test_other_surfaces_have_no_direction(parts):
    others = [face for face in faces_of(parts, "fillets") if face.kind == "other"]
    assert others
    assert all(face.direction is None and face.radius_mm is None for face in others)


@pytest.mark.parametrize("name", ["split_holes", "fillets"])
def test_two_readings_give_the_same_numbers_to_the_faces(parts, name):
    assert faces_of(parts, name) == faces_of(parts, name)
