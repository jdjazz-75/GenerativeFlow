"""The analyses of a project, from the click to the next session, in the real worker process.

The computation itself is replaced, but in the last tests: it has its own in tests/validation.
"""

import copy
import json
import shutil
import time

import pytest

from app.core.config import Settings
from app.services import project_folder, qualities
from app.services.analysis_folder import read_analyses
from tests.conftest import run_server
from tests.integration.test_study_checks import sound_study
from tests.support.importer import Importer, error_of
from tests.support.surfaces import shared_content

ADDRESS = "/api/analyses"
SLOW, CRASH, NO_MEMORY, NO_ROOM = 1, 2, 3, 4
"""Forces that ask for something else than a result: see tests/support/jobs.py."""


class Analyst:
    """Does what the interface does in the step « Solve »."""

    def __init__(self, importer: Importer) -> None:
        self.importer, self.client = importer, importer.client
        self.study = None

    def prepare(self, name: str = "bracket.step") -> dict:
        """A project with a study that is ready."""
        self.study = sound_study(self.importer.part(name))
        self.save([self.study])
        return self.study

    def save(self, studies: list[dict], **content: object) -> None:
        content = {"studies": studies, "active_study_id": studies[0]["id"]} | content
        response = self.importer.save(self.importer.project(), **content)
        assert response.status_code == 200, response.text

    def start(self, study: dict | None = None, **changes: object):
        part = self.importer.state()["part"]
        body = {"part_id": part["id"], "study": study or self.study, "quality": "standard"} | changes
        return self.client.post(ADDRESS, json=body)

    def run(self, study: dict | None = None, **changes: object) -> dict:
        return self.importer.wait(self.start(study, **changes))

    def analysed(self, study: dict | None = None) -> dict:
        """The analysis of a study, which must work."""
        job = self.run(study)
        assert job["status"] == "succeeded", job
        wanted = (study or self.study)["id"]
        [found] = [one for one in self.list() if one["study"]["id"] == wanted]
        return found

    def list(self) -> list[dict]:
        return self.client.get(ADDRESS).json()

    def qualities(self) -> dict[str, dict]:
        return {one["quality"]: one for one in self.client.get(f"{ADDRESS}/qualities").json()}

    def surface(self, analysis: dict):
        return self.client.get(f"{ADDRESS}/{analysis['id']}/surface")

    def folders(self, project: str = "bracket") -> set[str]:
        folder = self.importer.projects_dir / project / "analyses"
        return {path.name for path in folder.iterdir()} if folder.exists() else set()

    def force(self, newtons: float, name: str = "study") -> dict:
        study = copy.deepcopy(self.study) | {"id": name}
        study["load_cases"][0]["loads"][0]["force_n"] = newtons
        return study


@pytest.fixture
def analyst(importer) -> Analyst:
    return Analyst(importer)


def test_without_any_project_there_is_nothing(analyst):
    assert analyst.list() == []
    assert error_of(analyst.client.get(f"{ADDRESS}/{'0' * 32}/surface")) == (404, "analysis_not_found")


def test_an_analysis_is_listed_with_what_it_says(analyst):
    study = analyst.prepare()
    before = analyst.importer.revision("analysis_revision")
    found = analyst.analysed()
    assert analyst.importer.revision("analysis_revision") > before
    assert found["study"]["load_cases"][0]["loads"][0]["force_n"] == 98.1
    assert found["study"]["id"] == study["id"]
    assert (found["quality"], found["cell_size_mm"], found["cell_count"]) == ("standard", 0.68, 101_000)
    [case] = found["cases"]
    assert case == {
        "case_id": "weight",
        "max_displacement_mm": 0.981,
        "max_stress_mpa": 4,
        "max_stress_at": [8, 0, 8],
        "is_stress_reliable": True,
        "discarded_peak_mpa": 8,
        "max_tension_mpa": 4,
        "max_compression_mpa": -1,
        "imbalance_percent": 0.001,
    }


def test_the_surface_is_sent_as_it_was_written_and_kept_by_the_browser(analyst):
    analyst.prepare()
    response = analyst.surface(analyst.analysed())
    assert response.content == shared_content()
    assert "immutable" in response.headers["cache-control"]


