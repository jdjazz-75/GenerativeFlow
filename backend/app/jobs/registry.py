"""Which engine function runs each kind of job.

Targets are strings, imported only by the worker: the API process never loads the engine.
"""

from collections.abc import Mapping

from app.schemas.jobs import JobKind

JOBS: Mapping[str, str] = {JobKind.DEMO: "engine.demo:countdown"}
