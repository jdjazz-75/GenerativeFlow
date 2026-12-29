from fastapi import APIRouter

from app.api.dependencies import Jobs
from app.schemas.jobs import Job, JobRequest

router = APIRouter(prefix="/jobs", tags=["jobs"])


@router.post("", status_code=202)
async def start_job(request: JobRequest, jobs: Jobs) -> Job:
    return jobs.submit(request.kind)


@router.get("/{job_id}")
async def read_job(job_id: str, jobs: Jobs) -> Job:
    return jobs.get(job_id)


@router.post("/{job_id}/cancel", status_code=202)
async def cancel_job(job_id: str, jobs: Jobs) -> Job:
    return jobs.cancel(job_id)
