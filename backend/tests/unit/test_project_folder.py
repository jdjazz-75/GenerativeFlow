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
from app.core.windows import RecycleBinUnavailableError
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


@pytest.fixture
def missing_disk() -> Path:
    return next(disk for letter in "QRSTUVWXYZ" if not (disk := Path(f"{letter}:/")).exists())


def test_a_disk_that_is_not_there_is_not_taken_for_a_protection(missing_disk, step):
    folder = ProjectFolder(missing_disk / "projects")
    assert _code(lambda: folder.create("part", project_file(), step)) == ("projects_folder_unavailable", 409)


def test_a_place_that_does_not_exist_yet_has_no_project(folder):
    assert folder.list() == []
    assert not folder.root.exists()


def test_a_place_that_cannot_exist_yet_may_hide_projects(tmp_path, missing_disk):
    """The documents may be on a disk that is unplugged: never as if there were no project."""
    for parent in (missing_disk, missing_disk / "Documents", tmp_path / "Documents"):
        assert _code(ProjectFolder(parent / "GenerativeFlow").list) == ("projects_folder_unavailable", 409)
    (tmp_path / "Documents").mkdir()
    assert ProjectFolder(tmp_path / "Documents" / "GenerativeFlow").list() == []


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


def _content(path: Path) -> dict[str, bytes]:
    return {
        file.relative_to(path).as_posix(): file.read_bytes() for file in path.rglob("*") if file.is_file()
    }


def test_a_project_is_renamed_with_its_folder(folder, step):
    before = _content(folder.create("Équerre", project_file("note"), step))
    assert folder.rename("Équerre", "Support") == folder.root / "Support"
    assert _names(folder.root) == ["Support"]
    assert _content(folder.root / "Support") == before


def test_the_case_of_a_name_can_change_alone(folder, step):
    folder.create("équerre", project_file(), step)
    folder.rename("équerre", "Équerre")
    assert _names(folder.root) == ["Équerre"]
    folder.rename("Équerre", "Équerre")
    assert _names(folder.root) == ["Équerre"]


def test_an_accent_typed_in_two_ways_gives_the_same_name(folder, step):
    folder.create("Équerre", project_file(), step)
    folder.create("Bride", project_file(), step)
    apart = "E\u0301querre"  # the accent apart from its letter, as in a text copied from a Mac
    assert _code(lambda: folder.rename("Bride", apart)) == ("name_taken", 409)
    assert folder.rename("Bride", f"{apart} 2").name == "Équerre 2"
    assert _names(folder.root) == ["Équerre", "Équerre 2"]


def test_a_folder_named_on_a_mac_can_take_the_usual_accents(folder, step):
    (folder.create("Bride", project_file(), step)).rename(folder.root / "E\u0301querre")
    folder.rename("E\u0301querre", "Équerre")
    assert _names(folder.root) == ["Équerre"]


@pytest.mark.parametrize(
    ("name", "code"),
    [
        ("", "name_empty"),
        ("a/b", "name_character"),
        ("..\\Support", "name_character"),
        ("CON", "name_reserved"),
        ("essai.", "name_ending"),
        ("x" * 101, "name_too_long"),
        ("BRIDE", "name_taken"),
        ("notes.txt", "name_taken"),
    ],
)
def test_a_refused_name_changes_nothing(folder, step, name, code):
    folder.create("Équerre", project_file(), step)
    folder.create("Bride", project_file(), step)
    (folder.root / "Notes.txt").write_text("mine")
    refusal = _code(lambda: folder.rename("Équerre", name))
    assert refusal == (code, 409 if code == "name_taken" else 422)
    assert _names(folder.root) == ["Bride", "Notes.txt", "Équerre"]


def test_a_name_that_looks_like_an_unfinished_project_is_safe(folder, step):
    folder.create("Équerre", project_file(), step)
    folder.rename("Équerre", ".generativeflow-essai")
    folder.create("Bride", project_file(), step)  # which removes what a crash would have left
    assert {project.name for project in folder.list()} == {"Bride", ".generativeflow-essai"}


@pytest.fixture
def impatient(monkeypatch):
    monkeypatch.setattr(files, "REPLACE_TIMEOUT_S", 0.05)


def _deleted(folder: ProjectFolder, name: str) -> Path:
    target = folder.root.parent / "Corbeille" / name
    target.parent.mkdir(exist_ok=True)

    def throw(path: Path) -> None:
        path.rename(target)

    folder.delete(name, throw)
    return target


@pytest.mark.parametrize("action", ["rename", "delete"])
def test_a_folder_used_by_another_program_stays_whole(folder, step, impatient, action):
    path = folder.create("Équerre", project_file(), step)
    before = _content(path)
    actions = {
        "rename": lambda: folder.rename("Équerre", "Support"),
        "delete": lambda: _deleted(folder, "Équerre"),
    }
    with (path / "model.step").open("rb"):
        assert _code(actions[action]) == ("project_in_use", 409)
    assert _content(path) == before
    actions[action]()  # closed since
    assert "Équerre" not in _names(folder.root)


