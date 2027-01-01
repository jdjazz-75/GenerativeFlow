"""Stress at the surface, where a part works the most, and what to say about it.

Strains are read at the centre of the matter of each cell, where they are the most accurate, then
extended to the surface. Stresses are in the order xx, yy, zz, xy, yz, zx.
"""

import numpy as np

from engine.fem import kernels
from engine.fem.cells import numbered
from engine.fem.element import elasticity, matter_centre
from engine.geometry.voxels import Matter
from engine.material import Material

DEPTH, REACH = 1.25, 2.0
"""In cells: a point of the surface looks for the strains to extend around a place at this depth, this far."""
FLATNESS = np.array([1e-4, 1e-3])
"""For slopes, then for curvatures."""


def surface_stress(
    matter: Matter, material: Material, displacement: np.ndarray, points: np.ndarray, normals: np.ndarray
) -> np.ndarray:
    """In MPa, one row per point. Points are in mm, and normals outwards."""
    share = matter.fraction
    number, centres = numbered(matter.cut, share.shape), matter_centre(matter.moments)
    strains = np.zeros((6, *share.shape), dtype=np.float32)
    kernels.centre_strains(displacement, share, number, centres, strains)
    found = np.zeros((len(points), 6))
    local = matter.grid.local(points)
    cells = kernels.nearest_cells(local, share)
    kernels.surface_strains(
        local, normals, cells, strains, share, number, centres, REACH, DEPTH, FLATNESS, found
    )
    stress: np.ndarray = found @ elasticity(material.poisson) * (material.young_mpa / matter.grid.cell_mm)
    return stress


def von_mises(stress: np.ndarray) -> np.ndarray:
    xx, yy, zz, xy, yz, zx = stress.T
    direct = ((xx - yy) ** 2 + (yy - zz) ** 2 + (zz - xx) ** 2) / 2
    return np.asarray(np.sqrt(direct + 3 * (xy**2 + yz**2 + zx**2)))


def strongest_pull(stress: np.ndarray) -> np.ndarray:
    """The principal stress that is the largest: positive where the matter is pulled, negative if pushed."""
    tensor = stress[:, [[0, 3, 5], [3, 1, 4], [5, 4, 2]]]
    principal = np.linalg.eigvalsh(tensor)
    low, high = principal[:, 0], principal[:, 2]
    return np.where(high >= -low, high, low)
