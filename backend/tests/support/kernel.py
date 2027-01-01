"""A compiled function for the tests: the cache of Numba keeps one file per module."""

from engine.compiled import compiled


@compiled
def twice(value: int) -> int:
    return 2 * value
