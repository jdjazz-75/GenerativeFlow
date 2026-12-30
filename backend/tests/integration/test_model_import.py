"""Import of a STEP file through the API, with the real worker process and the real kernel."""

import json
import struct
from dataclasses import replace

import httpx
import pytest

from app.core.config import Settings
from app.services import model_store
from tests.conftest import run_server

EMPTY = {"part": None, "choice": None}


@pytest.fixture(scope="module")
def shared(tmp_path_factory, parts):
    """One server for the tests that only import: loading the kernel takes a second."""
    folder = tmp_path_factory.mktemp("shared")
    settings = Settings(data_dir=folder / "data", frontend_dir=folder / "dist", compute_threads=3)
    with run_server(settings, {"import_step": "tests.support.jobs:scripted_import"}) as server:
        yield Importer(server, parts)


@pytest.fixture
def importer(shared):
    shared.drop_choice()
    return shared


class Importer:
    def __init__(self, server, parts):
        self.server, self.client, self.parts = server, server.client, parts

    def send(self, content: bytes, file_name: str) -> httpx.Response:
        return self.client.post("/api/model/import", params={"file_name": file_name}, content=content)

    def wait(self, response: httpx.Response) -> dict:
        assert response.status_code == 202, response.text
        return self.server.wait_job(response.json()["id"], timeout=30)

    def run(self, name: str) -> dict:
        return self.wait(self.send((self.parts / name).read_bytes(), name))

    def part(self, name: str) -> dict:
        assert self.run(name)["status"] == "succeeded"
        return self.state()["part"]

    def choice(self, name: str = "two_solids.step") -> dict:
        assert self.run(name)["status"] == "succeeded"
        return self.state()["choice"]

    def state(self) -> dict:
        return self.client.get("/api/model").json()

    def drop_choice(self) -> None:
        assert self.client.delete("/api/model/choice").status_code == 204

    def folders(self) -> set[str]:
        return {path.name for path in self.server.settings.session_dir.iterdir()}

    def revision(self) -> int:
        with self.client.stream("GET", "/api/events") as events:
            for line in events.iter_lines():
                if line.startswith("data:"):
                    return json.loads(line.removeprefix("data:"))["model_revision"]
        raise AssertionError("no event")


def _error(response: httpx.Response) -> tuple[int, str]:
    return response.status_code, response.json()["code"]


def test_a_part_is_imported_with_its_mesh(importer):
    before = importer.revision()
    job = importer.run("drilled_block.step")
    assert (job["kind"], job["status"], job["result"]) == ("import_step", "succeeded", {"outcome": "part"})
    state = importer.state()
    part = state["part"]
    assert state["choice"] is None
    assert part["file_name"] == "drilled_block.step"
    assert part["unit"] == "mm"
    assert part["is_size_doubtful"] is part["has_ignored_shapes"] is False
    assert len(part["holes"]) >= 4
    assert importer.revision() > before
    assert importer.folders() == {part["id"]}

    response = importer.client.get(f"/api/model/meshes/{part['id']}")
    assert response.headers["content-type"] == "application/octet-stream"
    assert "immutable" in response.headers["cache-control"]
    assert response.content[:4] == b"GFM1"
    last = part["faces"][-1]["mesh"]
    vertices, triangles = struct.unpack_from("<2I", response.content, 4)
    assert last["first_vertex"] + last["vertex_count"] == vertices
    assert last["first_triangle"] + last["triangle_count"] == triangles


def test_a_new_part_replaces_the_previous_one(importer):
    first = importer.part("bracket.step")
    second = importer.part("fillets.step")
    assert first["id"] != second["id"]
    assert importer.folders() == {second["id"]}
    assert _error(importer.client.get(f"/api/model/meshes/{first['id']}")) == (404, "model_changed")


