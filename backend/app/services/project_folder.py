"""Projects on the disk. Described in specs/003-projets-materiaux/contracts/project-folder.md."""

import errno
import logging
import os
import shutil
import threading
import uuid
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path

from app.core.errors import AppError
from app.core.files import when_free, write_atomically
from app.schemas.common import ErrorCode
from app.schemas.project import ProjectFile, ProjectState, ProjectSummary
from app.services.project_names import numbered
from app.services.project_versions import (
    CURRENT_VERSION,
    TooRecentProject,
    UnreadableProject,
    parse,
    read_project,
    version_of,
)

logger = logging.getLogger(__name__)

PROJECT_FILE = "project.json"
PREVIOUS_FILE = "project.previous.json"
MODEL_FILE = "model.step"
UNFINISHED = ".generativeflow-"
"""Start of the name of a folder that is not a project yet."""
DISK_FULL = frozenset({39, 112})  # Windows has two codes for it
NOT_FOUND = 2  # a missing disk or parent folder is 3

_creation = threading.Lock()


class ProjectFolder:
    """The folder that holds the projects. A project is known by the name of its own folder."""

    def __init__(self, root: Path, is_new: bool = True) -> None:
        self.root = root
        self._is_new = is_new
        """It may not be there yet. Otherwise it held projects: never say that there is none."""

    def list(self) -> list[ProjectSummary]:
        """From the last modified to the oldest. A damaged project never hides the others."""
        try:
            entries = [Path(entry.path) for entry in os.scandir(self.root) if entry.is_dir()]
        except OSError as error:
            if self._is_new and isinstance(error, FileNotFoundError):
                return []  # created with the first project
            raise self._unavailable() from error
        found = [summary for path in entries if (summary := _summary(path)) is not None]
        return sorted(found, key=lambda project: (-project.modified_at.timestamp(), project.name.casefold()))

    def find(self, name: str) -> Path:
        """The name must be the one of an entry, so it can never lead out of the folder."""
        try:
            with os.scandir(self.root) as entries:
                for entry in entries:
                    if entry.name == name and entry.is_dir():
                        return Path(entry.path)
        except OSError as error:
            logger.warning("%s cannot be read: %s", self.root, error)
        raise AppError(ErrorCode.PROJECT_NOT_FOUND, {"name": name}, status=404)

    def read(self, name: str) -> ProjectFile:
        path = self.find(name)
        try:
            project = read_project((path / PROJECT_FILE).read_bytes())
        except TooRecentProject as error:
            raise AppError(ErrorCode.PROJECT_TOO_RECENT, {"name": name}, status=409) from error
        except (OSError, UnreadableProject) as error:
            logger.warning("%s cannot be read: %s", path / PROJECT_FILE, error)
            raise AppError(ErrorCode.PROJECT_DAMAGED, {"name": name}, status=409) from error
        if not (path / MODEL_FILE).is_file():
            raise AppError(ErrorCode.PROJECT_DAMAGED, {"name": name}, status=409)
        return project

    def make(self) -> None:
        """Make the folder itself, if it is not there yet."""
        with self._usable():
            self.root.mkdir(parents=True, exist_ok=True)

    def check(self) -> None:
        """Raise if no project could be created here."""
        with _creation, self._usable():
            self._make_unfinished().rmdir()

    def create(self, name: str, project: ProjectFile, step: Path) -> Path:
        """Make a project under this name, or the next free one."""

        def fill(folder: Path) -> None:
            _copy_to_disk(step, folder / MODEL_FILE)
            write_atomically(folder / PROJECT_FILE, _text(project), create_folder=False)

        return self._appear(name, fill)

    def _appear(self, name: str, fill: Callable[[Path], None]) -> Path:
        """Fill a folder, then give it its name: the project appears whole, or not at all."""
        with _creation:  # what another one is still filling would look abandoned
            try:
                folder = self._make_unfinished()
                try:
                    fill(folder)
                    return self._settle(folder, name)
                except BaseException:
                    shutil.rmtree(folder, ignore_errors=True)
                    raise
            except OSError as error:
                raise _disk_full(error) or self._unavailable() from error

    def _make_unfinished(self) -> Path:
        folder = self.root / f"{UNFINISHED}{uuid.uuid4().hex}"
        with self._usable():
            self.root.mkdir(parents=True, exist_ok=True)
            self._remove_unfinished()
            folder.mkdir()
        return folder

    @contextmanager
    def _usable(self) -> Iterator[None]:
        """Say why the folder itself cannot be used."""
        try:
            yield
        except OSError as error:
            # The answer of controlled folder access, the protection of Windows against ransomware.
            if error.winerror == NOT_FOUND:
                logger.warning("Windows protects the projects folder: %s", self.root)
                params: dict[str, str | float] = {"folder": str(self.root)}
                raise AppError(ErrorCode.PROJECTS_FOLDER_PROTECTED, params, status=409) from error
            raise _disk_full(error) or self._unavailable() from error

    def _settle(self, folder: Path, name: str) -> Path:
        for free_name in numbered(name):
            path = self.root / free_name
            try:
                when_free(lambda path=path: folder.rename(path))  # type: ignore[misc]
            except FileExistsError:
                continue
            return path
        raise AssertionError("there is always another number")

    def _remove_unfinished(self) -> None:
        for path in self.root.glob(f"{UNFINISHED}*"):
            shutil.rmtree(path, ignore_errors=True)

    def _unavailable(self) -> AppError:
        logger.warning("The projects folder cannot be used: %s", self.root)
        return AppError(ErrorCode.PROJECTS_FOLDER_UNAVAILABLE, {"folder": str(self.root)}, status=409)


