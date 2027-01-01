"""How finely a part can be computed on this PC."""

from collections.abc import Mapping

import psutil

from app.schemas.analysis import Quality, QualityInfo
from app.schemas.model import Part
from engine.fineness import cell_size, memory_needed

CELLS: Mapping[Quality, int] = {
    Quality.PREVIEW: 25_000,
    Quality.STANDARD: 100_000,
    Quality.FINE: 250_000,
    Quality.VERY_FINE: 1_000_000,
}
CELLS_ACROSS = 2
"""A wall thinner than this number of cells is only approximated."""


def describe(part: Part, quality: Quality) -> QualityInfo:
    cells = CELLS[quality]
    memory_gb = memory_needed(part.size_mm, part.volume_mm3, cells)
    return QualityInfo(
        quality=quality,
        cell_size_mm=cell_size(part.volume_mm3, cells),
        memory_gb=memory_gb,
        is_affordable=memory_gb <= free_memory_gb(),
    )


def largest_thin_wall(part: Part) -> float:
    """In mm: no quality approximates a wall that is thicker."""
    return CELLS_ACROSS * cell_size(part.volume_mm3, min(CELLS.values()))


def free_memory_gb() -> float:
    return psutil.virtual_memory().available / 2**30
