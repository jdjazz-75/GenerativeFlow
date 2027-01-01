import asyncio
import contextlib
from collections.abc import AsyncIterator

from fastapi import APIRouter
from fastapi.sse import EventSourceResponse

from app.api.dependencies import InstanceId, Jobs, Model, Projects
from app.schemas.jobs import EngineEvent

router = APIRouter(tags=["events"])

HEARTBEAT_S = 1.0
MIN_INTERVAL_S = 0.1


@router.get("/events", response_class=EventSourceResponse)
async def stream_events(
    jobs: Jobs, model: Model, projects: Projects, instance_id: InstanceId
) -> AsyncIterator[EngineEvent]:
    """Always send the full state, so a new or reconnected page needs nothing else."""
    changed = asyncio.Event()
    loop = asyncio.get_running_loop()

    def on_change() -> None:
        with contextlib.suppress(RuntimeError):  # the server is closing
            loop.call_soon_threadsafe(changed.set)

    with jobs.listening(on_change):
        while True:
            changed.clear()
            job = jobs.current  # first: a finished import has already changed the model
            yield EngineEvent(
                instance_id=instance_id,
                job=job,
                model_revision=model.revision,
                project_revision=projects.revision,
                analysis_revision=projects.analysis_revision,
            )
            await asyncio.sleep(MIN_INTERVAL_S)
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(changed.wait(), HEARTBEAT_S - MIN_INTERVAL_S)
