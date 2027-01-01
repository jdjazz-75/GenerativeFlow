"""Cancellation, crashes and refusals, with a real worker process."""

import os
import random
import time
from dataclasses import replace

import psutil
import pytest

from app.core.config import default_compute_threads
from app.core.errors import AppError
from app.schemas.common import ErrorCode
from app.schemas.jobs import JobKind
from tests.conftest import run_server


@pytest.fixture
def scenarios(start_server):
    """A server, and a function that starts a job of tests/support/jobs.py by its name."""
    server = start_server("scenario")

    def run(name: str) -> str:
        return server.jobs.submit(JobKind.DEMO, {"name": name}).id

    return server, run


def _cancel(server, job_id):
    response = server.client.post(f"/api/jobs/{job_id}/cancel")
    assert response.status_code == 202
    return response.json()


def _worker_pid(server, run) -> int:
    job = server.wait_job(run("instant"))
    assert job["status"] == "succeeded"
    return job["result"]["pid"]


def _wait_progress(server, job_id):
    server.wait_job(job_id, "running")
    while server.client.get(f"/api/jobs/{job_id}").json()["progress"] == 0:
        time.sleep(0.01)


def test_cancelled_job_stops_and_keeps_its_worker(scenarios):
    server, run = scenarios
    pid = _worker_pid(server, run)
    job_id = run("slow")
    _wait_progress(server, job_id)

    start = time.monotonic()
    assert _cancel(server, job_id)["status"] in {"cancelling", "cancelled"}
    job = server.wait_job(job_id)
    assert time.monotonic() - start < 1
    assert job["status"] == "cancelled"
    assert (job["error"], job["result"], job["stage"]) == (None, None, None)
    assert job["progress"] < 1
    assert _worker_pid(server, run) == pid


@pytest.mark.slow
def test_deaf_job_is_stopped_by_force_in_less_than_two_seconds(scenarios):
    server, run = scenarios
    pid = _worker_pid(server, run)
    job_id = run("deaf")
    _wait_progress(server, job_id)

    start = time.monotonic()
    assert _cancel(server, job_id)["status"] == "cancelling"
    job = server.wait_job(job_id)
    assert time.monotonic() - start < 2
    assert (job["status"], job["error"]) == ("cancelled", None)
    assert not psutil.pid_exists(pid)
    assert _worker_pid(server, run) != pid


def test_job_cancelled_before_its_start_never_runs(scenarios):
    server, run = scenarios
    job_id = run("quick")  # the worker process is still starting
    assert _cancel(server, job_id)["status"] == "cancelled"
    _worker_pid(server, run)
    log = (server.settings.log_dir / "worker.log").read_text(encoding="utf-8")
    assert job_id not in log


def test_the_engine_is_loaded_before_any_job_and_a_broken_module_only_fails_its_own_jobs(settings):
    registry = {"demo": "tests.support.jobs:quick", "import_step": "tests.support.missing:nothing"}
    with run_server(settings, registry) as server:
        log = settings.log_dir / "worker.log"
        deadline = time.monotonic() + 10
        while not log.exists() or "Engine loaded" not in log.read_text(encoding="utf-8"):
            assert time.monotonic() < deadline
            time.sleep(0.02)
        assert "tests.support.missing cannot be loaded" in log.read_text(encoding="utf-8")

        broken = server.wait_job(server.jobs.submit(JobKind.IMPORT_STEP).id)
        assert (broken["status"], broken["error"]["code"]) == ("failed", "job_failed")
        assert server.wait_job(server.jobs.submit(JobKind.DEMO).id)["status"] == "succeeded"


@pytest.mark.parametrize("name", ["stubborn", "crashing_when_cancelled"])
def test_job_ending_during_its_cancellation_is_cancelled(scenarios, name):
    server, run = scenarios
    job_id = run(name)
    _wait_progress(server, job_id)
    _cancel(server, job_id)
    job = server.wait_job(job_id)
    assert (job["status"], job["error"], job["result"]) == ("cancelled", None, None)
    assert job["progress"] < 1
    _worker_pid(server, run)


def test_cancelling_a_finished_job_changes_nothing(scenarios):
    server, run = scenarios
    job = server.wait_job(run("quick"))
    assert _cancel(server, job["id"]) == job


def test_cancelling_an_unknown_job_is_an_error(scenarios):
    server, _ = scenarios
    response = server.client.post("/api/jobs/unknown/cancel")
    assert (response.status_code, response.json()["code"]) == (404, "job_not_found")


def test_second_job_is_refused_while_one_runs(scenarios):
    server, run = scenarios
    job_id = run("slow")
    response = server.client.post("/api/jobs", json={"kind": "demo"})
    assert (response.status_code, response.json()) == (409, {"code": "job_busy", "params": {}})
    assert server.client.get(f"/api/jobs/{job_id}").json()["status"] in {"queued", "running"}
    _cancel(server, job_id)


def test_killed_worker_gives_a_clear_error_and_the_next_job_works(scenarios):
    server, run = scenarios
    pid = _worker_pid(server, run)
    job_id = run("slow")
    _wait_progress(server, job_id)

    start = time.monotonic()
    psutil.Process(pid).kill()
    job = server.wait_job(job_id)
    assert time.monotonic() - start < 1
    assert (job["status"], job["error"]) == ("failed", {"code": "worker_crashed", "params": {}})
    assert _worker_pid(server, run) != pid


