import json
import os

import pytest


def _events(client):
    with client.stream("GET", "/api/events") as response:
        assert response.headers["content-type"].startswith("text/event-stream")
        for line in response.iter_lines():
            if line.startswith("data:"):
                yield json.loads(line[5:])


def test_job_runs_in_the_worker_and_reports_progress(start_server):
    server = start_server("quick")
    events = _events(server.client)
    first = next(events)
    assert first["job"] is None

    created = server.client.post("/api/jobs", json={"kind": "demo"})
    assert created.status_code == 202
    assert created.json()["status"] in {"queued", "running"}

    jobs = []
    for event in events:
        assert event["instance_id"] == first["instance_id"]
        if event["job"]:
            jobs.append(event["job"])
            if event["job"]["status"] == "succeeded":
                break

    progress = [job["progress"] for job in jobs]
    assert progress == sorted(progress)
    assert progress[-1] == 1
    assert len(set(progress)) >= 3
    assert {job["status"] for job in jobs} <= {"queued", "running", "succeeded"}
    # The work happens in another process, with a limited number of threads.
    assert jobs[-1]["result"]["pid"] != os.getpid()
    assert jobs[-1]["result"]["threads"] == "3"


@pytest.mark.slow
def test_silence_is_filled_by_heartbeats(server):
    events = _events(server.client)
    assert [next(events)["job"] for _ in range(3)] == [None, None, None]


def test_engine_failure_is_reported_without_internal_details(start_server):
    server = start_server("failing")
    job_id = server.client.post("/api/jobs", json={"kind": "demo"}).json()["id"]
    job = server.wait_job(job_id)
    assert job["status"] == "failed"
    assert job["error"] == {"code": "job_failed", "params": {}}
    assert job["result"] is None
    assert "internal detail" in (server.settings.log_dir / "worker.log").read_text(encoding="utf-8")


def test_expected_engine_error_keeps_its_parameters(start_server):
    server = start_server("refusing")
    job_id = server.client.post("/api/jobs", json={"kind": "demo"}).json()["id"]
    assert server.wait_job(job_id)["error"] == {"code": "job_failed", "params": {"reason": 3}}
