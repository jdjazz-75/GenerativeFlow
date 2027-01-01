"""Which way a load pushes.

The interface follows the same rule, to draw the arrow while the user is choosing:
frontend/src/lib/study/direction.ts. The same cases check both.
"""

import math
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

from engine.geometry.part import Part
from engine.study import Direction, Vector3

SAME_WAY = math.cos(math.radians(1))
AXES: dict[str, Vector3] = {"x": (1.0, 0.0, 0.0), "y": (0.0, 1.0, 0.0), "z": (0.0, 0.0, 1.0)}


@dataclass(frozen=True, slots=True)
class Surface:
    kind: Literal["plane", "hole", "other"]
    direction: Vector3 | None
    """Outward normal of a plane, axis of a hole."""


def surfaces_of(part: Part, faces: Sequence[int]) -> list[Surface]:
    return [_surface(part, number) for number in faces]


def _surface(part: Part, number: int) -> Surface:
    if (hole := part.hole_of([number])) is not None:
        return Surface("hole", hole.axis)
    face = part.faces[number]
    return Surface("plane", face.direction) if face.kind == "plane" else Surface("other", None)


def force_direction(direction: Direction, surfaces: Sequence[Surface]) -> Vector3 | None:
    """A unit vector. None when these faces do not all look the same way."""
    match direction.kind:
        case "face":
            found = _shared_direction(surfaces)
        case "vector":
            found = direction.vector
        case axis:
            found = AXES[axis]
    if found is None:
        return None
    length = math.hypot(*found) * (-1 if direction.is_reversed else 1)
    x, y, z = (value / length for value in found)
    return x, y, z


def _shared_direction(surfaces: Sequence[Surface]) -> Vector3 | None:
    """Into the matter of planes, or along holes."""
    first = surfaces[0]
    if first.direction is None:
        return None
    for other in surfaces[1:]:
        if other.kind != first.kind or other.direction is None:
            return None
        cosine = sum(a * b for a, b in zip(first.direction, other.direction, strict=True))
        # The axis of a hole can be written both ways, but a plane has only one outside.
        if (abs(cosine) if first.kind == "hole" else cosine) < SAME_WAY:
            return None
    if first.kind == "hole":
        return first.direction
    x, y, z = first.direction
    return -x, -y, -z
