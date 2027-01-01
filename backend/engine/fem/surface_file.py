"""Results at the surface of a part, as the 3D view reads them.

Format: specs/005-analyse-statique/contracts/surface.md. The surface comes first, then each load case: a
case can be written before the next one is computed.
"""

from collections.abc import Iterable
from dataclasses import dataclass

import numpy as np

from engine.geometry.fine_surface import FineSurface
from engine.surface_format import HEADER, SIGNATURE


@dataclass(frozen=True, slots=True)
class CaseValues:
    """Of each point of the surface, and of each end of its edges."""

    unreliable: np.ndarray
    """1 too close to what holds or pushes the part, 0 elsewhere."""
    displacement: np.ndarray
    von_mises: np.ndarray
    pull: np.ndarray
    """Strongest tension, or strongest compression if negative."""
    edge_displacement: np.ndarray


def encode_surface(surface: FineSurface, case_count: int) -> bytes:
    sizes = len(surface.points), len(surface.triangles), len(surface.edges), case_count
    places = ((surface.points, "<f4"), (surface.normals, "<f4"))
    others = ((surface.triangles, "<u4"), (surface.edges, "<f4"))
    return HEADER.pack(SIGNATURE, *sizes) + _joined((*places, *others))


def encode_case(values: CaseValues) -> bytes:
    blocks = (
        values.unreliable,
        values.displacement,
        values.von_mises,
        values.pull,
        values.edge_displacement,
    )
    return _joined((block, "<f4") for block in blocks)


def _joined(blocks: Iterable[tuple[np.ndarray, str]]) -> bytes:
    return b"".join(values.astype(kind, copy=False).tobytes() for values, kind in blocks)
