"""Where the projects are, when the user has chosen another place than the documents."""

import logging
from pathlib import Path

from pydantic import ValidationError

from app.core.config import Settings
from app.core.errors import AppError
from app.core.files import when_free, write_atomically
from app.schemas.common import ErrorCode
from app.schemas.project import ProjectsLocation

logger = logging.getLogger(__name__)

FILE_NAME = "projects.json"


def complete_path(text: str) -> Path:
    """The folder the user means. The Windows explorer copies a path between quotes."""
    path = text.strip().strip('"').strip()
    if not Path(path).is_absolute() or "\0" in path:
        raise AppError(ErrorCode.PROJECTS_FOLDER_RELATIVE, {"folder": path}, status=422)
    return Path(path)


def read_location(settings: Settings) -> Path | None:
    """None for the default place."""
    file = settings.data_dir / FILE_NAME
    try:
        folder = ProjectsLocation.model_validate_json(when_free(file.read_bytes)).folder
        return None if folder is None else complete_path(folder)
    except FileNotFoundError:
        return None
    except (OSError, ValidationError, AppError) as error:
        logger.warning("%s cannot be used, default place: %s", file, error)
        return None


def save_location(settings: Settings, folder: Path | None) -> None:
    location = ProjectsLocation(folder=None if folder is None else str(folder))
    write_atomically(settings.data_dir / FILE_NAME, location.model_dump_json(indent=2))
