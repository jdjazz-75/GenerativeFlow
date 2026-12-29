from enum import StrEnum
from typing import Any

from pydantic import BaseModel, Field

from app.schemas.common import ErrorInfo


class JobKind(StrEnum):
    DEMO = "demo"


class JobStage(StrEnum):
    """Closed list, like the error codes: the frontend must translate every value."""

    COUNTING = "counting"


class JobStatus(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    CANCELLING = "cancelling"
    SUCCEEDED = "succeeded"
    CANCELLED = "cancelled"
    FAILED = "failed"


FINAL_STATUSES = frozenset({JobStatus.SUCCEEDED, JobStatus.CANCELLED, JobStatus.FAILED})


class JobRequest(BaseModel):
    kind: JobKind


class Job(BaseModel, frozen=True):
    id: str
    kind: JobKind
    status: JobStatus
    progress: float = Field(ge=0, le=1)
    stage: JobStage | None
    result: dict[str, Any] | None
    error: ErrorInfo | None

    @property
    def is_final(self) -> bool:
        return self.status in FINAL_STATUSES


class EngineEvent(BaseModel):
    """Full state, sent on every change and at least once per second."""

    instance_id: str
    job: Job | None
