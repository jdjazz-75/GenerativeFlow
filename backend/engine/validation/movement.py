"""What the supports leave free. No computation is needed: a part held by its faces moves as a block.

Each point of a support stops the movements that would push it, or pull it, along some directions: all
of them for a fixed face, only its normal for a sliding one. A movement of the whole part is free when
no point stops it.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

import numpy as np

from engine.geometry.part import Part
from engine.study import Support, Vector3

FREE = 1e-6
"""Share of the best held movement below which nothing really holds. Lever arms count squared: this is
one thousandth of the size of the supports, more than the rounding of the mesh."""


@dataclass(frozen=True, slots=True)
class Movement:
    kind: Literal["slide", "turn"]
    axis: Vector3
    """Unit vector: the direction of a slide, or the one a turn goes around."""


def free_movements(part: Part, supports: Sequence[Support]) -> list[Movement]:
    """Slides, then turns. Along X, Y and Z when possible."""
    points, directions = _holds(part, supports)
    if len(points) == 0:  # the mesher gave no triangle to these faces: do not accuse the study
        return []
    points = points - points.mean(axis=0)
    # Compared with the supports, not with the part: a small face that is screwed holds everything.
    points /= np.abs(points).max()
    held = np.hstack([directions, np.cross(points, directions)])
    values, vectors = np.linalg.eigh(held.T @ held)
    free = vectors[:, values < FREE * values[-1]]
    slides, turns = free[:3], free[3:]
    # A pure slide is a free movement without any turn.
    _, sizes, mixes = np.linalg.svd(turns, full_matrices=True)
    turning = int(np.count_nonzero(sizes > 1e-3))
    return [
        *(Movement("slide", axis) for axis in _named(slides @ mixes[turning:].T)),
        *(Movement("turn", axis) for axis in _named(turns @ mixes[:turning].T)),
    ]


def _holds(part: Part, supports: Sequence[Support]) -> tuple[np.ndarray, np.ndarray]:
    """Points of the supports, each with one direction in which it cannot move."""
    points, directions = [], []
    for support in supports:
        for face in support.faces:
            places, normals, _ = part.face_mesh(face)
            if support.is_sliding:
                points.append(places)
                directions.append(normals)
            else:
                points.extend([places] * 3)
                directions.extend(np.tile(axis, (len(places), 1)) for axis in np.eye(3))
    return np.concatenate(points), np.concatenate(directions)


def _named(columns: np.ndarray) -> list[Vector3]:
    """Directions that describe the same space as these columns: X, Y and Z if they belong to it."""
    if columns.shape[1] == 0:
        return []
    basis, _ = np.linalg.qr(columns)
    chosen = [axis for axis in np.eye(3) if np.linalg.norm(basis @ (basis.T @ axis) - axis) < 1e-3]
    if len(chosen) < columns.shape[1]:
        left = basis - sum((np.outer(axis, axis @ basis) for axis in chosen), np.zeros_like(basis))
        others, _, _ = np.linalg.svd(left)
        chosen.extend(others.T[: columns.shape[1] - len(chosen)])
    return [_one_way(axis) for axis in chosen]


def _one_way(axis: np.ndarray) -> Vector3:
    """The same writing for both ways of the same axis."""
    rounded = np.where(np.abs(axis) < 1e-6, 0.0, axis)
    x, y, z = (float(value) for value in rounded * np.sign(rounded[np.flatnonzero(rounded)[0]]))
    return x, y, z