def test_codes_unknown_to_the_interface_do_not_stop_the_application(scenarios):
    server, run = scenarios
    job = server.wait_job(run("unknown_codes"))
    assert (job["status"], job["error"]["code"]) == ("failed", "job_failed")
    _worker_pid(server, run)


def test_worker_killed_at_rest_is_replaced(scenarios):
    server, run = scenarios
    pid = _worker_pid(server, run)
    psutil.Process(pid).kill()
    # Whatever the timing, the application survives: at worst the job says that it was interrupted.
    job = server.wait_job(run("quick"))
    assert job["status"] == "succeeded" or job["error"]["code"] == "worker_crashed"
    assert _worker_pid(server, run) != pid


@pytest.fixture
def followed(scenarios):
    """Start a job, and note each call of its end function with the state visible at that time."""
    server, _ = scenarios
    calls = []

    def run(name: str) -> str:
        def on_finish(job):
            calls.append((job.id, job.status.value, server.jobs.current.is_final))

        return server.jobs.submit(JobKind.DEMO, {"name": name}, on_finish).id

    return server, run, calls


@pytest.mark.parametrize(
    ("name", "status"), [("quick", "succeeded"), ("failing", "failed"), ("crashing", "failed")]
)
def test_the_end_of_a_job_is_handled_once_before_it_is_visible(followed, name, status):
    server, run, calls = followed
    job_id = run(name)
    assert server.wait_job(job_id)["status"] == status
    assert calls == [(job_id, status, False)]


@pytest.mark.parametrize("name", ["slow", "deaf", "crashing_when_cancelled", "stubborn"])
def test_the_end_of_a_cancelled_job_is_handled_once(followed, name):
    server, run, calls = followed
    job_id = run(name)
    _wait_progress(server, job_id)
    _cancel(server, job_id)
    assert server.wait_job(job_id)["status"] == "cancelled"
    assert calls == [(job_id, "cancelled", False)]


def test_the_end_of_a_job_cancelled_before_its_start_is_handled(followed):
    server, run, calls = followed
    job_id = run("quick")  # the process of the new server is still starting
    assert _cancel(server, job_id)["status"] == "cancelled"
    assert calls == [(job_id, "cancelled", False)]


def test_an_error_at_the_end_of_a_job_makes_it_fail(scenarios):
    server, run = scenarios

    def broken(job):
        raise OSError("disk full")

    job = server.wait_job(server.jobs.submit(JobKind.DEMO, {"name": "quick"}, broken).id)
    assert (job["status"], job["error"]["code"], job["result"]) == ("failed", "job_failed", None)
    _worker_pid(server, run)


def test_a_known_error_at_the_end_of_a_job_keeps_its_reason(scenarios):
    server, _ = scenarios

    def full(job):
        raise AppError(ErrorCode.PROJECTS_FOLDER_UNAVAILABLE, {"folder": "E:\\"})

    job = server.wait_job(server.jobs.submit(JobKind.DEMO, {"name": "quick"}, full).id)
    assert (job["status"], job["result"]) == ("failed", None)
    assert job["error"] == {"code": "projects_folder_unavailable", "params": {"folder": "E:\\"}}


@pytest.mark.slow
def test_cancellation_at_any_moment_gives_one_final_state(scenarios):
    server, run = scenarios
    _worker_pid(server, run)
    seen = set()
    for _ in range(60):
        job_id = run("blink")
        time.sleep(random.uniform(0, 0.06))
        _cancel(server, job_id)
        job = server.wait_job(job_id)
        seen.add(job["status"])
        assert (job["progress"] == 1) == (job["status"] == "succeeded")
        time.sleep(0.01)
        assert server.client.get(f"/api/jobs/{job_id}").json() == job
    assert seen == {"succeeded", "cancelled"}
    _worker_pid(server, run)


@pytest.mark.slow
def test_api_answers_quickly_while_every_allowed_thread_is_busy(start_server, settings):
    server = start_server("busy", replace(settings, compute_threads=default_compute_threads()))
    job_id = server.client.post("/api/jobs", json={"kind": "demo"}).json()["id"]
    server.wait_job(job_id, "running")
    time.sleep(0.5)
    psutil.cpu_percent()
    durations = []
    for _ in range(40):
        start = time.perf_counter()
        assert server.client.get(f"/api/jobs/{job_id}").status_code == 200
        durations.append(time.perf_counter() - start)
        time.sleep(0.025)
    load = psutil.cpu_percent()
    _cancel(server, job_id)
    server.wait_job(job_id)
    print(f"load {load} %, slowest answer {max(durations) * 1000:.1f} ms")
    assert load > 50 * default_compute_threads() / (os.cpu_count() or 1), "the test did not load the PC"
    assert max(durations) < 0.2


@pytest.mark.parametrize("code", ["out_of_memory", "disk_full"])
def test_what_the_pc_lacks_is_said(scenarios, code):
    server, run = scenarios
    job = server.wait_job(run(code))
    assert (job["status"], job["error"]["code"]) == ("failed", code)
