"""Starts the real application, as start.ps1 does."""

import json
import os
import socket
import subprocess
import sys
import threading
import time
from contextlib import suppress
from pathlib import Path

import httpx
import psutil
import pytest

from app.launcher.instance import InstanceLock

pytestmark = pytest.mark.slow

BACKEND_DIR = Path(__file__).parents[2]


class Launcher:
    def __init__(self, data_dir: Path) -> None:
        self.data_dir = data_dir
        self.processes: list[subprocess.Popen[str]] = []

    def start(self, **variables: str) -> subprocess.Popen[str]:
        env = os.environ | {
            "GENERATIVEFLOW_DATA_DIR": str(self.data_dir),
            "GENERATIVEFLOW_NO_BROWSER": "1",
            "PYTHONUTF8": "1",
            **variables,
        }
        process = subprocess.Popen(
            [sys.executable, "-m", "app"],
            cwd=BACKEND_DIR,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
        )
        self.processes.append(process)
        return process

    def wait_ready(self, timeout: float = 15) -> str:
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            try:
                runtime = json.loads((self.data_dir / "runtime.json").read_text(encoding="utf-8"))
                url = f"http://127.0.0.1:{runtime['port']}"
                if httpx.get(f"{url}/api/health", timeout=1).json()["instance_id"] == runtime["instance_id"]:
                    return url
            except (OSError, ValueError, httpx.HTTPError):
                time.sleep(0.05)
        raise AssertionError("the application did not start")

    def tree(self, process: subprocess.Popen[str]) -> list[psutil.Process]:
        root = psutil.Process(process.pid)
        return [root, *root.children(recursive=True)]


@pytest.fixture
def launcher(tmp_path):
    launcher = Launcher(tmp_path / "données de test")
    yield launcher
    for process in launcher.processes:
        members = []
        if process.poll() is None:
            with suppress(psutil.NoSuchProcess):  # a second launch may be ending by itself right now
                members = launcher.tree(process)
        for member in members:
            _kill(member)
        process.wait(10)
        process.stdout.close()


def _wait_gone(processes, timeout=5.0):
    _, alive = psutil.wait_procs(processes, timeout=timeout)
    return alive


def _kill(process):
    with suppress(psutil.NoSuchProcess):  # the worker stops as soon as its parent does
        process.kill()


def _wait_success(api, response, timeout=30.0):
    assert response.status_code == 202, response.text
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        job = httpx.get(f"{api}/jobs/{response.json()['id']}").json()
        if job["status"] in ("succeeded", "failed", "cancelled"):
            break
        time.sleep(0.05)
    assert job["status"] == "succeeded", job


def test_starts_fast_and_listens_only_on_this_pc(launcher):
    start = time.monotonic()
    process = launcher.start()
    url = launcher.wait_ready()
    assert time.monotonic() - start < 10

    page = httpx.get(url)
    assert page.status_code == 200 and "<div id=" in page.text
    listening = [
        connection.laddr.ip
        for member in launcher.tree(process)
        for connection in member.net_connections("tcp")
        if connection.status == psutil.CONN_LISTEN
    ]
    assert listening == ["127.0.0.1"]


def test_opens_the_browser_on_the_right_address(launcher, tmp_path):
    opened = tmp_path / "opened.txt"
    script = tmp_path / "browser.py"
    script.write_text(f"import sys; open({str(opened)!r}, 'a').write(sys.argv[1] + '\\n')", encoding="utf-8")
    browser = f'"{Path(sys.executable).as_posix()}" "{script.as_posix()}" %s'
    for _ in range(2):  # the second launch opens another tab on the same instance
        launcher.start(GENERATIVEFLOW_NO_BROWSER="", BROWSER=browser)
        url = launcher.wait_ready()
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline and (not opened.exists() or opened.read_text().count("\n") < 2):
        time.sleep(0.05)
    assert opened.read_text().split() == [f"{url}/#start", url]  # the splash screen, only the first time


def test_second_launch_joins_the_first(launcher):
    launcher.start()
    url = launcher.wait_ready()
    second = launcher.start()
    output, _ = second.communicate(timeout=10)
    assert second.returncode == 0
    assert url in output
    assert httpx.get(f"{url}/api/health").status_code == 200


