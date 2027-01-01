"""Conjugate gradient: displacements that balance the forces, improved step by step until they do."""

import math

import numpy as np

from engine.fem import kernels
from engine.fem.multigrid import Multigrid
from engine.progress import SILENT, EngineError, RunContext

TOLERANCE = 1e-6
"""Share of the forces that may be left unbalanced. The displacements stop changing long before."""
MAX_ITERATIONS = 1000
PATIENCE = 150
"""Iterations without any progress that are allowed: the curve of a hard case is not smooth."""


def conjugate_gradient(
    grids: Multigrid, force: np.ndarray, ctx: RunContext = SILENT
) -> tuple[np.ndarray, int]:
    """Displacement of each node, and the number of iterations. Never gives an answer that is not one."""
    place, left = np.zeros_like(force), force.copy()
    start = math.sqrt(kernels.dot(_row(force), _row(force)))
    if start == 0:
        return place, 0
    way = grids.cycle(left).copy()
    cost = np.empty_like(force)
    slope = kernels.dot(_row(left), _row(way))
    best, best_at = 1.0, 0
    for iteration in range(1, MAX_ITERATIONS + 1):
        grids.levels[0].multiply(way, cost)
        resistance = kernels.dot(_row(way), _row(cost))
        if not resistance > 0:  # nothing resists, or it is no longer a number
            break
        squares = kernels.advance(_row(place), _row(left), _row(way), _row(cost), slope / resistance)
        ratio = math.sqrt(squares) / start
        if ratio <= TOLERANCE:
            return place, iteration
        if not math.isfinite(ratio):
            break
        if ratio < best:
            best, best_at = ratio, iteration
        elif iteration - best_at > PATIENCE:
            break
        ctx.checkpoint(math.log(best) / math.log(TOLERANCE), "solving")
        guess = grids.cycle(left)
        slope, previous = kernels.dot(_row(left), _row(guess)), slope
        kernels.follow(_row(way), _row(guess), slope / previous)
    raise EngineError("no_convergence")


def _row(field: np.ndarray) -> np.ndarray:
    return field.reshape(-1)