@pytest.mark.parametrize("wrong", ["0" * 32, "..%2F..%2Fproject.json", "analysis.json"])
def test_an_identifier_never_makes_a_path(analyst, wrong):
    analyst.prepare()
    analyst.analysed()
    assert analyst.client.get(f"{ADDRESS}/{wrong}/surface").status_code == 404


def test_the_speed_of_this_pc_is_kept(analyst):
    analyst.prepare()
    analyst.analysed()
    speed = json.loads((analyst.importer.server.settings.data_dir / "speed.json").read_bytes())
    assert speed["cells"] == 101_000


def test_a_new_analysis_replaces_the_one_of_the_same_study_only(analyst):
    analyst.prepare()
    first, other = analyst.analysed(), analyst.analysed(analyst.force(20, "other"))
    second = analyst.analysed(analyst.force(50))
    assert {one["id"] for one in analyst.list()} == {other["id"], second["id"]} == analyst.folders()
    assert analyst.surface(first).status_code == 404


def test_the_quality_is_kept_with_the_project_but_is_not_a_change_of_the_study(analyst):
    study = analyst.prepare()
    assert analyst.importer.project()["content"]["quality"] == "standard"
    analyst.save([study], quality="fine")
    analyst.importer.close()
    analyst.importer.open("bracket")
    assert analyst.importer.project()["content"]["quality"] == "fine"


def test_each_quality_says_the_size_of_its_cells_and_the_memory_it_needs(analyst):
    analyst.prepare()
    found = analyst.qualities()
    assert list(found) == ["preview", "standard", "fine", "very_fine"]
    volume = analyst.importer.state()["part"]["volume_mm3"]
    for one, cells in zip(found.values(), (25_000, 100_000, 250_000, 1_000_000), strict=True):
        assert one["cell_size_mm"] == pytest.approx((volume / cells) ** (1 / 3))
    needs = [one["memory_gb"] for one in found.values()]
    assert needs == sorted(needs)
    assert 0.3 < needs[0] < needs[-1] < 4


def test_a_quality_that_this_pc_cannot_afford_is_told_then_refused(analyst, monkeypatch):
    """Windows would use the disk instead, and the whole PC would stop answering."""
    analyst.prepare()
    monkeypatch.setattr(qualities, "free_memory_gb", lambda: 1.0)
    affordable = {name: one["is_affordable"] for name, one in analyst.qualities().items()}
    assert affordable == {"preview": True, "standard": True, "fine": True, "very_fine": False}
    assert error_of(analyst.start(quality="very_fine")) == (409, "out_of_memory")
    assert analyst.folders() == set()
    assert analyst.run(quality="fine")["status"] == "succeeded"


def test_without_a_part_there_is_no_quality_to_describe(analyst):
    assert error_of(analyst.client.get(f"{ADDRESS}/qualities")) == (409, "model_changed")


@pytest.mark.parametrize(
    ("force", "code"),
    [
        (NO_MEMORY, "out_of_memory"),
        (NO_ROOM, "disk_full"),
        pytest.param(CRASH, "worker_crashed", marks=pytest.mark.slow),  # the process has to start again
    ],
)
def test_a_failure_leaves_the_previous_analysis(analyst, force, code):
    analyst.prepare()
    before = analyst.analysed()
    job = analyst.run(analyst.force(force))
    assert (job["status"], job["error"]["code"]) == ("failed", code)
    assert analyst.list() == [before]
    assert analyst.folders() == {before["id"]}


def test_a_cancelled_one_leaves_the_previous_analysis(analyst):
    analyst.prepare()
    before = analyst.analysed()
    job = analyst.start(analyst.force(SLOW)).json()
    analyst.importer.server.wait_job(job["id"], "running")
    start = time.monotonic()
    analyst.client.post(f"/api/jobs/{job['id']}/cancel")
    assert analyst.importer.server.wait_job(job["id"])["status"] == "cancelled"
    assert time.monotonic() - start < 2
    assert analyst.list() == [before]
    assert analyst.folders() == {before["id"]}


