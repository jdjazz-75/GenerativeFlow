"""Parts held and pushed, as the computation receives them."""

import numpy as np
from manifold3d import Manifold

from engine.fem.simulation import Hold, Push, Simulation
from engine.geometry.sampling import Patch, flat_patch
from engine.geometry.voxels import cell_size
from engine.material import Material
from tests.support.shapes import bracket, triangles_of

PLASTIC = Material(young_mpa=2000, poisson=0.35)
WEIGHT = np.array([0, 0, -98.1])


def side(solid: Manifold, axis: int, at: float) -> Patch:
    """The flat side of a solid at a place along x, y or z (0, 1 or 2)."""
    triangles = triangles_of(solid)
    return flat_patch(triangles[(abs(triangles[:, :, axis] - at) < 1e-9).all(axis=1)])


def round_side(solid: Manifold, axis: int, center: tuple[float, float], radius: float) -> Patch:
    """The side of a hole along x, y or z, around a place given by its two other coordinates."""
    triangles = triangles_of(solid)
    across = [one for one in range(3) if one != axis]
    spokes = triangles[:, :, across] - np.array(center)
    chosen = (abs(np.linalg.norm(spokes, axis=2) - radius) < 1e-6).all(axis=1)
    normals = np.zeros_like(triangles[chosen])
    normals[:, :, across] = -spokes[chosen] / radius
    return Patch(triangles[chosen], normals)


def held_bracket(cells: int, **options) -> Simulation:
    """Fixed by the two holes of its back."""
    solid = bracket()
    holds = [Hold(round_side(solid, 0, (y, 35), 2.5)) for y in (8, 32)]
    return Simulation(triangles_of(solid), cell_size(solid.volume(), cells), PLASTIC, holds, **options)


def on_its_shelf(force: np.ndarray = WEIGHT) -> Push:
    return Push(side(bracket(), 2, 8), force)
