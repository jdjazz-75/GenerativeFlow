"""Is the computation right, on this PC? No project is needed to know."""

from fastapi import APIRouter

from app.api.dependencies import EngineVerifications
from app.schemas.jobs import Job
from app.schemas.verification import Verification

router = APIRouter(prefix="/verification", tags=["verification"])


@router.get("")
def read_verification(verifications: EngineVerifications) -> Verification | None:
    return verifications.read()


@router.post("", status_code=202)
def start_verification(verifications: EngineVerifications) -> Job:
    return verifications.start()
