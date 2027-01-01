from typing import Annotated

from fastapi import Depends, Request

from app.core.config import Settings
from app.jobs.manager import JobManager
from app.services.analyses import Analyses
from app.services.model_store import ModelStore
from app.services.study_checks import StudyChecks
from app.services.verifications import Verifications
from app.services.workspace import Workspace

BINARY = "application/octet-stream"
BINARY_CONTENT = {BINARY: {"schema": {"type": "string", "format": "binary"}}}


def _jobs(request: Request) -> JobManager:
    manager: JobManager = request.app.state.jobs
    return manager


def _model(request: Request) -> ModelStore:
    store: ModelStore = request.app.state.model
    return store


def _projects(request: Request) -> Workspace:
    workspace: Workspace = request.app.state.workspace
    return workspace


def _checks(request: Request) -> StudyChecks:
    checks: StudyChecks = request.app.state.checks
    return checks


def _verifications(request: Request) -> Verifications:
    verifications: Verifications = request.app.state.verifications
    return verifications


def _analyses(request: Request) -> Analyses:
    analyses: Analyses = request.app.state.analyses
    return analyses


def _settings(request: Request) -> Settings:
    settings: Settings = request.app.state.settings
    return settings


def _instance_id(request: Request) -> str:
    return str(request.app.state.instance_id)


Jobs = Annotated[JobManager, Depends(_jobs)]
Model = Annotated[ModelStore, Depends(_model)]
Projects = Annotated[Workspace, Depends(_projects)]
Checks = Annotated[StudyChecks, Depends(_checks)]
EngineVerifications = Annotated[Verifications, Depends(_verifications)]
ProjectAnalyses = Annotated[Analyses, Depends(_analyses)]
AppSettings = Annotated[Settings, Depends(_settings)]
InstanceId = Annotated[str, Depends(_instance_id)]
