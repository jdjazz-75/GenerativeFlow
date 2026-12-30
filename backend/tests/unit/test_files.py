import threading
import time
from pathlib import Path

import pytest

from app.core import files
from app.core.files import write_atomically


def test_a_file_read_by_another_program_is_replaced_once_it_is_free(tmp_path: Path) -> None:
    path = tmp_path / "runtime.json"
    path.write_text("old", encoding="utf-8")
    reader = path.open("rb")
    threading.Timer(0.2, reader.close).start()

    write_atomically(path, "new")

    assert path.read_text(encoding="utf-8") == "new"


def test_a_file_that_is_never_free_keeps_its_content(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(files, "REPLACE_TIMEOUT_S", 0.1)
    path = tmp_path / "runtime.json"
    path.write_text("old", encoding="utf-8")

    start = time.monotonic()
    with path.open("rb"), pytest.raises(PermissionError):
        write_atomically(path, "new")

    assert time.monotonic() - start < 1
    assert path.read_text(encoding="utf-8") == "old"
