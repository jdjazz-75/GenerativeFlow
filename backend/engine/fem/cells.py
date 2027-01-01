"""Cells that have a matrix of their own, unlike the full ones, which all share the one of the cube."""

from dataclasses import dataclass

import numpy as np

from engine.fem import kernels
from engine.geometry.sampling import Samples

AT_ONCE = 5000
RELAXATION = 0.45
"""Share of the correction that each smoothing applies: more would diverge."""


@dataclass(frozen=True, slots=True)
class OwnCells:
    places: np.ndarray
    """(k, j, i), sorted by colour."""
    starts: np.ndarray
    """Where each colour begins in `places`, and where the last one ends."""
    matrices: np.ndarray


@dataclass(frozen=True, slots=True)
class Springs:
    """What holds the part, spread over the faces of the supports. Places are in cells of the finest grid."""

    points: np.ndarray
    stiffness: np.ndarray
    """In N/mm, for the area of each point."""
    normals: np.ndarray
    is_sliding: np.ndarray


def by_colour(places: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Sort cells so that two cells of a colour never share a corner. Also gives where each one was."""
    colour = (places & 1) @ np.array([4, 2, 1])
    order = np.argsort(colour, kind="stable")
    return places[order], np.searchsorted(colour[order], np.arange(9)), order


def numbered(places: np.ndarray, shape: tuple[int, ...]) -> np.ndarray:
    """For each cell of a grid, its row in `places`, or -1."""
    numbers = np.full(shape, -1, dtype=np.int32)
    numbers[tuple(places.T)] = np.arange(len(places))
    return numbers


def springs_of(samples: Samples, points: np.ndarray, is_sliding: np.ndarray, stiffness: float) -> Springs:
    return Springs(points, stiffness * samples.areas, samples.normals, is_sliding)


def held_cells(springs: Springs, share: np.ndarray, scale: int) -> OwnCells:
    """The springs seen by a grid whose cells are `scale` times larger than those of the finest one."""
    points = springs.points / scale
    cells = kernels.nearest_cells(points, share)
    is_held = np.zeros(share.shape, dtype=bool)
    is_held[tuple(cells.T)] = True
    places, starts, _ = by_colour(np.argwhere(is_held))
    numbers = numbered(places, share.shape)[tuple(cells.T)]
    matrices = np.zeros((len(places), 24, 24))
    kernels.add_springs(
        points, numbers, cells, springs.stiffness, springs.normals, springs.is_sliding, matrices
    )
    return OwnCells(places, starts, matrices.astype(np.float32))


def smoothing_blocks(held: OwnCells, share: np.ndarray, cube: np.ndarray, cut: OwnCells | None) -> OwnCells:
    """What to do with the forces left in the cells that carry springs: solve the whole cell at once.

    A spring inside a cell ties its corners together, and correcting them one by one hardly helps.
    """
    from engine.fem.element import DEFORMATIONS

    own_number = numbered(held.places, share.shape)
    cut_number = np.empty((0, 0, 0), dtype=np.int32) if cut is None else numbered(cut.places, share.shape)
    cut_matrices = np.empty((0, 18, 18), dtype=np.float32) if cut is None else cut.matrices
    times = np.zeros([count + 1 for count in share.shape])
    for z, y, x in np.ndindex(2, 2, 2):
        np.add.at(times, tuple((held.places + np.array([z, y, x])).T), 1)
    blocks = np.empty_like(held.matrices)
    for start in range(0, len(held.places), AT_ONCE):
        chosen = slice(start, start + AT_ONCE)
        places = held.places[chosen]
        around = np.zeros((len(places), 24, 24))
        kernels.gather_stiffness(
            places, share, cube, cut_number, cut_matrices, DEFORMATIONS, own_number, held.matrices, around
        )
        # A corner that belongs to several of these cells is corrected several times: share the work.
        corners = [times[tuple((places + np.array([m >> 2, m >> 1 & 1, m & 1])).T)] for m in range(8)]
        weight = np.repeat(np.stack(corners, axis=1), 3, axis=1) ** -0.5
        blocks[chosen] = RELAXATION * np.linalg.inv(around) * weight[:, :, None] * weight[:, None, :]
    return OwnCells(held.places, held.starts, blocks)