def test_during_a_computation_the_study_can_change_but_not_the_project(analyst):
    study = analyst.prepare()
    job = analyst.start(analyst.force(SLOW)).json()
    analyst.save([study | {"name": "changed meanwhile"}])
    assert error_of(analyst.importer.close()) == (409, "job_busy")
    assert error_of(analyst.start()) == (409, "job_busy")
    assert len(analyst.folders()) == 1  # the refused one left nothing
    analyst.client.post(f"/api/jobs/{job['id']}/cancel")
    analyst.importer.server.wait_job(job["id"])


def test_what_cannot_be_written_at_the_end_is_a_failure(analyst, monkeypatch):
    analyst.prepare()

    def full(*_: object) -> None:
        raise OSError(28, "full")

    monkeypatch.setattr(project_folder, "write_analysis", full)
    job = analyst.run()
    assert (job["status"], job["error"]["code"]) == ("failed", "disk_full")
    assert (analyst.list(), analyst.folders()) == ([], set())


def test_another_part_is_refused(analyst):
    analyst.prepare()
    assert error_of(analyst.start(part_id="another")) == (409, "model_changed")
    assert error_of(analyst.start(quality="perfect")) == (422, "invalid_request")
    assert analyst.folders() == set()


def test_it_is_found_again_the_next_time(analyst):
    """SC-011"""
    analyst.prepare()
    found = analyst.analysed()
    analyst.importer.close()
    assert analyst.list() == []
    assert analyst.surface(found).status_code == 404
    analyst.importer.open("bracket")
    assert analyst.list() == [found]
    assert analyst.surface(found).content == shared_content()


def test_a_deleted_study_keeps_its_analysis_until_the_project_is_opened_again(analyst):
    """Ctrl+Z gives both back."""
    study = analyst.prepare()
    other = analyst.force(20, "other")
    analyst.save([study, other])
    kept, lost = analyst.analysed(), analyst.analysed(other)
    analyst.save([study])
    assert lost in analyst.list()
    analyst.save([study, other])
    assert lost in analyst.list()
    analyst.save([study])
    analyst.importer.close()
    analyst.importer.open("bracket")
    assert analyst.list() == [kept]
    assert analyst.folders() == {kept["id"]}


def test_another_size_of_the_part_makes_them_all_go(analyst):
    analyst.prepare()
    analyst.analysed()
    part = analyst.importer.state()["part"]
    job = analyst.client.post("/api/model/unit", json={"part_id": part["id"], "unit": "inch"})
    assert analyst.importer.wait(job)["status"] == "succeeded"
    assert (analyst.list(), analyst.folders()) == ([], set())


def test_another_part_opens_another_project_and_leaves_them_where_they_are(analyst):
    analyst.prepare()
    found = analyst.analysed()
    analyst.importer.part("drilled_block.step")
    assert analyst.list() == []
    analyst.importer.open("bracket")
    assert analyst.list() == [found]


def test_a_copy_has_its_own(analyst):
    analyst.prepare()
    found = analyst.analysed()
    running = analyst.start(analyst.force(SLOW)).json()  # what is not finished is not copied
    analyst.importer.server.wait_job(running["id"], "running")
    copied = analyst.client.post("/api/projects/duplicate", json={"name": "bracket"})
    assert copied.status_code == 200, copied.text
    analyst.client.post(f"/api/jobs/{running['id']}/cancel")
    analyst.importer.server.wait_job(running["id"])
    name = copied.json()["name"]
    assert analyst.folders(name) == {found["id"]}
    analyst.importer.open(name)
    assert analyst.list() == [found]
    analyst.analysed(analyst.force(50))
    analyst.importer.open("bracket")
    assert analyst.list() == [found]


def test_it_follows_a_project_that_is_renamed(analyst):
    analyst.prepare()
    found = analyst.analysed()
    renaming = {"name": "bracket", "new_name": "Équerre"}
    assert analyst.client.post("/api/projects/rename", json=renaming).status_code == 204
    assert analyst.list() == [found]
    assert analyst.surface(found).content == shared_content()


DAMAGES = {
    "cut surface": lambda folder: (folder / "surface.bin").write_bytes(shared_content()[:-4]),
    "no surface": lambda folder: (folder / "surface.bin").unlink(),
    "unreadable": lambda folder: (folder / "analysis.json").write_text("{", encoding="utf-8"),
    "interrupted": lambda folder: (folder / "analysis.json").unlink(),
    "renamed": lambda folder: folder.rename(folder.with_name("f" * 32)),
}


