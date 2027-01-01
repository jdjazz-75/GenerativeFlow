"""Size of the file that holds the results at the surface of a part.

Format: specs/005-analyse-statique/contracts/surface.md. Loaded by the API too, to ignore a damaged file:
nothing but the standard library here.
"""

import struct
from pathlib import Path

SIGNATURE = b"GFR1"
HEADER = struct.Struct("<4s4I")
"""Then the number of points, of triangles, of ends of edges, and of load cases."""


def is_whole(path: Path) -> bool:
    try:
        with path.open("rb") as file:
            header = file.read(HEADER.size)
        size = path.stat().st_size
    except OSError:
        return False
    if len(header) < HEADER.size:
        return False
    signature, points, triangles, ends, cases = HEADER.unpack(header)
    shape = 6 * points + 3 * triangles + 3 * ends
    values = cases * (6 * points + 3 * ends)
    return bool(signature == SIGNATURE and size == HEADER.size + 4 * (shape + values))