def test_two_simultaneous_launches_start_one_server(launcher):
    processes = [launcher.start(), launcher.start()]
    url = launcher.wait_ready()
    deadline = time.monotonic() + 15
    while all(p.poll() is None for p in processes) and time.monotonic() < deadline:
        time.sleep(0.05)
    assert [p.poll() for p in processes].count(None) == 1
    assert [p.poll() for p in processes].count(0) == 1
    assert httpx.get(f"{url}/api/health").status_code == 200


def test_starts_once_the_previous_one_has_finished_closing(launcher):
    launcher.data_dir.mkdir()
    closing = InstanceLock(launcher.data_dir)  # its window is closed, but Windows is not done with it
    assert closing.acquire()
    launcher.start()
    time.sleep(1.5)
    closing.release()
    launcher.wait_ready(timeout=5)


def test_falls_back_when_the_usual_port_is_taken(launcher):
    try:
        blocker = socket.create_server(("127.0.0.1", 8421))
    except OSError:
        blocker = None  # already taken on this PC, which is just as good
    try:
        process = launcher.start()
        url = launcher.wait_ready()
        assert url != "http://127.0.0.1:8421"
        assert "8421" in process.stdout.readline() + process.stdout.readline()
    finally:
        if blocker:
            blocker.close()


def test_killed_server_leaves_nothing_and_restarts(launcher):
    process = launcher.start()
    url = launcher.wait_ready()
    httpx.post(f"{url}/api/jobs", json={"kind": "demo"})
    time.sleep(0.5)
    members = launcher.tree(process)
    assert len(members) >= 2  # at least the server and its worker
    server = next(
        m for m in members if any(c.name().startswith("python") for c in m.children()) or m.net_connections()
    )
    server.kill()
    assert _wait_gone(members) == []

    launcher.start()
    assert httpx.get(f"{launcher.wait_ready()}/api/health").status_code == 200


def test_a_project_survives_an_application_killed_while_it_saves(launcher, parts):
    """SC-002, on the real application: whatever the moment, the last acknowledged save is there."""
    process = launcher.start()
    api = f"{launcher.wait_ready()}/api"
    content = (parts / "bracket.step").read_bytes()
    _wait_success(api, httpx.post(f"{api}/model/import", params={"file_name": "part.step"}, content=content))
    for delay in (0.05, 0.13, 0.21, 0.34, 0.47):
        project = httpx.get(f"{api}/project").json()
        members = launcher.tree(process)
        killer = threading.Timer(delay, lambda members=members: [_kill(member) for member in members])
        first = int(project["content"]["note"] or 0) + 1
        with httpx.Client() as client, suppress(httpx.HTTPError):
            for number in range(first, first + 10_000):
                change = {
                    "project_id": project["id"],
                    "revision": project["revision"],
                    "content": project["content"] | {"note": str(number)},
                }
                project = client.put(f"{api}/project/content", json=change).json()
                acknowledged = int(project["content"]["note"])
                if number == first:  # the delay is spent saving, however slow the first one was
                    killer.start()
        killer.join()
        assert _wait_gone(members) == []

        process = launcher.start()
        api = f"{launcher.wait_ready()}/api"
        assert [listed["state"] for listed in httpx.get(f"{api}/projects").json()["projects"]] == ["ready"]
        _wait_success(api, httpx.post(f"{api}/projects/open", json={"name": "part"}))
        # The save that was not acknowledged may have ended all the same.
        found = int(httpx.get(f"{api}/project").json()["content"]["note"])
        assert found in (acknowledged, acknowledged + 1)


@pytest.mark.parametrize("obstacle", [".", "logs"])
def test_an_unusable_folder_is_explained_without_technical_details(launcher, obstacle):
    path = launcher.data_dir / obstacle
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("a file where a folder is expected", encoding="utf-8")
    process = launcher.start()
    window, _ = process.communicate(timeout=10)
    assert process.returncode == 5
    assert str(launcher.data_dir) in window and "start.bat" in window
    assert "Traceback" not in window and "Error" not in window
