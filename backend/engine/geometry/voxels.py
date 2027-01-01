"""The matter of a part in each cell of a regular grid: exact, never rounded to whole cells.

Each triangle of the surface is cut by the planes of the grid. What is under a piece of surface gives the
fraction of its cell and, for all the cells below, the part of them that is covered. Arrays are indexed
[z, y, x], and points are (x, y, z).
"""

import math
from dataclasses import dataclass

import numpy as np
from scipy.ndimage import label
from scipy.special import roots_jacobi, roots_legendre

from engine.compiled import compiled
from engine.progress import SILENT, EngineError, RunContext

BLOCK = 16
"""The sizes of a grid are multiples of this: each level of the multigrid halves them."""
EMPTY = 1e-4
FULL = 1 - 1e-6
CLOSED = 1e-6
"""Largest hole in the surface, in cells."""
DEBRIS = 0.01
"""A piece with less matter than this, compared with the whole part, is not worth an error."""
TRIANGLES_AT_ONCE = 20_000

MOMENTS = 27
"""Integrals of x^a y^b z^c over the matter of a cell, a, b and c from 0 to 2, at 9a + 3b + c."""


@dataclass(frozen=True, slots=True)
class Grid:
    origin: np.ndarray
    """Lowest corner, in mm."""
    cell_mm: float
    shape: tuple[int, int, int]
    """Number of cells along z, y and x."""

    def local(self, points: np.ndarray) -> np.ndarray:
        """Places counted in cells from the corner of the grid."""
        places: np.ndarray = (points - self.origin) / self.cell_mm
        return places


@dataclass(frozen=True, slots=True)
class Matter:
    grid: Grid
    fraction: np.ndarray
    """Of each cell: 0, 1, or in between for the cells of `cut`."""
    cut: np.ndarray
    """Place (k, j, i) of the cells that the surface goes through."""
    moments: np.ndarray
    """Of the same cells, on a cell whose side is 1."""


def cell_size(volume_mm3: float, wanted_cells: int) -> float:
    return math.cbrt(volume_mm3 / wanted_cells)


def grid_around(points: np.ndarray, cell_mm: float) -> Grid:
    """The part is in the middle of as few cells as possible: it is then cut in the same way once turned."""
    low, high = points.reshape(-1, 3).min(axis=0), points.reshape(-1, 3).max(axis=0)
    cells = np.maximum(np.ceil((high - low) / cell_mm - 1e-9), 1)
    margin = (cells * cell_mm - (high - low)) / 2
    nx, ny, nz = (int(count) for count in np.ceil(cells / BLOCK) * BLOCK)
    return Grid(low - margin, cell_mm, (nz, ny, nx))


def fill(triangles: np.ndarray, grid: Grid, ctx: RunContext = SILENT) -> Matter:
    """What a closed surface holds. Triangles are in mm, and turn to the left seen from outside."""
    local = grid.local(triangles)
    index = np.full(grid.shape, UNSEEN, dtype=np.int64)
    nothing = np.empty((0, MOMENTS))
    chunks = [local[start : start + TRIANGLES_AT_ONCE] for start in range(0, len(local), TRIANGLES_AT_ONCE)]
    for number, chunk in enumerate(chunks):
        ctx.checkpoint(0.5 * number / len(chunks), "preparing")
        _add_surface(chunk, index, nothing, nothing, POINTS, WEIGHTS)
    seen = np.argwhere(index != UNSEEN)
    index[tuple(seen.T)] = np.arange(len(seen))
    under, covered = np.zeros((len(seen), MOMENTS)), np.zeros((len(seen), 9))
    for number, chunk in enumerate(chunks):
        ctx.checkpoint(0.5 + 0.5 * number / len(chunks), "preparing")
        _add_surface(chunk, index, under, covered, POINTS, WEIGHTS)

    fraction = np.zeros(grid.shape)
    no_cell = np.empty((0, 3), dtype=np.int64)
    count, opening = _add_what_is_above(index, under, covered, fraction, no_cell, nothing)
    if opening > CLOSED:
        raise EngineError("part_open")
    cut, moments = np.empty((count, 3), dtype=np.int64), np.empty((count, MOMENTS))
    _add_what_is_above(index, under, covered, fraction, cut, moments)
    return _sorted_out(grid, fraction, cut, moments)


