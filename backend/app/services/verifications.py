"""The last time the engine was checked on this PC, and whether that still holds."""

import hashlib
import logging
from datetime import UTC, datetime
from functools import cache

from pydantic import BaseModel, Field, ValidationError

from app.core.config import BACKEND_DIR, Settings
from app.core.errors import AppError
from app.core.files import write_atomically
from app.jobs.manager import JobManager
from app.schemas.common import ErrorCode
from app.schemas.jobs import Job, JobKind, JobStatus
from app.schemas.verification import ReferenceCheck, Verification
from app.services.speed import keep_speed

logger = logging.getLogger(__name__)

FILE_NAME = "verification.json"


@cache
def engine_version() -> str:
    """Changes with anything that could change a result. Read once: the code that runs does not change."""
    content = hashlib.sha256()
    for path in [*sorted((BACKEND_DIR / "engine").rglob("*.py")), BACKEND_DIR / "requirements.lock"]:
        content.update(path.relative_to(BACKEND_DIR).as_posix().encode())
        content.update(path.read_bytes().replace(b"\r\n", b"\n"))  # Git may write either
    return content.hexdigest()


class _Saved(BaseModel):
    date: datetime
    engine: str
    checks: list[ReferenceCheck] = Field(min_length=1)


class Verifications:
    def __init__(self, settings: Settings, jobs: JobManager) -> None:
        self._settings = settings
        self._jobs = jobs

    def read(self) -> Verification | None:
        path = self._settings.data_dir / FILE_NAME
        try:
            saved = _Saved.model_validate_json(path.read_bytes())
        except FileNotFoundError:
            return None
        except (OSError, ValidationError) as error:
            logger.warning("%s cannot be used, the engine must be verified again: %s", path, error)
            return None
        return Verification(
            date=saved.date,
            checks=saved.checks,
            is_passed=all(check.is_passed for check in saved.checks),
            is_outdated=saved.engine != engine_version(),
        )

    def start(self) -> Job:
        return self._jobs.submit(JobKind.VERIFY, on_finish=self._keep)

    def _keep(self, job: Job) -> None:
        """A case that went wrong is a result to keep, and a failure to announce."""
        if job.status is not JobStatus.SUCCEEDED or job.result is None:
            return
        saved = _Saved.model_validate(
            {"date": datetime.now(UTC), "engine": engine_version(), "checks": job.result["checks"]}
        )
        write_atomically(self._settings.data_dir / FILE_NAME, saved.model_dump_json(indent=2))
        if job.result["speed"]:
            keep_speed(self._settings, job.result["speed"])
        for check in saved.checks:
            if not check.is_passed:
                raise AppError(ErrorCode.VERIFICATION_FAILED, status=500, params={"case": check.code.value})
