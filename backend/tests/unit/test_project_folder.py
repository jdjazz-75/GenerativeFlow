"""Projects on the disk: found, created and saved whatever happens to their folder."""

import errno
import os
import shutil
import threading
import time
from datetime import UTC, datetime
from pathlib import Path

import pytest

from app.core import files
from app.core.errors import AppError
from app.schemas.project import ModelSource, ProjectFile, Study
from app.services import project_folder, project_versions
from app.services.materials import PLA
from app.services.project_folder import ProjectFolder, save_project, upgrade_project

VERSION_1 = (Path(__file__).parents[1] / "fixtures" / "project_v1.json").read_bytes()


def project_file(note: str = "", day: int = 1) -> ProjectFile:
    return ProjectFile(
        app_version="0.1.0",
        modified_at=datetime(2026, 1, day, tzinfo=UTC),
        note=note,
        model=ModelSource(file_name="part.step"),
        study=Study(material=PLA),
    )


@pytest.fixture
def step(tmp_path) -> Path:
    path = tmp_path / "source.step"
    path.write_bytes(b"ISO-10303-21;\r\n\x00")
    return path


@pytest.fixture
def folder(tmp_path) -> ProjectFolder:
    return ProjectFolder(tmp_path / "Projets")


def _code(action) -> tuple[str, int]:
    with pytest.raises(AppError) as refusal:
        action()
    return refusal.value.info.code, refusal.value.status


def _names(root: Path) -> list[str]:
    return sorted(entry.name for entry in root.iterdir())


def test_a_project_is_created_complete(folder, step):
    path = folder.create("Équerre", project_file("note"), step)
    assert path == folder.root / "Équerre"
    assert _names(path) == ["model.step", "project.json"]
    assert (path / "model.step").read_bytes() == step.read_bytes()
    assert folder.read("Équerre") == project_file("note")


def test_the_same_name_gets_a_number(folder, step):
    names = [folder.create(name, project_file(), step).name for name in ("part", "PART", "part")]
    assert names == ["part", "PART (2)", "part (3)"]


def test_a_file_with_this_name_is_left_alone(folder, step):
    folder.root.mkdir()
    (folder.root / "part").write_text("mine", encoding="utf-8")
    assert folder.create("part", project_file(), step).name == "part (2)"
    assert (folder.root / "part").read_text(encoding="utf-8") == "mine"


class PowerCut(BaseException):
    pass


@pytest.mark.parametrize("moment", ["copy", "write", "rename"])
def test_a_creation_that_is_interrupted_shows_nothing(folder, step, monkeypatch, moment):
    def cut(*args, **kwargs):
        raise PowerCut

    target = {
        "copy": (shutil, "copyfileobj"),
        "write": (project_folder, "write_atomically"),
        "rename": (Path, "rename"),
    }[moment]
    with monkeypatch.context() as patch:
        patch.setattr(*target, cut)
        patch.setattr(shutil, "rmtree", cut)  # nothing is tidied up either: the PC is off
        with pytest.raises(PowerCut):
            folder.create("part", project_file(), step)
    assert folder.list() == []
    assert len(_names(folder.root)) == 1

    folder.create("part", project_file(), step)
    assert _names(folder.root) == ["part"]


def test_a_creation_that_fails_leaves_nothing(folder, step, monkeypatch):
    def full(*args, **kwargs):
        raise OSError(errno.ENOSPC, "full")

    monkeypatch.setattr(shutil, "copyfileobj", full)
    assert _code(lambda: folder.create("part", project_file(), step)) == ("disk_full", 507)
    assert _names(folder.root) == []


