"""Simple solids for the tests of the computation, without any STEP file."""

import numpy as np
from manifold3d import Manifold


def block(x: float, y: float, z: float) -> Manifold:
    """A corner at the origin."""
    return Manifold.cube((x, y, z))


def bracket() -> Manifold:
    """60 x 40 x 50, with two holes of 5 mm through its back, and two through its bottom."""
    solid = block(60, 40, 8) + block(8, 40, 50)
    for y in (8, 32):
        solid -= Manifold.cylinder(30, 2.5, 2.5, 64).translate((45, y, -5))
        solid -= Manifold.cylinder(30, 2.5, 2.5, 64).rotate((0, 90, 0)).translate((-5, y, 35))
    return solid


def triangles_of(solid: Manifold) -> np.ndarray:
    """Corners in mm: one triangle per row, then its corners, then x, y, z."""
    mesh = solid.to_mesh64()
    return np.asarray(mesh.vert_properties)[:, :3][np.asarray(mesh.tri_verts).astype(np.int64)]


def quarter_turn(points: np.ndarray) -> np.ndarray:
    """Two turns of 90 degrees, so that every axis changes: x, y, z become y, z, x."""
    x, y, z = np.moveaxis(points, -1, 0)
    return np.stack([z, x, y], axis=-1)
