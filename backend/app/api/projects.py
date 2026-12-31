import os

from fastapi import APIRouter, Response

from app.api.dependencies import Model, Projects
from app.schemas.jobs import Job
from app.schemas.project import (
    ProjectFolderRequest,
    ProjectList,
    ProjectName,
    ProjectRenaming,
    ProjectsLocation,
)

router = APIRouter(prefix="/projects", tags=["projects"])


@router.get("")
def read_projects(projects: Projects) -> ProjectList:
    return projects.projects()


@router.get("/thumbnail", response_class=Response, responses={200: {"content": {"image/png": {}}}})
def read_thumbnail(name: str, version: str, projects: Projects) -> Response:
    # Another picture has another version.
    headers = {"cache-control": "private, max-age=31536000, immutable"}
    return Response(projects.thumbnail(name, version), media_type="image/png", headers=headers)


@router.post("/open", status_code=202)
def open_project(project: ProjectName, model: Model) -> Job:
    return model.open_project(project.name)


@router.post("/rename", status_code=204)
def rename_project(renaming: ProjectRenaming, model: Model) -> None:
    model.rename_project(renaming.name, renaming.new_name)


@router.post("/duplicate")
def duplicate_project(project: ProjectName, projects: Projects) -> ProjectName:
    """The answer is the name of the copy."""
    return ProjectName(name=projects.duplicate(project.name))


@router.post("/delete", status_code=204)
def delete_project(project: ProjectName, model: Model) -> None:
    """Send it to the recycle bin of Windows."""
    model.delete_project(project.name)


@router.put("/location", status_code=204)
def change_location(location: ProjectsLocation, model: Model) -> None:
    """The projects themselves do not move."""
    model.move_projects(location.folder)


@router.post("/show", status_code=204)
def show_folder(request: ProjectFolderRequest, projects: Projects) -> None:
    """Open the Windows explorer on a project, or on the folder that holds them all."""
    os.startfile(projects.folder_of(request.name))
