"""Projects through the API, from the import to the next session, with the real worker process."""

import json
import shutil
import struct
from pathlib import Path

import pytest

from app.services import project_folder
from tests.support.importer import error_of

FIXTURES = Path(__file__).parents[1] / "fixtures"
VERSION_1 = (FIXTURES / "project_v1.json").read_bytes()
VERSION_2 = (FIXTURES / "project_v2.json").read_bytes()


def _created(importer, name="bracket.step") -> dict:
    importer.part(name)
    return importer.project()


def _file(importer, name: str) -> dict:
    return json.loads((importer.projects_dir / name / "project.json").read_text(encoding="utf-8"))


def _files(importer) -> dict[str, bytes]:
    root = importer.projects_dir
    return {
        path.relative_to(root).as_posix(): path.read_bytes() for path in root.rglob("*") if path.is_file()
    }


def _shape(importer) -> tuple:
    """What the user sees of the part, but its identity."""
    part = dict(importer.state()["part"])
    mesh = importer.client.get(f"/api/model/meshes/{part.pop('id')}").content
    return part, struct.unpack_from("<2I", mesh, 4), mesh


def test_an_import_creates_a_project_and_opens_it(importer):
    assert importer.project() is None
    assert importer.listed() == {}
    before = importer.revision("project_revision")
    project = _created(importer)
    assert importer.revision("project_revision") > before
    assert (project["name"], project["revision"]) == ("bracket", 0)
    assert project["content"]["note"] == ""
    [study] = project["content"]["studies"]
    assert project["content"]["active_study_id"] == study["id"]
    assert (study["name"], study["material"]["name"], study["target_mass_percent"]) == (None, "PLA", 30)
    assert [case["loads"] for case in study["load_cases"]] == [[]]

    folder = importer.projects_dir / "bracket"
    assert (folder / "model.step").read_bytes() == (importer.parts / "bracket.step").read_bytes()
    assert _file(importer, "bracket")["model"] == {
        "file_name": "bracket.step",
        "solid_index": None,
        "unit": None,
    }
    assert importer.listed()["bracket"]["state"] == "ready"


def test_each_import_has_its_own_project(importer):
    first = _created(importer)
    assert importer.save(first, note="the first one").status_code == 200
    before = _files(importer)
    second = _created(importer)
    third = _created(importer, "fillets.step")
    assert [second["name"], third["name"]] == ["bracket (2)", "fillets"]
    assert len({first["id"], second["id"], third["id"]}) == 3
    assert before.items() <= _files(importer).items()


def test_a_name_windows_refuses_is_corrected(importer):
    content = (importer.parts / "bracket.step").read_bytes()
    assert importer.wait(importer.send(content, "CON.step"))["status"] == "succeeded"
    name = importer.project()["name"]
    assert name != "CON"
    assert importer.open(name)["status"] == "succeeded"


@pytest.mark.parametrize("ending", ["refused", "failed", "cancelled", "choice"])
def test_no_project_without_a_part(importer, ending):
    opened = _created(importer)
    before = _files(importer)
    if ending == "refused":
        assert error_of(importer.send(b"anything", "part.stl")) == (415, "mesh_format")
    elif ending == "failed":
        assert importer.run("truncated.step")["status"] == "failed"
    elif ending == "cancelled":
        job = importer.send(b"slow", "part.step").json()
        importer.client.post(f"/api/jobs/{job['id']}/cancel")
        assert importer.server.wait_job(job["id"])["status"] == "cancelled"
    else:
        importer.choice()
        importer.drop_choice()
    assert importer.project() == opened
    assert _files(importer) == before