@pytest.mark.parametrize("damage", DAMAGES.values(), ids=DAMAGES)
def test_a_damaged_one_is_ignored_and_the_others_stay(analyst, damage):
    study = analyst.prepare()
    other = analyst.force(20, "other")
    analyst.save([study, other])
    lost, kept = analyst.analysed(), analyst.analysed(other)
    analyst.importer.close()
    damage(analyst.importer.projects_dir / "bracket" / "analyses" / lost["id"])
    assert analyst.importer.open("bracket")["status"] == "succeeded"
    assert analyst.list() == [kept]


def test_files_of_the_user_are_left_alone(analyst):
    study = analyst.prepare()
    analyst.analysed()
    mine = analyst.importer.projects_dir / "bracket" / "analyses" / "my notes"
    mine.mkdir()
    (mine / "notes.txt").write_text("keep", encoding="utf-8")
    read_analyses(analyst.importer.projects_dir / "bracket", {study["id"]})
    assert (mine / "notes.txt").exists()


def test_of_two_for_the_same_study_the_last_one_counts(analyst):
    """A file held by another program could not be removed in time."""
    analyst.prepare()
    old = analyst.analysed()
    analyses = analyst.importer.projects_dir / "bracket" / "analyses"
    shutil.copytree(analyses / old["id"], analyses.parent / "aside")
    new = analyst.analysed()
    analyst.importer.close()
    (analyses.parent / "aside").rename(analyses / old["id"])
    analyst.importer.open("bracket")
    assert analyst.list() == [new]
    assert analyst.folders() == {new["id"]}


def test_a_project_of_the_previous_feature_opens_without_any(analyst):
    analyst.prepare()
    path = analyst.importer.projects_dir / "bracket" / "project.json"
    analyst.importer.close()
    saved = json.loads(path.read_bytes())
    del saved["quality"]
    path.write_text(json.dumps(saved), encoding="utf-8")
    assert analyst.importer.open("bracket")["status"] == "succeeded"
    assert analyst.list() == []
    assert analyst.importer.project()["content"]["quality"] == "standard"


@pytest.fixture(scope="module")
def real(tmp_path_factory, parts):
    """The whole engine."""
    folder = tmp_path_factory.mktemp("real")
    settings = Settings(data_dir=folder / "data", frontend_dir=folder / "dist")
    registry = {
        "import_step": "engine.geometry.importing:import_step",
        "analyse": "engine.fem.analysis:analyse",
    }
    with run_server(settings, registry) as server:
        yield Analyst(Importer(server, parts))


@pytest.mark.slow
def test_the_real_computation_from_the_click_to_the_surface(real):
    real.prepare()
    job = real.importer.server.wait_job(real.start(quality="preview").json()["id"], timeout=90)
    assert job["status"] == "succeeded", job
    [found] = real.list()
    assert found["cell_count"] == pytest.approx(25_000, rel=0.3)
    assert found["cases"][0]["max_displacement_mm"] > 0
    assert len(real.surface(found).content) > 100_000


@pytest.mark.slow
def test_a_real_computation_stops_in_less_than_two_seconds(real):
    """SC-008, with the finest cells."""
    real.prepare()
    job = real.start(quality="very_fine").json()
    real.importer.server.wait_job(job["id"], "running")
    for wanted in (0.1, 0.42):
        while (now := real.client.get(f"/api/jobs/{job['id']}").json())["progress"] < wanted:
            assert now["status"] == "running"
            time.sleep(0.05)
    start = time.monotonic()
    real.client.post(f"/api/jobs/{job['id']}/cancel")
    assert real.importer.server.wait_job(job["id"], timeout=20)["status"] == "cancelled"
    assert time.monotonic() - start < 2


@pytest.mark.slow
def test_a_study_that_is_not_ready_is_refused_by_the_engine(real):
    study = real.prepare()
    job = real.run(study | {"supports": []})
    assert (job["status"], job["error"]["code"]) == ("failed", "study_not_ready")
