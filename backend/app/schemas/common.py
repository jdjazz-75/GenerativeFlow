from enum import StrEnum

from pydantic import BaseModel, Field


class ErrorCode(StrEnum):
    """Closed list: the frontend must translate every value, or it does not compile."""

    JOB_BUSY = "job_busy"
    JOB_NOT_FOUND = "job_not_found"
    JOB_FAILED = "job_failed"
    WORKER_CRASHED = "worker_crashed"
    FORBIDDEN_ORIGIN = "forbidden_origin"
    INVALID_REQUEST = "invalid_request"
    NOT_FOUND = "not_found"
    INTERNAL_ERROR = "internal_error"
    UNSUPPORTED_FORMAT = "unsupported_format"
    MESH_FORMAT = "mesh_format"
    FILE_TOO_LARGE = "file_too_large"
    STEP_UNREADABLE = "step_unreadable"
    NO_CLOSED_SOLID = "no_closed_solid"
    MODEL_CHANGED = "model_changed"


class ErrorInfo(BaseModel):
    code: ErrorCode
    params: dict[str, str | float] = Field(default_factory=dict)


class Health(BaseModel):
    app: str
    version: str
    instance_id: str
