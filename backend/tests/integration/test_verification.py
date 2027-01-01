"""The engine checks itself on problems whose answer is known, and says so in « About »."""

import json
import time
from datetime import UTC, datetime, timedelta

import pytest

from app.schemas.verification import ReferenceCode

ADDRESS = "/api/verification"


@pytest.fixture
def start(start_server):
    """Starting again with the same settings is what closing and opening the application does."""
    return lambda job: start_server(verify_job=job)


def verify(server, *statuses: str) -> dict:
    response = server.client.post(ADDRESS)
    assert response.status_code == 202, response.text
    assert response.json()["kind"] == "verify"
    return server.wait_job(response.json()["id"], *statuses, timeout=60)


def read(server) -> dict | None:
    response = server.client.get(ADDRESS)
    assert response.status_code == 200
    return response.json()


def test_nothing_is_said_before_the_first_one(start):
    assert read(start("verified")) is None


def test_the_result_is_kept_without_any_project(start):
    server = start("verified")
    assert verify(server)["status"] == "succeeded"
    known = read(server)
    assert known["is_passed"] and not known["is_outdated"]
    assert datetime.now(UTC) - datetime.fromisoformat(known["date"]) < timedelta(minutes=1)
    assert [check["code"] for check in known["checks"]] == list(ReferenceCode)
    assert known["checks"][0] == {
        "code": "beam_deflection",
        "unit": "mm",
        "expected": 4,
        "computed": 4.1,
        "error_percent": 2.5,
        "tolerance_percent": 5,
        "is_passed": True,
    }
    assert read(start("verified")) == known


def test_another_version_of_the_computation_makes_it_outdated(start, monkeypatch):
    server = start("verified")
    verify(server)
    monkeypatch.setattr("app.services.verifications.engine_version", lambda: "another one")
    assert read(server)["is_outdated"]
    verify(server)
    assert not read(server)["is_outdated"]


def test_one_case_out_of_its_tolerance_is_a_failure(start):
    """FR-010: announced as such, named, and still there to read."""
    server = start("verified_wrongly")
    job = verify(server)
    assert (job["status"], job["result"]) == ("failed", None)
    assert job["error"] == {"code": "verification_failed", "params": {"case": "hole_stress"}}
    known = read(server)
    assert not known["is_passed"]
    assert [check["code"] for check in known["checks"] if not check["is_passed"]] == ["hole_stress"]


def test_a_case_without_an_answer_is_a_failure_too(start, settings):
    """US1/AC9, FR-008: « About » must not go on saying that the computation is right."""
    verify(start("verified"))
    (settings.data_dir / "speed.json").unlink()
    server = start("verified_without_answer")
    job = verify(server)
    assert job["error"] == {"code": "verification_failed", "params": {"case": "beam_deflection"}}
    known = read(server)
    assert not known["is_passed"] and not known["is_outdated"]
    assert known["checks"][0] == {
        "code": "beam_deflection",
        "unit": "mm",
        "expected": 4,
        "computed": None,
        "error_percent": None,
        "tolerance_percent": 5,
        "is_passed": False,
    }
    assert read(start("verified")) == known
    assert not (settings.data_dir / "speed.json").exists()


def test_the_last_result_stays_when_the_next_one_is_cancelled(start):
    """SC-008"""
    server = start("verified")
    verify(server)
    known = read(server)
    server = start("slow")
    running = verify(server, "running")
    asked = time.monotonic()
    server.client.post(f"/api/jobs/{running['id']}/cancel")
    assert server.wait_job(running["id"])["status"] == "cancelled"
    assert time.monotonic() - asked < 2
    assert read(server) == known


def test_the_last_result_stays_when_the_next_one_crashes(start):
    server = start("verified")
    verify(server)
    known = read(server)
    server = start("crashing")
    assert verify(server)["error"]["code"] == "worker_crashed"
    assert read(server) == known


def test_only_one_computation_at_a_time(start):
    server = start("slow")
    verify(server, "running")
    response = server.client.post(ADDRESS)
    assert (response.status_code, response.json()["code"]) == (409, "job_busy")


@pytest.mark.parametrize("content", ["", "{}", "[1]", '{"date": "yesterday"}'])
def test_a_damaged_file_means_that_nothing_was_verified(start, settings, content):
    settings.data_dir.mkdir(parents=True)
    (settings.data_dir / "verification.json").write_text(content, encoding="utf-8")
    server = start("verified")
    assert read(server) is None
    verify(server)
    assert read(server)["is_passed"]


def test_the_speed_of_this_pc_is_kept_if_it_means_something(start, settings):
    path = settings.data_dir / "speed.json"
    verify(start("verified_wrongly"))  # with too few cells
    assert not path.exists()
    verify(start("verified"))
    speed = json.loads(path.read_text(encoding="utf-8"))
    assert speed["seconds_per_cell_iteration"] == 5e-7
    assert (speed["iterations"], speed["cells"]) == (12, 60_000)
    assert datetime.fromisoformat(speed["date"]).tzinfo is not None


@pytest.mark.slow
def test_the_real_one_passes_and_leaves_the_interface_responsive(server):
    """SC-012, and what the constitution asks of any long computation."""
    start = time.monotonic()
    job_id = server.client.post(ADDRESS).json()["id"]
    longest, stages = 0.0, set()
    while (job := server.client.get(f"/api/jobs/{job_id}").json())["status"] in ("queued", "running"):
        stages.add(job["stage"])
        asked = time.perf_counter()
        server.client.get("/api/health")
        longest = max(longest, time.perf_counter() - asked)
        assert time.monotonic() - start < 120
        time.sleep(0.02)
    assert job["status"] == "succeeded", job
    assert longest < 0.2
    assert {"preparing", "solving"} <= stages
    assert read(server)["is_passed"]
    assert (server.settings.data_dir / "speed.json").exists()


@pytest.mark.slow
@pytest.mark.parametrize("delay", [0.3, 2, 4])
def test_the_real_one_stops_when_asked(server, delay):
    """SC-008"""
    running = verify(server, "running")
    time.sleep(delay)
    asked = time.monotonic()
    server.client.post(f"/api/jobs/{running['id']}/cancel")
    assert server.wait_job(running["id"])["status"] == "cancelled"
    assert time.monotonic() - asked < 2
    assert read(server) is None
