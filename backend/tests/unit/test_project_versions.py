"""Files of every version must open for ever. Never change `project_v1.json`: add the next one."""

import json
from datetime import UTC, datetime
from pathlib import Path

import pytest

from app.schemas.project import ProjectFile
from app.services import project_versions
from app.services.materials import PLA
from app.services.project_versions import TooRecentProject, UnreadableProject, read_project

VERSION_1 = (Path(__file__).parents[1] / "fixtures" / "project_v1.json").read_bytes()


def test_version_1_is_read():
    project = read_project(VERSION_1)
    assert project.modified_at == datetime(2026, 12, 30, 17, 5, 12, tzinfo=UTC)
    assert project.note == "Support de la boîte aux lettres"
    assert project.model.model_dump() == {"file_name": "Équerre.step", "solid_index": 1, "unit": "inch"}
    assert project.study.material == PLA


def test_the_application_writes_the_same_fields():
    written = json.loads(read_project(VERSION_1).model_dump_json())
    assert written == json.loads(VERSION_1)


def test_an_unknown_field_and_a_byte_order_mark_are_ignored():
    content = json.dumps(json.loads(VERSION_1) | {"added_since": 1}).encode("utf-8-sig")
    assert read_project(content) == read_project(VERSION_1)


def _without(field):
    return json.dumps({key: value for key, value in json.loads(VERSION_1).items() if key != field}).encode()


def _with(**fields):
    return json.dumps(json.loads(VERSION_1) | fields).encode()


@pytest.mark.parametrize(
    "content",
    [
        b"",
        VERSION_1[:200],
        b"null",
        b"[]",
        b"\xff\xfe\x00",
        b"[" * 100_000,
        _without("schema_version"),
        _without("model"),
        _without("study"),
        _with(schema_version="1"),
        _with(schema_version=0),
        _with(schema_version=True),
        _with(study={"material": {}}),
        _with(modified_at="yesterday"),
        _with(modified_at="2026-12-30T17:05:12"),
    ],
)
def test_a_damaged_file_is_recognised(content):
    with pytest.raises(UnreadableProject):
        read_project(content)


def test_a_file_of_a_later_version_is_recognised_whatever_it_holds():
    with pytest.raises(TooRecentProject):
        read_project(b'{"schema_version": 99, "study": "written otherwise"}')


@pytest.fixture
def next_version(monkeypatch):
    """As if version 2 had moved the note."""

    def upgrade(data):
        return {**data, "note": data.pop("note").upper()}

    monkeypatch.setattr(project_versions, "CURRENT_VERSION", 2)
    monkeypatch.setattr(project_versions, "UPGRADES", {1: upgrade})


def test_an_older_file_is_upgraded_in_memory(next_version):
    project = read_project(VERSION_1)
    assert isinstance(project, ProjectFile)
    assert (project.schema_version, project.note) == (2, "SUPPORT DE LA BOÎTE AUX LETTRES")


def test_an_upgrade_that_fails_means_a_damaged_file(next_version):
    with pytest.raises(UnreadableProject):
        read_project(_without("note"))
