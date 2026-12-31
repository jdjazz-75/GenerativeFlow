"""Which engine function runs each kind of job.

Targets are strings, imported only by the worker: the API process never loads what computes.
"""

from collections.abc import Mapping

from app.schemas.jobs import JobKind

JOBS: Mapping[str, str] = {
    JobKind.DEMO: "engine.demo:countdown",
    JobKind.IMPORT_STEP: "engine.geometry.importing:import_step",
    JobKind.OPEN_PROJECT: "engine.geometry.importing:import_step",
}

CHECKS: Mapping[str, str] = {
    JobKind.CHECK_STUDY: "engine.validation.checking:check_study",
    JobKind.PRESERVED_MESH: "engine.validation.checking:preserved_mesh",
}
"""Short ones, run in a process of their own: a long job must not keep the study waiting."""
