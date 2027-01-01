"""The thinnest wall of a part. Cells cannot follow a wall that is hardly thicker than one of them.

From points spread over the surface, a ray goes straight into the matter: its length is the thickness
there. It does not depend on the cells, so a part is measured once for all of them.
"""

import math
from collections.abc import Iterator
from dataclasses import dataclass

import numpy as np

from engine.geometry.holes import Vector3
from engine.geometry.part import Part
from engine.progress import SILENT, RunContext

RAYS = 20_000
"""For the whole surface."""
RAYS_PER_FACE = 100
"""At least, or a small tab and the wall behind a hole would be missed on a large part."""
RAYS_AT_ONCE = 2000
FACING = math.cos(math.radians(20))
"""Two faces that lean more than this on each other do not make a wall, but an edge: the matter there is
as thin as one likes, on any part, and hardly wider than it is thin."""
START = 1e-3
"""Rays start a little inside, as a share of their length: otherwise, they would meet their own face."""

EVENLY = (0.7548776662466927, 0.5698402909980532)
"""Multiples of these, without their whole part, fill a square evenly, however many there are. The spread of
`sampling.py` is compiled: the process of the checks would load Numba, and its first answer would wait."""
ALIKE = 1.01
"""Two thicknesses that nobody would tell apart."""


@dataclass(frozen=True, slots=True)
class Wall:
    thickness_mm: float
    place: Vector3
    """On one of its two sides, in the frame of the STEP file."""
    outwards: Vector3
    """Where its outside is, at this place."""


def thinnest_wall(part: Part, reach_mm: float, ctx: RunContext = SILENT) -> Wall | None:
    """None when no wall is thinner than the reach, or when the part is not closed.

    Short rays matter: those that cross a whole plate meet hundreds of holes, and take ten times longer.
    """
    ctx.checkpoint(0, "analysing")
    solid = part.solid
    if solid is None:
        return None
    points, normals = _spread_over(part)
    starts = points - START * reach_mm * normals
    ends = points - reach_mm * normals
    thickness = np.full(len(points), np.inf)
    for at, (start, end) in enumerate(zip(starts.tolist(), ends.tolist(), strict=True)):
        if at % RAYS_AT_ONCE == 0:
            ctx.checkpoint(at / len(points), "analysing")
        hits = solid.ray_cast(start, end)
        if hits and -float(normals[at] @ hits[0].normal) >= FACING:
            thickness[at] = np.linalg.norm(points[at] - hits[0].position)
    thinnest = float(thickness.min())
    if math.isinf(thinnest):
        return None
    # A rib is as thin everywhere: its middle shows it better than one of its corners.
    alike = np.flatnonzero(thickness <= ALIKE * thinnest)
    middle = points[alike].mean(axis=0)
    shown = alike[np.linalg.norm(points[alike] - middle, axis=1).argmin()]
    return Wall(thinnest, _vector(points[shown] + part.origin), _vector(normals[shown]))


def _vector(values: np.ndarray) -> Vector3:
    x, y, z = values.tolist()
    return x, y, z


def _spread_over(part: Part) -> tuple[np.ndarray, np.ndarray]:
    """Points of the surface, as evenly as they can be, and where its outside is."""
    found = list(_spread_by_face(part))
    return np.concatenate([points for points, _ in found]), np.concatenate([normals for _, normals in found])


def _spread_by_face(part: Part) -> Iterator[tuple[np.ndarray, np.ndarray]]:
    whole = sum(face.area_mm2 for face in part.faces)
    for number, face in enumerate(part.faces):
        points, normals, triangles = part.face_mesh(number)
        a, b, c = (points[corner] for corner in triangles.T)
        covered = np.cumsum(np.linalg.norm(np.cross(b - a, c - a), axis=1))
        if len(triangles) == 0 or covered[-1] <= 0:
            continue
        count = max(RAYS_PER_FACE, round(RAYS * face.area_mm2 / whole))
        steps = np.arange(count) + 0.5
        # A large triangle receives many points in a row, and a needle of a round face less than one.
        chosen = triangles[np.searchsorted(covered, steps / count * covered[-1])]
        shares = np.outer(steps, EVENLY) % 1
        shares = np.where(shares.sum(axis=1, keepdims=True) > 1, 1 - shares, shares)
        weights = np.column_stack([1 - shares.sum(axis=1), shares])[:, :, None]
        outwards = (weights * normals[chosen]).sum(axis=1)
        yield (
            (weights * points[chosen]).sum(axis=1),
            outwards / np.linalg.norm(outwards, axis=1, keepdims=True),
        )
