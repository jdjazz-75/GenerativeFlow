"""Parts as the checks see them: imported by the engine, then read again from their folder."""

import shutil
from dataclasses import replace
from pathlib import Path

from engine.geometry.importing import SOURCE_FILE, import_step
from engine.geometry.part import Part, read_part
from engine.progress import RunContext


def read_again(step: Path, folder: Path) -> Part:
    folder.mkdir(parents=True)
    shutil.copyfile(step, folder / SOURCE_FILE)
    import_step(RunContext(), str(folder), 0)
    return read_part(folder)


def opened(part: Part) -> Part:
    """The same part with a triangle missing, as when the mesher gives up on a face."""
    triangles = part.mesh.triangles.copy()
    triangles[0] = triangles[0][0]
    return replace(part, mesh=replace(part.mesh, triangles=triangles))


def faces_where(part: Part, kind: str, *, up: float | None = None, near_z: float | None = None) -> list[int]:
    """Faces of a kind, that look up (1), down (-1) or sideways (0), or whose centre is at a height."""
    return [
        number
        for number, face in enumerate(part.faces)
        if face.kind == kind
        and (up is None or (face.direction is not None and abs(face.direction[2] - up) < 1e-6))
        and (near_z is None or abs(face.center[2] - near_z) < 0.01)
    ]
