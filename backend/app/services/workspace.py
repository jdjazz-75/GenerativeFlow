"""The open project. The server owns it, like the part: every page shows the same one.

The lock is never held while calling the job manager, which calls back here at the end of a job with
its own lock held.
"""

import threading
import uuid
from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import UTC, datetime
from pathlib import Path

from app.core import windows
from app.core.config import Settings, app_version
from app.core.errors import AppError
from app.schemas.analysis import Analysis
from app.schemas.common import ErrorCode
from app.schemas.project import (
    ModelSource,
    OpenProject,
    ProjectContent,
    ProjectContentChange,
    ProjectFile,
    ProjectList,
)
from app.services.analysis_folder import folder_of, read_analyses, remove_folder
from app.services.materials import default_material
from app.services.project_folder import (
    ProjectFolder,
    make_analysis_folder,
    save_analysis,
    save_project,
    save_thumbnail,
    upgrade_project,
)
from app.services.project_names import name_from_file
from app.services.projects_location import complete_path, read_location, save_location
from app.services.studies import first_study, rescaled
from app.services.thumbnails import (
    MAX_THUMBNAIL_BYTES,
    forget_thumbnail,
    is_thumbnail,
    read_thumbnail,
    thumbnail_version,
)


@dataclass(frozen=True, slots=True)
class StoredProject:
    path: Path
    file: ProjectFile


@dataclass(frozen=True, slots=True)
class _Opened:
    id: str
    stored: StoredProject
    part_id: str
    has_thumbnail: bool = False
    revision: int = 0
    analyses: tuple[Analysis, ...] = ()
    """One per study at most, even if the study was just deleted: the user may take that back."""


def _content(file: ProjectFile) -> ProjectContent:
    return ProjectContent(**{name: getattr(file, name) for name in ProjectContent.model_fields})


