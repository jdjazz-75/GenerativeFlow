from typing import Annotated

from fastapi import Depends, Request

from app.core.config import Settings
from app.jobs.manager import JobManager


def _jobs(request: Request) -> JobManager:
    manager: JobManager = request.app.state.jobs
    return manager


def _settings(request: Request) -> Settings:
    settings: Settings = request.app.state.settings
    return settings


def _instance_id(request: Request) -> str:
    return str(request.app.state.instance_id)


Jobs = Annotated[JobManager, Depends(_jobs)]
AppSettings = Annotated[Settings, Depends(_settings)]
InstanceId = Annotated[str, Depends(_instance_id)]
