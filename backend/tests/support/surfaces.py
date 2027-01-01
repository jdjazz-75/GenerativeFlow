"""The file of results, read again as the interface does, and the small one that both sides check.

Write it again after a change of format, in backend/ :
.venv\\Scripts\\python.exe -m tests.support.surfaces
"""

from pathlib import Path

import numpy as np

from engine.fem.surface_file import CaseValues, encode_case, encode_surface
from engine.geometry.fine_surface import FineSurface
from engine.surface_format import HEADER, SIGNATURE

SHARED_FILE = Path(__file__).parents[1] / "fixtures" / "surface.bin"

TETRAHEDRON = FineSurface(
    points=np.array([[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 10]], dtype=float),
    normals=np.array([[0, 0, -1], [1, 0, 0], [0, 1, 0], [0, 0, 1]], dtype=float),
    triangles=np.array([[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]]),
    edges=np.array([[0, 0, 0], [10, 0, 0], [0, 0, 0], [0, 0, 10]], dtype=float),
)
CASES = [
    CaseValues(
        unreliable=np.array([1, 0, 0, 0]),
        displacement=np.array([[0, 0, 0], [0, 0, -0.5], [0.25, 0, 0], [0, 0.125, 0]]),
        von_mises=np.array([8, 2, 1, 4]),
        pull=np.array([-9, 2, -1, 4]),
        edge_displacement=np.array([[0, 0, 0], [0, 0, -0.5], [0, 0, 0], [0, 0.125, 0]]),
    ),
    CaseValues(
        unreliable=np.array([1, 1, 0, 0]),
        displacement=np.array([[0, 0, 0], [0, 1, 0], [0, 2, 0], [0, 3, 0]]),
        von_mises=np.array([0, 0.5, 0.25, 0.75]),
        pull=np.array([0, 0.5, -0.25, 0.75]),
        edge_displacement=np.array([[0, 0, 0], [0, 1, 0], [0, 0, 0], [0, 3, 0]]),
    ),
]


def shared_content() -> bytes:
    return encode_surface(TETRAHEDRON, len(CASES)) + b"".join(encode_case(one) for one in CASES)


def decode(content: bytes) -> tuple[FineSurface, list[CaseValues]]:
    signature, points, triangles, ends, cases = HEADER.unpack_from(content)
    assert signature == SIGNATURE
    start = HEADER.size

    def block(rows: int, columns: int, kind: str = "<f4") -> np.ndarray:
        nonlocal start
        found = np.frombuffer(content, kind, rows * columns, start)
        start += 4 * rows * columns
        return found.reshape(rows, columns) if columns > 1 else found

    surface = FineSurface(block(points, 3), block(points, 3), block(triangles, 3, "<u4"), block(ends, 3))
    values = [
        CaseValues(block(points, 1), block(points, 3), block(points, 1), block(points, 1), block(ends, 3))
        for _ in range(cases)
    ]
    assert start == len(content)
    return surface, values


if __name__ == "__main__":
    SHARED_FILE.write_bytes(shared_content())
