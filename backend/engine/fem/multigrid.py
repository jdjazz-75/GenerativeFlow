"""The equations of the part on several grids, each with cells twice as large as the one before.

Small cells settle local differences quickly, large ones the general move. Together they give a good
first answer to any force in one cycle, whatever the number of cells.
"""

import numpy as np
import scipy.sparse
from scipy.sparse.linalg import splu

from engine.fem import kernels
from engine.fem.cells import (
    RELAXATION,
    OwnCells,
    Springs,
    by_colour,
    held_cells,
    smoothing_blocks,
)
from engine.fem.element import DEFORMATIONS, cube_blocks, cube_stiffness, cut_stiffness
from engine.geometry.voxels import Matter
from engine.material import Material
from engine.progress import SILENT, RunContext

SWEEPS = 3
BACKING = 3e-4
"""Share of a full cell lent to the empty part of a cut one."""
DIRECT_BELOW = 20_000
"""Number of unknowns that a direct solver handles faster than one more grid."""
FEWEST_CELLS = 4
"""Through the grid. With fewer, a plate is no longer seen as a plate."""
CUT_AT_ONCE = 5000


class Level:
    def __init__(
        self,
        share: np.ndarray,
        stiffness: float,
        poisson: float,
        springs: Springs,
        scale: int,
        cut: OwnCells | None,
    ) -> None:
        """`share` is the matter of each cell, and `stiffness` the one of a full cell, in N/mm."""
        self.scale = scale
        self.cut = cut
        # Cut cells have their own matrix: the product by the cube must ignore them.
        self.share = np.where(share == 1, 1.0, 0.0) if cut is not None else share
        self.cube = stiffness * cube_stiffness(poisson)
        self._blocks = stiffness * cube_blocks(poisson)
        self._range = kernels.live_ranges(self.share)
        self.held = held_cells(springs, share, scale)
        self.smoothing = smoothing_blocks(self.held, self.share, self.cube, cut)

        nodes = tuple(count + 1 for count in share.shape)
        self.live = np.zeros(nodes, dtype=bool)
        diagonal = np.zeros(nodes)
        for z, y, x in np.ndindex(2, 2, 2):
            corner = tuple(slice(a, a + n) for a, n in zip((z, y, x), share.shape, strict=True))
            self.live[corner] |= share > 0
            diagonal[corner] += self.share
        self.inverse = np.broadcast_to(diagonal * self.cube[0, 0], (3, *nodes)).copy()
        if cut is not None:
            whole = np.einsum("ma,nmk,ka->na", DEFORMATIONS, cut.matrices, DEFORMATIONS, optimize=True)
            _add_to_corners(self.inverse, cut.places, whole)
        np.divide(RELAXATION, self.inverse, out=self.inverse, where=self.live)
        _clear_corners(self.inverse, self.held.places)  # the smoothing blocks take care of them

        self.place = np.zeros((3, *nodes))
        self.left = np.zeros((3, *nodes))

    def multiply(self, field: np.ndarray, out: np.ndarray) -> None:
        """Forces that hold the part in a given shape."""
        kernels.add_full_cells(field, self.share, self._blocks, *self._range, out)
        if self.cut is not None:
            kernels.add_cut_cells(field, self.cut.places, self.cut.starts, self.cut.matrices, out)
        kernels.add_own_cells(field, self.held.places, self.held.starts, self.held.matrices, out)

    def smooth(self, place: np.ndarray, wanted: np.ndarray, *, from_rest: bool) -> None:
        for sweep in range(SWEEPS):
            if from_rest and sweep == 0:
                place[:] = 0
                left = wanted
            else:
                left = self.residual(place, wanted)
            kernels.relax(place.reshape(-1), self.inverse.reshape(-1), left.reshape(-1))
            kernels.add_own_cells(
                left, self.smoothing.places, self.smoothing.starts, self.smoothing.matrices, place
            )

    def residual(self, place: np.ndarray, wanted: np.ndarray) -> np.ndarray:
        """Forces that are left to balance. Only valid until the next call."""
        self.multiply(place, self.left)
        kernels.subtract_from(wanted.reshape(-1), self.left.reshape(-1))
        return self.left

    def assembled(self) -> tuple[scipy.sparse.csc_matrix, np.ndarray]:
        """The same equations as one matrix, and the unknowns that it links, among all those of the grid."""
        count = self.live.size
        unknowns = np.flatnonzero(np.broadcast_to(self.live, self.inverse.shape))
        number = np.full(3 * count, -1)
        number[unknowns] = np.arange(len(unknowns))
        full = np.argwhere(self.share > 0)
        kinds = [
            (full, self.share[tuple(full.T)][:, None, None] * self.cube),
            (self.held.places, self.held.matrices),
        ]
        if self.cut is not None:
            kinds.append(
                (self.cut.places, DEFORMATIONS.T @ self.cut.matrices.astype(np.float64) @ DEFORMATIONS)
            )
        rows, columns, values = [], [], []
        for places, matrices in kinds:
            nodes = [
                np.ravel_multi_index(
                    tuple((places + np.array([m >> 2, m >> 1 & 1, m & 1])).T), self.live.shape
                )
                for m in range(8)
            ]
            own = number[np.stack([node + d * count for node in nodes for d in range(3)], axis=1)]
            rows.append(np.repeat(own, 24, axis=1).ravel())
            columns.append(np.tile(own, (1, 24)).ravel())
            values.append(matrices.reshape(-1).astype(np.float64))
        entries = np.concatenate(values), (np.concatenate(rows), np.concatenate(columns))
        return scipy.sparse.coo_matrix(entries, shape=(len(unknowns),) * 2).tocsc(), unknowns


