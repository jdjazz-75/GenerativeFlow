"""Builds the application. In development: `uvicorn --factory app.main:create_app --reload --port 8421`."""

import uuid
from collections.abc import AsyncIterator, Mapping
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI

from app.api import (
    analyses,
    events,
    health,
    jobs,
    materials,
    model,
    preferences,
    project,
    projects,
    study,
    system,
    verification,
)
from app.api.frontend import InterfaceFiles
from app.core.config import Settings, app_version
from app.core.errors import AppError, install_error_handlers
from app.core.logs import setup_logging
from app.core.security import LocalOnlyMiddleware
from app.jobs.manager import JobManager
from app.jobs.registry import CHECKS, JOBS, PREPARATION
from app.jobs.worker import WorkerSetup
from app.schemas.common import ErrorCode, ErrorInfo
from app.services.analyses import Analyses
from app.services.model_store import ModelStore
from app.services.study_checks import StudyChecks
from app.services.verifications import Verifications
from app.services.workspace import Workspace


def create_app(
    settings: Settings | None = None,
    registry: Mapping[str, str] = JOBS,
    preparation: str | None = PREPARATION,
) -> FastAPI:
    settings = settings or Settings.from_env()
    folders = settings.log_dir, settings.compiled_dir
    manager = JobManager(registry, WorkerSetup("worker", settings.compute_threads, *folders, preparation))
    workspace = Workspace(settings, manager.notify)
    model_store = ModelStore(settings.session_dir, manager, workspace)
    checks = StudyChecks(JobManager(CHECKS, WorkerSetup("checks", 1, *folders)), model_store)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        setup_logging(settings.log_dir, "app")
        model_store.clear_session()
        manager.start()
        yield
        checks.stop()
        manager.stop()

    app = FastAPI(
        title="GenerativeFlow",
        version=app_version(),
        lifespan=lifespan,
        docs_url=None,  # these pages load their scripts from the internet
        redoc_url=None,
        openapi_url="/api/openapi.json",
        responses={"default": {"model": ErrorInfo}},
    )
    app.state.settings = settings
    app.state.jobs = manager
    app.state.model = model_store
    app.state.workspace = workspace
    app.state.checks = checks
    app.state.analyses = Analyses(settings, manager, model_store, workspace)
    app.state.verifications = Verifications(settings, manager)
    app.state.instance_id = uuid.uuid4().hex
    app.add_middleware(LocalOnlyMiddleware)
    install_error_handlers(app)

    api = APIRouter(prefix="/api")
    modules = (health, system, preferences, materials, jobs, projects, project, model, study)
    for module in (*modules, verification, analyses, events):
        api.include_router(module.router)

    @api.api_route("/{path:path}", include_in_schema=False)
    async def unknown_api_path(path: str) -> None:
        raise AppError(ErrorCode.NOT_FOUND, status=404)

    app.include_router(api)
    if settings.frontend_dir.is_dir():
        app.mount("/", InterfaceFiles(settings.frontend_dir))
    return app
