"""Compile the loops before anybody needs them: it takes half a minute the first time, then they are kept."""

from collections.abc import Callable, Iterator
from typing import Any, Literal

from numba import types

from engine.fem import kernels
from engine.geometry import sampling, voxels


def _arrays(kind: types.Type, order: Literal["C", "F"] = "C") -> Callable[[int], types.Array]:
    return lambda dimensions: types.Array(kind, dimensions, order)


_real, _single = _arrays(types.float64), _arrays(types.float32)
_whole, _number, _flag = _arrays(types.int64), _arrays(types.int32), _arrays(types.boolean)
_centres = _arrays(types.float64, "F")(2)
_settings = (types.float64, types.float64, _real(1))

LOOPS: list[tuple[Any, tuple[types.Type, ...]]] = [
    (voxels._add_surface, (_real(3), _whole(3), _real(2), _real(2), _real(2), _real(1))),
    (voxels._add_what_is_above, (_whole(3), _real(2), _real(2), _real(3), _whole(2), _real(2))),
    (sampling._add_points, (_real(3), types.float64, _real(2), _whole(1))),
    (kernels.add_full_cells, (_real(4), _real(3), _real(3), _whole(2), _whole(2), _real(4))),
    (kernels.add_cut_cells, (_real(4), _whole(2), _whole(1), _single(3), _real(4))),
    (kernels.add_own_cells, (_real(4), _whole(2), _whole(1), _single(3), _real(4))),
    (kernels.restrict, (_real(4), _real(4))),
    (kernels.add_interpolated, (_real(4), _flag(3), _real(4))),
    (kernels.dot, (_real(1), _real(1))),
    (kernels.subtract_from, (_real(1), _real(1))),
    (kernels.relax, (_real(1), _real(1), _real(1))),
    (kernels.advance, (_real(1), _real(1), _real(1), _real(1), types.float64)),
    (kernels.follow, (_real(1), _real(1), types.float64)),
    (kernels.nearest_cells, (_real(2), _real(3))),
    (kernels.add_forces, (_real(2), _whole(2), _real(2), _real(4))),
    (kernels.read_field, (_real(4), _real(2), _whole(2), _real(2))),
    (kernels.add_springs, (_real(2), _number(1), _whole(2), _real(1), _real(2), _flag(1), _real(3))),
    (
        kernels.gather_stiffness,
        (_whole(2), _real(3), _real(2), _number(3), _single(3), _real(2), _number(3), _single(3), _real(3)),
    ),
    (kernels.centre_strains, (_real(4), _real(3), _number(3), _centres, _single(4))),
    (
        kernels.surface_strains,
        (_real(2), _real(2), _whole(2), _single(4), _real(3), _number(3), _centres, *_settings, _real(2)),
    ),
]
"""Each one with what it is given by a real computation: with anything else, it would be compiled again."""


def steps() -> Iterator[None]:
    """One loop per step, so that a job never waits for all of them."""
    for loop, given in LOOPS:
        loop.compile(given)
        yield
