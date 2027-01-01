"""The part being worked on. The server owns it: every page shows the same one, even after a reload.

Each import has its own folder in the session: the STEP file, then what the engine makes of it. The
state only changes when an import succeeds, so a refused or cancelled one leaves the part as it was.

A part always belongs to the open project. Whatever starts a reading (a new file, a chosen solid, a
corrected unit, a project to open) says what becomes of the project once the part is ready.
"""

import json
import logging
import shutil
import threading
import uuid
from collections.abc import AsyncIterator, Callable
from contextlib import suppress
from dataclasses import dataclass, replace
from pathlib import Path, PurePath
from typing import Any

from app.core.errors import AppError
from app.jobs.manager import JobManager
from app.schemas.common import ErrorCode
from app.schemas.jobs import Job, JobKind, JobStatus
from app.schemas.model import (
    LengthUnit,
    ModelState,
    Part,
    SolidChoice,
)
from app.schemas.project import ModelSource
from app.services.project_folder import MODEL_FILE
from app.services.workspace import Workspace
from engine.units import UNIT_MM

logger = logging.getLogger(__name__)

STEP_EXTENSIONS = frozenset({".step", ".stp"})
MESH_EXTENSIONS = frozenset({".stl", ".obj", ".3mf"})
MAX_FILE_MB = 200

# Written and read by engine/geometry/importing.py, which the API process never loads.
SOURCE_FILE = "source.step"
MESH_FILE = "mesh.bin"
DESCRIPTION_FILE = "description.json"


@dataclass(frozen=True, slots=True)
class _Import:
    id: str
    file_name: str
    settle: Callable[[ModelSource, Path, str], None]
    """Create, open or change the project, just before its part becomes visible. Given: how to read the
    part again, its file and its identifier."""
    solid_index: int | None = None
    unit: LengthUnit | None = None
    kind: JobKind = JobKind.IMPORT_STEP


