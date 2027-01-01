"""Files of every version must open for ever. Never change those of tests/fixtures: add the next one."""

import json
from datetime import UTC, datetime
from pathlib import Path

import pytest

from app.schemas.project import ProjectFile
from app.services import project_versions
from app.services.materials import PLA
from app.services.project_versions import TooRecentProject, UnreadableProject, read_project

FIXTURES = Path(__file__).parents[1] / "fixtures"
VERSION_1 = (FIXTURES / "project_v1.json").read_bytes()
VERSION_2 = (FIXTURES / "project_v2.json").read_bytes()


def test_version_1_keeps_its_material_and_gets_the_first_values_of_a_study():
    project = read_project(VERSION_1)
    assert project.schema_version == 2
    assert project.modified_at == datetime(2026, 12, 30, 17, 5, 12, tzinfo=UTC)
    assert project.note == "Support de la boîte aux lettres"
    assert project.model.model_dump() == {"file_name": "Équerre.step", "solid_index": 1, "unit": "inch"}
    [study] = project.studies
    assert project.active_study_id == study.id
    assert (study.name, study.material, study.target_mass_percent) == (None, PLA, 30)
    [case] = study.load_cases
    assert (case.name, case.weight, case.loads) == (None, 1, [])
    assert (study.supports, study.preserved, study.obstacles) == ([], [], [])


ADDED_SINCE_VERSION_2 = {"quality": "standard"}
"""With a default value, they do not need a new version."""


def test_the_application_writes_the_same_fields():
    written = json.loads(read_project(VERSION_2).model_dump_json())
    assert written == json.loads(VERSION_2) | ADDED_SINCE_VERSION_2


def _study(**fields):
    data = json.loads(VERSION_2)
    data["studies"][0] |= fields
    return json.dumps(data).encode()


def test_an_unknown_active_study_does_not_damage_the_project():
    assert len(read_project(_with(active_study_id="gone")).studies) == 2


SUPPORT = {"id": "a", "number": 1, "faces": [1], "kind": "fixed", "preserved_thickness_mm": 3}
LOAD = {"id": "c", "number": 1, "faces": [3], "force_n": 10}
BOX = {"id": "e", "number": 1, "shape": "box", "center_mm": [0, 0, 0], "size_mm": [1, 1, 1]}


def _loads(**fields):
    return {"load_cases": [{"id": "b", "number": 1, "loads": [LOAD | fields]}]}


@pytest.mark.parametrize(
    "fields",
    [
        {"supports": [SUPPORT]},
        _loads(),
        _loads(direction={"kind": "x", "is_reversed": True}),
        {"obstacles": [BOX]},
        {"name": "n" * 60, "target_mass_percent": 5},
    ],
)
def test_a_sound_study_is_read(fields):
    assert read_project(_study(**fields)).studies


@pytest.mark.parametrize(
    "fields",
    [
        {"name": "  "},
        {"name": "n" * 61},
        {"target_mass_percent": 4.9},
        {"target_mass_percent": 91},
        {"load_cases": []},
        {"load_cases": [{"id": "b", "number": 1, "weight": 0}]},
        {"load_cases": [{"id": "b", "number": 1, "weight": 11}]},
        {"supports": [SUPPORT | {"faces": []}]},
        {"supports": [SUPPORT | {"faces": [-1]}]},
        {"supports": [SUPPORT | {"kind": "glued"}]},
        {"supports": [SUPPORT | {"preserved_thickness_mm": 0}]},
        {"supports": [SUPPORT | {"number": 0}]},
        {"supports": [SUPPORT | {"id": ""}]},
        _loads(force_n=0),
        _loads(force_n=-5),
        _loads(force_n=float("inf")),
        _loads(direction={"kind": "vector"}),
        _loads(direction={"kind": "vector", "vector": [0, 0, 0]}),
        _loads(direction={"kind": "x", "vector": [1, 0, 0]}),
        {"obstacles": [BOX | {"size_mm": [1, 0, 1]}]},
        {"obstacles": [BOX | {"center_mm": [1, float("nan"), 1]}]},
        {"obstacles": [BOX | {"shape": "cylinder"}]},
    ],
)
def test_a_value_out_of_its_bounds_is_refused(fields):
    with pytest.raises(UnreadableProject):
        read_project(_study(**fields))


def test_an_unknown_field_and_a_byte_order_mark_are_ignored():
    content = json.dumps(json.loads(VERSION_2) | {"added_since": 1}).encode("utf-8-sig")
    assert read_project(content) == read_project(VERSION_2)


def _without(field):
    return json.dumps({key: value for key, value in json.loads(VERSION_2).items() if key != field}).encode()


def _with(**fields):
    return json.dumps(json.loads(VERSION_2) | fields).encode()


@pytest.mark.parametrize(
    "content",
    [
        b"",
        VERSION_1[:200],
        VERSION_1.replace(b'"study"', b'"studied"'),
        VERSION_2[:2000],
        b"null",
        b"[]",
        b"\xff\xfe\x00",
        b"[" * 100_000,
        _without("schema_version"),
        _without("model"),
        _without("studies"),
        _without("active_study_id"),
        _with(schema_version="1"),
        _with(schema_version=0),
        _with(schema_version=True),
        _with(studies=[]),
        _with(studies=[{"material": {}}]),
        _with(modified_at="yesterday"),
        _with(modified_at="2026-12-30T17:05:12"),
    ],
)
def test_a_damaged_file_is_recognised(content):
    with pytest.raises(UnreadableProject):
        read_project(content)


def test_a_file_of_a_later_version_is_recognised_whatever_it_holds():
    with pytest.raises(TooRecentProject):
        read_project(b'{"schema_version": 99, "studies": "written otherwise"}')


@pytest.fixture
def next_version(monkeypatch):
    """As if version 3 had moved the note."""

    def upgrade(data):
        return {**data, "note": data.pop("note").upper()}

    monkeypatch.setattr(project_versions, "CURRENT_VERSION", 3)
    monkeypatch.setattr(project_versions, "UPGRADES", {**project_versions.UPGRADES, 2: upgrade})


def test_an_older_file_is_upgraded_in_memory(next_version):
    """One version after the other, from the oldest."""
    for content, note in ((VERSION_1, "SUPPORT DE LA BOÎTE AUX LETTRES"), (VERSION_2, "ÉQUERRE DU GARAGE")):
        project = read_project(content)
        assert isinstance(project, ProjectFile)
        assert (project.schema_version, project.note) == (3, note)


def test_an_upgrade_that_fails_means_a_damaged_file(next_version):
    with pytest.raises(UnreadableProject):
        read_project(_without("note"))
