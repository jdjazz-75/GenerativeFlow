"""The engine prepares itself while nobody needs it."""

import time
from pathlib import Path

import pytest

import tests.support.kernel
from app.schemas.jobs import JobKind
from tests.support.jobs import STEPS


@pytest.fixture
def prepared(start_server, settings, monkeypatch):
    """A server whose worker prepares itself as told. It writes what it does where Numba keeps its cache."""
    monkeypatch.delenv("NUMBA_CACHE_DIR")

    def start(preparation: str):
        server = start_server("scenario", preparation=f"tests.support.jobs:{preparation}")
        return server, settings.data_dir / "numba-cache" / "steps.txt"

    return start


def _run(server, name: str) -> dict:
    return server.wait_job(server.jobs.submit(JobKind.DEMO, {"name": name}).id)


def _steps_done(steps: Path) -> int:
    return len(steps.read_text(encoding="utf-8").split()) if steps.exists() else 0


def _wait_steps(steps: Path, count: int) -> None:
    deadline = time.monotonic() + 15
    while _steps_done(steps) < count:
        assert time.monotonic() < deadline, f"only {_steps_done(steps)} steps"
        time.sleep(0.01)


def test_a_job_goes_between_two_steps(prepared):
    server, steps = prepared("prepare_slowly")
    _wait_steps(steps, 1)
    assert _run(server, "instant")["status"] == "succeeded"
    assert _steps_done(steps) < STEPS
    _wait_steps(steps, STEPS)
    assert _run(server, "instant")["status"] == "succeeded"


def test_a_step_that_fails_stops_nothing(prepared, settings):
    server, steps = prepared("prepare_badly")
    _wait_steps(steps, 1)
    pid = _run(server, "instant")["result"]["pid"]
    assert _run(server, "instant")["result"]["pid"] == pid
    assert "could not be prepared" in (settings.log_dir / "worker.log").read_text(encoding="utf-8")


def test_an_unknown_preparation_stops_nothing(prepared):
    server, _steps = prepared("missing")
    assert _run(server, "instant")["status"] == "succeeded"


def test_compiled_functions_are_kept_with_the_data_of_the_application(prepared, settings):
    """The folder of the application may be read-only, or replaced by a new version."""
    beside = Path(tests.support.kernel.__file__).parent / "__pycache__"
    before = set(beside.glob("kernel.*.nb?"))
    server, _steps = prepared("prepare_nothing")
    assert _run(server, "compiling")["result"] == {"twice": 42}
    assert list((settings.data_dir / "numba-cache").rglob("*.nbi"))
    assert set(beside.glob("kernel.*.nb?")) == before
