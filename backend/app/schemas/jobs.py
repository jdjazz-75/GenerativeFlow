from enum import StrEnum
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.common import ErrorInfo


class JobKind(StrEnum):
    DEMO = "demo"
    IMPORT_STEP = "import_step"
    OPEN_PROJECT = "open_project"
    CHECK_STUDY = "check_study"
    PRESERVED_MESH = "preserved_mesh"
    MEASURE_WALLS = "measure_walls"
    VERIFY = "verify"
    ANALYSE = "analyse"


class JobStage(StrEnum):
    """Closed list, like the error codes: the frontend must translate every value."""

    COUNTING = "counting"
    READING = "reading"
    ANALYSING = "analysing"
    MESHING = "meshing"
    PREPARING = "preparing"
    SOLVING = "solving"
    EVALUATING = "evaluating"


class JobStatus(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    CANCELLING = "cancelling"
    SUCCEEDED = "succeeded"
    CANCELLED = "cancelled"
    FAILED = "failed"


FINAL_STATUSES = frozenset({JobStatus.SUCCEEDED, JobStatus.CANCELLED, JobStatus.FAILED})


class JobRequest(BaseModel):
    kind: Literal[JobKind.DEMO]
    """The other jobs need parameters: each has its own address."""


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
    model_revision: int
    """Changes with the part, or with the choice of a solid: time to read them again."""
    project_revision: int
    """Changes with the open project, or with the list of projects."""
    analysis_revision: int
    """Changes with the analyses of the open project."""