def test_two_creations_at_the_same_time_do_not_disturb_each_other(folder, step):
    threads = [threading.Thread(target=folder.create, args=("part", project_file(), step)) for _ in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert [project.state for project in folder.list()] == ["ready"] * 8


def test_an_unusable_place_is_explained(tmp_path, step):
    (tmp_path / "file").write_text("", encoding="utf-8")
    folder = ProjectFolder(tmp_path / "file" / "projects")
    assert _code(lambda: folder.create("part", project_file(), step)) == ("projects_folder_unavailable", 409)
    folder = ProjectFolder(tmp_path / "file")
    assert _code(folder.list) == ("projects_folder_unavailable", 409)


@pytest.mark.parametrize("exists", [False, True])
def test_a_place_that_windows_protects_is_explained(folder, step, monkeypatch, exists):
    """Its protection against ransomware says that the folder is not found, although its parent is there."""
    if exists:
        folder.root.mkdir()

    def blocked(path, *args, **kwargs):
        raise FileNotFoundError(errno.ENOENT, "blocked", str(path), 2)

    monkeypatch.setattr(os, "mkdir", blocked)
    assert _code(lambda: folder.create("part", project_file(), step)) == ("projects_folder_protected", 409)


def test_a_disk_that_is_not_there_is_not_taken_for_a_protection(step):
    missing = next(f"{letter}:/" for letter in "QRSTUVWXYZ" if not Path(f"{letter}:/").exists())
    folder = ProjectFolder(Path(missing) / "projects")
    assert _code(lambda: folder.create("part", project_file(), step)) == ("projects_folder_unavailable", 409)


def test_a_place_that_does_not_exist_yet_has_no_project(folder):
    assert folder.list() == []
    assert not folder.root.exists()


def test_projects_are_listed_from_the_latest(folder, step):
    for name, day in (("b", 5), ("c", 9), ("a", 5), ("d", 1)):
        folder.create(name, project_file(f"note {name}", day), step)
    listed = folder.list()
    assert [(project.name, project.note) for project in listed] == [
        ("c", "note c"),
        ("a", "note a"),
        ("b", "note b"),
        ("d", "note d"),
    ]
    assert listed[0].modified_at == datetime(2026, 1, 9, tzinfo=UTC)
    assert {project.state for project in listed} == {"ready"}


def test_what_is_not_a_project_is_ignored_and_left_alone(folder, step):
    folder.create("part", project_file(), step)
    (folder.root / "holidays").mkdir()
    (folder.root / "holidays" / "beach.jpg").write_bytes(b"sea")
    (folder.root / "todo.txt").write_text("x", encoding="utf-8")
    (folder.root / "only a part").mkdir()
    (folder.root / "only a part" / "model.step").write_bytes(b"x")
    assert [project.name for project in folder.list()] == ["part"]
    folder.create("other", project_file(), step)
    assert _names(folder.root) == ["holidays", "only a part", "other", "part", "todo.txt"]
    assert (folder.root / "holidays" / "beach.jpg").read_bytes() == b"sea"


DAMAGES = {
    "empty": lambda path: (path / "project.json").write_bytes(b""),
    "cut": lambda path: (path / "project.json").write_bytes(VERSION_1[:150]),
    "edited": lambda path: (path / "project.json").write_bytes(VERSION_1.replace(b'"model":', b'"modle":')),
    "folder": lambda path: ((path / "project.json").unlink(), (path / "project.json").mkdir()),
    "only previous": lambda path: (path / "project.json").rename(path / "project.previous.json"),
}


@pytest.mark.parametrize("damage", DAMAGES)
def test_a_damaged_project_is_listed_among_the_others(folder, step, damage):
    folder.create("sound", project_file(day=2), step)
    path = folder.create("damaged", project_file(), step)
    DAMAGES[damage](path)
    before = {entry.name: entry.stat().st_mtime_ns for entry in path.iterdir()}
    listed = {project.name: project for project in folder.list()}
    assert (listed["sound"].state, listed["damaged"].state) == ("ready", "unreadable")
    assert listed["damaged"].has_previous is (damage == "only previous")
    assert listed["damaged"].modified_at.tzinfo is not None
    assert _code(lambda: folder.read("damaged")) == ("project_damaged", 409)
    assert {entry.name: entry.stat().st_mtime_ns for entry in path.iterdir()} == before


def test_a_project_without_its_part_is_listed(folder, step):
    (folder.create("part", project_file("note"), step) / "model.step").unlink()
    [project] = folder.list()
    assert (project.state, project.note) == ("part_missing", "note")
    assert _code(lambda: folder.read("part")) == ("project_damaged", 409)


def test_a_project_of_a_later_version_is_listed_and_not_read(folder, step):
    path = folder.create("part", project_file(), step)
    (path / "project.json").write_text('{"schema_version": 99, "note": 5}', encoding="utf-8")
    [project] = folder.list()
    assert (project.state, project.note) == ("too_recent", "")
    assert _code(lambda: folder.read("part")) == ("project_too_recent", 409)


@pytest.mark.parametrize("name", ["", ".", "..", "..\\outside", "../outside", "part\\..", "C:\\", "missing"])
def test_a_name_never_leads_out_of_the_folder(folder, step, name):
    folder.create("part", project_file(), step)
    outside = ProjectFolder(folder.root.parent)
    outside.create("outside", project_file(), step)
    assert _code(lambda: folder.read(name)) == ("project_not_found", 404)
    assert _code(lambda: folder.read(str(folder.root.parent / "outside"))) == ("project_not_found", 404)


def test_a_folder_renamed_by_hand_renames_the_project(folder, step):
    folder.create("before", project_file("note"), step).rename(folder.root / "après")
    assert [project.name for project in folder.list()] == ["après"]
    assert folder.read("après").note == "note"


def test_saving_keeps_the_previous_content(folder, step):
    path = folder.create("part", project_file("one"), step)
    save_project(path, project_file("two"), previous=project_file("one"))
    save_project(path, project_file("three"), previous=project_file("two"))
    assert folder.read("part").note == "three"
    assert project_versions.read_project((path / "project.previous.json").read_bytes()).note == "two"


def test_a_file_damaged_since_never_replaces_the_good_copy(folder, step):
    path = folder.create("part", project_file("one"), step)
    (path / "project.json").write_bytes(b"")
    save_project(path, project_file("two"), previous=project_file("one"))
    assert project_versions.read_project((path / "project.previous.json").read_bytes()).note == "one"


@pytest.fixture
def older(folder, step, monkeypatch) -> Path:
    """A project written by the previous version of the application."""
    path = folder.create("part", project_file(), step)
    (path / "project.json").write_bytes(VERSION_1)
    for module in (project_versions, project_folder):
        monkeypatch.setattr(module, "CURRENT_VERSION", 2)
    monkeypatch.setattr(project_versions, "UPGRADES", {1: lambda data: data | {"note": "upgraded"}})
    return path


def test_an_upgraded_project_keeps_its_older_file(folder, older):
    project = folder.read("part")
    assert _names(older) == ["model.step", "project.json"]  # reading writes nothing
    upgrade_project(older, project)
    assert (older / "project.v1.json").read_bytes() == VERSION_1
    assert folder.read("part") == project
    assert (project.schema_version, project.note) == (2, "upgraded")

    written = (older / "project.json").stat().st_mtime_ns
    upgrade_project(older, project)
    assert (older / "project.json").stat().st_mtime_ns == written


@pytest.mark.parametrize("failing_write", [1, 2])
def test_an_upgrade_that_cannot_be_written_changes_nothing(folder, older, monkeypatch, failing_write):
    project, writes = folder.read("part"), []

    def refuse(descriptor):
        writes.append(descriptor)
        if len(writes) == failing_write:
            raise OSError(errno.ENOSPC, "full")

    with monkeypatch.context() as patch:
        patch.setattr(os, "fsync", refuse)
        assert _code(lambda: upgrade_project(older, project)) == ("disk_full", 507)
    assert (older / "project.json").read_bytes() == VERSION_1
    upgrade_project(older, project)
    assert folder.read("part").schema_version == 2


def test_a_deleted_folder_is_not_made_again_by_a_save(folder, step):
    path = folder.create("part", project_file(), step)
    shutil.rmtree(path)
    save = lambda: save_project(path, project_file("late"), previous=project_file())  # noqa: E731
    assert _code(save) == ("project_folder_missing", 409)
    assert not path.exists()


@pytest.mark.parametrize(
    ("error", "code"),
    [
        (OSError(errno.ENOSPC, "full"), ("disk_full", 507)),
        (OSError(None, "full", None, 39), ("disk_full", 507)),
        (PermissionError(errno.EACCES, "refused"), ("project_not_saved", 409)),
    ],
)
def test_a_save_that_fails_says_why_and_loses_nothing(folder, step, monkeypatch, error, code):
    path = folder.create("part", project_file("one"), step)

    def refuse(descriptor):
        raise error

    with monkeypatch.context() as patch:
        patch.setattr(os, "fsync", refuse)
        assert _code(lambda: save_project(path, project_file("two"), previous=project_file("one"))) == code
    assert folder.read("part").note == "one"


def test_a_project_read_by_another_program_is_saved_as_soon_as_possible(folder, step, monkeypatch):
    path = folder.create("part", project_file("one"), step)
    reader = (path / "project.json").open("rb")
    threading.Timer(0.2, reader.close).start()
    save_project(path, project_file("two"), previous=project_file("one"))
    assert folder.read("part").note == "two"

    monkeypatch.setattr(files, "REPLACE_TIMEOUT_S", 0.1)
    with (path / "project.json").open("rb"):
        save = lambda: save_project(path, project_file("three"), previous=project_file("two"))  # noqa: E731
        assert _code(save) == ("project_not_saved", 409)


def test_a_hundred_projects_are_listed_quickly(folder, step):
    path = folder.create("part", project_file(), step)
    for number in range(99):
        shutil.copytree(path, folder.root / f"copy {number}")
    start = time.perf_counter()
    assert len(folder.list()) == 100
    assert time.perf_counter() - start < 0.5