def without_debris(matter: Matter, held: np.ndarray) -> Matter:
    """Remove the crumbs that nothing holds: they would fly away. `held` is true in the cells of a support.

    Cells hold together by their sides. Two of them that only share an edge make a hinge.
    """
    pieces, count = label(matter.fraction > 0)
    is_held = np.zeros(count + 1, dtype=bool)
    is_held[pieces[held]] = True
    is_held[0] = True
    if is_held.all():
        return matter
    weight = np.bincount(pieces.ravel(), matter.fraction.ravel(), count + 1)
    if weight[~is_held].max() > DEBRIS * weight.sum():
        raise EngineError("part_cut")
    fraction = np.where(is_held[pieces], matter.fraction, 0)
    stays = fraction[tuple(matter.cut.T)] > 0
    return Matter(matter.grid, fraction, matter.cut[stays], matter.moments[stays])


def _sorted_out(grid: Grid, fraction: np.ndarray, cut: np.ndarray, moments: np.ndarray) -> Matter:
    """Nearly full is full, and nearly empty is empty."""
    share = moments[:, 0]
    fraction[tuple(cut.T)] = np.where(share > FULL, 1, np.where(share < EMPTY, 0, share))
    stays = (share >= EMPTY) & (share <= FULL)
    return Matter(grid, fraction, cut[stays], moments[stays])


def _triangle_rule() -> tuple[np.ndarray, np.ndarray]:
    """Where to read a polynomial of degree 7 on a triangle to have its exact mean."""
    along, along_weights = roots_jacobi(4, 1, 0)
    across, across_weights = roots_legendre(4)
    u = np.repeat((along + 1) / 2, 4)
    points = np.stack([u, (1 - u) * np.tile((across + 1) / 2, 4)], axis=1)
    weights = np.repeat(along_weights, 4) * np.tile(across_weights, 4)
    return points, weights / weights.sum()


POINTS, WEIGHTS = _triangle_rule()
UNSEEN = -1
CORNERS = 16
"""More than a triangle cut by six planes can have."""


@compiled
def _clip(shape: np.ndarray, count: int, axis: int, at: float, side: float, out: np.ndarray) -> int:
    """Keep the part of a polygon that is beyond a plane (side 1) or before it (side -1)."""
    kept = 0
    for a in range(count):
        b = a + 1 if a + 1 < count else 0
        here, there = side * (shape[a, axis] - at), side * (shape[b, axis] - at)
        if here >= 0:
            out[kept] = shape[a]
            kept += 1
        if (here > 0 and there < 0) or (here < 0 and there > 0):
            share = here / (here - there)
            for c in range(3):
                out[kept, c] = shape[a, c] + share * (shape[b, c] - shape[a, c])
            out[kept, axis] = at
            kept += 1
    return kept