class Workspace:
    def __init__(self, settings: Settings, on_change: Callable[[], None]) -> None:
        self._settings = settings
        chosen = read_location(settings)
        self._folder = ProjectFolder(chosen or settings.default_projects_dir, is_new=chosen is None)
        self._on_change = on_change
        self._lock = threading.Lock()
        self._opened: _Opened | None = None
        self._revision = 0
        self._analysis_revision = 0

    @property
    def revision(self) -> int:
        """Changes with the open project, or with the list of projects."""
        return self._revision

    @property
    def analysis_revision(self) -> int:
        """Changes with the analyses of the open project."""
        return self._analysis_revision

    @property
    def analyses(self) -> tuple[Analysis, ...]:
        opened = self._opened
        return () if opened is None else opened.analyses

    @property
    def state(self) -> OpenProject | None:
        opened = self._opened
        if opened is None:
            return None
        file = opened.stored.file
        return OpenProject(
            id=opened.id,
            name=opened.stored.path.name,
            revision=opened.revision,
            content=_content(file),
            part_id=opened.part_id,
            needs_thumbnail=not opened.has_thumbnail,
        )

    def projects(self) -> ProjectList:
        folder = self._folder
        is_default = folder.root == self._settings.default_projects_dir
        try:
            problem, projects = None, folder.list()
        except AppError as error:
            problem, projects = error.info.code, []
        return ProjectList(
            folder=str(folder.root), is_default_folder=is_default, problem=problem, projects=projects
        )

    def folder_of(self, name: str | None) -> Path:
        """The folder of a project, or the one that holds them all."""
        if name is not None:
            return self._folder.find(name)
        folder = self._folder
        folder.make()
        return folder.root

    def find(self, name: str) -> StoredProject:
        return StoredProject(self._folder.find(name), self._folder.read(name))

    def thumbnail(self, name: str, version: str) -> bytes:
        """The picture that the list announced, and no other: the browser keeps it."""
        path = self._folder.find(name)
        content = read_thumbnail(path) if thumbnail_version(path) == version else None
        if content is None:
            raise AppError(ErrorCode.PROJECT_NOT_FOUND, {"name": name}, status=404)
        return content

    # The part has just been read: called just before it becomes visible

    def create(self, model: ModelSource, step: Path, part_id: str) -> None:
        study = first_study(default_material(self._settings))
        file = ProjectFile(
            app_version=app_version(),
            modified_at=datetime.now(UTC),
            model=model,
            studies=[study],
            active_study_id=study.id,
        )
        path = self._folder.create(name_from_file(model.file_name), file, step)
        with self._lock:
            self._show(_Opened(uuid.uuid4().hex, StoredProject(path, file), part_id))
        self._changed()

    def open(self, name: str, part_id: str) -> None:
        with self._lock:  # read again: it may be the open one, saved since the reading started
            project = self.find(name)
            upgrade_project(project.path, project.file)
            has_thumbnail = read_thumbnail(project.path) is not None
            analyses = tuple(read_analyses(project.path, {study.id for study in project.file.studies}))
            self._show(_Opened(uuid.uuid4().hex, project, part_id, has_thumbnail, analyses=analyses))
        self._changed()

    def change_model(self, project_id: str, model: ModelSource, part_id: str, scale: float) -> None:
        """The same part, with another size: `scale` is how much larger it is than before."""
        with self._lock:
            opened = self._expect(project_id)
            before = opened.stored.file.studies
            studies = [rescaled(study, scale) for study in before]
            # A page must not write its old places over the new ones.
            revision = opened.revision + (studies != before)
            later = replace(opened, part_id=part_id, has_thumbnail=False, revision=revision, analyses=())
            self._save(later, model=model, studies=studies)
            forget_thumbnail(opened.stored.path)
            for analysis in opened.analyses:
                remove_folder(folder_of(opened.stored.path, analysis))

    # Requests of the interface

    def save_content(self, change: ProjectContentChange) -> OpenProject:
        with self._lock:
            opened = self._expect(change.project_id)
            if opened.revision != change.revision:
                raise AppError(ErrorCode.PROJECT_CHANGED, status=409)
            content = change.content
            if content != _content(opened.stored.file):
                fields = {name: getattr(content, name) for name in ProjectContent.model_fields}
                self._save(replace(opened, revision=opened.revision + 1), **fields)
            state = self.state
        assert state is not None
        return state

    def save_thumbnail(self, part_id: str, content: bytes) -> None:
        """Known by the part, not by the project: a page may still show the part of the previous one."""
        if len(content) > MAX_THUMBNAIL_BYTES:
            raise AppError(ErrorCode.FILE_TOO_LARGE, {"limit_mb": MAX_THUMBNAIL_BYTES / 1e6}, status=413)
        if not is_thumbnail(content):
            raise AppError(ErrorCode.INVALID_REQUEST, {"field": "thumbnail"}, status=422)
        with self._lock:
            opened = self._opened
            if opened is None or opened.part_id != part_id:
                raise AppError(ErrorCode.PROJECT_CHANGED, status=409)
            if opened.has_thumbnail:
                return  # another page was faster
            save_thumbnail(opened.stored.path, content)
            self._show(replace(opened, has_thumbnail=True))
        self._changed()

    def make_analysis_folder(self, part_id: str) -> Path:
        """Where the engine writes. It counts for nothing until `keep_analysis`."""
        with self._lock:
            return make_analysis_folder(self._expect_part(part_id).stored.path)

    def keep_analysis(self, part_id: str, analysis: Analysis) -> None:
        """The previous one of the same study goes away, once this one is whole."""
        with self._lock:
            opened = self._expect_part(part_id)
            save_analysis(opened.stored.path, analysis)
            others = [one for one in opened.analyses if one.study.id != analysis.study.id]
            self._show(replace(opened, analyses=(*others, analysis)))
            for one in opened.analyses:
                if one not in others:
                    remove_folder(folder_of(opened.stored.path, one))
        self._on_change()

    def surface_folder(self, analysis_id: str) -> Path:
        """The identifier is only looked for among the known ones: it never makes a path."""
        opened = self._opened
        for analysis in () if opened is None else opened.analyses:
            if opened is not None and analysis.id == analysis_id:
                return folder_of(opened.stored.path, analysis)
        raise AppError(ErrorCode.ANALYSIS_NOT_FOUND, status=404)

    def rename(self, name: str, new_name: str) -> None:
        """The open project stays open, with the same content and the same revision."""
        with self._lock:  # a save must find the folder where it expects it
            before = self._folder.find(name)
            after = self._folder.rename(name, new_name)
            opened = self._opened
            if opened is not None and opened.stored.path == before:
                self._show(replace(opened, stored=StoredProject(after, opened.stored.file)))
        self._changed()

    def duplicate(self, name: str) -> str:
        """Return the name of the copy. The open project stays the same."""
        copy = self._folder.duplicate(name)
        self._changed()
        return copy.name

    def delete(self, name: str) -> bool:
        """Send a project to the recycle bin. True if it was the open one, which is then closed."""
        with self._lock:
            path = self._folder.delete(name, self._throw_away)
            was_open = self._opened is not None and self._opened.stored.path == path
            if was_open:
                self._show(None)
        self._changed()
        return was_open

    def _throw_away(self, path: Path) -> None:
        if self._settings.uses_recycle_bin:
            windows.recycle(path)
            return
        self._settings.recycled_dir.mkdir(parents=True, exist_ok=True)
        path.rename(self._settings.recycled_dir / f"{path.name} {uuid.uuid4().hex[:8]}")

    def move(self, folder: str | None) -> bool:
        """Look for the projects in another folder, or in the default one. False if it is the same.

        Nothing changes when this folder cannot be used.
        """
        default = self._settings.default_projects_dir
        root = default if folder is None else complete_path(folder)
        with self._lock:
            if root == self._folder.root:
                return False
            place = ProjectFolder(root, is_new=root == default)
            place.check()
            save_location(self._settings, None if root == default else root)
            self._folder = place
            self._show(None)
        self._changed()
        return True

    def close(self) -> None:
        with self._lock:
            self._show(None)
        self._changed()

    def _expect(self, project_id: str) -> _Opened:
        if self._opened is None or self._opened.id != project_id:
            raise AppError(ErrorCode.PROJECT_CHANGED, status=409)
        return self._opened

    def _expect_part(self, part_id: str) -> _Opened:
        if self._opened is None or self._opened.part_id != part_id:
            raise AppError(ErrorCode.MODEL_CHANGED, status=409)
        return self._opened

    def _save(self, opened: _Opened, **changes: object) -> None:
        """Nothing changes here when the disk refuses: the interface tries again."""
        path, before = opened.stored.path, opened.stored.file
        update = {**changes, "modified_at": datetime.now(UTC), "app_version": app_version()}
        after = before.model_copy(update=update)
        save_project(path, after, previous=before)
        self._show(replace(opened, stored=StoredProject(path, after)))
        self._changed()

    def _show(self, opened: _Opened | None) -> None:
        before = self.analyses
        self._opened = opened
        if self.analyses != before:
            self._analysis_revision += 1

    def _changed(self) -> None:
        self._revision += 1
        self._on_change()
