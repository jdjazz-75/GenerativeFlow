"""Runs the analysis of the open project, and keeps the last one of each study."""

import logging
from datetime import UTC, datetime
from pathlib import Path

from app.core.config import Settings
from app.core.errors import AppError
from app.jobs.manager import JobManager
from app.schemas.analysis import Analysis, AnalysisRequest, Quality, QualityInfo
from app.schemas.common import ErrorCode
from app.schemas.jobs import Job, JobKind, JobStatus
from app.services.analysis_folder import SURFACE_FILE, remove_folder
from app.services.model_store import ModelStore
from app.services.qualities import CELLS, describe
from app.services.speed import keep_speed
from app.services.study_checks import engine_study
from app.services.workspace import Workspace
from engine.material import Material

logger = logging.getLogger(__name__)


class Analyses:
    def __init__(self, settings: Settings, jobs: JobManager, model: ModelStore, workspace: Workspace) -> None:
        self._settings = settings
        self._jobs = jobs
        self._model = model
        self._workspace = workspace

    def list(self) -> tuple[Analysis, ...]:
        return self._workspace.analyses

    def qualities(self) -> tuple[QualityInfo, ...]:
        part = self._model.open_part()
        return tuple(describe(part, quality) for quality in Quality)

    def surface_path(self, analysis_id: str) -> Path:
        path = self._workspace.surface_folder(analysis_id) / SURFACE_FILE
        if not path.is_file():  # replaced just now, or deleted by hand
            raise AppError(ErrorCode.ANALYSIS_NOT_FOUND, status=404)
        return path

    def start(self, request: AnalysisRequest) -> Job:
        """The engine writes in a folder of the project, which only counts once it is described."""
        part = self._model.part_folder(request.part_id)
        if not describe(self._model.open_part(), request.quality).is_affordable:
            raise AppError(ErrorCode.OUT_OF_MEMORY, status=409)
        folder = self._workspace.make_analysis_folder(request.part_id)
        material = request.study.material
        params = {
            "folder": str(part),
            "target": str(folder),
            "study": engine_study(request.study),
            "material": Material(material.young_modulus_mpa, material.poisson_ratio),
            "cells": CELLS[request.quality],
        }
        try:
            return self._jobs.submit(JobKind.ANALYSE, params, lambda job: self._finish(request, folder, job))
        except BaseException:
            remove_folder(folder)
            raise

    def _finish(self, request: AnalysisRequest, folder: Path, job: Job) -> None:
        """Called by the job manager, just before the end of the job becomes visible."""
        if job.status is not JobStatus.SUCCEEDED or job.result is None:
            remove_folder(folder)
            return
        result = dict(job.result)
        speed = result.pop("speed")
        try:
            analysis = Analysis.model_validate(
                {
                    "id": folder.name,
                    "date": datetime.now(UTC),
                    "study": request.study,
                    "quality": request.quality,
                    **result,
                }
            )
            self._workspace.keep_analysis(request.part_id, analysis)
        except BaseException:
            remove_folder(folder)
            raise
        try:
            keep_speed(self._settings, speed)
        except OSError as error:  # no reason to lose the analysis
            logger.warning("The speed of this PC cannot be kept: %s", error)
