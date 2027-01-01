"""What the engine thinks of a study. Nothing is saved: the study may not even be on the disk yet."""

from fastapi import APIRouter, Request, Response

from app.api.dependencies import BINARY, BINARY_CONTENT, Checks
from app.schemas.study import PreservedMeshRequest, StudyCheckRequest, StudyReport, WallReport, WallsRequest

router = APIRouter(prefix="/study", tags=["study"])


@router.post("/check")
async def check_study(wanted: StudyCheckRequest, request: Request, checks: Checks) -> StudyReport:
    return await checks.check(wanted, request.is_disconnected)


@router.post("/preserved", response_class=Response, responses={200: {"content": BINARY_CONTENT}})
async def read_preserved_mesh(wanted: PreservedMeshRequest, request: Request, checks: Checks) -> Response:
    """The matter to preserve, in the format of the mesh of the part, and at the same place."""
    return Response(await checks.preserved_mesh(wanted, request.is_disconnected), media_type=BINARY)


@router.post("/walls")
async def measure_walls(wanted: WallsRequest, request: Request, checks: Checks) -> WallReport:
    """It depends on the part only: once is enough."""
    return await checks.walls(wanted, request.is_disconnected)
