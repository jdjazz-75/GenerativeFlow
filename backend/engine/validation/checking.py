"""What the process of the checks runs. It keeps the last part and its zones: only the study changes."""

from collections.abc import Sequence
from dataclasses import asdict
from pathlib import Path
from typing import Any

from engine.geometry.layers import Zones, solid_mesh
from engine.geometry.mesh_file import encode_mesh
from engine.geometry.part import read_part
from engine.progress import RunContext
from engine.study import PreservedRegion, Study
from engine.validation.checks import review
from engine.validation.walls import thinnest_wall

_known: dict[str, Zones] = {}


def check_study(ctx: RunContext, folder: str, study: Study) -> dict[str, Any]:
    zones = _zones(ctx, folder)
    report = review(study, zones, lambda: ctx.checkpoint(0.5, "analysing"))
    # `is_blocking` is computed: a dictionary of the fields would miss it.
    return asdict(report) | {
        "checks": [asdict(check) | {"is_blocking": check.is_blocking} for check in report.checks]
    }


def preserved_mesh(ctx: RunContext, folder: str, regions: Sequence[PreservedRegion]) -> dict[str, Any]:
    """The matter to preserve, for the 3D view. A face the part does not have is ignored."""
    zones = _zones(ctx, folder)
    count = len(zones.part.faces)
    known = [
        PreservedRegion(one.id, tuple(face for face in one.faces if face < count), one.thickness_mm)
        for one in regions
    ]
    return {"mesh": encode_mesh(solid_mesh(zones.kept(known)))}


def measure_walls(ctx: RunContext, folder: str, reach_mm: float) -> dict[str, Any]:
    """The thinnest wall of the part, if it is thinner than the reach."""
    zones = _zones(ctx, folder)
    found = thinnest_wall(zones.part, reach_mm, ctx.part(0.3, 1))
    if found is None:
        return {"thinnest_mm": None, "place": None, "outwards": None}
    return {"thinnest_mm": found.thickness_mm, "place": found.place, "outwards": found.outwards}


def _zones(ctx: RunContext, folder: str) -> Zones:
    ctx.checkpoint(0.1, "reading")
    if folder not in _known:
        zones = Zones(read_part(Path(folder)))
        _known.clear()
        _known[folder] = zones
    ctx.checkpoint(0.3, "analysing")
    return _known[folder]
