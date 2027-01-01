"""Numba, seen by the type checker.

A compiled function may call another one of the same file only: otherwise a change in the other one would
leave an old version in the cache.
"""

from collections.abc import Callable
from typing import Any, cast

import numba


def compiled[F: Callable[..., Any]](function: F) -> F:
    return cast(F, numba.njit(cache=True)(function))


def parallel[F: Callable[..., Any]](function: F) -> F:
    """On several threads. Sums may be made in any order, and nothing may be infinite."""
    return cast(F, numba.njit(cache=True, parallel=True, fastmath=True)(function))
