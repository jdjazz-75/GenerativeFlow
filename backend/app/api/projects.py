import os

from fastapi import APIRouter

from app.api.dependencies import Model, Projects
from app.schemas.jobs import Job
from app.schemas.project import ProjectFolderRequest, ProjectList, ProjectName, ProjectsLocation

router = APIRouter(prefix="/projects", tags=["projects"])


@router.get("")
def read_projects(projects: Projects) -> ProjectList:
    return projects.projects()


@router.post("/open", status_code=202)
def open_project(project: ProjectName, model: Model) -> Job:
    return model.open_project(project.name)


@router.put("/location", status_code=204)
def change_location(location: ProjectsLocation, model: Model) -> None:
    """The projects themselves do not move."""
    model.move_projects(location.folder)


@router.post("/show", status_code=204)
def show_folder(request: ProjectFolderRequest, projects: Projects) -> None:
    """Open the Windows explorer on a project, or on the folder that holds them all."""
    os.startfile(projects.folder_of(request.name))