@compiled
def _add_surface(
    triangles: np.ndarray,
    index: np.ndarray,
    under: np.ndarray,
    covered: np.ndarray,
    points: np.ndarray,
    weights: np.ndarray,
) -> None:
    """Add what each triangle covers in the cells that it goes through. First with empty arrays, to mark them.

    `under` receives the moments of what is below the surface in its cell, and `covered` the integrals of
    x^a y^b over its shadow, for the cells below. Both are negative under a surface that looks down.
    """
    nz, ny, nx = index.shape
    is_marking = len(under) == 0
    slab, strip = np.empty((CORNERS, 3)), np.empty((CORNERS, 3))
    piece, spare = np.empty((CORNERS, 3)), np.empty((CORNERS, 3))
    for t in range(len(triangles)):
        corners = triangles[t]
        shadow = (corners[1, 0] - corners[0, 0]) * (corners[2, 1] - corners[0, 1])
        shadow -= (corners[1, 1] - corners[0, 1]) * (corners[2, 0] - corners[0, 0])
        if shadow == 0:
            continue  # a wall covers nothing
        first = min(max(int(np.floor(corners[:, 0].min())), 0), nx - 1)
        last = min(int(np.floor(corners[:, 0].max())), nx - 1)
        for i in range(first, last + 1):
            slab[:3] = corners
            n = _clip(slab, 3, 0, float(i), 1.0, spare)
            n = _clip(spare, n, 0, float(i + 1), -1.0, slab)
            if n < 3:
                continue
            first_j = min(max(int(np.floor(slab[:n, 1].min())), 0), ny - 1)
            last_j = min(int(np.floor(slab[:n, 1].max())), ny - 1)
            for j in range(first_j, last_j + 1):
                m = _clip(slab, n, 1, float(j), 1.0, spare)
                m = _clip(spare, m, 1, float(j + 1), -1.0, strip)
                if m < 3:
                    continue
                first_k = min(max(int(np.floor(strip[:m, 2].min())), 0), nz - 1)
                last_k = min(int(np.floor(strip[:m, 2].max())), nz - 1)
                for k in range(first_k, last_k + 1):
                    w = _clip(strip, m, 2, float(k), 1.0, spare)
                    w = _clip(spare, w, 2, float(k + 1), -1.0, piece)
                    if w < 3:
                        continue
                    if is_marking:
                        index[k, j, i] = 0
                        continue
                    for a in range(w):
                        piece[a, 0] -= i
                        piece[a, 1] -= j
                        piece[a, 2] -= k
                    cell = index[k, j, i]
                    _add_piece(piece, w, under[cell], covered[cell], points, weights)


@compiled
def _add_piece(
    piece: np.ndarray,
    count: int,
    under: np.ndarray,
    covered: np.ndarray,
    points: np.ndarray,
    weights: np.ndarray,
) -> None:
    """A piece of surface inside a cell, in the frame of this cell."""
    for a in range(1, count - 1):
        area = (piece[a, 0] - piece[0, 0]) * (piece[a + 1, 1] - piece[0, 1])
        area -= (piece[a, 1] - piece[0, 1]) * (piece[a + 1, 0] - piece[0, 0])
        for g in range(len(weights)):
            u, v = points[g, 0], points[g, 1]
            first = 1 - u - v
            x = first * piece[0, 0] + u * piece[a, 0] + v * piece[a + 1, 0]
            y = first * piece[0, 1] + u * piece[a, 1] + v * piece[a + 1, 1]
            z = first * piece[0, 2] + u * piece[a, 2] + v * piece[a + 1, 2]
            along_x = area / 2 * weights[g]
            for ex in range(3):
                along_y = along_x
                for ey in range(3):
                    at = 3 * ex + ey
                    covered[at] += along_y
                    under[3 * at] += along_y * z
                    under[3 * at + 1] += along_y * z * z / 2
                    under[3 * at + 2] += along_y * z * z * z / 3
                    along_y *= y
                along_x *= x


@compiled
def _add_what_is_above(
    index: np.ndarray,
    under: np.ndarray,
    covered: np.ndarray,
    fraction: np.ndarray,
    cut: np.ndarray,
    moments: np.ndarray,
) -> tuple[int, float]:
    """Go down each column: all that is below a piece of surface is matter.

    Gives the number of cells that are neither full nor empty, and the largest hole in the surface. With
    empty arrays, only count them.
    """
    nz, ny, nx = index.shape
    above = np.empty(9)
    count, opening = 0, 0.0
    for j in range(ny):
        for i in range(nx):
            above[:] = 0
            for k in range(nz - 1, -1, -1):
                cell = index[k, j, i]
                if cell < 0 and abs(above[0]) < 1e-9:
                    continue
                if cell < 0 and abs(above[0] - 1) < 1e-9:
                    fraction[k, j, i] = 1
                    continue
                if len(cut):
                    cut[count, 0], cut[count, 1], cut[count, 2] = k, j, i
                    for at in range(9):
                        for ez in range(3):
                            own = under[cell, 3 * at + ez] if cell >= 0 else 0.0
                            moments[count, 3 * at + ez] = own + above[at] / (ez + 1)
                count += 1
                if cell >= 0:
                    for at in range(9):
                        above[at] += covered[cell, at]
            opening = max(opening, abs(above[0]))
    return count, opening
