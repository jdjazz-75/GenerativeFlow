"""Gathers cylindrical faces into holes. Plain mathematics, without the CAD kernel."""

import math
from collections.abc import Iterator, Sequence
from dataclasses import dataclass

import numpy as np

type Vector3 = tuple[float, float, float]

SAME_LINE_MM = 1e-3
SAME_DIRECTION = 1e-5
TOUCHING_MM = 0.01
FULL_TURN_TOLERANCE = math.radians(1)


@dataclass(frozen=True, slots=True)
class CylinderPatch:
    """A cylindrical face, seen from the axis it shares with others."""

    face: int
    radius_mm: float
    point: Vector3
    """The point of the axis closest to the origin."""
    axis: Vector3
    """Unit vector. Its first component that is not zero is positive."""
    start_mm: float
    end_mm: float
    """Extent along the axis, from `point`."""
    start_angle: float
    sweep: float
    """Radians around the axis, counted from a direction that depends on the axis only."""
    is_concave: bool
    """The matter is outside the cylinder."""


@dataclass(frozen=True, slots=True)
class Hole:
    faces: list[int]
    diameter_mm: float
    axis: Vector3
    center: Vector3
    length_mm: float


def find_holes(patches: Sequence[CylinderPatch]) -> list[Hole]:
    """Holes from the smallest to the largest. A counterbore gives two of them, one per diameter."""
    holes = [
        _hole(stack)
        for group in _coaxial_groups([patch for patch in patches if patch.is_concave])
        for stack in _touching(group)
        if _is_full_turn(stack)
    ]
    return sorted(holes, key=lambda hole: (round(hole.diameter_mm, 3), hole.faces))


def _coaxial_groups(patches: Sequence[CylinderPatch]) -> list[list[CylinderPatch]]:
    """Patches of the same cylinder: same axis and same radius, wherever they are along it."""
    if not patches:
        return []
    radii = np.array([patch.radius_mm for patch in patches])
    points = np.array([patch.point for patch in patches])
    axes = np.array([patch.axis for patch in patches])
    left = np.ones(len(patches), dtype=bool)
    groups = []
    for index in range(len(patches)):
        if not left[index]:
            continue
        same = (
            left
            & (np.abs(radii - radii[index]) <= SAME_LINE_MM)
            & (np.abs(axes - axes[index]).max(axis=1) <= SAME_DIRECTION)
            & (np.linalg.norm(points - points[index], axis=1) <= SAME_LINE_MM)
        )
        left &= ~same
        groups.append([patch for patch, together in zip(patches, same, strict=True) if together])
    return groups


def _touching(patches: list[CylinderPatch]) -> Iterator[list[CylinderPatch]]:
    """Split along the axis wherever there is a gap, as between the arms of a clevis."""
    stack: list[CylinderPatch] = []
    end = -math.inf
    for patch in sorted(patches, key=lambda patch: patch.start_mm):
        if stack and patch.start_mm > end + TOUCHING_MM:
            yield stack
            stack = []
        stack.append(patch)
        end = max(end, patch.end_mm) if len(stack) > 1 else patch.end_mm
    if stack:
        yield stack


def _is_full_turn(patches: list[CylinderPatch]) -> bool:
    """Fillets and slot ends are cylinders too, but they do not go all the way round."""
    turn = 2 * math.pi
    spans = sorted((patch.start_angle % turn, patch.sweep) for patch in patches)
    first = spans[0][0]
    reached = first
    for start, sweep in spans:
        if start > reached + FULL_TURN_TOLERANCE:
            return False
        reached = max(reached, start + sweep)
    return reached >= first + turn - FULL_TURN_TOLERANCE


def _hole(patches: list[CylinderPatch]) -> Hole:
    reference = patches[0]
    start = min(patch.start_mm for patch in patches)
    end = max(patch.end_mm for patch in patches)
    middle = (start + end) / 2
    x, y, z = (p + middle * a for p, a in zip(reference.point, reference.axis, strict=True))
    return Hole(
        faces=sorted(patch.face for patch in patches),
        diameter_mm=2 * reference.radius_mm,
        axis=reference.axis,
        center=(x, y, z),
        length_mm=end - start,
    )
