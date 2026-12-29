"""The engine works alone, without the application or a separate process (constitution, principle IV)."""

import time

import pytest

from engine.demo import countdown
from engine.progress import Cancelled, EngineError, RunContext


def test_countdown_runs_to_its_end_without_any_callback():
    start = time.perf_counter()
    result = countdown(RunContext(), duration_s=0.2)
    assert time.perf_counter() - start >= 0.2
    assert 0.2 <= result["duration_s"] < 1


def test_countdown_reports_a_progress_that_only_grows():
    reports: list[tuple[float, str]] = []
    countdown(RunContext(report=lambda fraction, stage: reports.append((fraction, stage))), duration_s=0.2)
    fractions = [fraction for fraction, _ in reports]
    assert len(fractions) >= 3
    assert fractions == sorted(fractions)
    assert all(0 <= fraction < 1 for fraction in fractions)
    assert {stage for _, stage in reports} == {"counting"}


def test_cancellation_stops_at_the_next_checkpoint():
    reports: list[float] = []
    context = RunContext(
        report=lambda fraction, _: reports.append(fraction), is_cancelled=lambda: len(reports) == 2
    )
    with pytest.raises(Cancelled):
        countdown(context, duration_s=30)
    assert len(reports) == 2


def test_expected_failure_keeps_its_code_and_parameters():
    parameters = {"limit_mm": 0.4}
    error = EngineError("wall_too_thin", parameters)
    parameters["limit_mm"] = 1.0  # the error keeps its own copy
    assert (error.code, error.params, str(error)) == ("wall_too_thin", {"limit_mm": 0.4}, "wall_too_thin")
    assert EngineError("no_solution").params == {}
