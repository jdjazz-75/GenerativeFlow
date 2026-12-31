"""Projects renamed, duplicated and deleted, open or not."""

import json
import shutil

import pytest

from app.core import files, windows
from app.core.config import Settings
from tests.support.importer import error_of


def _post(importer, action: str, **body: str):
    return importer.client.post(f"/api/projects/{action}", json=body)


def _files(folder) -> dict[str, bytes]:
    return {
        path.relative_to(folder).as_posix(): path.read_bytes() for path in folder.rglob("*") if path.is_file()
    }


@pytest.fixture
def recycled(importer):
    folder = importer.server.settings.recycled_dir
    shutil.rmtree(folder, ignore_errors=True)
    return folder


@pytest.fixture
def busy(importer):
    """A reading that waits to be cancelled."""
    job = importer.send(b"slow", "waiting.step").json()
    importer.server.wait_job(job["id"], "running")
    yield
    importer.client.post(f"/api/jobs/{job['id']}/cancel")
    importer.server.wait_job(job["id"])


def test_the_open_project_is_renamed_and_goes_on(importer):
    importer.part("bracket.step")
    before, part, revision = importer.project(), importer.state(), importer.revision("project_revision")
    assert _post(importer, "rename", name="bracket", new_name="Équerre").status_code == 204
    after = importer.project()
    assert after == before | {
        "name": "Équerre"
    }  # same opening, same revision: nothing written meanwhile is lost
    assert importer.state() == part
    assert importer.revision("project_revision") > revision

    assert importer.save(after, note="after").status_code == 200
    assert set(importer.listed()) == {"Équerre"}
    assert importer.listed()["Équerre"]["note"] == "after"
    assert not (importer.projects_dir / "bracket").exists()


def test_a_closed_project_is_renamed_and_a_refusal_says_why(importer):
    importer.part("bracket.step")
    importer.part("fillets.step")
    opened = importer.project()
    assert _post(importer, "rename", name="bracket", new_name="Équerre").status_code == 204
    assert importer.project() == opened
    assert set(importer.listed()) == {"Équerre", "fillets"}

    refused = _post(importer, "rename", name="Équerre", new_name="a/b")
    assert (error_of(refused), refused.json()["params"]) == ((422, "name_character"), {"character": "/"})
    taken = _post(importer, "rename", name="Équerre", new_name="FILLETS")
    assert (error_of(taken), taken.json()["params"]) == ((409, "name_taken"), {"name": "FILLETS"})
    missing = _post(importer, "rename", name="bracket", new_name="x")
    assert error_of(missing) == (404, "project_not_found")
    assert set(importer.listed()) == {"Équerre", "fillets"}


def test_a_copy_opens_with_the_same_content_and_the_open_project_stays(importer):
    importer.part("bracket.step")
    assert importer.save(importer.project(), note="copied").status_code == 200
    opened, part, revision = (
        importer.project(),
        importer.state()["part"],
        importer.revision("project_revision"),
    )
    copy = _post(importer, "duplicate", name="bracket")
    assert (copy.status_code, copy.json()) == (200, {"name": "bracket (2)"})
    assert importer.project() == opened
    assert importer.revision("project_revision") > revision
    root = importer.projects_dir
    assert _files(root / "bracket (2)") == _files(root / "bracket")

    assert importer.open("bracket (2)")["status"] == "succeeded"
    assert importer.project()["content"] == opened["content"]
    assert importer.state()["part"]["size_mm"] == part["size_mm"]
    assert importer.save(importer.project(), note="changed").status_code == 200
    assert json.loads((root / "bracket" / "project.json").read_text("utf-8"))["note"] == "copied"


def test_the_open_project_is_closed_when_it_is_deleted(importer, recycled):
    importer.part("bracket.step")
    before = _files(importer.projects_dir / "bracket")
    assert _post(importer, "delete", name="bracket").status_code == 204
    assert (importer.project(), importer.state()["part"], importer.listed()) == (None, None, {})
    assert importer.folders() == set()
    (thrown,) = recycled.iterdir()
    assert _files(thrown) == before


def test_another_project_is_deleted_without_closing_the_open_one(importer, recycled):
    importer.part("bracket.step")
    importer.part("fillets.step")
    opened, part = importer.project(), importer.state()
    for _ in range(2):  # the same name twice, as in the real recycle bin
        assert _post(importer, "delete", name="bracket").status_code == 204
        shutil.copytree(importer.projects_dir / "fillets", importer.projects_dir / "bracket")
    assert (importer.project(), importer.state()) == (opened, part)
    assert len(list(recycled.iterdir())) == 2


def test_a_deletion_that_fails_changes_nothing(importer, recycled, monkeypatch):
    importer.part("bracket.step")
    opened, part = importer.project(), importer.state()
    monkeypatch.setattr(files, "REPLACE_TIMEOUT_S", 0.05)
    with (importer.projects_dir / "bracket" / "model.step").open("rb"):
        assert error_of(_post(importer, "delete", name="bracket")) == (409, "project_in_use")
        assert error_of(_post(importer, "rename", name="bracket", new_name="x")) == (409, "project_in_use")
    assert (importer.project(), importer.state()) == (opened, part)
    assert importer.save(opened, note="still open").status_code == 200
    assert not recycled.exists() or list(recycled.iterdir()) == []


def test_nothing_moves_during_a_job_but_a_copy_can_be_made(importer, recycled, request):
    importer.part("bracket.step")
    request.getfixturevalue("busy")
    assert error_of(_post(importer, "rename", name="bracket", new_name="x")) == (409, "job_busy")
    assert error_of(_post(importer, "delete", name="bracket")) == (409, "job_busy")
    assert _post(importer, "duplicate", name="bracket").json() == {"name": "bracket (2)"}
    assert set(importer.listed()) == {"bracket", "bracket (2)"}


def test_the_installed_application_asks_windows(tmp_path, monkeypatch):
    from app.services.workspace import Workspace

    asked = []
    monkeypatch.setattr(windows, "recycle", lambda path: asked.append(path) or shutil.rmtree(path))
    workspace = Workspace(Settings(data_dir=tmp_path, uses_recycle_bin=True), lambda: None)
    project = tmp_path / "projects" / "Équerre"
    project.mkdir(parents=True)
    (project / "project.json").write_text("{}")
    assert workspace.delete("Équerre") is False
    assert asked == [project]
