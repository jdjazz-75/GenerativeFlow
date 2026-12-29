"""Messages exchanged with the worker process."""

from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True, slots=True)
class RunJob:
    job_id: str
    target: str
    params: dict[str, Any]


@dataclass(frozen=True, slots=True)
class WorkerReady:
    pass


@dataclass(frozen=True, slots=True)
class JobProgress:
    job_id: str
    fraction: float
    stage: str


@dataclass(frozen=True, slots=True)
class JobSucceeded:
    job_id: str
    result: dict[str, Any]


@dataclass(frozen=True, slots=True)
class JobCancelled:
    job_id: str


@dataclass(frozen=True, slots=True)
class JobFailed:
    job_id: str
    code: str
    params: dict[str, str | float] = field(default_factory=dict)


type WorkerMessage = WorkerReady | JobProgress | JobSucceeded | JobCancelled | JobFailed
