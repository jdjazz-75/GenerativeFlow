"""From a part, what holds it and what pushes it, to its displacements and stresses.

The reference cases and the parts of the user go through here, and nowhere else. Lengths are in mm,
forces in N, stresses in MPa.
"""

import time
from collections.abc import Iterable, Sequence
from dataclasses import dataclass

import numpy as np

from engine.fem import kernels
from engine.fem.cells import springs_of
from engine.fem.multigrid import DIRECT_BELOW, Multigrid
from engine.fem.solver import conjugate_gradient
from engine.fem.stress import surface_stress
from engine.geometry.sampling import Patch, centre, joined, spread
from engine.geometry.voxels import fill, grid_around, without_debris
from engine.material import Material
from engine.progress import SILENT, EngineError, RunContext

SPRINGS = 100.0
"""Stiffness of the supports, in E / cell per mm²: they give way as much as a hundredth of a cell would."""
STEP = 0.5
"""Largest distance between two points of a support or of a force, in cells."""
LARGEST_IMBALANCE = 1e-3
"""Between the reactions and the forces: 0.1 %, as the constitution demands."""


@dataclass(frozen=True, slots=True)
class Hold:
    patch: Patch
    is_sliding: bool = False
    """Each point is only held across the surface."""


@dataclass(frozen=True, slots=True)
class Push:
    patch: Patch
    force: np.ndarray
    """In all, spread evenly over the area."""


@dataclass(frozen=True, slots=True)
class Balance:
    reaction: np.ndarray
    error: float
    """Difference between reactions and forces, compared with the sum of all the forces. Moments count too."""


class Simulation:
    """A part and its supports. Each set of forces is then solved on its own."""

    def __init__(
        self,
        triangles: np.ndarray,
        cell_mm: float,
        material: Material,
        holds: Sequence[Hold],
        ctx: RunContext = SILENT,
        direct_below: int = DIRECT_BELOW,
    ) -> None:
        if not material.is_possible:
            raise ValueError(f"impossible material: {material}")
        self.material = material
        self._size = float(np.linalg.norm(np.ptp(triangles.reshape(-1, 3), axis=0)))
        self._middle = triangles.reshape(-1, 3).mean(axis=0)
        whole = fill(triangles, grid_around(triangles, cell_mm), ctx.part(0, 0.3))
        samples = spread(joined([hold.patch for hold in holds]), STEP * cell_mm)
        is_sliding = np.repeat(
            [hold.is_sliding for hold in holds], [len(hold.patch.corners) for hold in holds]
        )
        points = whole.grid.local(samples.points)
        held = np.zeros(whole.fraction.shape, dtype=bool)
        held[tuple(kernels.nearest_cells(points, whole.fraction).T)] = True
        self.matter = without_debris(whole, held)
        self._springs = springs_of(
            samples, points, is_sliding[samples.triangles], SPRINGS * material.young_mpa / cell_mm
        )
        self.grids = Multigrid(self.matter, material, self._springs, direct_below, ctx.part(0.3, 1))

    def solve(self, pushes: Sequence[Push], ctx: RunContext = SILENT) -> "Response":
        """An answer that can be trusted, or none."""
        response = self.respond(pushes, ctx)
        if not response.balance.error <= LARGEST_IMBALANCE:
            raise EngineError("no_convergence")
        return response

    def respond(self, pushes: Sequence[Push], ctx: RunContext = SILENT) -> "Response":
        """Even out of balance: only for who looks at the balance. Anything else goes through `solve`."""
        force = self.force_on_nodes(pushes)
        start = time.perf_counter()
        displacement, iterations = conjugate_gradient(self.grids, force, ctx)
        seconds = time.perf_counter() - start
        return Response(self, displacement, iterations, seconds, self._balance(displacement, pushes))

    def force_on_nodes(self, pushes: Iterable[Push]) -> np.ndarray:
        nodes = np.zeros_like(self.grids.levels[0].inverse)
        for push in pushes:
            samples = spread(push.patch, STEP * self.matter.grid.cell_mm)
            points = self.matter.grid.local(samples.points)
            forces = np.outer(samples.areas / samples.areas.sum(), push.force)
            kernels.add_forces(points, kernels.nearest_cells(points, self.matter.fraction), forces, nodes)
        return nodes

    def displacement(self, field: np.ndarray, points: np.ndarray) -> np.ndarray:
        local = self.matter.grid.local(points)
        found = np.empty((len(points), 3))
        kernels.read_field(field, local, kernels.nearest_cells(local, self.matter.fraction), found)
        return found

    def stress(
        self, field: np.ndarray, points: np.ndarray, normals: np.ndarray, ctx: RunContext = SILENT
    ) -> np.ndarray:
        return surface_stress(self.matter, self.material, field, points, normals, ctx)

    def _balance(self, field: np.ndarray, pushes: Sequence[Push]) -> Balance:
        """Read in the springs themselves, whatever the solver believes."""
        grid = self.matter.grid
        places = self._springs.points * grid.cell_mm + grid.origin
        reactions = -self._springs.stiffness[:, None] * self.displacement(field, places)
        across = self._springs.normals
        slid = (reactions * across).sum(axis=1, keepdims=True) * across
        reactions = np.where(self._springs.is_sliding[:, None], slid, reactions)
        force, moment = reactions.sum(axis=0), np.cross(places - self._middle, reactions).sum(axis=0)
        reaction, total = force.copy(), 0.0
        for push in pushes:
            force += push.force
            moment += np.cross(centre(push.patch) - self._middle, push.force)
            total += float(np.linalg.norm(push.force))
        gap = max(float(np.linalg.norm(force)), float(np.linalg.norm(moment)) / self._size)
        return Balance(reaction, gap / total if total else gap)


@dataclass(frozen=True, slots=True)
class Response:
    """Of a part to a set of forces."""

    simulation: Simulation
    displacement: np.ndarray
    """Of each node."""
    iterations: int
    seconds: float
    balance: Balance

    @property
    def speed(self) -> dict[str, float]:
        """Of this PC, to know how long another computation will last."""
        cells = int(np.count_nonzero(self.simulation.matter.fraction))
        work = cells * max(self.iterations, 1)
        return {
            "seconds_per_cell_iteration": self.seconds / work,
            "iterations": self.iterations,
            "cells": cells,
        }

    def displacement_at(self, points: np.ndarray) -> np.ndarray:
        return self.simulation.displacement(self.displacement, points)

    def stress_at(self, points: np.ndarray, normals: np.ndarray, ctx: RunContext = SILENT) -> np.ndarray:
        """On the surface only, with its outward normals."""
        return self.simulation.stress(self.displacement, points, normals, ctx)