def save_project(path: Path, project: ProjectFile, previous: ProjectFile) -> None:
    """Replace the content of a project. The copy comes from the memory: the file may be damaged since."""
    with _explained(path):
        write_atomically(path / PREVIOUS_FILE, _text(previous), create_folder=False)
        write_atomically(path / PROJECT_FILE, _text(project), create_folder=False)


def upgrade_project(path: Path, project: ProjectFile) -> None:
    """Write the current version of an older project. Its file stays, with the number of its version."""
    with _explained(path):
        content = (path / PROJECT_FILE).read_bytes()
        try:
            version = version_of(parse(content))
        except (UnreadableProject, TooRecentProject):
            return  # changed by hand since it was read
        if version == CURRENT_VERSION:
            return
        write_atomically(path / f"project.v{version}.json", content, create_folder=False)
        write_atomically(path / PROJECT_FILE, _text(project), create_folder=False)


def _text(project: ProjectFile) -> str:
    return project.model_dump_json(indent=2)


def _copy_to_disk(source: Path, target: Path) -> None:
    with source.open("rb") as original, target.open("wb") as copy:
        shutil.copyfileobj(original, copy, 1024 * 1024)
        copy.flush()
        os.fsync(copy.fileno())


@contextmanager
def _explained(path: Path) -> Iterator[None]:
    try:
        yield
    except OSError as error:
        logger.warning("%s cannot be saved: %s", path, error)
        if not path.is_dir():
            missing = AppError(ErrorCode.PROJECT_FOLDER_MISSING, {"name": path.name}, status=409)
            raise missing from error
        raise _disk_full(error) or AppError(ErrorCode.PROJECT_NOT_SAVED, status=409) from error


def _disk_full(error: OSError) -> AppError | None:
    if error.errno == errno.ENOSPC or error.winerror in DISK_FULL:
        return AppError(ErrorCode.DISK_FULL, status=507)
    return None


def _summary(path: Path) -> ProjectSummary | None:
    """None for a folder that is not a project."""
    if path.name.startswith(UNFINISHED):
        return None
    written, previous = _date(path / PROJECT_FILE), _date(path / PREVIOUS_FILE)
    date = written or previous
    if date is None:
        return None
    state, note = ProjectState.READY, ""
    try:
        project = read_project((path / PROJECT_FILE).read_bytes())
        date, note = project.modified_at, project.note
        if not (path / MODEL_FILE).is_file():
            state = ProjectState.PART_MISSING
    except TooRecentProject:
        state = ProjectState.TOO_RECENT
    except (OSError, UnreadableProject) as error:
        logger.warning("%s is damaged: %s", path, error)
        state = ProjectState.UNREADABLE
    return ProjectSummary(
        name=path.name,
        state=state,
        has_previous=previous is not None,
        modified_at=date,
        note=note,
        thumbnail=None,
    )


def _date(path: Path) -> datetime | None:
    try:
        return datetime.fromtimestamp(path.stat().st_mtime, UTC)
    except OSError:
        return None
