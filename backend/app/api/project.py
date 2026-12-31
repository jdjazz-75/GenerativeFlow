"""The open project."""

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool

from app.api.dependencies import Model, Projects
from app.schemas.project import OpenProject, ProjectContentChange
from app.services.thumbnails import MAX_THUMBNAIL_BYTES

router = APIRouter(prefix="/project", tags=["project"])

PICTURE_CONTENT = {"image/png": {"schema": {"type": "string", "format": "binary"}}}


@router.get("")
async def read_project(projects: Projects) -> OpenProject | None:
    return projects.state


@router.put("/content")
def save_content(change: ProjectContentChange, projects: Projects) -> OpenProject:
    return projects.save_content(change)


@router.put(
    "/thumbnail",
    status_code=204,
    openapi_extra={"requestBody": {"required": True, "content": PICTURE_CONTENT}},
)
async def save_thumbnail(part_id: str, request: Request, projects: Projects) -> None:
    """The picture of a part, for the project it belongs to."""
    content = bytearray()
    async for chunk in request.stream():
        if len(content) <= MAX_THUMBNAIL_BYTES:  # one that is refused is received to its end all the same
            content += chunk
    await run_in_threadpool(projects.save_thumbnail, part_id, bytes(content))


@router.delete("", status_code=204)
def close_project(model: Model) -> None:
    """Nothing is deleted from the disk."""
    model.close_project()