class Multigrid:
    def __init__(
        self,
        matter: Matter,
        material: Material,
        springs: Springs,
        direct_below: int = DIRECT_BELOW,
        ctx: RunContext = SILENT,
    ) -> None:
        share, scale = matter.fraction, 1
        cut: OwnCells | None = _cut_cells(matter, material, ctx)
        self.levels: list[Level] = []
        while True:
            ctx.checkpoint(0.5, "preparing")
            stiffness = material.young_mpa * matter.grid.cell_mm * scale
            self.levels.append(Level(share, stiffness, material.poisson, springs, scale, cut))
            unknowns = 3 * np.count_nonzero(self.levels[-1].live)
            if (
                unknowns <= direct_below
                or min(share.shape) <= FEWEST_CELLS
                or any(n % 2 for n in share.shape)
            ):
                break
            nz, ny, nx = (count // 2 for count in share.shape)
            share, scale, cut = share.reshape(nz, 2, ny, 2, nx, 2).mean(axis=(1, 3, 5)), 2 * scale, None
        ctx.checkpoint(0.8, "preparing")
        matrix, self._last_unknowns = self.levels[-1].assembled()
        options = {"SymmetricMode": True}
        self._last = splu(matrix, permc_spec="MMD_AT_PLUS_A", diag_pivot_thresh=0, options=options)

    def cycle(self, wanted: np.ndarray, number: int = 0) -> np.ndarray:
        """A good guess of the displacements that balance some forces. Only valid until the next call."""
        if number == len(self.levels) - 1:
            return self.solve_last(wanted)
        level, below = self.levels[number], self.levels[number + 1]
        place = level.place
        level.smooth(place, wanted, from_rest=True)
        gathered = np.empty_like(below.place)
        kernels.restrict(level.residual(place, wanted), gathered)
        kernels.add_interpolated(self.cycle(gathered, number + 1), level.live, place)
        level.smooth(place, wanted, from_rest=False)
        return place

    def solve_last(self, wanted: np.ndarray) -> np.ndarray:
        place = self.levels[-1].place
        place.reshape(-1)[self._last_unknowns] = self._last.solve(wanted.reshape(-1)[self._last_unknowns])
        return place


def _cut_cells(matter: Matter, material: Material, ctx: RunContext) -> OwnCells:
    places, starts, order = by_colour(matter.cut)
    stiffness = material.young_mpa * matter.grid.cell_mm
    matrices = np.empty((len(places), 18, 18), dtype=np.float32)
    for start in range(0, len(places), CUT_AT_ONCE):
        ctx.checkpoint(0.5 * start / len(places), "preparing")
        chosen = slice(start, start + CUT_AT_ONCE)
        matrices[chosen] = stiffness * cut_stiffness(matter.moments[order[chosen]], material.poisson, BACKING)
    return OwnCells(places, starts, matrices)


def _add_to_corners(field: np.ndarray, places: np.ndarray, values: np.ndarray) -> None:
    """Add 24 values per cell, in the order of the matrices."""
    for m in range(8):
        k, j, i = (places + np.array([m >> 2, m >> 1 & 1, m & 1])).T
        for d in range(3):
            np.add.at(field[d], (k, j, i), values[:, 3 * m + d])


def _clear_corners(field: np.ndarray, places: np.ndarray) -> None:
    for z, y, x in np.ndindex(2, 2, 2):
        k, j, i = (places + np.array([z, y, x])).T
        field[:, k, j, i] = 0
