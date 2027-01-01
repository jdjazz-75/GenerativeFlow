"""Triangles cut into smaller ones: points spread over a face, or a surface fine enough to carry values."""

from dataclasses import dataclass

import numpy as np

from engine.compiled import compiled
from engine.geometry.part import same_rows


@dataclass(frozen=True, slots=True)
class Patch:
    """Triangles of some faces. The first axis of both is the triangle, the second its corner."""

    corners: np.ndarray
    normals: np.ndarray
    """Of the exact surface, outwards: between two corners, those of a hole still go through its axis."""


@dataclass(frozen=True, slots=True)
class Samples:
    points: np.ndarray
    areas: np.ndarray
    normals: np.ndarray
    triangles: np.ndarray
    """Which triangle of the patch each point comes from."""


def flat_patch(corners: np.ndarray) -> Patch:
    """With the normals of the triangles themselves: right on a plane only."""
    return Patch(corners, np.repeat(_outwards(corners)[:, None], 3, axis=1))


def joined(patches: list[Patch]) -> Patch:
    return Patch(
        np.concatenate([patch.corners for patch in patches]),
        np.concatenate([patch.normals for patch in patches]),
    )


def centre(patch: Patch) -> np.ndarray:
    """Where a force spread evenly over the faces seems to push."""
    areas = np.linalg.norm(_outwards(patch.corners), axis=1)
    middle: np.ndarray = np.average(patch.corners.mean(axis=1), axis=0, weights=areas)
    return middle


def spread(patch: Patch, step_mm: float) -> Samples:
    """Points at most a step away from each other. Their areas add up to the one of the faces."""
    corners = np.concatenate([patch.corners, patch.normals], axis=2).astype(np.float64)
    count = _add_points(corners, step_mm, np.empty((0, 7)), np.empty(0, dtype=np.int64))
    found, triangles = np.empty((count, 7)), np.empty(count, dtype=np.int64)
    _add_points(corners, step_mm, found, triangles)
    normals = found[:, 3:6] / np.linalg.norm(found[:, 3:6], axis=1, keepdims=True)
    return Samples(found[:, :3].copy(), found[:, 6].copy(), normals, triangles)


@compiled
def _add_points(corners: np.ndarray, step: float, found: np.ndarray, triangles: np.ndarray) -> int:
    """Cut each triangle into bands across it, then each band into pieces: a needle needs only a few.

    Gives the number of points. With nowhere to write their place, normal and area, they are only counted.
    """
    count = 0
    lengths = np.empty(3)
    for triangle in range(len(corners)):
        one = corners[triangle]
        for c in range(3):
            a, b = one[c], one[(c + 1) % 3]
            lengths[c] = np.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)
        side = int(np.argmin(lengths))
        b, c, tip = one[side], one[(side + 1) % 3], one[(side + 2) % 3]  # bands go from the tip to b and c
        u, w = b - tip, c - tip
        x, y, z = u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]
        area = np.sqrt(x * x + y * y + z * z) / 2
        bands = max(int(np.ceil(lengths.max() / step - 1e-9)), 1)
        for band in range(bands):
            near, far = band / bands, (band + 1) / bands
            pieces = max(int(np.ceil(lengths[side] * far / step - 1e-9)), 1)
            middle = 2 / 3 * (far**3 - near**3) / (far**2 - near**2)
            for piece in range(pieces):
                if len(found):
                    along = (piece + 0.5) / pieces
                    for v in range(6):
                        found[count, v] = tip[v] + middle * ((1 - along) * u[v] + along * w[v])
                    found[count, 6] = area * (far**2 - near**2) / pieces
                    triangles[count] = triangle
                count += 1
    return count


def refine(values: np.ndarray, triangles: np.ndarray, step_mm: float) -> tuple[np.ndarray, np.ndarray]:
    """Cut every side longer than a step in its middle, until there is none left.

    The first three columns of `values` are places, and the others follow them. Whether a side is cut
    depends on nothing but its two ends, so two neighbours always fit together.
    """
    while True:
        ends = np.stack([triangles, np.roll(triangles, -1, axis=1)], axis=2).reshape(-1, 2)
        lengths = np.linalg.norm(values[ends[:, 0], :3] - values[ends[:, 1], :3], axis=1)
        is_long = lengths > step_mm
        if not is_long.any():
            return values, triangles
        sides = np.sort(ends[is_long], axis=1)
        first, number = same_rows(sides)
        middles = np.full(len(ends), -1)
        middles[is_long] = len(values) + number
        values = np.concatenate([values, values[sides[first]].mean(axis=1)])
        triangles = _cut(triangles, middles.reshape(-1, 3))


def _cut(triangles: np.ndarray, middles: np.ndarray) -> np.ndarray:
    """`middles` holds the new point of each side, from a corner to the next one, or -1."""
    count = (middles >= 0).sum(axis=1)
    pieces = [triangles[count == 0]]

    # Start from the corner that makes all the triangles of a kind look the same.
    start = np.where(count == 2, (middles < 0).argmax(axis=1) + 1, (middles >= 0).argmax(axis=1))
    turn = (start[:, None] + np.arange(3)) % 3
    a, b, c = np.take_along_axis(triangles, turn, axis=1).T
    ab, bc, ca = np.take_along_axis(middles, turn, axis=1).T
    for wanted, shapes in {
        1: [(a, ab, c), (ab, b, c)],
        2: [(a, ab, c), (ab, bc, c), (ab, b, bc)],
        3: [(a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)],
    }.items():
        pieces += [np.stack(shape, axis=1)[count == wanted] for shape in shapes]
    return np.concatenate(pieces)


def _outwards(corners: np.ndarray) -> np.ndarray:
    """Perpendicular to each triangle, twice as long as its area."""
    return np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
