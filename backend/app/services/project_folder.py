"""Projects on the disk. Described in specs/003-projets-materiaux/contracts/project-folder.md."""

import logging
import os
import re
import shutil
import threading
import uuid
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path

from app.core.errors import AppError
from app.core.files import is_disk_full, when_free, write_atomically
from app.core.windows import RecycleBinUnavailableError
from app.schemas.analysis import Analysis
from app.schemas.common import ErrorCode
from app.schemas.project import ProjectFile, ProjectState, ProjectSummary
from app.services.analysis_folder import (
    ANALYSES_FOLDER,
    copy_analyses,
    folder_of,
    make_folder,
    write_analysis,
)
from app.services.project_names import check_name, numbered, with_usual_accents
from app.services.project_versions import (
    CURRENT_VERSION,
    TooRecentProject,
    UnreadableProject,
    parse,
    read_project,
    version_of,
)
from app.services.thumbnails import THUMBNAIL_FILE, thumbnail_version

logger = logging.getLogger(__name__)

PROJECT_FILE = "project.json"
PREVIOUS_FILE = "project.previous.json"
MODEL_FILE = "model.step"
UNFINISHED = re.compile(r"\.generativeflow-[0-9a-f]{32}")
"""Name of a folder that is not a project yet. Whole: a user may choose a name that only looks like it."""
UNFINISHED_FILES = frozenset({"project.tmp", "project.previous.tmp", "thumbnail.tmp"})
"""What a save is writing. See write_atomically."""
NOT_FOUND = 2  # a missing disk or parent folder is 3

_creation = threading.Lock()


class ProjectFolder:
    """The folder that holds the projects. A project is known by the name of its own folder."""

    def __init__(self, root: Path, is_new: bool = True) -> None:
        self.root = root
        self._is_new = is_new
        """It may not be there yet, if its parent is. Otherwise it held projects: never say there is none."""

    def list(self) -> list[ProjectSummary]:
        """From the last modified to the oldest. A damaged project never hides the others."""
        try:
            entries = [Path(entry.path) for entry in os.scandir(self.root) if entry.is_dir()]
        except OSError as error:
            if self._is_new and isinstance(error, FileNotFoundError) and self.root.parent.is_dir():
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

    def rename(self, name: str, new_name: str) -> Path:
        """The name of a project is only the one of its folder: nothing is written inside."""
        path = self._find_project(name)
        if new_name == name:
            return path
        new_name = with_usual_accents(new_name)
        check_name(new_name)
        target = self.root / new_name
        with self._movable(path):
            try:
                when_free(lambda: path.rename(target))
            except FileExistsError as error:
                raise AppError(ErrorCode.NAME_TAKEN, {"name": new_name}, status=409) from error
        return target

    def duplicate(self, name: str) -> Path:
        """Copy a project under the next free name.

        It may be saved meanwhile: each file is replaced at once, so each copy is whole.
        """
        path = self._find_project(name)
        self.read(name)  # a damaged one must not become two

        def fill(folder: Path) -> None:
            with self._movable(path, only=path):
                _copy_content(path, folder)

        return self._appear(name, fill)

    def delete(self, name: str, throw_away: Callable[[Path], None]) -> Path:
        """Hand a project over to the recycle bin."""
        path = self._find_project(name)
        try:
            with self._movable(path):
                when_free(lambda: throw_away(path))
        except RecycleBinUnavailableError as error:
            raise AppError(ErrorCode.RECYCLE_BIN_UNAVAILABLE, {"name": name}, status=409) from error
        return path

    def _find_project(self, name: str) -> Path:
        """For what changes a folder: the others belong to the user."""
        path = self.find(name)
        if not _is_project(path):
            raise AppError(ErrorCode.PROJECT_NOT_FOUND, {"name": name}, status=404)
        return path

    @contextmanager
    def _movable(self, path: Path, only: Path | None = None) -> Iterator[None]:
        """Say why Windows refuses to touch a project, or only its files when `only` is given."""
        try:
            yield
        except OSError as error:
            if only is not None and not Path(error.filename or "").is_relative_to(only):
                raise  # about the copy
            logger.warning("%s cannot be moved or read: %s", path, error)
            if not path.is_dir():
                raise AppError(ErrorCode.PROJECT_NOT_FOUND, {"name": path.name}, status=404) from error
            if error.winerror == NOT_FOUND:
                raise self._protected() from error
            raise AppError(ErrorCode.PROJECT_IN_USE, {"name": path.name}, status=409) from error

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
        folder = self.root / f".generativeflow-{uuid.uuid4().hex}"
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
                raise self._protected() from error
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
        for path in self.root.glob(".generativeflow-*"):
            if UNFINISHED.fullmatch(path.name):
                shutil.rmtree(path, ignore_errors=True)

    def _protected(self) -> AppError:
        logger.warning("Windows protects the projects folder: %s", self.root)
        return AppError(ErrorCode.PROJECTS_FOLDER_PROTECTED, {"folder": str(self.root)}, status=409)

    def _unavailable(self) -> AppError:
        logger.warning("The projects folder cannot be used: %s", self.root)
        return AppError(ErrorCode.PROJECTS_FOLDER_UNAVAILABLE, {"folder": str(self.root)}, status=409)


def save_project(path: Path, project: ProjectFile, previous: ProjectFile) -> None:
    """Replace the content of a project. The copy comes from the memory: the file may be damaged since."""
    with _explained(path):
        write_atomically(path / PREVIOUS_FILE, _text(previous), create_folder=False)
        write_atomically(path / PROJECT_FILE, _text(project), create_folder=False)


def save_thumbnail(path: Path, content: bytes) -> None:
    with _explained(path):
        write_atomically(path / THUMBNAIL_FILE, content, create_folder=False)


def make_analysis_folder(path: Path) -> Path:
    with _explained(path):
        return make_folder(path)


def save_analysis(path: Path, analysis: Analysis) -> None:
    with _explained(path):
        write_analysis(folder_of(path, analysis), analysis)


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


def _copy_content(source: Path, target: Path) -> None:
    for folder, folders, names in source.walk(on_error=_fail):  # otherwise, a part of it would be left out
        if folder == source and ANALYSES_FOLDER in folders:
            folders.remove(ANALYSES_FOLDER)
        copy = target / folder.relative_to(source)
        copy.mkdir(exist_ok=True)
        for name in names:
            if folder != source or name not in UNFINISHED_FILES:
                _copy_to_disk(folder / name, copy / name)
    copy_analyses(source, target, _copy_to_disk)


def _fail(error: OSError) -> None:
    raise error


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
    if is_disk_full(error):
        return AppError(ErrorCode.DISK_FULL, status=507)
    return None


def _summary(path: Path) -> ProjectSummary | None:
    """None for a folder that is not a project."""
    written, previous = _date(path / PROJECT_FILE), _date(path / PREVIOUS_FILE)
    date = written or previous
    if date is None or not _is_project(path):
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
        thumbnail=thumbnail_version(path),
    )


def _is_project(path: Path) -> bool:
    is_known = (path / PROJECT_FILE).exists() or (path / PREVIOUS_FILE).exists()
    return is_known and not UNFINISHED.fullmatch(path.name)


def _date(path: Path) -> datetime | None:
    try:
        return datetime.fromtimestamp(path.stat().st_mtime, UTC)
    except OSError:
        return None
