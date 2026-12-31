import ctypes
import shutil
import winreg
from pathlib import Path

import pytest

from app.core import windows
from app.core.config import Settings
from app.core.windows import RecycleBinUnavailableError, documents_dir, recycle


def test_documents_are_where_windows_says(monkeypatch):
    folder = documents_dir()
    assert folder.is_absolute() and folder.is_dir()
    monkeypatch.setenv("USERPROFILE", "C:\\nowhere")  # moving it is not a matter of variables
    assert documents_dir() == folder


def test_the_usual_place_is_used_when_windows_does_not_answer(monkeypatch):
    class Refusing:
        argtypes = None

        def __call__(self, *_):
            return -2147024894

    class Shell:
        SHGetKnownFolderPath = Refusing()

    monkeypatch.setattr(ctypes.windll, "shell32", Shell())
    assert documents_dir() == Path.home() / "Documents"


def test_projects_are_in_the_documents(monkeypatch):
    monkeypatch.delenv("GENERATIVEFLOW_DATA_DIR", raising=False)
    assert Settings.from_env().default_projects_dir == documents_dir() / "GenerativeFlow"


def test_a_trial_keeps_its_projects_away_from_the_documents(monkeypatch, tmp_path):
    monkeypatch.setenv("GENERATIVEFLOW_DATA_DIR", str(tmp_path))
    assert Settings.from_env().default_projects_dir == tmp_path / "projects"
    assert Settings(data_dir=tmp_path).default_projects_dir == tmp_path / "projects"


class Bin:
    """What Windows says of a disk and of its recycle bin."""

    def __init__(self, monkeypatch):
        self.received: list[Path] = []
        self.settings: dict[str, int] = {"MaxCapacity": 1, "NukeOnDelete": 0}
        self.is_forbidden = False
        self.drive_type = windows.DRIVE_FIXED
        monkeypatch.setattr(windows, "send2trash", self._receive)
        monkeypatch.setattr(windows, "_drive_type", lambda _: self.drive_type)
        monkeypatch.setattr(windows, "_registry_number", self._number)

    def _receive(self, path: Path) -> None:
        self.received.append(path)
        shutil.rmtree(path)

    def _number(self, _root: int, key: str, name: str) -> int | None:
        return int(self.is_forbidden) if name == "NoRecycleFiles" else self.settings.get(name)


@pytest.fixture
def recycle_bin(monkeypatch) -> Bin:
    return Bin(monkeypatch)


@pytest.fixture
def unwanted(tmp_path) -> Path:
    folder = tmp_path / "Équerre"
    (folder / "results").mkdir(parents=True)
    (folder / "results" / "mesh.bin").write_bytes(b"x" * 600_000)
    (folder / "model.step").write_bytes(b"x" * 300_000)
    return folder


def test_a_folder_goes_to_the_recycle_bin(recycle_bin, unwanted):
    recycle(unwanted)
    assert recycle_bin.received == [unwanted]


@pytest.mark.parametrize("settings", [{}, {"MaxCapacity": 1}])
def test_a_bin_that_was_never_set_is_used(recycle_bin, unwanted, settings):
    recycle_bin.settings = settings
    recycle(unwanted)
    assert recycle_bin.received == [unwanted]


@pytest.mark.parametrize(
    "reason", ["usb key", "network", "disabled", "forbidden", "too small", "unknown disk"]
)
def test_nothing_is_deleted_for_good(recycle_bin, unwanted, monkeypatch, reason):
    """Windows would do it without a word."""
    match reason:
        case "usb key":
            recycle_bin.drive_type = 2
        case "network":
            recycle_bin.drive_type = 4
        case "disabled":
            recycle_bin.settings["NukeOnDelete"] = 1
        case "forbidden":
            recycle_bin.is_forbidden = True
        case "too small":
            (unwanted / "results" / "more.bin").write_bytes(b"x" * 200_000)
        case "unknown disk":
            monkeypatch.setattr(windows, "_volume", lambda _: None)
    with pytest.raises(RecycleBinUnavailableError):
        recycle(unwanted)
    assert recycle_bin.received == []
    assert (unwanted / "model.step").is_file()


def test_a_folder_that_windows_leaves_there_is_not_taken_for_deleted(recycle_bin, unwanted, monkeypatch):
    monkeypatch.setattr(windows, "send2trash", lambda _: None)
    with pytest.raises(PermissionError):
        recycle(unwanted)


def test_the_disk_of_this_pc_is_recognised(tmp_path):
    """The real questions to Windows, without deleting anything."""
    volume = windows._volume(tmp_path)
    assert volume is not None
    root, name = volume
    assert tmp_path.is_relative_to(root)
    assert name.startswith("{") and name.endswith("}")
    assert windows._drive_type(root) == windows.DRIVE_FIXED
    assert windows._registry_number(winreg.HKEY_CURRENT_USER, "Software\\GenerativeFlow nowhere", "x") is None


def test_only_the_installed_application_uses_the_real_recycle_bin(monkeypatch, tmp_path):
    monkeypatch.delenv("GENERATIVEFLOW_DATA_DIR", raising=False)
    assert Settings.from_env().uses_recycle_bin
    monkeypatch.setenv("GENERATIVEFLOW_DATA_DIR", str(tmp_path))
    assert not Settings.from_env().uses_recycle_bin
    assert not Settings(data_dir=tmp_path).uses_recycle_bin