@pytest.mark.parametrize(
    ("file_name", "code"),
    [
        ("part.stl", "mesh_format"),
        ("part.OBJ", "mesh_format"),
        ("part.3mf", "mesh_format"),
        ("part.f3d", "unsupported_format"),
        ("part", "unsupported_format"),
        ("part.step.exe", "unsupported_format"),
    ],
)
def test_other_formats_are_refused(importer, file_name, code):
    part = importer.part("bracket.step")
    assert _error(importer.send(b"anything", file_name)) == (415, code)
    assert importer.state()["part"] == part
    assert importer.folders() == {part["id"]}


def test_a_refused_file_is_received_to_its_end(importer):
    """Otherwise the browser reports a lost connection instead of the reason."""
    assert _error(importer.send(bytes(30_000_000), "part.stl")) == (415, "mesh_format")


def test_a_file_name_never_leads_out_of_the_session(importer):
    content = (importer.parts / "bracket.step").read_bytes()
    assert importer.wait(importer.send(content, "..\\..\\my part.STP"))["status"] == "succeeded"
    assert importer.state()["part"]["file_name"] == "my part.STP"


def test_a_file_that_is_too_large_is_refused(importer, monkeypatch):
    monkeypatch.setattr(model_store, "MAX_FILE_MB", 1)
    before = importer.folders()
    response = importer.send(bytes(1_500_000), "part.step")
    assert _error(response) == (413, "file_too_large")
    assert response.json()["params"] == {"limit_mb": 1}
    assert importer.folders() == before


@pytest.mark.parametrize(
    ("name", "code"),
    [
        ("text.step", "step_unreadable"),
        ("empty.step", "step_unreadable"),
        ("truncated.step", "step_unreadable"),
        ("open_shell.step", "no_closed_solid"),
        ("lost_circle.step", "step_unreadable"),
        ("reversed_circle.step", "step_unreadable"),
    ],
)
def test_a_bad_file_is_explained_and_changes_nothing(importer, name, code):
    part = importer.part("bracket.step")
    revision = importer.revision()
    job = importer.run(name)
    assert (job["status"], job["error"]["code"]) == ("failed", code)
    assert importer.state()["part"] == part
    assert importer.revision() == revision
    assert importer.folders() == {part["id"]}
    assert importer.part("fillets.step")["file_name"] == "fillets.step"


def test_a_crash_of_the_kernel_changes_nothing(importer):
    part = importer.part("bracket.step")
    job = importer.wait(importer.send(b"crashing", "part.step"))
    assert (job["status"], job["error"]["code"]) == ("failed", "worker_crashed")
    assert importer.state()["part"] == part
    assert importer.folders() == {part["id"]}


def test_a_missing_description_is_a_failure_not_a_success(importer):
    part = importer.part("bracket.step")
    job = importer.wait(importer.send(b"nothing", "part.step"))
    assert (job["status"], job["error"]["code"]) == ("failed", "job_failed")
    assert importer.state()["part"] == part
    assert importer.folders() == {part["id"]}


def test_a_cancelled_import_changes_nothing_and_blocks_the_others_meanwhile(importer):
    part = importer.part("bracket.step")
    job = importer.send(b"slow", "part.step").json()
    importer.server.wait_job(job["id"], "running")
    content = (importer.parts / "bracket.step").read_bytes()
    assert _error(importer.send(content, "other.step")) == (409, "job_busy")
    correction = {"part_id": part["id"], "unit": "inch"}
    assert _error(importer.client.post("/api/model/unit", json=correction)) == (409, "job_busy")
    assert importer.client.get(f"/api/model/meshes/{part['id']}").status_code == 200
    importer.client.post(f"/api/jobs/{job['id']}/cancel")
    assert importer.server.wait_job(job["id"])["status"] == "cancelled"
    assert importer.state()["part"] == part
    assert importer.folders() == {part["id"]}


