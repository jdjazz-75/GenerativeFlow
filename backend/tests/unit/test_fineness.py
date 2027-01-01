"""What is known of a computation before it starts. The memory was measured: see research.md, R8."""

import pytest

from engine.fineness import cell_size, grid_shape, memory_needed
from engine.geometry.voxels import grid_around
from tests.support.shapes import block, triangles_of

MILLION = 1_000_000


@pytest.mark.parametrize("size", [(20.3, 10, 5.1), (16, 16, 16), (60, 40, 50), (0.5, 0.3, 0.2)])
@pytest.mark.parametrize("cell_mm", [1, 0.37])
def test_the_grid_that_is_announced_is_the_one_of_the_computation(size, cell_mm):
    assert grid_shape(size, cell_mm) == grid_around(triangles_of(block(*size)), cell_mm).shape


@pytest.mark.parametrize(
    ("size", "volume", "cells", "measured"),
    [
        ((60, 50, 40), 120_000, MILLION, 0.7),
        ((200, 150, 2), 60_000, 250_000, 1.0),
        ((200, 150, 2), 60_000, MILLION, 2.4),
        ((150, 120, 100), 174_816, 250_000, 1.2),
        ((150, 120, 100), 174_816, MILLION, 3.4),
        ((171, 124, 11.4), 12_800, MILLION, 6.0),  # a slanted rod: almost all its box is empty
    ],
)
def test_the_memory_is_close_to_what_was_measured_and_rarely_below(size, volume, cells, measured):
    announced = memory_needed(size, volume, cells)
    assert measured * 0.9 < announced < measured * 1.4 + 1.3


def test_the_finer_the_cells_the_more_memory():
    needs = [memory_needed((60, 40, 50), 32_000, cells) for cells in (25_000, 100_000, 250_000, MILLION)]
    assert needs == sorted(needs)
    assert needs[0] < 0.5


def test_a_part_in_a_huge_box_needs_a_huge_memory():
    """A frame of wire: nothing says so before, and the PC would stop answering."""
    assert memory_needed((1000, 1000, 1000), 30_000, MILLION) > 1000
    assert cell_size(30_000, MILLION) == pytest.approx(0.311, abs=1e-3)
