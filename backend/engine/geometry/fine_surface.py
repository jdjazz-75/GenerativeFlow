"""The surface of a part, cut finely enough to carry the values of a computation.

The mesh of a part has needles as long as its faces. Planes and cylinders are laid flat and filled again,
with points at regular places: cutting their needles would give ten to thirty times more triangles. The
other faces are cut as they are. Whatever the way, a side of a face is always cut at the same points:
neighbours still fit together.
"""

import math
from collections.abc import Callable
from dataclasses import dataclass

import numpy as np
from scipy.sparse import coo_array
from scipy.sparse.csgraph import breadth_first_order, connected_components
from scipy.spatial import Delaunay, QhullError, cKDTree

from engine.geometry.part import Part, PartFace, same_rows, weld
from engine.geometry.sampling import refine
from engine.progress import SILENT, RunContext

CLEARANCE = 0.75
"""In steps, from the points of the border to the ones inside: any closer, they would break its sides."""
WIDEST_ANGLE = math.radians(20)
"""Between two points around a cylinder: a small hole still looks round."""

type Lift = Callable[[np.ndarray], np.ndarray]
"""From places on the face laid flat to points and normals in space."""


@dataclass(frozen=True, slots=True)
class FineSurface:
    points: np.ndarray
    normals: np.ndarray
    """Outwards. On a sharp edge, each face has its own points."""
    triangles: np.ndarray
    edges: np.ndarray
    """Of the part, two points per segment."""


def fine_surface(part: Part, step_mm: float, ctx: RunContext = SILENT) -> FineSurface:
    """Places are relative to the origin of the mesh, as in the part."""
    values, triangles, count = [], [], 0
    for number, face in enumerate(part.faces):
        ctx.checkpoint(number / len(part.faces), "preparing")
        points, normals, corners = part.face_mesh(number)
        rows = np.concatenate([points, normals], axis=1)
        fine, corners = _filled(face, rows, corners, step_mm) or refine(rows, corners, step_mm)
        values.append(fine)
        triangles.append(corners + count)
        count += len(fine)
    whole = np.concatenate(values)
    lengths = np.linalg.norm(whole[:, 3:], axis=1, keepdims=True)
    edges = _cut_sides(part.mesh.edges.astype(np.float64).reshape(-1, 2, 3), step_mm)
    return FineSurface(
        whole[:, :3].copy(), whole[:, 3:] / lengths, np.concatenate(triangles), edges.reshape(-1, 3)
    )


def _cut_sides(sides: np.ndarray, step_mm: float) -> np.ndarray:
    """Cut in their middle the sides that are too long, as `refine` does. The second axis is their ends."""
    done = [sides[:0]]
    while len(sides):
        is_long = np.linalg.norm(sides[:, 0, :3] - sides[:, 1, :3], axis=1) > step_mm
        done.append(sides[~is_long])
        start, end = sides[is_long].swapaxes(0, 1)
        middle = (start + end) / 2
        sides = np.concatenate([np.stack([start, middle], axis=1), np.stack([middle, end], axis=1)])
    return np.concatenate(done)


def _filled(
    face: PartFace, rows: np.ndarray, triangles: np.ndarray, step_mm: float
) -> tuple[np.ndarray, np.ndarray] | None:
    """The same border, with other triangles inside. None when the face cannot be filled that way."""
    laid = _lay_flat(face, rows, triangles, step_mm)
    if laid is None:
        return None
    flat, lift = laid
    border = _cut_sides(_border(*weld(np.concatenate([rows, flat], axis=1), triangles)), step_mm)
    first, number = same_rows(border.reshape(-1, border.shape[2]))
    corners, sides = border.reshape(-1, border.shape[2])[first], number.reshape(-1, 2)
    inside = _points_inside(corners[:, 6:], sides, step_mm)
    try:
        found = Delaunay(np.concatenate([corners[:, 6:], inside]))
    except QhullError:  # a face without any width
        return None
    kept = _between_sides(found, sides)
    return None if kept is None else (np.concatenate([corners[:, :6], lift(inside)]), kept)


def _lay_flat(
    face: PartFace, rows: np.ndarray, triangles: np.ndarray, step_mm: float
) -> tuple[np.ndarray, Lift] | None:
    """Place of each point on the face laid flat, seen from outside, and the way back."""
    if face.direction is None or face.kind not in ("plane", "cylinder"):
        return None
    axis = np.array(face.direction)
    across = np.cross(np.eye(3)[np.argmin(abs(axis))], axis)
    frame = np.stack([across, np.cross(axis, across)]) / np.linalg.norm(across)
    flat, along = rows[:, :3] @ frame.T, rows[:, :3] @ axis
    if face.kind == "plane":
        height = along.mean() * axis
        return flat, lambda places: np.concatenate(
            [places @ frame + height, np.broadcast_to(axis, (len(places), 3))], axis=1
        )

    # Going against the normal, by the radius, leads to the axis. In a hole, the radius is negative.
    normals = rows[:, 3:] @ frame.T
    ones = np.ones(len(rows))
    system = np.concatenate(
        [np.stack([ones, 0 * ones, normals[:, 0]], axis=1), np.stack([0 * ones, ones, normals[:, 1]], axis=1)]
    )
    x, y, radius = np.linalg.lstsq(system, flat.T.ravel(), rcond=None)[0]
    turned = flat - [x, y]
    angles = _without_jump(np.arctan2(turned[:, 1], turned[:, 0]), triangles)
    if angles is None:
        return None
    # Around a small hole, points are closer than a step: stretched, its triangles have the same shape.
    scale = math.copysign(max(abs(radius), step_mm / WIDEST_ANGLE), radius)

    def lift(places: np.ndarray) -> np.ndarray:
        angle = places[:, 0] / scale
        outwards = np.stack([np.cos(angle), np.sin(angle)], axis=1) @ frame
        points = abs(radius) * outwards + np.array([x, y]) @ frame + np.outer(places[:, 1], axis)
        return np.concatenate([points, math.copysign(1, radius) * outwards], axis=1)

    return np.stack([angles * scale, along], axis=1), lift


