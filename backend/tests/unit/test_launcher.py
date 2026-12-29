import hashlib
import json
import os
import socket
from contextlib import closing
from string import Formatter

import pytest

from app.launcher import cli, messages
from app.launcher.install_check import missing_parts
from app.launcher.instance import InstanceLock, find_running_url
from app.launcher.ports import open_first_free_socket


@pytest.fixture
def project(tmp_path):
    """A complete installation, with only the files the launcher looks at."""
    lock = tmp_path / "backend" / "requirements.lock"
    stamp = tmp_path / "backend" / ".venv" / ".installed"
    source = tmp_path / "frontend" / "src" / "app" / "App.tsx"
    page = tmp_path / "frontend" / "dist" / "index.html"
    for path in (lock, stamp, source, page):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("x", encoding="utf-8")
    stamp.write_text(hashlib.sha256(lock.read_bytes()).hexdigest().upper() + "\r\n", encoding="utf-8")
    os.utime(source, (1000, 1000))
    return tmp_path


def test_complete_installation(project):
    assert missing_parts(project) == []


def test_dependencies_never_installed(project):
    (project / "backend/.venv/.installed").unlink()
    assert missing_parts(project) == ["dependencies"]


def test_dependencies_changed_since_installation(project):
    (project / "backend/requirements.lock").write_text("new==1.0", encoding="utf-8")
    assert missing_parts(project) == ["dependencies"]


def test_interface_never_built(project):
    (project / "frontend/dist/index.html").unlink()
    assert missing_parts(project) == ["interface"]


def test_interface_older_than_its_sources(project):
    os.utime(project / "frontend/dist/index.html", (500, 500))
    assert missing_parts(project) == ["interface_outdated"]


def test_changing_an_image_requires_a_new_build(project):
    image = project / "frontend/public/splash.webp"
    image.parent.mkdir()
    image.write_bytes(b"x")
    os.utime(project / "frontend/dist/index.html", (2000, 2000))
    os.utime(image, (3000, 3000))
    assert missing_parts(project) == ["interface_outdated"]


def test_changing_a_test_does_not_require_a_new_build(project):
    (project / "frontend/src/app/App.test.tsx").write_text("x", encoding="utf-8")
    os.utime(project / "frontend/dist/index.html", (2000, 2000))
    assert missing_parts(project) == []


def _occupy(address, port=0):
    sock = socket.socket()
    sock.bind((address, port))
    sock.listen()
    return closing(sock), sock.getsockname()[1]


@pytest.mark.parametrize("address", ["127.0.0.1", "0.0.0.0"])
def test_a_port_used_by_another_program_is_skipped(address):
    # Windows would accept 127.0.0.1:port although another program listens on 0.0.0.0:port.
    occupied, port = _occupy(address)
    with occupied:
        found = open_first_free_socket(range(port, port + 10))
        assert found is not None
        with found:
            host, chosen = found.getsockname()
            assert host == "127.0.0.1"
            assert port < chosen < port + 10


def test_no_free_port():
    occupied, port = _occupy("127.0.0.1")
    with occupied:
        assert open_first_free_socket(range(port, port + 1)) is None


def test_only_one_instance_holds_the_lock(tmp_path):
    first, second = InstanceLock(tmp_path), InstanceLock(tmp_path)
    assert first.acquire()
    assert not second.acquire()
    first.release()
    assert second.acquire()
    second.release()


def test_leftover_of_a_crashed_instance_is_not_a_running_one(tmp_path):
    assert find_running_url(tmp_path) is None
    occupied, port = _occupy("127.0.0.1")  # another program reused the port, and never answers
    with occupied:
        (tmp_path / "runtime.json").write_text(
            json.dumps({"port": port, "instance_id": "old"}), encoding="utf-8"
        )
        assert find_running_url(tmp_path, timeout_s=0.3) is None
    (tmp_path / "runtime.json").write_text("{broken", encoding="utf-8")
    assert find_running_url(tmp_path) is None


def test_messages_exist_in_both_languages():
    def fields(text):
        return {name for _, name, _, _ in Formatter().parse(text) if name}

    french, english = messages.TEXTS["fr"], messages.TEXTS["en"]
    assert french.keys() == english.keys()
    assert all(fields(french[key]) == fields(english[key]) for key in french)


@pytest.mark.parametrize(
    ("content", "expected"),
    [
        ('{"language": "en"}', "en"),
        ('{"language": "de"}', "fr"),
        ('{"language": ["en"]}', "fr"),
        ('{"language": {}}', "fr"),
        ("[]", "fr"),
        ("{", "fr"),
        (None, "fr"),
    ],
)
def test_console_language_follows_preferences(tmp_path, content, expected):
    if content is not None:
        (tmp_path / "preferences.json").write_text(content, encoding="utf-8")
    assert messages.preferred_language(tmp_path) == expected


def test_an_unexpected_error_goes_to_the_log_and_not_to_the_window(
    tmp_path, monkeypatch, capsys, restored_root_logger
):
    def broken_app(settings):
        raise RuntimeError("technical detail")

    monkeypatch.setenv("GENERATIVEFLOW_DATA_DIR", str(tmp_path))
    monkeypatch.setattr(cli, "missing_parts", lambda project_dir: [])
    monkeypatch.setattr("app.main.create_app", broken_app)
    assert cli.main() == cli.ExitCode.FAILED
    window = capsys.readouterr()
    log = tmp_path / "logs" / "app.log"
    assert "install.bat" in window.out and str(log) in window.out
    assert "technical detail" not in window.out + window.err
    assert "technical detail" in log.read_text(encoding="utf-8")
