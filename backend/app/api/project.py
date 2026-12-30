"""The open project."""

from fastapi import APIRouter

from app.api.dependencies import Model, Projects
from app.schemas.project import OpenProject, ProjectContentChange

router = APIRouter(prefix="/project", tags=["project"])


@router.get("")
async def read_project(projects: Projects) -> OpenProject | None:
    return projects.state


@router.put("/content")
def save_content(change: ProjectContentChange, projects: Projects) -> OpenProject:
    return projects.save_content(change)


@router.delete("", status_code=204)
def close_project(model: Model) -> None:
    """Nothing is deleted from the disk."""
    model.close_project()
