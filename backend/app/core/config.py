"""Settings of the running application, read once from the environment."""

import os
import tomllib
from dataclasses import dataclass, field
from functools import cache
from pathlib import Path

from app.core.windows import documents_dir

BACKEND_DIR = Path(__file__).parents[2]
PROJECT_DIR = BACKEND_DIR.parent


@cache
def app_version() -> str:
    project = tomllib.loads((BACKEND_DIR / "pyproject.toml").read_text(encoding="utf-8"))
    return str(project["project"]["version"])


def default_compute_threads() -> int:
    """Leave two threads free so that the PC stays usable (constitution)."""
    return max(1, (os.cpu_count() or 1) - 2)


@dataclass(frozen=True, slots=True)
class Settings:
    data_dir: Path
    frontend_dir: Path = PROJECT_DIR / "frontend" / "dist"
    compute_threads: int = field(default_factory=default_compute_threads)
    open_browser: bool = True
    projects_dir: Path | None = None
    uses_recycle_bin: bool = False
    """Never the one of the user unless asked, as for the projects."""

    @property
    def default_projects_dir(self) -> Path:
        """Never the documents of the user unless asked: a test only gives the data folder."""
        return self.projects_dir or self.data_dir / "projects"

    @property
    def log_dir(self) -> Path:
        return self.data_dir / "logs"

    @property
    def compiled_dir(self) -> Path:
        """Functions of the engine compiled for this processor. Made again when missing."""
        return self.data_dir / "numba-cache"

    @property
    def session_dir(self) -> Path:
        """The imported part. Emptied each time the application starts."""
        return self.data_dir / "session"

    @property
    def recycled_dir(self) -> Path:
        """Takes the place of the recycle bin in a trial."""
        return self.data_dir / "recycled"

    @classmethod
    def from_env(cls) -> "Settings":
        custom_dir = os.environ.get("GENERATIVEFLOW_DATA_DIR")
        local_app_data = os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local"
        return cls(
            data_dir=Path(custom_dir) if custom_dir else Path(local_app_data) / "GenerativeFlow",
            open_browser=os.environ.get("GENERATIVEFLOW_NO_BROWSER") != "1",
            projects_dir=None if custom_dir else documents_dir() / "GenerativeFlow",
            uses_recycle_bin=not custom_dir,
        )
