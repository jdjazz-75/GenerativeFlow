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
    PROJECT_NOT_FOUND = "project_not_found"
    PROJECT_CHANGED = "project_changed"
    PROJECT_DAMAGED = "project_damaged"
    PROJECT_TOO_RECENT = "project_too_recent"
    PROJECT_IN_USE = "project_in_use"
    PROJECT_FOLDER_MISSING = "project_folder_missing"
    PROJECT_NOT_SAVED = "project_not_saved"
    DISK_FULL = "disk_full"
    NAME_EMPTY = "name_empty"
    NAME_CHARACTER = "name_character"
    NAME_RESERVED = "name_reserved"
    NAME_ENDING = "name_ending"
    NAME_TOO_LONG = "name_too_long"
    NAME_TAKEN = "name_taken"
    PROJECTS_FOLDER_UNAVAILABLE = "projects_folder_unavailable"
    PROJECTS_FOLDER_PROTECTED = "projects_folder_protected"
    PROJECTS_FOLDER_RELATIVE = "projects_folder_relative"
    RECYCLE_BIN_UNAVAILABLE = "recycle_bin_unavailable"
    MATERIAL_NOT_FOUND = "material_not_found"
    MATERIAL_NAME_TAKEN = "material_name_taken"
    MATERIAL_BUILTIN = "material_builtin"
    PART_OPEN = "part_open"
    PART_CUT = "part_cut"
    NO_CONVERGENCE = "no_convergence"
    VERIFICATION_FAILED = "verification_failed"
    OUT_OF_MEMORY = "out_of_memory"
    STUDY_NOT_READY = "study_not_ready"
    ANALYSIS_NOT_FOUND = "analysis_not_found"


class ErrorInfo(BaseModel):
    code: ErrorCode
    params: dict[str, str | float] = Field(default_factory=dict)


class Health(BaseModel):
    app: str
    version: str
    instance_id: str
