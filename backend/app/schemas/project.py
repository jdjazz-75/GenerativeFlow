"""Projects: what is written on the disk, and what the interface receives."""

from datetime import datetime
from enum import StrEnum

from pydantic import AwareDatetime, BaseModel, Field, NonNegativeInt

from app.schemas.analysis import Quality
from app.schemas.common import ErrorCode
from app.schemas.model import LengthUnit
from app.schemas.study import Study

SCHEMA_VERSION = 2
"""Only changes when an older file can no longer be read as it is. See project_versions.py."""


class ModelSource(BaseModel, frozen=True):
    """How to read the STEP file again exactly as the user saw it."""

    file_name: str
    solid_index: NonNegativeInt | None = None
    unit: LengthUnit | None = None
    """Set by the user in place of the one of the file."""


class ProjectContent(BaseModel, frozen=True):
    """What the user edits, and the interface sends."""

    note: str = Field(default="", max_length=2000)
    studies: list[Study] = Field(min_length=1)
    active_study_id: str
    """The one on the screen. The first one stands in for an unknown one."""
    quality: Quality = Quality.STANDARD
    """Of the next computation. It changes nothing to the studies."""


class ProjectFile(ProjectContent, frozen=True):
    """`project.json`. The name of the project is only the one of its folder."""

    schema_version: int = SCHEMA_VERSION
    app_version: str
    modified_at: AwareDatetime
    model: ModelSource


class ProjectState(StrEnum):
    READY = "ready"
    UNREADABLE = "unreadable"
    PART_MISSING = "part_missing"
    TOO_RECENT = "too_recent"


class ProjectSummary(BaseModel, frozen=True):
    name: str
    state: ProjectState
    has_previous: bool
    """The last save but one is still there, to repair the project by hand."""
    modified_at: datetime
    note: str
    thumbnail: str | None
    """Changes with the picture, so that the browser reads it again."""


class ProjectList(BaseModel, frozen=True):
    folder: str
    is_default_folder: bool
    problem: ErrorCode | None
    projects: list[ProjectSummary]
    """From the last modified to the oldest."""


class OpenProject(BaseModel, frozen=True):
    id: str
    """Another one each time a project is opened."""
    name: str
    revision: NonNegativeInt
    """Changes with the content only: a page that is late must not overwrite it."""
    content: ProjectContent
    part_id: str
    """Its part, as in ModelState, which may still show the one of the previous project for a moment."""
    needs_thumbnail: bool
    """There is no picture of this part yet: the 3D view has to give one."""


class ProjectName(BaseModel):
    name: str


class ProjectRenaming(BaseModel):
    name: str
    new_name: str


class ProjectFolderRequest(BaseModel):
    name: str | None
    """None for the folder that holds all the projects."""


class ProjectsLocation(BaseModel):
    """`projects.json`, and the request that changes it."""

    folder: str | None = None
    """None for the default place, which follows the documents of the user."""


class ProjectContentChange(BaseModel):
    project_id: str
    revision: NonNegativeInt
    content: ProjectContent
