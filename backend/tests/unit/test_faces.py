import math

import build123d as bd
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


def test_a_rounded_edge_joins_the_faces_on_its_two_sides(parts):
    faces = faces_of(parts, "fillets")
    [top] = [i for i, f in enumerate(faces) if f.direction == pytest.approx((0, 0, 1)) and f.area_mm2 > 1000]
    reached = {top}
    waiting = [top]
    while waiting:
        found = set(faces[waiting.pop()].smooth_neighbours) - reached
        reached |= found
        waiting += found
    # The top, the 4 sides, and the 4 upright, 4 upper and 4 corner fillets.
    assert len(reached) == 17
    # Neither the bottom nor the side of the boss, whose edges are sharp. The slot only joins itself.
    others = [face for i, face in enumerate(faces) if i not in reached]
    assert sorted(len(face.smooth_neighbours) for face in others) == [0, 0, 0, 0, 2, 2, 2, 2]


def test_the_two_halves_of_a_cylinder_are_joined(parts):
    faces = faces_of(parts, "split_holes")
    walls = [face for face in faces if face.kind == "cylinder"]
    assert walls
    for wall in walls:
        [other] = wall.smooth_neighbours
        assert faces[other].radius_mm == wall.radius_mm
        assert faces[other].direction == wall.direction
    assert all(not face.smooth_neighbours for face in faces if face.kind == "plane")


@pytest.mark.parametrize("name", ["drilled_block", "bracket", "far_away"])
def test_sharp_edges_join_nothing(parts, name):
    assert not any(face.smooth_neighbours for face in faces_of(parts, name))


@pytest.mark.parametrize("name", ["fillets", "split_holes"])
def test_a_face_is_the_neighbour_of_its_neighbours_but_not_of_itself(parts, name):
    faces = faces_of(parts, name)
    for number, face in enumerate(faces):
        assert number not in face.smooth_neighbours
        assert face.smooth_neighbours == sorted(set(face.smooth_neighbours))
        assert all(number in faces[other].smooth_neighbours for other in face.smooth_neighbours)


@pytest.mark.parametrize(("start_mm", "end_mm", "joined"), [(0, 0, True), (0, 5, False), (-5, 5, False)])
def test_an_edge_that_is_smooth_in_one_place_only_is_sharp(start_mm, end_mm, joined):
    left, right = (0, 0, 0), (10, 0, 0)
    floor = bd.Face(bd.Wire.make_polygon([left, right, (10, -5, 0), (0, -5, 0)]))
    slope = bd.Face.make_surface_from_curves(
        bd.Edge.make_line(left, right), bd.Edge.make_line((0, 5, start_mm), (10, 5, end_mm))
    )
    faces = describe_faces(bd.Shell([floor, slope]).faces())
    assert [face.smooth_neighbours for face in faces] == ([[1], [0]] if joined else [[], []])


def test_a_blade_is_sharp_although_its_two_sides_are_almost_parallel():
    blade = bd.extrude(bd.Polygon((0, 0), (10, 0.05), (10, -0.05)), 10)
    assert not any(face.smooth_neighbours for face in describe_faces(blade.faces()))
