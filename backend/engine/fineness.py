"""How finely a part is cut, and the memory that it takes.

Nothing heavy is imported: the API says it before any computation.
"""

import math
from collections.abc import Sequence

BLOCK = 16
"""The sizes of a grid are multiples of this: each level of the multigrid halves them."""

ALWAYS = 0.35e9
PER_NODE = 200
"""In bytes, for each corner of a cell of the box, empty or not: a slanted rod needs more than a block."""
PER_CELL = 1800
"""For each cell that holds some matter. It is what a thin plate needs, and twice as much as a block."""


def cell_size(volume_mm3: float, wanted_cells: int) -> float:
    return math.cbrt(volume_mm3 / wanted_cells)


def cells_across(length_mm: float, cell_mm: float) -> int:
    return max(math.ceil(length_mm / cell_mm - 1e-9), 1)


def grid_shape(size_mm: Sequence[float], cell_mm: float) -> tuple[int, int, int]:
    """Cells along z, y and x for a part of this size: those that hold it, then empty ones."""
    nx, ny, nz = (math.ceil(cells_across(length, cell_mm) / BLOCK) * BLOCK for length in size_mm)
    return nz, ny, nx


def memory_needed(size_mm: Sequence[float], volume_mm3: float, cells: int) -> float:
    """In GB, as Windows counts them. Measured from 25,000 to 1 million cells: see research.md, R8."""
    nz, ny, nx = grid_shape(size_mm, cell_size(volume_mm3, cells))
    return (ALWAYS + PER_NODE * (nz + 1) * (ny + 1) * (nx + 1) + PER_CELL * cells) / 2**30
