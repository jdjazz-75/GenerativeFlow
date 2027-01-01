"""Which engine function runs each kind of job.

Targets are strings, imported only by the worker: the API process never loads what computes.
"""

from collections.abc import Mapping

from app.schemas.jobs import JobKind

JOBS: Mapping[str, str] = {
    JobKind.DEMO: "engine.demo:countdown",
    JobKind.IMPORT_STEP: "engine.geometry.importing:import_step",
    JobKind.OPEN_PROJECT: "engine.geometry.importing:import_step",
    JobKind.VERIFY: "engine.fem.reference:verify",
    JobKind.ANALYSE: "engine.fem.analysis:analyse",
}

PREPARATION = "engine.fem.warmup:steps"
"""What the worker does while no job waits: its steps are short, and a job goes between two of them."""

CHECKS: Mapping[str, str] = {
    JobKind.CHECK_STUDY: "engine.validation.checking:check_study",
    JobKind.PRESERVED_MESH: "engine.validation.checking:preserved_mesh",
    JobKind.MEASURE_WALLS: "engine.validation.checking:measure_walls",
}
"""Short ones, run in a process of their own: a long job must not keep the study waiting."""