@pytest.mark.parametrize("action", ["rename", "duplicate", "delete"])
@pytest.mark.parametrize("name", ["Absent", "..", "Photos", "équerre"])
def test_only_a_project_of_the_folder_can_be_changed(folder, step, action, name):
    folder.create("Équerre", project_file(), step)
    (folder.root / "Photos").mkdir()
    (folder.root / "Photos" / "holidays.jpg").write_bytes(b"mine")
    actions = {
        "rename": lambda: folder.rename(name, "Support"),
        "duplicate": lambda: folder.duplicate(name),
        "delete": lambda: _deleted(folder, name),
    }
    assert _code(actions[action]) == ("project_not_found", 404)
    assert _names(folder.root) == ["Photos", "Équerre"]


def test_a_copy_is_complete_and_independent(folder, step):
    path = folder.create("Équerre", project_file("note"), step)
    save_project(path, project_file("later", day=2), previous=project_file("note"))
    (path / "results" / "first").mkdir(parents=True)
    (path / "results" / "first" / "mesh.bin").write_bytes(b"\x00\x01")
    (path / "results" / "empty").mkdir()
    (path / "à moi.txt").write_text("written by hand", encoding="utf-8")
    (path / "thumbnail.png").write_bytes(b"its picture")
    for name in ("project.tmp", "thumbnail.tmp"):
        (path / name).write_text("a save that did not end")
    original = _content(path)

    copy = folder.duplicate("Équerre")
    assert copy == folder.root / "Équerre (2)"
    assert _content(copy) == {name: text for name, text in original.items() if not name.endswith(".tmp")}
    assert (copy / "results" / "empty").is_dir()
    save_project(copy, project_file("other"), previous=project_file("later"))
    shutil.rmtree(copy / "results")
    assert _content(path) == original
    assert folder.duplicate("Équerre (2)").name == "Équerre (3)"
    assert folder.duplicate("Équerre").name == "Équerre (4)"


@pytest.mark.parametrize(
    ("damage", "code"),
    [("file", "project_damaged"), ("part", "project_damaged"), ("later", "project_too_recent")],
)
def test_a_project_that_cannot_be_read_is_not_copied_but_can_be_moved_away(folder, step, damage, code):
    path = folder.create("Équerre", project_file(), step)
    match damage:
        case "file":
            (path / "project.json").write_bytes(b"{")
        case "part":
            (path / "model.step").unlink()
        case "later":
            (path / "project.json").write_text('{"schema_version": 99}')
    before = _content(path)
    assert _code(lambda: folder.duplicate("Équerre")) == (code, 409)
    folder.rename("Équerre", "Abîmé")
    assert _names(folder.root) == ["Abîmé"]
    assert _content(_deleted(folder, "Abîmé")) == before


def test_a_copy_that_fails_leaves_nothing(folder, step, monkeypatch):
    path = folder.create("Équerre", project_file(), step)
    (path / "results").mkdir()
    (path / "results" / "mesh.bin").write_bytes(b"x")
    copy_to_disk = project_folder._copy_to_disk

    def full(source: Path, target: Path) -> None:
        if source.name == "mesh.bin":
            raise OSError(errno.ENOSPC, "no space left")
        copy_to_disk(source, target)

    monkeypatch.setattr(project_folder, "_copy_to_disk", full)
    assert _code(lambda: folder.duplicate("Équerre")) == ("disk_full", 507)
    assert _names(folder.root) == ["Équerre"]


def test_a_file_that_cannot_be_copied_is_explained(folder, step, monkeypatch):
    folder.create("Équerre", project_file(), step)

    def held(source: Path, target: Path) -> None:
        raise PermissionError(errno.EACCES, "held", str(source))

    monkeypatch.setattr(project_folder, "_copy_to_disk", held)
    assert _code(lambda: folder.duplicate("Équerre")) == ("project_in_use", 409)
    assert _names(folder.root) == ["Équerre"]


def test_a_deletion_without_a_recycle_bin_is_refused(folder, step):
    folder.create("Équerre", project_file(), step)

    def refuse(_: Path) -> None:
        raise RecycleBinUnavailableError

    assert _code(lambda: folder.delete("Équerre", refuse)) == ("recycle_bin_unavailable", 409)
    assert _names(folder.root) == ["Équerre"]


@pytest.mark.parametrize("action", ["rename", "delete"])
def test_a_protection_of_windows_is_recognised(folder, step, monkeypatch, action):
    """It answers that the folder is not found, although it is there."""
    folder.create("Équerre", project_file(), step)

    def blocked(*_: object) -> None:
        raise FileNotFoundError(errno.ENOENT, "not found", None, 2)

    if action == "rename":
        monkeypatch.setattr(Path, "rename", blocked)
    actions = {
        "rename": lambda: folder.rename("Équerre", "Support"),
        "delete": lambda: folder.delete("Équerre", blocked),
    }
    assert _code(actions[action]) == ("projects_folder_protected", 409)