def test_one_solid_among_several_is_chosen(importer):
    previous = importer.part("bracket.step")
    choice = importer.choice()
    assert importer.state()["part"] == previous
    volumes = [solid["volume_mm3"] for solid in choice["solids"]]
    assert volumes == sorted(volumes, reverse=True)
    assert importer.client.get(f"/api/model/meshes/{choice['id']}").content[:4] == b"GFM1"

    wanted = choice["solids"][-1]
    selection = {"choice_id": choice["id"], "index": wanted["index"]}
    assert importer.wait(importer.client.post("/api/model/solid", json=selection))["status"] == "succeeded"
    state = importer.state()
    assert state["choice"] is None
    assert state["part"]["file_name"] == "two_solids.step"
    assert state["part"]["volume_mm3"] == pytest.approx(wanted["volume_mm3"])
    assert state["part"]["size_mm"] == pytest.approx(wanted["size_mm"])
    assert importer.folders() == {state["part"]["id"]}


def test_giving_up_a_choice_keeps_the_part(importer):
    part = importer.part("bracket.step")
    choice = importer.choice()
    revision = importer.revision()
    importer.drop_choice()
    assert importer.state() == {"part": part, "choice": None}
    assert importer.revision() > revision
    assert importer.folders() == {part["id"]}
    importer.drop_choice()
    selection = {"choice_id": choice["id"], "index": 0}
    assert _error(importer.client.post("/api/model/solid", json=selection)) == (409, "model_changed")


def test_an_unknown_solid_is_refused(importer):
    choice = importer.choice()
    selection = {"choice_id": choice["id"], "index": 7}
    assert _error(importer.client.post("/api/model/solid", json=selection)) == (422, "invalid_request")
    assert importer.state()["choice"] == choice


def test_a_new_file_replaces_a_pending_choice(importer):
    importer.choice()
    other = importer.choice("nested_assembly.step")
    assert importer.state()["choice"]["file_name"] == "nested_assembly.step"
    part = importer.part("bracket.step")
    assert importer.state() == {"part": part, "choice": None}
    assert other["id"] not in importer.folders()


@pytest.mark.parametrize("name", ["huge.step", "tiny.step"])
def test_a_doubtful_size_is_reported(importer, name):
    assert importer.part(name)["is_size_doubtful"] is True


def test_the_unit_is_corrected_without_the_file(importer):
    part = importer.part("tiny.step")
    correction = {"part_id": part["id"], "unit": "inch"}
    assert importer.wait(importer.client.post("/api/model/unit", json=correction))["status"] == "succeeded"
    corrected = importer.state()["part"]
    assert corrected["unit"] == "inch"
    assert corrected["is_size_doubtful"] is False
    assert corrected["size_mm"] == pytest.approx([25.4 * size for size in part["size_mm"]])
    assert corrected["file_name"] == part["file_name"]
    assert _error(importer.client.post("/api/model/unit", json=correction)) == (409, "model_changed")


def test_the_unit_correction_keeps_the_chosen_solid(importer):
    choice = importer.choice()
    wanted = choice["solids"][-1]
    selection = {"choice_id": choice["id"], "index": wanted["index"]}
    importer.wait(importer.client.post("/api/model/solid", json=selection))
    correction = {"part_id": importer.state()["part"]["id"], "unit": "cm"}
    importer.wait(importer.client.post("/api/model/unit", json=correction))
    part = importer.state()["part"]
    assert part["size_mm"] == pytest.approx([10 * size for size in wanted["size_mm"]])


@pytest.mark.parametrize("unit", ["foot", "parsec"])
def test_only_the_offered_units_are_accepted(importer, unit):
    correction = {"part_id": importer.part("bracket.step")["id"], "unit": unit}
    assert _error(importer.client.post("/api/model/unit", json=correction)) == (422, "invalid_request")


def test_an_import_cannot_be_started_as_a_plain_job(importer):
    response = importer.client.post("/api/jobs", json={"kind": "import_step"})
    assert _error(response) == (422, "invalid_request")


def test_the_session_is_emptied_at_each_start(start_server, settings, parts):
    leftover = settings.session_dir / "old" / "mesh.bin"
    leftover.parent.mkdir(parents=True)
    leftover.write_bytes(b"old")
    server = start_server(custom_settings=replace(settings))
    assert not leftover.exists()
    assert server.client.get("/api/model").json() == EMPTY
