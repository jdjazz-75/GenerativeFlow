"""Solids of what must stay full, and of what must stay empty.

A preserved zone is the matter under a face, perpendicular to it, over a thickness, inside the part. It
is a real solid: its mass, its overlaps and what the 3D view shows all come from it.
"""

import math
from collections.abc import Collection, Iterable

import numpy as np
from manifold3d import Manifold, OpType

from engine.geometry.holes import Hole
from engine.geometry.mesh_file import Mesh
from engine.geometry.part import Part, make_solid, same_rows
from engine.study import Box, Cylinder, Obstacle, PreservedRegion

WIDENING = 0.999
"""Above this, the triangles of a face do not shrink towards the inside: a plane, or a hole."""
FOLDING = 0.05
"""Below this, they shrink to nothing: the face is more curved than the zone is thick."""
SAME_NORMAL_DIGITS = 5
SHARP_ANGLE = 40
ROUND = 96
CONTACT_MM = 0.1
"""Two zones that touch may overlap by the error of the mesh: 0.05 mm on each side."""
NO_VOLUME_MM3 = 1e-3
MAX_KNOWN = 5000


class Zones:
    """The zones of one part. What was already built is kept: only a few of them change at a time."""

    def __init__(self, part: Part) -> None:
        self.part = part
        points = part.mesh.positions
        self._low, self._high = points.min(axis=0) - 1.0, points.max(axis=0) + 1.0
        self._layers: dict[tuple[int, float], list[Manifold]] = {}
        self._kept: dict[frozenset[tuple[int, float]], Manifold] = {}
        self._taken: dict[Obstacle, Manifold] = {}

    def kept(self, regions: Iterable[PreservedRegion]) -> Manifold:
        """All the matter to preserve. Shared matter is there once, and nothing goes out of the part."""
        thickness: dict[int, float] = {}
        for region in regions:
            for face in region.faces:
                thickness[face] = max(region.thickness_mm, thickness.get(face, 0))
        wanted = frozenset(thickness.items())
        if wanted not in self._kept:
            self._kept = {wanted: self._inside(self._under(wanted))}  # the previous one will not come back
        return self._kept[wanted]

    def available(self, obstacles: Collection[Obstacle]) -> float:
        """Volume of the part without its obstacles, in mm³."""
        solid = self.part.solid
        if solid is None or not obstacles:
            return self.part.volume_mm3
        shapes = [self._shape(obstacle) for obstacle in obstacles]
        taken = _union(shapes) ^ solid
        # The exact volume, less what the triangles say: both agree better than one with the other.
        return max(0.0, self.part.volume_mm3 - float(taken.volume()))

    def overlap(self, obstacle: Obstacle, region: PreservedRegion) -> bool:
        if obstacle not in self._taken:
            _make_room(self._taken)
            self._taken[obstacle] = self._inside(self._shape(obstacle, less=CONTACT_MM))
        layers = self._under({(face, region.thickness_mm) for face in region.faces})
        return float((self._taken[obstacle] ^ layers).volume()) > NO_VOLUME_MM3

    def _under(self, wanted: Iterable[tuple[int, float]]) -> Manifold:
        shells = []
        for face, thickness in wanted:
            if (face, thickness) not in self._layers:
                _make_room(self._layers)
                self._layers[face, thickness] = _layer(*self.part.face_mesh(face), thickness)
            shells.extend(self._layers[face, thickness])
        return _union(shells)

    def _inside(self, shape: Manifold) -> Manifold:
        solid = self.part.solid
        return shape if solid is None else shape ^ solid

    def _shape(self, obstacle: Obstacle, less: float = 0) -> Manifold:
        """An obstacle, smaller by `less` on every side. What is far from the part is left out."""
        match obstacle:
            case Box(center_mm=center, size_mm=size):
                middle, half = np.array(center) - self.part.origin, np.array(size) / 2 - less
                low, high = np.maximum(middle - half, self._low), np.minimum(middle + half, self._high)
                if (high <= low).any():
                    return Manifold()
                return Manifold.cube(tuple(high - low)).translate(tuple(low))
            case Cylinder():
                return self._cylinder(obstacle, less)

    def _cylinder(self, obstacle: Cylinder, less: float) -> Manifold:
        hole = self.part.hole_of(obstacle.faces)
        assert hole is not None, "an obstacle without its hole is found before"
        start, end = (place - self.part.origin for place in cylinder_ends(obstacle, hole))
        axis = (end - start) / np.linalg.norm(end - start)
        # Along the axis, and around it, the part is within its box.
        reach = float(np.linalg.norm(self._high - self._low))
        middle = float((self._low + self._high) @ axis) / 2
        low = max(float(start @ axis) + less, middle - reach)
        high = min(float(end @ axis) - less, middle + reach)
        radius = min(obstacle.diameter_mm / 2 - less, 2 * reach)
        if high <= low or radius <= 0:
            return Manifold()
        base = start + (low - float(start @ axis)) * axis
        placement = np.column_stack([*_frame(axis), axis, base])
        return Manifold.cylinder(high - low, radius, radius, ROUND).transform(placement)


