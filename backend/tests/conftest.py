import asyncio
import logging
import os
import socket
import threading
import time
from collections.abc import Callable, Iterator, Mapping
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

import httpx
import pytest
import uvicorn

from app.core.config import Settings
from app.jobs.manager import JobManager
from app.jobs.registry import JOBS
from app.main import create_app
from app.schemas.jobs import FINAL_STATUSES
from engine.geometry.part import Part
from tests.fixtures.make_parts import make_parts
from tests.support.engine_parts import read_again

# Compiling takes much longer than the tests themselves: done once, for them and for the processes they start.
os.environ.setdefault("NUMBA_CACHE_DIR", str(Path(__file__).parents[1] / ".pytest_cache" / "numba"))


@dataclass
class LiveServer:
    client: httpx.Client
    jobs: JobManager
    checks: JobManager
    settings: Settings

    def wait_job(self, job_id: str, *statuses: str, timeout: float = 10) -> dict:
        wanted = statuses or tuple(FINAL_STATUSES)
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            job = self.client.get(f"/api/jobs/{job_id}").json()
            if job["status"] in wanted:
                return job
            time.sleep(0.01)
        raise AssertionError(f"job still {job}")


class PromptServer(uvicorn.Server):
    """Stops at once. The original looks every 0.1 s, which adds up over hundreds of tests."""

    async def main_loop(self) -> None:
        while not self.should_exit:
            await asyncio.sleep(0.005)


@contextmanager
def run_server(
    settings: Settings, registry: Mapping[str, str], preparation: str | None = None
) -> Iterator[LiveServer]:
    app = create_app(settings, registry, preparation)
    sock = socket.create_server(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    server = PromptServer(uvicorn.Config(app, log_config=None, timeout_graceful_shutdown=1))
    thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
    thread.start()
    deadline = time.monotonic() + 10
    while not server.started:
        assert time.monotonic() < deadline, "server did not start"
        time.sleep(0.01)
    try:
        with httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=10) as client:
            yield LiveServer(client, app.state.jobs, app.state.checks.jobs, settings)
    finally:
        server.should_exit = True
        thread.join(10)
        assert not thread.is_alive()


@pytest.fixture(scope="session")
def parts(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """Folder of the STEP files described in tests/fixtures/make_parts.py."""
    return make_parts(tmp_path_factory.mktemp("parts"))


@pytest.fixture(scope="session")
def known_part(parts, tmp_path_factory) -> Callable[[str], Part]:
    """A part of make_parts.py, read once for all the tests."""
    folder, known = tmp_path_factory.mktemp("known"), {}

    def read(name: str) -> Part:
        if name not in known:
            known[name] = read_again(parts / f"{name}.step", folder / name)
        return known[name]

    return read


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(data_dir=tmp_path / "data", frontend_dir=tmp_path / "dist", compute_threads=3)


@pytest.fixture
def start_server(settings: Settings) -> Iterator[Callable[..., LiveServer]]:
    """Start a real server whose demonstration job is replaced by a function of tests/support/jobs.py."""
    stack = []

    def start(
        job: str | None = None,
        custom_settings: Settings | None = None,
        import_job: str | None = None,
        verify_job: str | None = None,
        preparation: str | None = None,
    ) -> LiveServer:
        registry = {"demo": f"tests.support.jobs:{job}"} if job else dict(JOBS)
        if import_job:
            registry |= dict.fromkeys(("import_step", "open_project"), f"tests.support.jobs:{import_job}")
        if verify_job:
            registry = {"verify": f"tests.support.jobs:{verify_job}"}
        manager = run_server(custom_settings or settings, registry, preparation)
        stack.append(manager)
        return manager.__enter__()

    yield start
    for manager in reversed(stack):
        manager.__exit__(None, None, None)


@pytest.fixture
def server(start_server: Callable[..., LiveServer]) -> LiveServer:
    return start_server()


@pytest.fixture
def restored_root_logger() -> Iterator[logging.Logger]:
    root = logging.getLogger()
    handlers, level = root.handlers[:], root.level
    yield root
    for handler in root.handlers[:]:
        if handler not in handlers:
            root.removeHandler(handler)
            handler.close()
    root.setLevel(level)