def test_a_project_gives_back_the_part_the_user_saw(importer):
    """The chosen solid, the corrected unit, the faces and the holes. The original file is not needed."""
    choice = importer.choice()
    selection = {"choice_id": choice["id"], "index": choice["solids"][-1]["index"]}
    assert importer.wait(importer.client.post("/api/model/solid", json=selection))["status"] == "succeeded"
    project = importer.project()
    correction = {"part_id": importer.state()["part"]["id"], "unit": "cm"}
    assert importer.wait(importer.client.post("/api/model/unit", json=correction))["status"] == "succeeded"
    part_id = importer.state()["part"]["id"]
    assert importer.project() == project | {"part_id": part_id}  # still the same project
    assert _file(importer, "two_solids")["model"] == {
        "file_name": "two_solids.step",
        "solid_index": selection["index"],
        "unit": "cm",
    }
    seen = _shape(importer)

    importer.close()
    assert importer.state() == {"part": None, "choice": None}
    job = importer.open("two_solids")
    assert (job["kind"], job["status"]) == ("open_project", "succeeded")
    assert importer.project()["id"] != project["id"]
    assert importer.project()["content"] == project["content"]
    assert _shape(importer) == seen


def test_faces_and_holes_are_the_same_after_opening(importer):
    _created(importer, "drilled_block.step")
    seen = _shape(importer)
    assert len(seen[0]["holes"]) >= 4
    _created(importer)
    assert importer.open("drilled_block")["status"] == "succeeded"
    assert _shape(importer) == seen


def test_a_folder_copied_by_hand_is_a_project(importer):
    importer.save(_created(importer), note="copied")
    importer.close()
    copy = importer.projects_dir.parent / "elsewhere"
    shutil.move(importer.projects_dir / "bracket", copy)
    assert importer.listed() == {}
    shutil.move(copy, importer.projects_dir / "from another PC")
    assert list(importer.listed()) == ["from another PC"]
    assert importer.open("from another PC")["status"] == "succeeded"
    project = importer.project()
    assert (project["name"], project["content"]["note"]) == ("from another PC", "copied")


@pytest.mark.parametrize(
    ("step", "ending", "code"),
    [
        (b"ISO-10303-21;", "failed", "step_unreadable"),
        (
            "two_solids.step",
            "failed",
            "step_unreadable",
        ),  # replaced by hand
        (b"slow", "cancelled", None),
    ],
)
def test_an_opening_that_does_not_end_keeps_the_previous_project(importer, step, ending, code):
    _created(importer, "fillets.step")
    opened, part = _created(importer), importer.state()
    content = step if isinstance(step, bytes) else (importer.parts / step).read_bytes()
    (importer.projects_dir / "fillets" / "model.step").write_bytes(content)
    before = _files(importer)
    job = importer.client.post("/api/projects/open", json={"name": "fillets"}).json()
    if ending == "cancelled":
        importer.server.wait_job(job["id"], "running")
        importer.client.post(f"/api/jobs/{job['id']}/cancel")
    job = importer.server.wait_job(job["id"], timeout=30)
    assert (job["status"], (job["error"] or {"code": None})["code"]) == (ending, code)
    assert (importer.project(), importer.state()) == (opened, part)
    assert _files(importer) == before
    assert importer.folders() == {part["part"]["id"]}


def test_a_project_that_cannot_be_read_is_refused_at_once(importer):
    for name in ("fillets.step", "tiny.step", "huge.step"):
        importer.part(name)
    opened = _created(importer)
    (importer.projects_dir / "fillets" / "project.json").write_bytes(b"{")
    (importer.projects_dir / "tiny" / "model.step").unlink()
    (importer.projects_dir / "huge" / "project.json").write_text('{"schema_version": 99}', encoding="utf-8")
    assert {name: project["state"] for name, project in importer.listed().items()} == {
        "bracket": "ready",
        "fillets": "unreadable",
        "tiny": "part_missing",
        "huge": "too_recent",
    }
    refusals = {
        "fillets": (409, "project_damaged"),
        "tiny": (409, "project_damaged"),
        "huge": (409, "project_too_recent"),
        "unknown": (404, "project_not_found"),
        "..": (404, "project_not_found"),
        "..\\projects\\bracket": (404, "project_not_found"),
    }
    for name, refusal in refusals.items():
        assert error_of(importer.client.post("/api/projects/open", json={"name": name})) == refusal
    assert importer.project() == opened


def test_closing_keeps_everything_on_the_disk(importer):
    project = _created(importer)
    importer.save(project, note="kept")
    before = _files(importer)
    revision = importer.revision("project_revision")
    assert importer.close().status_code == 204
    assert importer.project() is None
    assert importer.revision("project_revision") > revision
    assert importer.folders() == set()
    assert _files(importer) == before
    assert importer.close().status_code == 204  # nothing left to close
    assert error_of(importer.save(project, note="late")) == (409, "project_changed")


