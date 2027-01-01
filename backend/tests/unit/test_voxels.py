"""The matter of each cell is exact: everything the computation says rests on it."""

import numpy as np
import pytest
from manifold3d import Manifold

from engine.fineness import cell_size
from engine.geometry.voxels import Grid, fill, grid_around, without_debris
from engine.progress import Cancelled, EngineError, RunContext
from tests.support.shapes import block, bracket, quarter_turn, triangles_of

SHAPES = {
    "block that fits the grid": block(16, 8, 4),
    "block that does not": block(20.3, 10.7, 5.1),
    "turned block": block(20, 10, 5).rotate((17, 31, 43)),
    "bracket": bracket(),
    "ball": Manifold.sphere(9, 48),
    "thin plate": block(40, 30, 0.6),
    "two parts side by side": block(5, 5, 5) + block(5, 5, 5).translate((9, 0, 0)),
}


def matter_of(solid: Manifold, cell_mm: float = 1.0):
    triangles = triangles_of(solid)
    return fill(triangles, grid_around(triangles, cell_mm))


def volume_of(matter) -> float:
    return matter.fraction.sum() * matter.grid.cell_mm**3


@pytest.mark.parametrize("name", SHAPES)
@pytest.mark.parametrize("cell_mm", [1.0, 1.37])
def test_the_volume_is_the_one_of_the_part(name, cell_mm):
    solid = SHAPES[name]
    assert volume_of(matter_of(solid, cell_mm)) == pytest.approx(solid.volume(), rel=1e-5)


def test_the_wanted_number_of_cells_gives_their_size():
    size = cell_size(bracket().volume(), 30_000)
    assert matter_of(bracket(), size).fraction.sum() == pytest.approx(30_000, rel=1e-5)


def test_the_grid_suits_the_multigrid_and_the_part_is_in_the_middle_of_its_cells():
    triangles = triangles_of(block(20.3, 10, 5.1).translate((100, -7, 3)))
    grid = grid_around(triangles, 1)
    assert grid.shape == (16, 16, 32)
    # 21 cells for 20.3 mm: 0.35 mm is left on each side.
    np.testing.assert_allclose(grid.origin, [100 - 0.35, -7, 3 - 0.45])


def test_a_part_that_fills_its_grid_keeps_its_last_layer():
    matter = matter_of(block(16, 16, 16))
    assert matter.grid.shape == (16, 16, 16)
    assert (matter.fraction == 1).all()
    assert len(matter.cut) == 0


def test_cells_are_full_empty_or_cut():
    matter = matter_of(block(4.5, 3, 2))
    # 5 cells for 4.5 mm: three quarters of a cell at each end.
    np.testing.assert_allclose(matter.fraction[0, 0, :6], [0.75, 1, 1, 1, 0.75, 0])
    assert {tuple(cell) for cell in matter.cut} == {
        (k, j, i) for k in (0, 1) for j in (0, 1, 2) for i in (0, 4)
    }


def test_the_moments_of_a_cut_cell_are_those_of_its_matter():
    """Integrals of x^a y^b z^c, in the frame of the cell. First on a case known by hand."""
    triangles = triangles_of(block(4.5, 3, 2))
    matter = fill(triangles, grid_around(triangles, 1))
    first = matter.moments[[tuple(cell) for cell in matter.cut].index((0, 0, 0))].reshape(3, 3, 3)
    for a in range(3):
        along_x = (1 - 0.25 ** (a + 1)) / (a + 1)
        for b in range(3):
            for c in range(3):
                assert first[a, b, c] == pytest.approx(along_x / (b + 1) / (c + 1))


def test_the_moments_agree_with_points_drawn_at_random():
    solid = SHAPES["turned block"]
    matter = matter_of(solid, 2.5)
    draw = np.random.default_rng(5).random((4000, 3))
    for number in np.linspace(0, len(matter.cut) - 1, 12).astype(int):
        k, j, i = matter.cut[number]
        places = matter.grid.origin + matter.grid.cell_mm * (draw + np.array([i, j, k]))
        # A point of a convex solid is behind all its faces.
        corners = triangles_of(solid)
        outwards = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
        inside = (np.einsum("pc,tc->pt", places, outwards) <= (corners[:, 0] * outwards).sum(1)).all(1)
        x, y, z = draw.T
        seen = [(inside * x**a * y**b * z**c).mean() for a in range(3) for b in range(3) for c in range(3)]
        np.testing.assert_allclose(matter.moments[number], seen, atol=0.03)


def test_a_quarter_turn_changes_nothing():
    triangles = triangles_of(bracket())
    turned = quarter_turn(triangles)
    one = fill(triangles, grid_around(triangles, 1.3)).fraction.transpose(1, 2, 0)
    other = fill(turned, grid_around(turned, 1.3)).fraction
    common = tuple(slice(min(sizes)) for sizes in zip(one.shape, other.shape, strict=True))
    np.testing.assert_allclose(other[common], one[common], atol=1e-9)
    assert other[common].sum() == pytest.approx(other.sum())


def test_a_surface_with_a_hole_is_refused():
    triangles = triangles_of(block(5, 5, 5))
    with pytest.raises(EngineError) as error:
        fill(triangles[2:], grid_around(triangles, 1))
    assert error.value.code == "part_open"


def test_filling_stops_when_the_user_cancels():
    triangles = triangles_of(block(5, 5, 5))
    with pytest.raises(Cancelled):
        fill(triangles, grid_around(triangles, 1), RunContext(is_cancelled=lambda: True))


# What holds together


def held(matter, place) -> np.ndarray:
    """The cell of a place is held, and nothing else."""
    cells = np.zeros(matter.fraction.shape, bool)
    cells[tuple(np.floor(matter.grid.local(np.array(place))).astype(int)[::-1])] = True
    return cells


def test_a_crumb_that_nothing_holds_is_removed():
    matter = matter_of(block(20, 20, 20) + block(0.5, 0.5, 0.5).translate((24, 0, 0)))
    kept = without_debris(matter, held(matter, (1, 1, 1)))
    assert volume_of(kept) == pytest.approx(8000)
    assert len(kept.cut) == len(kept.moments) < len(matter.cut)
    assert (kept.fraction[tuple(kept.cut.T)] > 0).all()


def test_a_crumb_that_only_touches_by_an_edge_is_removed():
    """It would turn freely around this edge."""
    grid = Grid(np.zeros(3), 1.0, (16, 16, 16))
    triangles = triangles_of(block(8, 8, 8) + block(0.3, 1, 1).translate((8, 8, 0)))
    matter = fill(triangles, grid)
    assert matter.fraction[0, 8, 8] == pytest.approx(0.3)
    assert without_debris(matter, held(matter, (1, 1, 1))).fraction[0, 8, 8] == 0


def test_a_real_piece_that_nothing_holds_is_an_error():
    matter = matter_of(SHAPES["two parts side by side"])
    with pytest.raises(EngineError) as error:
        without_debris(matter, held(matter, (1, 1, 1)))
    assert error.value.code == "part_cut"


def test_a_part_in_one_piece_is_left_as_it_is():
    matter = matter_of(bracket())
    assert without_debris(matter, held(matter, (1, 1, 1))) is matter
