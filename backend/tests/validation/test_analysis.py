"""The analysis of a real part, from its folder to the file that the 3D view reads."""

import time
from dataclasses import replace

import numpy as np
import pytest
from scipy.spatial import cKDTree

from engine.fem.analysis import RELIABLE_FROM, SURFACE_FILE, analyse
from engine.geometry.part import weld
from engine.geometry.sampling import Patch, spread
from engine.geometry.voxels import cell_size
from engine.material import Material
from engine.progress import Cancelled, EngineError, RunContext
from engine.study import Direction, Load, LoadCase, Support
from tests.support.engine_parts import faces_where
from tests.support.studies import complete, hole_faces, plate_top, simple
from tests.support.surfaces import decode

PLASTIC = Material(2000, 0.35)
COARSE = 12_000


@pytest.fixture(scope="module")
def bracket(known_part):
    return known_part("bracket")


@pytest.fixture(scope="module")
def run(bracket, tmp_path_factory):
    """Analyse a study of the bracket: what is said of each case, and the values at the surface."""
    folder = tmp_path_factory.getbasetemp() / "known0" / "bracket"

    def analysed(study, cells=COARSE, material=PLASTIC, ctx=None):
        target = tmp_path_factory.mktemp("analysis")
        result = analyse(ctx or RunContext(), str(folder), str(target), study, material, cells)
        return result, *decode((target / SURFACE_FILE).read_bytes())

    return analysed


@pytest.fixture(scope="module")
def weight(run, bracket):
    return run(simple(bracket))


@pytest.fixture(scope="module")
def corner(run, bracket):
    """The back of the wall is glued, and the holes of the plate are pulled down."""
    [back] = [face for face in faces_where(bracket, "plane", up=0) if bracket.faces[face].direction[0] < -0.9]
    pull = Load("pull", hole_faces(bracket, (0, 0, 1)), 98.1, Direction("z", None, True), 3)
    study = replace(
        simple(bracket),
        supports=(Support("back", (back,), False, 3),),
        load_cases=(LoadCase("pull", 1, (pull,)),),
    )
    return run(study)


def distance_to_faces(part, faces, points) -> np.ndarray:
    """To a cloud ten times finer than the cells."""
    clouds = []
    for face in faces:
        places, normals, triangles = part.face_mesh(face)
        clouds.append(spread(Patch(places[triangles], normals[triangles]), 0.1).points)
    return cKDTree(np.concatenate(clouds)).query(points)[0]


def test_the_plate_bends_down_and_its_end_moves_the_most(weight):
    result, surface, [values] = weight
    [case] = result["cases"]
    assert case["case_id"] == "weight"
    lengths = np.linalg.norm(values.displacement, axis=1)
    furthest = surface.points[lengths.argmax()]
    assert furthest[0] == pytest.approx(surface.points[:, 0].max(), abs=0.5)
    assert values.displacement[lengths.argmax(), 2] < 0
    assert case["max_displacement_mm"] == pytest.approx(lengths.max(), rel=1e-6)
    assert case["imbalance_percent"] <= 0.1


def test_a_peak_in_a_sharp_corner_is_not_set_aside(corner, bracket):
    """In the frame of the file, the corner is at x = 8, z = 8. The cells see it within two of them."""
    result, surface, [values] = corner
    [case] = result["cases"]
    x, y, z = case["max_stress_at"]
    assert (x, z) == pytest.approx((8, 8), abs=2 * result["cell_size_mm"])
    assert abs(y) <= 20
    distances = np.linalg.norm(surface.points + bracket.origin - case["max_stress_at"], axis=1)
    assert case["max_stress_mpa"] == pytest.approx(values.von_mises[distances < 1e-3].max(), rel=1e-5)
    assert case["discarded_peak_mpa"] is None


def test_maxima_ignore_what_is_close_to_a_support_or_a_load(weight, bracket):
    result, surface, [values] = weight
    [case] = result["cases"]
    near = values.unreliable > 0
    faces = [*hole_faces(bracket, (1, 0, 0)), plate_top(bracket)]
    distances = distance_to_faces(bracket, faces, surface.points) / result["cell_size_mm"]
    assert near[distances < RELIABLE_FROM - 0.1].all()
    assert not near[distances > RELIABLE_FROM + 0.1].any()
    assert case["is_stress_reliable"]
    assert case["max_stress_mpa"] == pytest.approx(values.von_mises[~near].max(), rel=1e-6)
    assert case["max_tension_mpa"] == pytest.approx(values.pull[~near].max(), rel=1e-6)
    assert case["max_compression_mpa"] == pytest.approx(values.pull[~near].min(), rel=1e-6)