def _without_jump(angles: np.ndarray, triangles: np.ndarray) -> np.ndarray | None:
    """Add full turns, so that neighbours have close angles. None for a ring that nothing cuts open."""
    starts, ends = triangles.ravel(), np.roll(triangles, -1, axis=1).ravel()
    links = coo_array((np.ones(len(starts)), (starts, ends)), shape=2 * (len(angles),))
    order, before = breadth_first_order(links.tocsr(), starts[0], directed=False)
    if len(order) < len(angles):
        return None
    turns = np.zeros(len(angles))
    for point in order[1:]:
        near = before[point]
        turns[point] = turns[near] + round((angles[near] - angles[point]) / math.tau)
    unrolled: np.ndarray = angles + math.tau * turns
    return unrolled if (abs(unrolled[starts] - unrolled[ends]) < math.pi).all() else None


def _border(points: np.ndarray, triangles: np.ndarray) -> np.ndarray:
    """Sides that belong to one triangle only, with the face on their left."""
    sides = np.stack([triangles, np.roll(triangles, -1, axis=1)], axis=2).reshape(-1, 2)
    count = len(points)
    is_alone = ~np.isin(sides[:, 0] * count + sides[:, 1], sides[:, 1] * count + sides[:, 0])
    border: np.ndarray = points[sides[is_alone]]
    return border


def _points_inside(corners: np.ndarray, sides: np.ndarray, step: float) -> np.ndarray:
    """Rows of points, kept where a line from outside has crossed the border an odd number of times."""
    low, high = corners.min(axis=0) - step, corners.max(axis=0) + step
    width, rise = high[0] - low[0], step * math.sqrt(3) / 2
    start, end = corners[sides[:, 0]], corners[sides[:, 1]]
    first = np.ceil((np.minimum(start[:, 1], end[:, 1]) - low[1]) / rise).astype(np.int64)
    count = np.ceil((np.maximum(start[:, 1], end[:, 1]) - low[1]) / rise).astype(np.int64) - first
    side = np.repeat(np.arange(len(sides)), count)
    row = first[side] + np.arange(len(side)) - np.repeat(np.cumsum(count) - count, count)
    share = (low[1] + row * rise - start[side, 1]) / (end[side, 1] - start[side, 1])
    crossed = start[side, 0] + share * (end[side, 0] - start[side, 0])
    crossings = np.sort(row * width + crossed - low[0])

    rows, columns = np.indices((int((high[1] - low[1]) / rise) + 1, int(width / step)))
    along = ((columns + 0.5 * (rows % 2)) * step).ravel()
    is_inside = np.searchsorted(crossings, rows.ravel() * width + along) % 2 == 1
    points = np.stack([low[0] + along, low[1] + rows.ravel() * rise], axis=1)[is_inside]
    nearest, _ = cKDTree(corners).query(points, distance_upper_bound=CLEARANCE * step)
    return np.asarray(points[np.isinf(nearest)])


def _between_sides(found: Delaunay, sides: np.ndarray) -> np.ndarray | None:
    """Triangles of the face, among those that also fill its holes and its surroundings."""
    triangles, count = found.simplices.astype(np.int64), len(found.points)
    # The side in front of each corner, turned as its triangle.
    starts, ends = np.roll(triangles, -1, axis=1), np.roll(triangles, -2, axis=1)
    border = sides[:, 0] * count + sides[:, 1]
    is_inner, is_outer = np.isin(starts * count + ends, border), np.isin(ends * count + starts, border)
    if np.count_nonzero(is_inner) != len(sides):
        return None  # a side was crossed: two parts of the border are too close to each other
    is_open = ~is_inner & ~is_outer & (found.neighbors >= 0)
    here = np.nonzero(is_open)[0]
    links = coo_array((np.ones(len(here)), (here, found.neighbors[is_open])), shape=2 * (len(triangles),))
    _, piece = connected_components(links, directed=False)
    wanted = np.unique(piece[is_inner.any(axis=1)])
    if np.isin(piece[is_outer.any(axis=1)], wanted).any():
        return None
    return np.asarray(triangles[np.isin(piece, wanted)])
