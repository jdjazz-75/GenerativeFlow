"""The imported part, read again from its folder. Neither the STEP file nor the CAD kernel is needed.

Places are relative to the origin of the mesh, except those of faces and holes, which are the ones of
the STEP file.
"""

import json
from collections.abc import Collection
from dataclasses import dataclass
from functools import cached_property
from pathlib import Path

import numpy as np
from manifold3d import Manifold, ManifoldError, Mesh64

from engine.geometry.holes import Hole, Vector3
from engine.geometry.mesh_file import Mesh, decode_mesh

MESH_FILE = "mesh.bin"
DESCRIPTION_FILE = "description.json"


@dataclass(frozen=True, slots=True)
class PartFace:
    kind: str
    area_mm2: float
    center: Vector3
    direction: Vector3 | None
    """Outward normal of a plane, axis of a cylinder."""
    first_vertex: int
    vertex_count: int
    first_triangle: int
    triangle_count: int


@dataclass(frozen=True)
class Part:
    origin: np.ndarray
    volume_mm3: float
    faces: list[PartFace]
    holes: list[Hole]
    mesh: Mesh

    @cached_property
    def solid(self) -> Manifold | None:
        """None in the rare case where the mesher left a face without triangles."""
        return make_solid(*weld(self.mesh.positions, self.mesh.triangles))

    def face_mesh(self, number: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """Points, normals and triangles of a face."""
        face = self.faces[number]
        vertices = slice(face.first_vertex, face.first_vertex + face.vertex_count)
        corners = self.mesh.triangles[face.first_triangle : face.first_triangle + face.triangle_count]
        return (
            self.mesh.positions[vertices].astype(np.float64),
            self.mesh.normals[vertices].astype(np.float64),
            corners.astype(np.int64) - face.first_vertex,
        )

    def hole_of(self, faces: Collection[int]) -> Hole | None:
        """The hole that all these faces belong to."""
        return next((hole for hole in self.holes if set(faces) <= set(hole.faces)), None)


def read_part(folder: Path) -> Part:
    described = json.loads((folder / DESCRIPTION_FILE).read_text(encoding="utf-8"))
    return Part(
        origin=np.array(described["origin_mm"]),
        volume_mm3=described["volume_mm3"],
        faces=[
            PartFace(
                kind=face["kind"],
                area_mm2=face["area_mm2"],
                center=tuple(face["center"]),
                direction=None if face["direction"] is None else tuple(face["direction"]),
                **face["mesh"],
            )
            for face in described["faces"]
        ],
        holes=[
            Hole(**hole | {"axis": tuple(hole["axis"]), "center": tuple(hole["center"])})
            for hole in described["holes"]
        ],
        mesh=decode_mesh((folder / MESH_FILE).read_bytes()),
    )


def make_solid(points: np.ndarray, triangles: np.ndarray) -> Manifold | None:
    """None when these triangles do not enclose a volume."""
    try:
        solid = Manifold(Mesh64(points.astype(np.float64), triangles.astype(np.uint64)))
    except ManifoldError:
        return None
    return solid if solid.volume() > 0 else None


def weld(points: np.ndarray, triangles: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Give one number to all the points of the same place. Neighbouring faces share the exact same ones."""
    first, number = same_rows(points)
    corners = number[triangles]
    a, b, c = corners.T
    # A triangle can be flat, at the pole of a sphere.
    return points[first], corners[(a != b) & (b != c) & (c != a)]


def same_rows(rows: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Index of one row of each kind, and the kind of each row. Much faster than np.unique on an axis."""
    order = np.lexsort(rows.T)
    ordered = rows[order]
    is_new = np.append(True, (ordered[1:] != ordered[:-1]).any(axis=1))
    kind = np.empty(len(rows), dtype=np.int64)
    kind[order] = np.cumsum(is_new) - 1
    return order[is_new], kind
