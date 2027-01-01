"""Analyses of the open project."""

from fastapi import APIRouter
from fastapi.responses import FileResponse

from app.api.dependencies import BINARY, BINARY_CONTENT, ProjectAnalyses
from app.schemas.analysis import Analysis, AnalysisRequest, QualityInfo
from app.schemas.jobs import Job

router = APIRouter(prefix="/analyses", tags=["analyses"])


@router.get("")
async def read_analyses(analyses: ProjectAnalyses) -> tuple[Analysis, ...]:
    return analyses.list()


@router.post("", status_code=202)
def start_analysis(request: AnalysisRequest, analyses: ProjectAnalyses) -> Job:
    return analyses.start(request)


@router.get("/qualities")
async def read_qualities(analyses: ProjectAnalyses) -> tuple[QualityInfo, ...]:
    """For the open part, with the memory that is free now."""
    return analyses.qualities()


@router.get(
    "/{analysis_id}/surface", response_class=FileResponse, responses={200: {"content": BINARY_CONTENT}}
)
def read_surface(analysis_id: str, analyses: ProjectAnalyses) -> FileResponse:
    """The format is described in specs/005-analyse-statique/contracts/surface.md."""
    # It never changes: a new analysis has another identifier.
    headers = {"cache-control": "private, max-age=31536000, immutable"}
    return FileResponse(analyses.surface_path(analysis_id), media_type=BINARY, headers=headers)
