"""What still moves once the supports are in place."""

from dataclasses import replace

import build123d as bd
import pytest

from engine.study import Support
from engine.validation.movement import Movement, free_movements
from tests.support.engine_parts import faces_where

X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def slide(axis) -> Movement:
    return Movement("slide", axis)


def turn(axis) -> Movement:
    return Movement("turn", axis)


def support(*faces: int, sliding: bool = True) -> Support:
    return Support("s", tuple(faces), sliding, 3)


def movements(part, *supports: Support) -> list[Movement]:
    found = free_movements(part, supports)
    assert all(sum(value**2 for value in one.axis) == pytest.approx(1) for one in found)
    return [Movement(one.kind, pytest.approx(one.axis, abs=1e-4)) for one in found]


@pytest.fixture
def box(part_of):
    return part_of(bd.Box(60, 40, 20))


def looking(part, axis) -> int:
    return next(number for number, face in enumerate(part.faces) if face.direction == pytest.approx(axis))


def test_a_fixed_face_holds_everything(box):
    assert movements(box, support(looking(box, Z), sliding=False)) == []


def test_a_small_fixed_face_holds_a_large_part(part_of):
    part = part_of(bd.Box(2000, 1000, 500) + bd.Pos(0, 0, 250) * bd.Cylinder(0.5, 2))
    tip = max(range(len(part.faces)), key=lambda number: part.faces[number].center[2])
    assert part.faces[tip].area_mm2 < 1
    assert movements(part, support(tip, sliding=False)) == []


def test_a_sliding_face_lets_the_part_slide_and_turn_on_it(box):
    assert movements(box, support(looking(box, Z))) == [slide(X), slide(Y), turn(Z)]


def test_two_parallel_sliding_faces_hold_no_more_than_one(box):
    both = support(looking(box, Z), looking(box, (0, 0, -1)))
    assert movements(box, both) == [slide(X), slide(Y), turn(Z)]


def test_two_crossed_sliding_faces_leave_one_way(box):
    assert movements(box, support(looking(box, Z)), support(looking(box, X))) == [slide(Y)]


def test_three_crossed_sliding_faces_hold_everything(box):
    assert movements(box, *(support(looking(box, axis)) for axis in (X, Y, Z))) == []


def test_a_sliding_hole_turns_and_slides_along_its_axis(known_part):
    part = known_part("bracket")
    upright = next(hole for hole in part.holes if hole.axis == pytest.approx(Z))
    assert movements(part, support(*upright.faces)) == [slide(Z), turn(Z)]


def test_two_parallel_sliding_holes_only_slide(known_part):
    part = known_part("bracket")
    faces = [face for hole in part.holes if hole.axis == pytest.approx(X) for face in hole.faces]
    assert movements(part, support(*faces)) == [slide(X)]


def test_a_sliding_ball_turns_every_way(part_of):
    part = part_of(bd.Sphere(10))
    assert movements(part, support(0)) == [turn(X), turn(Y), turn(Z)]


def test_a_movement_that_follows_no_axis_is_given_its_direction(part_of):
    part = part_of(bd.Rot(0, 0, 30) * bd.Box(60, 40, 20))
    top = faces_where(part, "plane", up=1)[0]
    side = looking(part, (3**0.5 / 2, 0.5, 0))
    assert movements(part, support(top), support(side)) == [slide((0.5, -(3**0.5) / 2, 0))]


def test_a_part_far_from_the_origin_is_held_the_same_way(known_part):
    part = known_part("far_away")
    top = faces_where(part, "plane", up=1)[0]
    assert movements(part, support(top)) == [slide(X), slide(Y), turn(Z)]
    assert movements(part, support(top, sliding=False)) == []


def test_a_face_without_triangles_is_not_blamed(box):
    face = replace(box.faces[0], vertex_count=0, triangle_count=0)
    assert movements(replace(box, faces=[face, *box.faces[1:]]), support(0)) == []
