"""The mesh sent to the 3D view. Format: specs/002-import-step-visualisation/contracts/mesh.md."""

import struct
from dataclasses import dataclass

import numpy as np

SIGNATURE = b"GFM1"
HEADER = struct.Struct("<4s3I")


@dataclass(frozen=True, slots=True)
class Mesh:
    """Positions are relative to an origin close to the part, to stay sharp in single precision."""

    positions: np.ndarray
    normals: np.ndarray
    triangles: np.ndarray
    edges: np.ndarray
    """Two points per segment."""


def encode_mesh(mesh: Mesh) -> bytes:
    header = HEADER.pack(SIGNATURE, len(mesh.positions), len(mesh.triangles), len(mesh.edges))
    arrays = ((mesh.positions, "<f4"), (mesh.normals, "<f4"), (mesh.triangles, "<u4"), (mesh.edges, "<f4"))
    return header + b"".join(values.astype(kind, copy=False).tobytes() for values, kind in arrays)


def decode_mesh(content: bytes) -> Mesh:
    if len(content) < HEADER.size:
        raise ValueError("this mesh is cut")
    signature, points, triangles, ends = HEADER.unpack_from(content)
    sizes = (points, points, triangles, ends)
    if signature != SIGNATURE or len(content) != HEADER.size + 12 * sum(sizes):
        raise ValueError("this is not a whole mesh")
    arrays, start = [], HEADER.size
    for size, kind in zip(sizes, ("<f4", "<f4", "<u4", "<f4"), strict=True):
        arrays.append(np.frombuffer(content, kind, 3 * size, start).reshape(-1, 3))
        start += 12 * size
    return Mesh(*arrays)
