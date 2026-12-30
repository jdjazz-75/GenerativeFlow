import ctypes
from pathlib import Path

from app.core.config import Settings
from app.core.windows import documents_dir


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
