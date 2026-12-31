"""The open project. The server owns it, like the part: every page shows the same one.

The lock is never held while calling the job manager, which calls back here at the end of a job with
its own lock held.
"""

import threading
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from app.core.config import Settings, app_version
from app.core.errors import AppError
from app.schemas.common import ErrorCode
from app.schemas.project import (
    ModelSource,
    OpenProject,
    ProjectContent,
    ProjectContentChange,
    ProjectFile,
    ProjectList,
    Study,
)
from app.services.materials import default_material
from app.services.project_folder import ProjectFolder, save_project, upgrade_project
from app.services.project_names import name_from_file
from app.services.projects_location import complete_path, read_location, save_location


@dataclass(frozen=True, slots=True)
class StoredProject:
    path: Path
    file: ProjectFile


@dataclass(frozen=True, slots=True)
class _Opened:
    id: str
    stored: StoredProject
    revision: int = 0


class Workspace:
    def __init__(self, settings: Settings, on_change: Callable[[], None]) -> None:
        self._settings = settings
        chosen = read_location(settings)
        self._folder = ProjectFolder(chosen or settings.default_projects_dir, is_new=chosen is None)
        self._on_change = on_change
        self._lock = threading.Lock()
        self._opened: _Opened | None = None
        self._revision = 0

    @property
    def revision(self) -> int:
        """Changes with the open project, or with the list of projects."""
        return self._revision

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
            content=ProjectContent(note=file.note, study=file.study),
            needs_thumbnail=False,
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

    # The part has just been read: called just before it becomes visible

    def create(self, model: ModelSource, step: Path) -> None:
        study = Study(material=default_material(self._settings))
        file = ProjectFile(app_version=app_version(), modified_at=datetime.now(UTC), model=model, study=study)
        path = self._folder.create(name_from_file(model.file_name), file, step)
        with self._lock:
            self._opened = _Opened(uuid.uuid4().hex, StoredProject(path, file))
        self._changed()

    def open(self, name: str) -> None:
        with self._lock:  # read again: it may be the open one, saved since the reading started
            project = self.find(name)
            upgrade_project(project.path, project.file)
            self._opened = _Opened(uuid.uuid4().hex, project)
        self._changed()

    def change_model(self, project_id: str, model: ModelSource) -> None:
        with self._lock:
            opened = self._expect(project_id)
            self._save(opened, opened.revision, model=model)

    # Requests of the interface

    def save_content(self, change: ProjectContentChange) -> OpenProject:
        with self._lock:
            opened = self._expect(change.project_id)
            if opened.revision != change.revision:
                raise AppError(ErrorCode.PROJECT_CHANGED, status=409)
            content, before = change.content, opened.stored.file
            if (content.note, content.study) != (before.note, before.study):
                self._save(opened, opened.revision + 1, note=content.note, study=content.study)
            state = self.state
        assert state is not None
        return state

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
            self._folder, self._opened = place, None
        self._changed()
        return True

    def close(self) -> None:
        with self._lock:
            self._opened = None
        self._changed()

    def _expect(self, project_id: str) -> _Opened:
        if self._opened is None or self._opened.id != project_id:
            raise AppError(ErrorCode.PROJECT_CHANGED, status=409)
        return self._opened

    def _save(self, opened: _Opened, revision: int, **changes: object) -> None:
        """Nothing changes here when the disk refuses: the interface tries again."""
        path, before = opened.stored.path, opened.stored.file
        update = {**changes, "modified_at": datetime.now(UTC), "app_version": app_version()}
        after = before.model_copy(update=update)
        save_project(path, after, previous=before)
        self._opened = _Opened(opened.id, StoredProject(path, after), revision)
        self._changed()

    def _changed(self) -> None:
        self._revision += 1
        self._on_change()