def test_the_project_stays_open_during_a_job(importer):
    opened = _created(importer)
    job = importer.send(b"slow", "part.step").json()
    importer.server.wait_job(job["id"], "running")
    assert error_of(importer.close()) == (409, "job_busy")
    move = {"folder": str(importer.projects_dir.parent / "elsewhere")}
    assert error_of(importer.client.put("/api/projects/location", json=move)) == (409, "job_busy")
    assert error_of(importer.client.post("/api/projects/open", json={"name": "bracket"})) == (409, "job_busy")
    saved = importer.save(opened, note="written meanwhile")
    assert saved.status_code == 200
    importer.client.post(f"/api/jobs/{job['id']}/cancel")
    importer.server.wait_job(job["id"])
    assert importer.project() == saved.json()


def test_the_content_is_saved_with_its_revision(importer):
    project = _created(importer)
    content = json.loads(VERSION_2)
    studies = {"studies": content["studies"], "active_study_id": content["active_study_id"]}
    before = importer.revision("project_revision")
    saved = importer.save(project, note="Équerre du garage", **studies).json()
    assert importer.revision("project_revision") > before
    assert (saved["id"], saved["revision"]) == (project["id"], 1)
    assert importer.project() == saved
    written = _file(importer, "bracket")
    assert written["note"] == "Équerre du garage"
    assert {name: written[name] for name in studies} == studies
    assert importer.listed()["bracket"]["note"] == "Équerre du garage"

    assert error_of(importer.save(project, note="from a late page")) == (409, "project_changed")
    assert _file(importer, "bracket") == written


def test_the_same_content_is_not_written_again(importer):
    project = _created(importer)
    before = _files(importer)
    assert importer.save(project).json() == project
    assert _files(importer) == before


def test_a_note_that_is_too_long_is_refused(importer):
    project = _created(importer)
    assert importer.save(project, note="n" * 2000).status_code == 200
    assert importer.save(importer.project(), note="n" * 2001).status_code == 422


def test_what_is_written_while_a_part_is_read_again_is_kept(importer):
    """The unit is saved with the content written in the meantime, and the other way round."""
    project = _created(importer, "tiny.step")
    correction = {"part_id": importer.state()["part"]["id"], "unit": "inch"}
    response = importer.client.post("/api/model/unit", json=correction)
    saved = importer.save(project, note="meanwhile")
    assert importer.wait(response)["status"] == "succeeded"
    assert importer.project() == saved.json() | {"part_id": importer.state()["part"]["id"]}
    assert importer.save(saved.json(), note="and after").status_code == 200
    written = _file(importer, "tiny")
    assert (written["note"], written["model"]["unit"]) == ("and after", "inch")


def test_opening_the_open_project_again_keeps_what_is_written_meanwhile(importer):
    project = _created(importer)
    response = importer.client.post("/api/projects/open", json={"name": "bracket"})
    assert importer.save(project, note="meanwhile").status_code == 200
    assert importer.wait(response)["status"] == "succeeded"
    assert importer.project()["content"]["note"] == "meanwhile"


def test_a_folder_deleted_by_hand_is_explained(importer):
    project = _created(importer)
    shutil.rmtree(importer.projects_dir / "bracket")
    assert error_of(importer.save(project, note="lost?")) == (409, "project_folder_missing")
    assert importer.project() == project
    assert importer.listed() == {}
    assert not (importer.projects_dir / "bracket").exists()

    correction = {"part_id": importer.state()["part"]["id"], "unit": "inch"}
    job = importer.wait(importer.client.post("/api/model/unit", json=correction))
    assert (job["status"], job["error"]["code"]) == ("failed", "project_folder_missing")


def test_a_full_disk_leaves_the_previous_project(importer, monkeypatch):
    opened, part = _created(importer), importer.state()
    before = _files(importer)

    def full(*args):
        raise OSError(28, "full")

    monkeypatch.setattr(project_folder, "_copy_to_disk", full)
    job = importer.run("fillets.step")
    assert (job["status"], job["error"]["code"]) == ("failed", "disk_full")
    assert (importer.project(), importer.state()) == (opened, part)
    assert _files(importer) == before
    assert importer.folders() == {part["part"]["id"]}


