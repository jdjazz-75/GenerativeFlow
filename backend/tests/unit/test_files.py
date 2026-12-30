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


class PowerCut(BaseException):
    """Everything stops here: no exception handler of the application must run after it."""


@pytest.mark.parametrize("step", ["open", "fsync", "replace"])
def test_a_write_that_is_interrupted_leaves_the_previous_content(tmp_path, monkeypatch, step):
    path = tmp_path / "project.json"
    path.write_text("old", encoding="utf-8")

    def cut(*args, **kwargs):
        if step == "open":  # half of the text is already on the disk
            with open(path.with_suffix(".tmp"), "wb") as half:  # noqa: PTH123 — Path.open is replaced
                half.write(b"ne")
        raise PowerCut

    target = {"open": (Path, "open"), "fsync": (files.os, "fsync"), "replace": (Path, "replace")}[step]
    with monkeypatch.context() as patch:
        patch.setattr(*target, cut)
        with pytest.raises(PowerCut):
            write_atomically(path, "new")
    assert path.read_text(encoding="utf-8") == "old"

    write_atomically(path, "new")  # what the interrupted write left does not get in the way
    assert path.read_text(encoding="utf-8") == "new"
    assert [left.name for left in tmp_path.iterdir()] == ["project.json"]


def test_the_content_is_on_the_disk_before_it_takes_the_place_of_the_other(tmp_path, monkeypatch):
    path = tmp_path / "project.json"
    path.write_text("old", encoding="utf-8")
    seen = []
    fsync = files.os.fsync

    def spy(descriptor):
        fsync(descriptor)
        seen.append((path.read_text(encoding="utf-8"), path.with_suffix(".tmp").read_text(encoding="utf-8")))

    monkeypatch.setattr(files.os, "fsync", spy)
    write_atomically(path, "é new")
    assert seen == [("old", "é new")]


def test_a_missing_folder_is_created_only_when_that_is_wanted(tmp_path):
    write_atomically(tmp_path / "logs" / "a.json", "text")
    assert (tmp_path / "logs" / "a.json").read_text(encoding="utf-8") == "text"
    with pytest.raises(FileNotFoundError):
        write_atomically(tmp_path / "deleted project" / "project.json", "text", create_folder=False)
    assert not (tmp_path / "deleted project").exists()


def test_a_folder_used_by_another_program_is_renamed_once_it_is_free(tmp_path):
    folder = tmp_path / "before"
    folder.mkdir()
    reader = (folder / "part.step").open("wb")
    threading.Timer(0.2, reader.close).start()
    files.when_free(lambda: folder.rename(tmp_path / "after"))
    assert (tmp_path / "after" / "part.step").is_file()
