from typing import Annotated

from fastapi import APIRouter, Query, Request
from fastapi.responses import FileResponse

from app.api.dependencies import Model
from app.schemas.jobs import Job
from app.schemas.model import ModelState, SolidSelection, UnitCorrection

router = APIRouter(prefix="/model", tags=["model"])

BINARY = "application/octet-stream"
BINARY_CONTENT = {BINARY: {"schema": {"type": "string", "format": "binary"}}}


@router.get("")
async def read_model(model: Model) -> ModelState:
    return model.state


@router.post(
    "/import",
    status_code=202,
    openapi_extra={"requestBody": {"required": True, "content": BINARY_CONTENT}},
)
async def import_step(
    file_name: Annotated[str, Query(min_length=1, max_length=255)], request: Request, model: Model
) -> Job:
    return await model.import_file(file_name, request.stream())


@router.post("/solid", status_code=202)
def choose_solid(selection: SolidSelection, model: Model) -> Job:
    return model.choose_solid(selection.choice_id, selection.index)


@router.delete("/choice", status_code=204)
def drop_choice(model: Model) -> None:
    model.drop_choice()


@router.post("/unit", status_code=202)
def correct_unit(correction: UnitCorrection, model: Model) -> Job:
    return model.correct_unit(correction.part_id, correction.unit)


@router.get("/meshes/{mesh_id}", response_class=FileResponse, responses={200: {"content": BINARY_CONTENT}})
def read_mesh(mesh_id: str, model: Model) -> FileResponse:
    """The format is described in specs/002-import-step-visualisation/contracts/mesh.md."""
    # A mesh never changes: another unit or another solid gives another identifier.
    headers = {"cache-control": "private, max-age=31536000, immutable"}
    return FileResponse(model.mesh_path(mesh_id), media_type=BINARY, headers=headers)
