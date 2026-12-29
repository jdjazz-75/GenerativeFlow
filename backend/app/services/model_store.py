"""The part being worked on. The server owns it: every page shows the same one, even after a reload.

Each import has its own folder in the session: the STEP file, then what the engine makes of it. The
state only changes when an import succeeds, so a refused or cancelled one leaves the part as it was.
"""

import json
import logging
import shutil
import threading
import uuid
from collections.abc import AsyncIterator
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
    solid_index: int | None = None
    unit: LengthUnit | None = None


class ModelStore:
    def __init__(self, session_dir: Path, jobs: JobManager) -> None:
        self._session_dir = session_dir
        self._jobs = jobs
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

    async def import_file(self, file_name: str, content: AsyncIterator[bytes]) -> Job:
        """Receive a file, then start reading it.

        A refused file is received to its end all the same: a browser that is still sending does not
        read the answer.
        """
        source = _Import(uuid.uuid4().hex, PurePath(file_name).name)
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
        return self._import_again(_Import(choice.id, choice.file_name), solid_index=index)

    def correct_unit(self, part_id: str, unit: LengthUnit) -> Job:
        with self._lock:
            part, origin = self._state.part, self._part_origin
        if part is None or origin is None or part.id != part_id:
            raise AppError(ErrorCode.MODEL_CHANGED, status=409)
        if part.unit is None:
            raise AppError(ErrorCode.INVALID_REQUEST, {"field": "unit"}, status=422)
        return self._import_again(origin, unit=unit)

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
        job = self._jobs.current
        if job is not None and not job.is_final:
            return AppError(ErrorCode.JOB_BUSY, status=409)
        return None

    def _import_again(self, previous: _Import, **changes: Any) -> Job:  # noqa: ANN401
        """Read the same file with other settings, in a new folder: the shown one is still in use."""
        source = replace(previous, id=uuid.uuid4().hex, **changes)
        try:
            self._folder(source.id).mkdir(parents=True)
            shutil.copyfile(self._folder(previous.id) / SOURCE_FILE, self._folder(source.id) / SOURCE_FILE)
            return self._start(source)
        except FileNotFoundError as error:  # replaced in the meantime
            self._remove(source.id)
            raise AppError(ErrorCode.MODEL_CHANGED, status=409) from error
        except BaseException:
            self._remove(source.id)
            raise

    def _start(self, source: _Import) -> Job:
        params = {
            "folder": str(self._folder(source.id)),
            "solid_index": source.solid_index,
            "unit": None if source.unit is None else source.unit.value,
        }
        return self._jobs.submit(JobKind.IMPORT_STEP, params, lambda job: self._finish(source, job))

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
        with self._lock:
            before = self._state
            if is_choice:
                choice = SolidChoice.model_validate(description)
                self._change(ModelState(part=before.part, choice=choice))
            else:
                part = Part.model_validate(description)
                self._part_origin = source
                self._change(ModelState(part=part, choice=None))
        if before.part is not None and not is_choice:
            self._remove(before.part.id)
        if before.choice is not None:
            self._remove(before.choice.id)

    def _change(self, state: ModelState) -> None:
        self._state = state
        self._revision += 1

    def _folder(self, import_id: str) -> Path:
        return self._session_dir / import_id

    def _remove(self, import_id: str) -> None:
        """A file still being sent to a page stays until the next start."""
        with suppress(OSError):
            shutil.rmtree(self._folder(import_id))
