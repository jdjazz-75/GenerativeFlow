"""Studies of the bracket, sound or wrong on purpose: at least one per rule (SC-004).

The bracket is an L: a plate of 60 x 40 x 8 with two holes along Z, and a wall of 8 x 40 x 50 with two
holes along X.
"""

from collections.abc import Callable
from dataclasses import dataclass, replace

from engine.geometry.part import Part
from engine.study import (
    Box,
    Cylinder,
    Direction,
    Load,
    LoadCase,
    PreservedRegion,
    Study,
    Support,
)
from tests.support.engine_parts import faces_where

FACE = Direction("face")
WALL, FLOOR = (1, 0, 0), (0, 0, 1)
"""Axes of the holes."""


def hole_faces(part: Part, axis: tuple[float, ...]) -> tuple[int, ...]:
    """Faces of all the holes along an axis."""
    return tuple(
        face
        for hole in part.holes
        if all(abs(a - b) < 1e-9 for a, b in zip(hole.axis, axis, strict=True))
        for face in hole.faces
    )


def plate_top(part: Part) -> int:
    return faces_where(part, "plane", up=1, near_z=8)[0]


def simple(part: Part) -> Study:
    """The wall is screwed, and 10 kg stand on the plate."""
    load = Load("load", (plate_top(part),), 98.1, FACE, 3)
    return Study(
        target_fraction=0.3,
        supports=(Support("wall", hole_faces(part, WALL), False, 3),),
        load_cases=(LoadCase("weight", 1, (load,)),),
        preserved=(),
        obstacles=(),
    )


def complete(part: Part) -> Study:
    """Every kind of element, and nothing to say about it."""
    study = simple(part)
    floor = hole_faces(part, FLOOR)
    shock = Load("shock", floor, 50, Direction("vector", (0, 1, 0), True), 2)
    end = faces_where(part, "plane", up=0)[0]
    return replace(
        study,
        target_fraction=0.5,
        supports=(*study.supports, Support("end", (end,), True, 2)),
        load_cases=(*study.load_cases, LoadCase("sideways", 0.5, (shock,))),
        preserved=(PreservedRegion("floor", floor, 4),),
        obstacles=(
            Cylinder("screwdriver", floor[:1], False, 0, 12, 200),
            Box("neighbour", (90, 0, 4), (60, 40, 8)),  # against the end of the plate
            Box("far", (0, 0, 1000), (10, 10, 10)),
        ),
    )


def _with(**changes: object) -> Callable[[Part], Study]:
    return lambda part: replace(simple(part), **changes)


def _load(part: Part, **changes: object) -> Study:
    study = simple(part)
    [case] = study.load_cases
    return replace(study, load_cases=(replace(case, loads=(replace(case.loads[0], **changes),)),))


def _support(part: Part, **changes: object) -> Study:
    study = simple(part)
    return replace(study, supports=(replace(study.supports[0], **changes),))


@dataclass(frozen=True)
class Example:
    name: str
    study: Callable[[Part], Study]
    blocking: dict[str, tuple[str, ...]]
    """Expected codes, with the elements they name."""
    warnings: dict[str, tuple[str, ...]]


ALONE = {"single_load_case": ()}
SOUND = [
    Example("simple", simple, {}, ALONE),
    Example("complete", complete, {}, {}),
    Example("pulled", lambda part: _load(part, direction=Direction("face", None, True)), {}, ALONE),
    Example("light", lambda part: replace(simple(part), target_fraction=0.25), {}, ALONE),
    Example(
        "loads that cancel each other",
        lambda part: replace(
            simple(part),
            load_cases=(
                LoadCase(
                    "both",
                    1,
                    tuple(Load(n, (plate_top(part),), 50, Direction("x", None, n == "b"), 3) for n in "ab"),
                ),
            ),
        ),
        {},
        ALONE,
    ),
]
WRONG = [
    Example("nothing holds it", _with(supports=()), {"no_support": ()}, ALONE),
    Example(
        "nothing pushes it",
        _with(load_cases=(LoadCase("weight", 1, ()),)),
        {"load_case_empty": ("weight",)},
        ALONE,
    ),
    Example(
        "one case of two is empty",
        lambda part: replace(simple(part), load_cases=(*simple(part).load_cases, LoadCase("later", 1, ()))),
        {"load_case_empty": ("later",)},
        {},
    ),
    Example(
        "one sliding face",
        lambda part: _support(part, faces=(plate_top(part),), is_sliding=True),
        {"part_free": ("wall",)},
        ALONE | {"load_on_support": ("load", "wall")},
    ),
    Example(
        "one sliding hole",
        lambda part: _support(part, faces=hole_faces(part, WALL)[:1], is_sliding=True),
        {"part_free": ("wall",)},
        ALONE,
    ),
    Example(
        "a box on the plate",
        _with(obstacles=(Box("tool", (40, 0, 10), (10, 10, 10)),)),
        {"obstacle_on_preserved": ("tool", "load")},
        ALONE,
    ),
    Example(
        "a screw that goes through its own support",
        lambda part: replace(
            simple(part), obstacles=(Cylinder("screw", hole_faces(part, WALL)[:1], False, -5, 10, 50),)
        ),
        {"obstacle_on_preserved": ("screw", "wall")},
        ALONE,
    ),
    Example(
        "too much to preserve",
        lambda part: _load(part, preserved_mm=30),
        {"preserved_too_heavy": ()},
        ALONE,
    ),
    Example(
        "not enough matter left",
        _with(target_fraction=0.9, obstacles=(Box("below", (35, 0, 2), (50, 40, 4)),)),
        {"obstacles_too_large": ("below",)},
        ALONE,
    ),
    Example(
        "a support on a face that is gone",
        lambda part: _support(part, faces=(1, 99)),
        {"face_missing": ("wall",)},
        ALONE,
    ),
    Example(
        "a load on a face that is gone",
        lambda part: _load(part, faces=(99,)),
        {"face_missing": ("load",)},
        ALONE,
    ),
    Example(
        "an obstacle on a hole that is not one",
        lambda part: replace(
            simple(part), obstacles=(Cylinder("screw", (plate_top(part),), False, 0, 10, 50),)
        ),
        {"face_missing": ("screw",)},
        ALONE,
    ),
    Example(
        "a load that points nowhere",
        lambda part: _load(part, faces=(plate_top(part), *hole_faces(part, FLOOR))),
        {"load_without_direction": ("load",)},
        ALONE,
    ),
    Example(
        "a load on a support",
        lambda part: _load(part, faces=hole_faces(part, WALL)),
        {},
        ALONE | {"load_on_support": ("load", "wall")},
    ),
    Example(
        "a thin zone",
        lambda part: _support(part, preserved_mm=1.9),
        {},
        ALONE | {"preserved_thin": ("wall",)},
    ),
]
"""The last two only deserve a warning."""
