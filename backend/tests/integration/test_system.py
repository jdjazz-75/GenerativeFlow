import logging
import os
from logging.handlers import RotatingFileHandler

import pytest

from app.core import logs
from app.core.config import app_version


def test_system_information_describes_this_pc(server):
    response = server.client.get("/api/system")
    assert response.status_code == 200
    info = response.json()
    assert info["version"] == app_version()
    assert info["cpu_name"].strip() == info["cpu_name"] != ""
    assert info["memory_gb"] > 1
    assert info["cpu_threads"] == os.cpu_count()
    assert info["cpu_threads_used"] == server.settings.compute_threads
    assert info["log_dir"] == str(server.settings.log_dir)


def test_opens_the_log_folder_and_nothing_else(server, monkeypatch):
    opened = []
    monkeypatch.setattr("app.services.system_info.os.startfile", opened.append)
    response = server.client.post("/api/system/open-logs", params={"path": "C:\\"})
    assert (response.status_code, response.content) == (204, b"")
    assert opened == [server.settings.log_dir]
    assert server.settings.log_dir.is_dir()


def test_another_site_cannot_open_the_folder(server, monkeypatch):
    opened = []
    monkeypatch.setattr("app.services.system_info.os.startfile", opened.append)
    response = server.client.post("/api/system/open-logs", headers={"Origin": "http://example.com"})
    assert response.status_code == 403
    assert opened == []


@pytest.fixture
def restored_root_logger():
    root = logging.getLogger()
    handlers, level = root.handlers[:], root.level
    yield root
    for handler in root.handlers[:]:
        if handler not in handlers:
            root.removeHandler(handler)
            handler.close()
    root.setLevel(level)


def test_log_size_is_limited(tmp_path, monkeypatch, restored_root_logger):
    monkeypatch.setattr(logs, "MAX_BYTES", 10_000)
    logs.setup_logging(tmp_path, "app")
    for i in range(2_000):
        restored_root_logger.info("message %s, accentué", i)
    files = list(tmp_path.iterdir())
    assert len(files) == logs.BACKUP_COUNT + 1
    assert sum(file.stat().st_size for file in files) <= 10_000 * len(files)
    assert "message 1999, accentué" in (tmp_path / "app.log").read_text(encoding="utf-8")
    assert sum(isinstance(h, RotatingFileHandler) for h in restored_root_logger.handlers) == 1