def cylinder_ends(obstacle: Cylinder, hole: Hole) -> tuple[np.ndarray, np.ndarray]:
    """Where a cylinder starts and ends, in the frame of the STEP file.

    The interface draws it with the same rule: frontend/src/lib/study/obstacles.ts.
    """
    outwards = np.array(hole.axis) * (-1 if obstacle.is_other_side else 1)
    start = np.array(hole.center) + (hole.length_mm / 2 + obstacle.offset_mm) * outwards
    return start, start + obstacle.length_mm * outwards


def solid_mesh(solid: Manifold) -> Mesh:
    """For the 3D view."""
    if solid.is_empty():
        return Mesh(*(np.empty((0, 3)) for _ in range(4)))
    shown = solid.calculate_normals(SHARP_ANGLE).to_mesh()
    values = np.asarray(shown.vert_properties, dtype=np.float32)
    return Mesh(values[:, :3], values[:, 3:6], np.asarray(shown.tri_verts), np.empty((0, 3)))


def _layer(
    points: np.ndarray, normals: np.ndarray, triangles: np.ndarray, thickness: float
) -> list[Manifold]:
    """The matter under one face, in one or several solids that may overlap.

    Moving a whole face inwards is right when it widens. Otherwise, the solid could go through itself:
    each side of the face is moved alone, or even each triangle where the face folds up.
    """
    if len(triangles) == 0:
        return []
    outer = _areas(points, triangles)
    inner = _areas(points - thickness * normals, triangles)
    growth = (outer * inner).sum(axis=1) / np.maximum((outer * outer).sum(axis=1), 1e-30)
    if growth.min() > WIDENING:
        return _shell(points, normals, triangles, thickness)
    facing = normals[triangles].mean(axis=1)
    sides = np.argmax(np.hstack([facing, -facing]), axis=1)
    solids = []
    for side in np.unique(sides):
        here = sides == side
        build = _shell if growth[here].min() > FOLDING else _blocks
        solids += build(points, normals, triangles[here], thickness)
    return solids


def _shell(
    points: np.ndarray, normals: np.ndarray, triangles: np.ndarray, thickness: float
) -> list[Manifold]:
    """The triangles, the same ones moved inwards, and a wall along each open side."""
    first, number = same_rows(np.hstack([points, np.round(normals, SAME_NORMAL_DIGITS)]))
    corners = number[triangles]
    a, b, c = corners.T
    corners = corners[(a != b) & (b != c) & (c != a)]
    count = len(first)
    sides = np.stack([corners, np.roll(corners, -1, axis=1)], axis=2).reshape(-1, 2)
    start, end = sides[~np.isin(sides @ [count, 1], sides @ [1, count])].T
    walls = np.vstack(
        [np.column_stack([end, start, start + count]), np.column_stack([end, start + count, end + count])]
    )
    solid = make_solid(
        np.vstack([points[first], points[first] - thickness * normals[first]]),
        np.vstack([corners, corners[:, ::-1] + count, walls]),
    )
    return _blocks(points, normals, triangles, thickness) if solid is None else [solid]


def _blocks(
    points: np.ndarray, normals: np.ndarray, triangles: np.ndarray, thickness: float
) -> list[Manifold]:
    """One convex block per triangle: right whatever the curvature, but slower."""
    corners = points[triangles]
    ends = np.concatenate([corners, corners - thickness * normals[triangles]], axis=1)
    return [_union([Manifold.hull_points(block) for block in ends])]


def _areas(points: np.ndarray, triangles: np.ndarray) -> np.ndarray:
    a, b, c = (points[triangles[:, corner]] for corner in range(3))
    return np.asarray(np.cross(b - a, c - a))


def _union(solids: Collection[Manifold]) -> Manifold:
    return Manifold.batch_boolean(list(solids), OpType.Add)


def _frame(axis: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Two directions across an axis, that make a right-handed frame with it."""
    helper = np.zeros(3)
    helper[int(np.argmin(np.abs(axis)))] = 1.0
    across = np.cross(helper, axis)
    across /= math.sqrt(float(across @ across))
    return across, np.cross(axis, across)


def _make_room[Key, Value](known: dict[Key, Value]) -> None:
    """Trying many values must not fill the memory."""
    if len(known) >= MAX_KNOWN:
        known.clear()