class ModelStore:
    def __init__(self, session_dir: Path, jobs: JobManager, workspace: Workspace) -> None:
        self._session_dir = session_dir
        self._jobs = jobs
        self._workspace = workspace
        self._lock = threading.Lock()
        self._state = ModelState(part=None, choice=None)
        self._part_origin: _Import | None = None
        self._revision = 0

    @property
    def state(self) -> ModelState:
        return self._state

    @property
    def revision(self) -> int:
        return self._revision

    def clear_session(self) -> None:
        shutil.rmtree(self._session_dir, ignore_errors=True)

    def mesh_path(self, mesh_id: str) -> Path:
        state = self._state
        if mesh_id not in {shown.id for shown in (state.part, state.choice) if shown is not None}:
            raise AppError(ErrorCode.MODEL_CHANGED, status=404)
        path = self._folder(mesh_id) / MESH_FILE
        if not path.is_file():  # replaced just now, or deleted by hand
            raise AppError(ErrorCode.MODEL_CHANGED, status=404)
        return path

    def open_part(self) -> Part:
        part = self._state.part
        if part is None:
            raise AppError(ErrorCode.MODEL_CHANGED, status=409)
        return part

    def part_folder(self, part_id: str) -> Path:
        """Where the engine finds the part being shown, and no other."""
        if self.open_part().id != part_id:
            raise AppError(ErrorCode.MODEL_CHANGED, status=409)
        return self._folder(part_id)

    async def import_file(self, file_name: str, content: AsyncIterator[bytes]) -> Job:
        """Receive a file, then start reading it.

        A refused file is received to its end all the same: a browser that is still sending does not
        read the answer.
        """
        source = _Import(uuid.uuid4().hex, PurePath(file_name).name, self._workspace.create)
        refusal = self._refusal(source.file_name)
        folder = self._folder(source.id)
        received = 0
        try:
            folder.mkdir(parents=True)
            with (folder / SOURCE_FILE).open("wb") as file:
                async for chunk in content:
                    received += len(chunk)
                    if received > MAX_FILE_MB * 1_000_000:
                        refusal = refusal or AppError(
                            ErrorCode.FILE_TOO_LARGE, {"limit_mb": MAX_FILE_MB}, status=413
                        )
                    if refusal is None:
                        file.write(chunk)
            if refusal is not None:
                raise refusal
            return self._start(source)
        except BaseException:  # the page may also have been closed in the middle
            self._remove(source.id)
            raise

    def choose_solid(self, choice_id: str, index: int) -> Job:
        choice = self._state.choice
        if choice is None or choice.id != choice_id:
            raise AppError(ErrorCode.MODEL_CHANGED, status=409)
        if index not in {solid.index for solid in choice.solids}:
            raise AppError(ErrorCode.INVALID_REQUEST, {"field": "index"}, status=422)
        return self._read_again(
            _Import(choice.id, choice.file_name, self._workspace.create), solid_index=index
        )

    def correct_unit(self, part_id: str, unit: LengthUnit) -> Job:
        with self._lock:
            part, origin = self._state.part, self._part_origin
        if part is None or origin is None or part.id != part_id:
            raise AppError(ErrorCode.MODEL_CHANGED, status=409)
        if part.unit is None:
            raise AppError(ErrorCode.INVALID_REQUEST, {"field": "unit"}, status=422)
        project = self._workspace.state
        if project is None:
            raise AppError(ErrorCode.PROJECT_CHANGED, status=409)

        scale = UNIT_MM[unit] / UNIT_MM[part.unit]

        def settle(model: ModelSource, _: Path, new_part_id: str) -> None:
            self._workspace.change_model(project.id, model, new_part_id, scale)

        return self._read_again(origin, unit=unit, settle=settle, kind=JobKind.IMPORT_STEP)

    def open_project(self, name: str) -> Job:
        """Read the part of a project again. The current one stays open until this succeeds."""
        self._refuse_if_busy()
        project = self._workspace.find(name)
        model = project.file.model
        source = _Import(
            uuid.uuid4().hex,
            model.file_name,
            lambda _, __, part_id: self._workspace.open(name, part_id),
            model.solid_index,
            model.unit,
            JobKind.OPEN_PROJECT,
        )
        try:
            return self._copy_and_start(project.path / MODEL_FILE, source)
        except FileNotFoundError as error:
            raise AppError(ErrorCode.PROJECT_DAMAGED, {"name": name}, status=409) from error

    def close_project(self) -> None:
        self._refuse_if_busy()
        self._forget()
        self._workspace.close()

    def move_projects(self, folder: str | None) -> None:
        """Look for the projects in another folder. The open one is closed: it is not among them."""
        self._refuse_if_busy()
        if self._workspace.move(folder):
            self._forget()

    def rename_project(self, name: str, new_name: str) -> None:
        self._refuse_if_busy()  # a reading ends by opening a project under the name it had
        self._workspace.rename(name, new_name)

    def delete_project(self, name: str) -> None:
        self._refuse_if_busy()
        if self._workspace.delete(name):
            self._forget()

    def _forget(self) -> None:
        with self._lock:
            before = self._state
            self._part_origin = None
            self._change(ModelState(part=None, choice=None))
        for shown in (before.part, before.choice):
            if shown is not None:
                self._remove(shown.id)

    def drop_choice(self) -> None:
        with self._lock:
            choice = self._state.choice
            if choice is None:
                return
            self._change(ModelState(part=self._state.part, choice=None))
        self._remove(choice.id)

    def _refusal(self, file_name: str) -> AppError | None:
        extension = PurePath(file_name).suffix.lower()
        if extension not in STEP_EXTENSIONS:
            code = ErrorCode.MESH_FORMAT if extension in MESH_EXTENSIONS else ErrorCode.UNSUPPORTED_FORMAT
            return AppError(code, {"extension": extension}, status=415)
        return AppError(ErrorCode.JOB_BUSY, status=409) if self._is_busy() else None

    def _is_busy(self) -> bool:
        job = self._jobs.current
        return job is not None and not job.is_final

    def _refuse_if_busy(self) -> None:
        if self._is_busy():
            raise AppError(ErrorCode.JOB_BUSY, status=409)

    def _read_again(self, previous: _Import, **changes: Any) -> Job:  # noqa: ANN401
        """Read the same file with other settings, in a new folder: the shown one is still in use."""
        source = replace(previous, id=uuid.uuid4().hex, **changes)
        try:
            return self._copy_and_start(self._folder(previous.id) / SOURCE_FILE, source)
        except FileNotFoundError as error:  # replaced in the meantime
            raise AppError(ErrorCode.MODEL_CHANGED, status=409) from error

    def _copy_and_start(self, step: Path, source: _Import) -> Job:
        try:
            self._folder(source.id).mkdir(parents=True)
            shutil.copyfile(step, self._folder(source.id) / SOURCE_FILE)
            return self._start(source)
        except BaseException:
            self._remove(source.id)
            raise

    def _start(self, source: _Import) -> Job:
        params = {
            "folder": str(self._folder(source.id)),
            "solid_index": source.solid_index,
            "unit": None if source.unit is None else source.unit.value,
        }
        return self._jobs.submit(source.kind, params, lambda job: self._finish(source, job))

    def _finish(self, source: _Import, job: Job) -> None:
        """Called by the job manager, just before the end of the job becomes visible."""
        if job.status is not JobStatus.SUCCEEDED or job.result is None:
            self._remove(source.id)
            return
        try:
            self._install(source, is_choice=job.result["outcome"] == "choice")
        except BaseException:
            self._remove(source.id)
            raise

    def _install(self, source: _Import, is_choice: bool) -> None:
        text = (self._folder(source.id) / DESCRIPTION_FILE).read_text(encoding="utf-8")
        description = {"id": source.id, "file_name": source.file_name, **json.loads(text)}
        if is_choice:
            if source.kind is JobKind.OPEN_PROJECT:  # its file held only one solid when it was saved
                raise AppError(ErrorCode.STEP_UNREADABLE)
            choice, part = SolidChoice.model_validate(description), None
        else:
            choice, part = None, Part.model_validate(description)
            model = ModelSource(file_name=source.file_name, solid_index=source.solid_index, unit=source.unit)
            source.settle(model, self._folder(source.id) / SOURCE_FILE, source.id)
        with self._lock:
            before = self._state
            if part is not None:
                self._part_origin = source
            self._change(ModelState(part=part or before.part, choice=choice))
        if before.part is not None and not is_choice:
            self._remove(before.part.id)
        if before.choice is not None:
            self._remove(before.choice.id)

    def _change(self, state: ModelState) -> None:
        self._state = state
        self._revision += 1
        self._jobs.notify()

    def _folder(self, import_id: str) -> Path:
        return self._session_dir / import_id

    def _remove(self, import_id: str) -> None:
        """A file still being sent to a page stays until the next start."""
        with suppress(OSError):
            shutil.rmtree(self._folder(import_id))
