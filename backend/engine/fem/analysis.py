"""The analysis of a whole part: how far it moves, and where it works the most, for each load case.

What is said of it comes back as the result of the job. The values of each point of the surface are too
heavy for that: they are written in a file.
"""

import os
from collections.abc import Iterable, Sequence
from pathlib import Path
from typing import Any

import numpy as np
from scipy.spatial import cKDTree

from engine.fem.simulation import STEP, Hold, Push, Response, Simulation
from engine.fem.stress import strongest_pull, von_mises
from engine.fem.surface_file import CaseValues, encode_case, encode_surface
from engine.geometry.fine_surface import FineSurface, fine_surface
from engine.geometry.layers import Zones
from engine.geometry.part import Part, read_part, weld
from engine.geometry.sampling import Patch, joined, spread
from engine.geometry.voxels import cell_size
from engine.material import Material
from engine.progress import EngineError, RunContext
from engine.study import Load, LoadCase, Study
from engine.validation.checks import review
from engine.validation.directions import force_direction, surfaces_of

SURFACE_FILE = "surface.bin"
RELIABLE_FROM = 2.0
"""In cells, from what holds or pushes the part. Any closer, stresses depend on the cells."""

CHECKED, PREPARED, SURFACED = 0.05, 0.4, 0.45
"""Share of the work already done: an estimate, only to make the progress regular."""


def analyse(
    ctx: RunContext, folder: str, target: str, study: Study, material: Material, cells: int
) -> dict[str, Any]:
    """`folder` is the one of the part, `target` the one that receives the values."""
    part = read_part(Path(folder))
    _refuse_unready(study, part, ctx.part(0, CHECKED))
    cell_mm = cell_size(part.volume_mm3, cells)
    points, corners = weld(part.mesh.positions, part.mesh.triangles)
    holds = [Hold(_patch(part, one.faces), one.is_sliding) for one in study.supports]
    simulation = Simulation(
        points[corners].astype(np.float64), cell_mm, material, holds, ctx.part(CHECKED, PREPARED)
    )
    surface = fine_surface(part, cell_mm, ctx.part(PREPARED, SURFACED))
    described = []
    with (Path(target) / SURFACE_FILE).open("wb") as file:
        file.write(encode_surface(surface, len(study.load_cases)))
        for number, case in enumerate(study.load_cases):
            share = (1 - SURFACED) / len(study.load_cases)
            start = SURFACED + number * share
            pushes = [Push(_patch(part, load.faces), _force(part, load)) for load in case.loads]
            response = simulation.solve(pushes, ctx.part(start, start + 0.7 * share))
            touched = [*(hold.patch for hold in holds), *(push.patch for push in pushes)]
            values = _values(response, surface, touched, ctx.part(start + 0.7 * share, start + share))
            file.write(encode_case(values))
            described.append(_described(case, values, surface.points + part.origin, response))
            ctx.checkpoint(start + share, "evaluating")
        file.flush()
        os.fsync(file.fileno())  # what comes next says that it is whole
    return {
        "cell_size_mm": cell_mm,
        "cell_count": response.speed["cells"],
        "cases": described,
        "speed": response.speed,
    }


def _refuse_unready(study: Study, part: Part, ctx: RunContext) -> None:
    """The interface does not offer it, but the study may have changed since it was checked."""
    report = review(study, Zones(part), lambda: ctx.checkpoint(0, "preparing"))
    if any(check.is_blocking for check in report.checks):
        raise EngineError("study_not_ready")


def _patch(part: Part, faces: Iterable[int]) -> Patch:
    found = []
    for face in faces:
        points, normals, triangles = part.face_mesh(face)
        found.append(Patch(points[triangles], normals[triangles]))
    return joined(found)


def _force(part: Part, load: Load) -> np.ndarray:
    direction = force_direction(load.direction, surfaces_of(part, load.faces))
    if direction is None:  # the checks have refused it
        raise EngineError("study_not_ready")
    force: np.ndarray = load.force_n * np.array(direction)
    return force


def _values(
    response: Response, surface: FineSurface, touched: Sequence[Patch], ctx: RunContext
) -> CaseValues:
    ctx.checkpoint(0, "evaluating")
    cell = response.simulation.matter.grid.cell_mm
    contact = cKDTree(spread(joined(list(touched)), STEP * cell).points)
    distance, _ = contact.query(surface.points, distance_upper_bound=RELIABLE_FROM * cell)
    stress = response.stress_at(surface.points, surface.normals, ctx)
    return CaseValues(
        unreliable=np.isfinite(distance),
        displacement=response.displacement_at(surface.points),
        von_mises=von_mises(stress),
        pull=strongest_pull(stress),
        edge_displacement=response.displacement_at(surface.edges),
    )


def _described(case: LoadCase, values: CaseValues, places: np.ndarray, response: Response) -> dict[str, Any]:
    """Maxima of a case. Those of the stress are looked for where it can be trusted."""
    is_trusted = ~values.unreliable
    is_reliable = bool(is_trusted.any())
    if not is_reliable:
        is_trusted = np.ones_like(is_trusted)
    strongest = int(np.where(is_trusted, values.von_mises, -np.inf).argmax())
    max_stress, peak = float(values.von_mises[strongest]), float(values.von_mises.max())
    pull = values.pull[is_trusted]
    return {
        "case_id": case.id,
        "max_displacement_mm": float(np.linalg.norm(values.displacement, axis=1).max()),
        "max_stress_mpa": max_stress,
        "max_stress_at": tuple(places[strongest].tolist()),
        "is_stress_reliable": is_reliable,
        "discarded_peak_mpa": peak if peak > max_stress else None,
        "max_tension_mpa": max(float(pull.max()), 0.0),
        "max_compression_mpa": min(float(pull.min()), 0.0),
        "imbalance_percent": 100 * response.balance.error,
    }
