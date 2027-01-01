"""The two jobs of the process of the checks, called directly. The rules are in test_checks.py."""

from pathlib import Path

import pytest

from engine.geometry.layers import Zones
from engine.geometry.mesh_file import decode_mesh
from engine.geometry.part import make_solid, read_part, weld
from engine.progress import Cancelled, RunContext
from engine.study import PreservedRegion
from engine.validation import checking
from engine.validation.checking import check_study, measure_walls, preserved_mesh
from tests.support.engine_parts import read_again
from tests.support.studies import complete, simple


@pytest.fixture(scope="module")
def folders(parts, tmp_path_factory) -> list[Path]:
    """Two parts, as the import leaves them."""
    root = tmp_path_factory.mktemp("checking")
    for name in ("bracket", "drilled_block"):
        read_again(parts / f"{name}.step", root / name)
    return [root / name for name in ("bracket", "drilled_block")]


@pytest.fixture(autouse=True)
def nothing_known(monkeypatch):
    monkeypatch.setattr(checking, "_known", {})


def test_the_report_is_made_of_plain_values(folders):
    part = read_part(folders[0])
    report = check_study(RunContext(), str(folders[0]), simple(part))
    [check] = report["checks"]
    assert (check["code"], check["is_blocking"]) == ("single_load_case", False)
    assert 0 < report["preserved_volume_mm3"] < part.volume_mm3 == report["available_volume_mm3"]


def test_the_part_is_read_once_and_only_the_last_one_is_kept(folders, monkeypatch):
    read = []
    monkeypatch.setattr(checking, "read_part", lambda folder: read.append(folder) or read_part(folder))
    bracket, block = folders
    study = complete(read_part(bracket))
    check_study(RunContext(), str(bracket), study)
    preserved_mesh(RunContext(), str(bracket), study.preserved)
    assert read == [bracket]
    preserved_mesh(RunContext(), str(block), ())
    assert list(checking._known) == [str(block)]
    check_study(RunContext(), str(bracket), study)
    assert read == [bracket, block, bracket]


def test_the_matter_to_preserve_is_a_closed_solid_and_ignores_unknown_faces(folders):
    part = read_part(folders[0])
    hole = part.holes[0].faces
    answer = preserved_mesh(RunContext(), str(folders[0]), [PreservedRegion("k", (*hole, 999), 3)])
    shown = decode_mesh(answer["mesh"])
    solid = make_solid(*weld(shown.positions, shown.triangles))
    expected = Zones(part).kept([PreservedRegion("k", tuple(hole), 3)]).volume()
    assert solid is not None
    assert solid.volume() == pytest.approx(expected, rel=1e-3)


def test_nothing_to_preserve_is_an_empty_mesh(folders):
    shown = decode_mesh(preserved_mesh(RunContext(), str(folders[0]), ())["mesh"])
    assert not any(len(values) for values in (shown.positions, shown.normals, shown.triangles, shown.edges))


def test_the_thinnest_wall_is_made_of_plain_values(folders):
    bracket, _ = folders
    found = measure_walls(RunContext(), str(bracket), 10)
    assert found["thinnest_mm"] == pytest.approx(5.5, abs=0.06)  # between a hole and the side
    assert len(found["place"]) == len(found["outwards"]) == 3
    assert set(measure_walls(RunContext(), str(bracket), 2).values()) == {None}


def test_a_check_stops_when_it_is_cancelled(folders):
    study = simple(read_part(folders[0]))
    with pytest.raises(Cancelled):
        check_study(RunContext(is_cancelled=lambda: True), str(folders[0]), study)
    assert checking._known == {}