def test_a_projects_folder_that_cannot_be_used_is_explained(importer):
    importer.projects_dir.write_text("a file where a folder is expected", encoding="utf-8")
    try:
        listed = importer.client.get("/api/projects").json()
        assert (listed["problem"], listed["projects"]) == ("projects_folder_unavailable", [])
        assert listed["folder"] == str(importer.projects_dir)
        job = importer.run("bracket.step")
        assert (job["status"], job["error"]["code"]) == ("failed", "projects_folder_unavailable")
        assert importer.project() is None
        shown = importer.client.post("/api/projects/show", json={"name": None})
        assert error_of(shown) == (409, "projects_folder_unavailable")
    finally:
        importer.projects_dir.unlink()


def test_a_project_of_version_1_is_upgraded_once_it_is_open(importer):
    _created(importer, "inches.step")
    importer.close()
    older = json.loads(VERSION_1)
    older["model"] = _file(importer, "inches")["model"]
    older["study"]["material"]["name"] = "PLA carbone"
    content = json.dumps(older).encode()
    (importer.projects_dir / "inches" / "project.json").write_bytes(content)
    before = _files(importer)
    assert importer.listed()["inches"]["note"] == older["note"]
    assert _files(importer) == before  # only listed

    assert importer.open("inches")["status"] == "succeeded"
    [study] = importer.project()["content"]["studies"]
    assert (study["material"], study["supports"]) == (older["study"]["material"], [])
    assert _file(importer, "inches")["schema_version"] == 2
    assert (importer.projects_dir / "inches" / "project.v1.json").read_bytes() == content


def test_obstacles_keep_their_place_when_the_unit_changes(importer):
    """Faces, thicknesses and forces do not change: only what is placed by its coordinates."""
    study, active = json.loads(VERSION_2)["studies"]
    studies = {"studies": [study, active], "active_study_id": active["id"]}
    project = importer.save(_created(importer), **studies).json()
    correction = {"part_id": project["part_id"], "unit": "inch"}
    assert importer.wait(importer.client.post("/api/model/unit", json=correction))["status"] == "succeeded"

    changed = importer.project()
    cylinder, box = changed["content"]["studies"][0]["obstacles"]
    assert (cylinder["offset_mm"], cylinder["diameter_mm"], cylinder["length_mm"]) == pytest.approx(
        (-1.5 * 25.4, 254, 60 * 25.4)
    )
    assert box["center_mm"] == pytest.approx([30 * 25.4, 0, 20 * 25.4])
    assert box["size_mm"] == pytest.approx([254, 40 * 25.4, 5 * 25.4])
    assert changed["content"]["studies"][0] | {"obstacles": study["obstacles"]} == study
    assert changed["content"]["studies"][1] == active
    assert changed["revision"] == project["revision"] + 1  # the pages must take the new places
    assert error_of(importer.save(project, note="late")) == (409, "project_changed")

    importer.close()
    assert importer.open("bracket")["status"] == "succeeded"
    assert importer.project()["content"] == changed["content"]


def test_the_folder_of_a_project_is_shown(importer, monkeypatch):
    shown = []
    monkeypatch.setattr("app.api.projects.os.startfile", shown.append)
    show = "/api/projects/show"
    assert importer.client.post(show, json={"name": None}).status_code == 204  # made for the occasion
    _created(importer)
    assert importer.client.post(show, json={"name": "bracket"}).status_code == 204
    assert shown == [importer.projects_dir, importer.projects_dir / "bracket"]
    assert error_of(importer.client.post(show, json={"name": "..\\.."})) == (404, "project_not_found")
    elsewhere = {"Origin": "http://example.com"}
    assert importer.client.post(show, json={"name": None}, headers=elsewhere).status_code == 403
    assert len(shown) == 2


def test_an_opening_cannot_be_started_as_a_plain_job(importer):
    response = importer.client.post("/api/jobs", json={"kind": "open_project"})
    assert error_of(response) == (422, "invalid_request")