def test_a_peak_at_the_edge_of_a_support_is_set_aside(weight):
    """The wall hangs from two screws: it works the most at the edge of their holes."""
    result, _, [values] = weight
    [case] = result["cases"]
    near = values.unreliable > 0
    assert near[values.von_mises.argmax()]
    assert case["discarded_peak_mpa"] == pytest.approx(values.von_mises.max(), rel=1e-6)
    assert case["discarded_peak_mpa"] > case["max_stress_mpa"]


def test_when_every_place_is_close_to_a_support_the_maximum_is_given_as_unreliable(run, bracket):
    study = simple(bracket)
    everywhere = tuple(range(len(bracket.faces)))
    study = replace(study, target_fraction=1, supports=(Support("all", everywhere, False, 1),))
    result, _, [values] = run(study, cells=4000)
    [case] = result["cases"]
    assert (values.unreliable > 0).all()
    assert not case["is_stress_reliable"]
    assert case["max_stress_mpa"] == pytest.approx(values.von_mises.max(), rel=1e-6)
    assert case["discarded_peak_mpa"] is None


def test_cases_together_are_the_same_as_apart(run, bracket):
    study = complete(bracket)
    result, _, values = run(study)
    assert [case["case_id"] for case in result["cases"]] == ["weight", "sideways"]
    for number, case in enumerate(study.load_cases):
        alone, _, [found] = run(replace(study, load_cases=(case,)))
        assert alone["cases"][0]["max_displacement_mm"] == pytest.approx(
            result["cases"][number]["max_displacement_mm"], rel=1e-4
        )
        np.testing.assert_array_equal(found.unreliable, values[number].unreliable)
        np.testing.assert_allclose(
            found.displacement, values[number].displacement, atol=1e-4 * abs(found.displacement).max()
        )


def test_twice_the_force_gives_twice_the_displacement(run, bracket, weight):
    """SC-005, on a real part."""
    study = simple(bracket)
    [case] = study.load_cases
    study = replace(study, load_cases=(replace(case, loads=(replace(case.loads[0], force_n=2 * 98.1),)),))
    [twice], [once] = run(study)[0]["cases"], weight[0]["cases"]
    assert twice["max_displacement_mm"] == pytest.approx(2 * once["max_displacement_mm"], rel=1e-3)
    assert twice["max_stress_mpa"] == pytest.approx(2 * once["max_stress_mpa"], rel=1e-3)


def test_one_side_is_stretched_and_the_other_compressed(weight, bracket):
    """Halfway along the plate, bent down by its end: tension above, compression below."""
    _, surface, [values] = weight
    x, _, z = (surface.points + bracket.origin).T
    middle = abs(x - 25) < 1
    above, below = (middle & (abs(z - at) < 1e-3) & (abs(surface.normals[:, 2]) > 0.9) for at in (8, 0))
    assert np.median(values.pull[above]) > 0
    assert np.median(values.pull[below]) < 0


def test_the_surface_stays_closed_once_deformed(weight):
    _, surface, [values] = weight
    places, _ = weld(surface.points, surface.triangles)
    both = np.concatenate([surface.points, values.displacement], axis=1)
    assert len(np.unique(both, axis=0)) == len(places)
    moved = {tuple(row) for row in both}
    edges = np.concatenate([surface.edges, values.edge_displacement], axis=1)
    assert all(tuple(row) in moved for row in edges)


def test_the_size_of_the_cells_comes_from_their_number(weight, bracket):
    result = weight[0]
    assert result["cell_size_mm"] == cell_size(bracket.volume_mm3, COARSE)
    assert result["cell_count"] == pytest.approx(COARSE, rel=0.35)
    assert result["speed"]["seconds_per_cell_iteration"] > 0


def test_a_study_that_is_not_ready_is_refused(run, bracket):
    with pytest.raises(EngineError) as error:
        run(replace(simple(bracket), supports=()))
    assert error.value.code == "study_not_ready"


@pytest.mark.parametrize("stage", ["preparing", "solving", "evaluating"])
def test_it_can_be_cancelled_at_each_stage(run, bracket, stage):
    reached = []
    ctx = RunContext(lambda _, name: reached.append(name), lambda: reached[-1] == stage)
    with pytest.raises(Cancelled):
        run(simple(bracket), ctx=ctx)


def test_progress_only_goes_forward(run, bracket):
    seen = []
    run(complete(bracket), ctx=RunContext(lambda fraction, _: seen.append(fraction)))
    assert seen == sorted(seen)
    assert 0 <= seen[0] < 0.1
    assert 0.95 < seen[-1] <= 1


def test_a_hundred_thousand_cells_and_two_cases_take_less_than_half_a_minute(run, bracket):
    """SC-006: the rest of the way, from the click to the picture, takes less than a second."""
    start = time.perf_counter()
    result, *_ = run(complete(bracket), cells=100_000)
    assert result["cell_count"] > 90_000
    assert time.perf_counter() - start < 29
