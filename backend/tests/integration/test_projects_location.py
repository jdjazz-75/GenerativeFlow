"""Where the projects are kept: chosen in the settings, for this installation."""

import errno
import json
import os
import threading
from pathlib import Path

import pytest

from app.core.config import Settings
from app.services.workspace import Workspace
from tests.support.importer import error_of


def _move(importer, folder: object):
    return importer.client.put(
        "/api/projects/location", json={"folder": None if folder is None else str(folder)}
    )


def _list(importer) -> dict:
    return importer.client.get("/api/projects").json()


def _content(root: Path) -> dict[str, bytes]:
    return {
        path.relative_to(root).as_posix(): path.read_bytes() for path in root.rglob("*") if path.is_file()
    }


def _written(importer) -> bytes | None:
    file = importer.server.settings.data_dir / "projects.json"
    return file.read_bytes() if file.exists() else None


@pytest.fixture
def elsewhere(importer, tmp_path):
    yield tmp_path / "Mes projets 3D"
    assert importer.close().status_code == 204
    assert _move(importer, None).status_code == 204


def test_another_place_has_its_own_projects_and_the_former_ones_do_not_move(importer, elsewhere):
    importer.part("bracket.step")
    assert importer.save(importer.project(), note="stays here").status_code == 200
    before, revision = _content(importer.projects_dir), importer.revision("project_revision")

    assert _move(importer, elsewhere).status_code == 204
    assert (importer.project(), importer.state()["part"]) == (None, None)
    assert importer.revision("project_revision") > revision
    listed = _list(importer)
    assert (listed["folder"], listed["is_default_folder"]) == (str(elsewhere), False)
    assert (listed["problem"], listed["projects"]) == (None, [])
    assert list(elsewhere.iterdir()) == []  # made for the occasion, and nothing left from the trial

    importer.part("fillets.step")
    assert (elsewhere / "fillets" / "model.step").is_file()
    assert _content(importer.projects_dir) == before

    there = _content(elsewhere)
    assert _move(importer, None).status_code == 204
    assert _list(importer)["is_default_folder"] is True
    assert set(importer.listed()) == {"bracket"}
    assert _content(elsewhere) == there


def test_a_path_copied_from_the_explorer_is_accepted(importer, elsewhere):
    assert _move(importer, f' "{elsewhere}\\" ').status_code == 204
    assert _list(importer)["folder"] == str(elsewhere)


def test_the_default_place_can_also_be_written_in_full(importer, elsewhere):
    assert _move(importer, elsewhere).status_code == 204
    assert _move(importer, importer.projects_dir).status_code == 204
    assert _list(importer)["is_default_folder"] is True


def test_the_same_place_leaves_the_project_open(importer):
    importer.part("bracket.step")
    opened = importer.project()
    assert _move(importer, importer.projects_dir).status_code == 204
    assert importer.project() == opened


@pytest.mark.parametrize("folder", ["", "Projets", "..\\Projets", "\\Projets", "C:Projets", "C:\\a\0b"])
def test_a_path_that_is_not_complete_is_refused(importer, folder):
    before = _list(importer)
    assert error_of(_move(importer, folder)) == (422, "projects_folder_relative")
    assert _list(importer) == before


@pytest.mark.parametrize("place", ["file", "below a file", "missing disk", "protected"])
def test_a_place_that_cannot_be_used_changes_nothing(importer, tmp_path, monkeypatch, place):
    importer.part("bracket.step")
    opened, part, before = importer.project(), importer.state(), _list(importer)
    written = _written(importer)
    (tmp_path / "file").write_text("", encoding="utf-8")
    missing_disk = next(f"{letter}:\\" for letter in "QRSTUVWXYZ" if not Path(f"{letter}:/").exists())
    folder = {
        "file": tmp_path / "file",
        "below a file": tmp_path / "file" / "projects",
        "missing disk": Path(missing_disk) / "projects",
        "protected": tmp_path,
    }[place]
    code = "projects_folder_unavailable"
    if place == "protected":
        code = "projects_folder_protected"

        def blocked(path, *args, **kwargs):
            raise FileNotFoundError(errno.ENOENT, "blocked", str(path), 2)

        monkeypatch.setattr(os, "mkdir", blocked)
    refused = _move(importer, folder)
    assert error_of(refused) == (409, code)
    assert refused.json()["params"] == {"folder": str(folder)}
    assert (importer.project(), importer.state(), _list(importer)) == (opened, part, before)
    assert _written(importer) == written


@pytest.fixture
def settings(tmp_path):
    return Settings(data_dir=tmp_path / "data")


def _workspace(settings) -> Workspace:
    return Workspace(settings, lambda: None)


def test_the_choice_is_kept_by_the_next_launch(settings, tmp_path):
    assert _workspace(settings).move(str(tmp_path / "chosen"))
    listed = _workspace(settings).projects()
    assert (listed.folder, listed.is_default_folder) == (str(tmp_path / "chosen"), False)
    assert _workspace(settings).move(None)
    assert _workspace(settings).projects().is_default_folder


def test_the_default_place_is_not_written_down(settings):
    """Windows may move the documents: the default place follows them."""
    _workspace(settings).move(str(settings.default_projects_dir))
    moved = Settings(data_dir=settings.data_dir, projects_dir=settings.data_dir / "moved")
    assert _workspace(moved).projects().folder == str(settings.data_dir / "moved")


@pytest.mark.parametrize(
    "content", [b"", b"{broken", b"\xff\xfe", b"[]", b"null", b'{"folder": 3}', b'{"folder": "x"}']
)
def test_an_unusable_file_gives_the_default_place_and_a_line_in_the_log(settings, caplog, content):
    settings.data_dir.mkdir()
    (settings.data_dir / "projects.json").write_bytes(content)
    assert _workspace(settings).projects().is_default_folder
    assert "projects.json" in caplog.text


def test_a_file_held_by_another_program_is_read_once_it_is_free(settings, tmp_path, monkeypatch):
    """An antivirus may hold it when Windows starts. The projects must not seem to be gone."""
    _workspace(settings).move(str(tmp_path / "chosen"))
    read, is_free = Path.read_bytes, threading.Event()

    def held(path: Path) -> bytes:
        if path.name == "projects.json" and not is_free.is_set():
            raise PermissionError(errno.EACCES, "held", str(path))
        return read(path)

    monkeypatch.setattr(Path, "read_bytes", held)
    timer = threading.Timer(0.1, is_free.set)
    timer.start()
    assert _workspace(settings).projects().folder == str(tmp_path / "chosen")
    timer.join()


def test_a_chosen_place_that_is_gone_is_explained_until_it_is_back(settings, tmp_path):
    """An unplugged disk, or a folder renamed by hand: never as if there were no project."""
    chosen = tmp_path / "chosen"
    _workspace(settings).move(str(chosen))
    chosen.rename(tmp_path / "away")
    workspace = _workspace(settings)
    listed = workspace.projects()
    assert (listed.problem, listed.projects) == ("projects_folder_unavailable", [])
    (tmp_path / "away").rename(chosen)
    assert workspace.projects().problem is None
    assert json.loads((settings.data_dir / "projects.json").read_text(encoding="utf-8")) == {
        "folder": str(chosen)
    }
