"""Asks the engine what it thinks of a study, in a process of its own.

One request at a time, in the order they came. Nothing is kept here: the engine remembers the last part.
"""

import asyncio
from collections.abc import Awaitable, Callable, Mapping
from typing import Any

from app.core.errors import AppError
from app.jobs.manager import JobManager
from app.schemas.common import ErrorCode
from app.schemas.jobs import Job, JobKind
from app.schemas.study import (
    BoxObstacle,
    CylinderObstacle,
    Load,
    Obstacle,
    PreservedMeshRequest,
    Study,
    StudyCheckRequest,
    StudyReport,
    SupportKind,
    WallReport,
    WallsRequest,
)
from app.services.model_store import ModelStore
from app.services.qualities import largest_thin_wall
from engine import study as engine

NOBODY_WAITS = 499


class StudyChecks:
    def __init__(self, jobs: JobManager, model: ModelStore) -> None:
        self.jobs = jobs
        self._model = model
        self._turn = asyncio.Lock()
        self._is_started = False

    def stop(self) -> None:
        if self._is_started:
            self.jobs.stop()

    async def check(self, request: StudyCheckRequest, is_gone: Callable[[], Awaitable[bool]]) -> StudyReport:
        params = {"study": engine_study(request.study)}
        report = await self._run(JobKind.CHECK_STUDY, request.part_id, params, is_gone)
        return StudyReport.model_validate(report)

    async def preserved_mesh(
        self, request: PreservedMeshRequest, is_gone: Callable[[], Awaitable[bool]]
    ) -> bytes:
        regions = [
            engine.PreservedRegion(str(index), tuple(region.faces), region.thickness_mm)
            for index, region in enumerate(request.regions)
        ]
        result = await self._run(JobKind.PRESERVED_MESH, request.part_id, {"regions": regions}, is_gone)
        mesh: bytes = result["mesh"]
        return mesh

    async def walls(self, request: WallsRequest, is_gone: Callable[[], Awaitable[bool]]) -> WallReport:
        params = {"reach_mm": largest_thin_wall(self._model.open_part())}
        report = await self._run(JobKind.MEASURE_WALLS, request.part_id, params, is_gone)
        return WallReport.model_validate(report)

    async def _run(
        self,
        kind: JobKind,
        part_id: str,
        params: Mapping[str, Any],
        is_gone: Callable[[], Awaitable[bool]],
    ) -> dict[str, Any]:
        self._model.part_folder(part_id)  # refused at once, without waiting for its turn
        async with self._turn:
            if await is_gone():  # replaced by a more recent one
                raise AppError(ErrorCode.JOB_FAILED, status=NOBODY_WAITS)
            folder = self._model.part_folder(part_id)
            job = await self._wait(kind, {"folder": str(folder), **params})
        if job.result is not None:
            return job.result
        self._model.part_folder(part_id)  # its folder may have disappeared in the meantime
        raise AppError(job.error.code if job.error else ErrorCode.JOB_FAILED, status=500)

    async def _wait(self, kind: JobKind, params: Mapping[str, Any]) -> Job:
        if not self._is_started:  # most sessions start on the home screen
            self._is_started = True
            self.jobs.start()
        loop = asyncio.get_running_loop()
        ended: asyncio.Future[Job] = loop.create_future()
        self.jobs.submit(kind, params, lambda job: loop.call_soon_threadsafe(ended.set_result, job))
        return await ended


def engine_study(study: Study) -> engine.Study:
    return engine.Study(
        target_fraction=study.target_mass_percent / 100,
        supports=tuple(
            engine.Support(
                one.id, tuple(one.faces), one.kind is SupportKind.SLIDING, one.preserved_thickness_mm
            )
            for one in study.supports
        ),
        load_cases=tuple(
            engine.LoadCase(case.id, case.weight, tuple(_load(load) for load in case.loads))
            for case in study.load_cases
        ),
        preserved=tuple(
            engine.PreservedRegion(one.id, tuple(one.faces), one.thickness_mm) for one in study.preserved
        ),
        obstacles=tuple(_obstacle(one) for one in study.obstacles),
    )


def _load(load: Load) -> engine.Load:
    chosen = load.direction
    direction = engine.Direction(chosen.kind.value, chosen.vector, chosen.is_reversed)
    return engine.Load(load.id, tuple(load.faces), load.force_n, direction, load.preserved_thickness_mm)


def _obstacle(obstacle: Obstacle) -> engine.Obstacle:
    match obstacle:
        case CylinderObstacle():
            return engine.Cylinder(
                obstacle.id,
                tuple(obstacle.hole_faces),
                obstacle.is_other_side,
                obstacle.offset_mm,
                obstacle.diameter_mm,
                obstacle.length_mm,
            )
        case BoxObstacle():
            return engine.Box(obstacle.id, obstacle.center_mm, obstacle.size_mm)
