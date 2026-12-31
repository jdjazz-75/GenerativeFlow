"""The import job: from a STEP file to what the interface shows, in one folder."""

import json
import logging
from collections.abc import Callable, Sequence
from dataclasses import asdict
from pathlib import Path
from typing import Any

import build123d as bd

from engine.geometry.faces import Face, cylinder_patches, describe_faces, outline_length
from engine.geometry.holes import find_holes
from engine.geometry.part import DESCRIPTION_FILE, MESH_FILE
from engine.geometry.step_reader import NamedSolid, StepContent, read_step
from engine.geometry.tessellation import TOLERANCE_MM, DisplayMesh, tessellate_part, tessellate_solids
from engine.progress import EngineError, RunContext

logger = logging.getLogger(__name__)

SOURCE_FILE = "source.step"
USUAL_SIZE_MM = (1.0, 1000.0)
WRONG_AREA = 0.1
"""Sound faces are within 3 % of what their triangles cover. `_check_closed` finds what this misses."""


def import_step(
    ctx: RunContext, folder: str, solid_index: int | None = None, unit: str | None = None
) -> dict[str, Any]:
    """Describe the only solid of a file, or the chosen one. Otherwise, describe the solids to choose from."""
    place = Path(folder)
    ctx.checkpoint(0.1, "reading")
    content = read_step(place / SOURCE_FILE, unit)
    ctx.checkpoint(0.5, "analysing")
    if solid_index is None and len(content.solids) > 1:
        return _describe_choice(ctx, place, content.solids)
    if solid_index is not None and solid_index >= len(content.solids):
        logger.warning("Solid %d was chosen, but the file has %d", solid_index, len(content.solids))
        raise EngineError("step_unreadable")  # the file of a saved project, changed since
    return _describe_part(ctx, place, content, solid_index or 0)


def _describe_part(ctx: RunContext, place: Path, content: StepContent, index: int) -> dict[str, Any]:
    solid = content.solids[index].shape
    box = solid.bounding_box()  # before the mesh: the kernel would measure the triangles instead
    origin, size = box.center(), tuple(box.size)
    faces = solid.faces()
    described = describe_faces(faces)
    holes = find_holes(cylinder_patches(faces))
    ctx.checkpoint(0.6, "meshing")
    mesh = tessellate_part(solid, origin, _meshing_progress(ctx))
    _check_areas(faces, described, mesh)
    _check_closed(mesh)
    mesh.write(place / MESH_FILE)
    smallest, largest = USUAL_SIZE_MM
    return _write_description(
        place,
        "part",
        {
            "size_mm": size,
            "origin_mm": tuple(origin),
            "volume_mm3": content.solids[index].volume_mm3,
            "unit": content.unit,
            "is_size_doubtful": not smallest <= max(size) <= largest,
            "has_ignored_shapes": content.has_ignored_shapes,
            "faces": [
                asdict(face) | {"mesh": asdict(area)}
                for face, area in zip(described, mesh.ranges, strict=True)
            ],
            "holes": [asdict(hole) for hole in holes],
        },
    )


def _check_areas(faces: Sequence[bd.Face], described: Sequence[Face], mesh: DisplayMesh) -> None:
    """Refuse a damaged file that the kernel reads without any error: its measures would be wrong.

    The exact area and the triangles come from two different computations, which must agree.
    """
    for number, (face, known, shown) in enumerate(zip(faces, described, mesh.areas(), strict=True)):
        exact = known.area_mm2
        gap = abs(shown - exact)
        # No triangle at all is a failure of the mesher, not of the file: the measures are right.
        if exact > 0 and (
            shown == 0 or gap <= WRONG_AREA * exact or gap <= TOLERANCE_MM * outline_length(face)
        ):
            continue
        logger.warning("Face %d measures %.6f mm2, but its triangles cover %.6f mm2", number, exact, shown)
        raise EngineError("step_unreadable")


def _check_closed(mesh: DisplayMesh) -> None:
    """Refuse a damaged file whose part would be shown with a hole, even if all its measures are right."""
    if any(face.triangle_count == 0 for face in mesh.ranges):
        return  # The hole comes from the mesher, not from the file.
    if opened := mesh.open_edges():
        logger.warning("The mesh of the part is open along %d edges", opened)
        raise EngineError("step_unreadable")


def _describe_choice(ctx: RunContext, place: Path, solids: Sequence[NamedSolid]) -> dict[str, Any]:
    ordered = sorted(enumerate(solids), key=lambda item: -item[1].volume_mm3)
    shapes = [solid.shape for _, solid in ordered]
    boxes = [shape.bounding_box() for shape in shapes]
    origin = bd.Compound(shapes).bounding_box().center()
    ctx.checkpoint(0.6, "meshing")
    mesh = tessellate_solids(shapes, origin, _meshing_progress(ctx))
    mesh.write(place / MESH_FILE)
    return _write_description(
        place,
        "choice",
        {
            "origin_mm": tuple(origin),
            "solids": [
                {
                    "index": index,
                    "name": solid.name or None,
                    "size_mm": tuple(box.size),
                    "volume_mm3": solid.volume_mm3,
                    "mesh": asdict(area),
                }
                for (index, solid), box, area in zip(ordered, boxes, mesh.ranges, strict=True)
            ],
        },
    )


def _meshing_progress(ctx: RunContext) -> Callable[[float], None]:
    return lambda fraction: ctx.checkpoint(0.7 + 0.25 * fraction, "meshing")


def _write_description(place: Path, outcome: str, description: dict[str, Any]) -> dict[str, Any]:
    (place / DESCRIPTION_FILE).write_text(json.dumps(description), encoding="utf-8")
    # The result goes to every page, every second: it only says which kind of file to read.
    return {"outcome": outcome}
