"""Job functions used only by the tests. They run inside the real worker process."""

import errno
import hashlib
import os
import shutil
import threading
import time
from collections.abc import Iterator
from pathlib import Path
from typing import Any

from engine.progress import EngineError, RunContext


def quick(ctx: RunContext) -> dict[str, Any]:
    for step in range(5):
        ctx.checkpoint(step / 5, "counting")
        time.sleep(0.06)
    return {"threads": os.environ["NUMBA_NUM_THREADS"], "pid": os.getpid()}


def instant(ctx: RunContext) -> dict[str, Any]:
    """Only says which process does the work."""
    return {"pid": os.getpid()}


def slow(ctx: RunContext) -> dict[str, Any]:
    for step in range(600):
        ctx.checkpoint(step / 600, "counting")
        time.sleep(0.05)
    return {}


def deaf(ctx: RunContext) -> dict[str, Any]:
    """Never looks at the cancellation request."""
    ctx.report(0.1, "counting")
    time.sleep(60)
    return {}


def failing(ctx: RunContext) -> dict[str, Any]:
    raise ValueError("internal detail that must not reach the user")


def refusing(ctx: RunContext) -> dict[str, Any]:
    raise EngineError("job_failed", {"reason": 3})


def unknown_codes(ctx: RunContext) -> dict[str, Any]:
    ctx.report(0.5, "unknown stage")
    raise EngineError("unknown code")


def crashing(ctx: RunContext) -> dict[str, Any]:
    ctx.report(0.2, "counting")
    os._exit(9)


def stubborn(ctx: RunContext) -> dict[str, Any]:
    """Finishes normally in spite of a cancellation request."""
    ctx.report(0.5, "counting")
    while not ctx.is_cancelled():
        time.sleep(0.01)
    return {"pid": os.getpid()}


def crashing_when_cancelled(ctx: RunContext) -> dict[str, Any]:
    ctx.report(0.5, "counting")
    while not ctx.is_cancelled():
        time.sleep(0.01)
    os._exit(9)


def blink(ctx: RunContext) -> dict[str, Any]:
    ctx.checkpoint(0.5, "counting")
    time.sleep(0.02)
    ctx.checkpoint(1.0, "counting")
    return {}


def busy(ctx: RunContext) -> dict[str, Any]:
    """Keeps every allowed thread at work, as a real computation does."""
    block = bytes(4_000_000)
    stop = time.monotonic() + 30

    def work() -> None:
        while time.monotonic() < stop and not ctx.is_cancelled():
            hashlib.sha256(block).digest()  # native code, without Python's global lock

    threads = [threading.Thread(target=work) for _ in range(int(os.environ["NUMBA_NUM_THREADS"]))]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    ctx.checkpoint(0.9, "counting")
    return {}


def compiling(ctx: RunContext) -> dict[str, Any]:
    from tests.support.kernel import twice  # Numba must not load in the other tests

    return {"twice": twice(21)}


STEPS = 10


def _write_step() -> None:
    folder = Path(os.environ["NUMBA_CACHE_DIR"])
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / "steps.txt").open("a", encoding="utf-8") as steps:
        steps.write("done\n")


REFERENCES = {
    "beam_deflection": ("mm", 5),
    "beam_stress": ("MPa", 5),
    "bar_elongation": ("mm", 2),
    "hole_stress": ("MPa", 5),
    "reactions": ("N", 0.1),
}


def _verification(errors: dict[str, float], cells: int, unsolved: tuple[str, ...] = ()) -> dict[str, Any]:
    """What the engine answers, without loading it."""
    checks = [
        {
            "code": code,
            "unit": unit,
            "expected": 4.0,
            "computed": 4 * (1 + errors.get(code, 0) / 100),
            "error_percent": errors.get(code, 0),
            "tolerance_percent": tolerance,
            "is_passed": abs(errors.get(code, 0)) <= tolerance,
        }
        for code, (unit, tolerance) in REFERENCES.items()
    ]
    for check in checks:
        if check["code"] in unsolved:
            check |= {"computed": None, "error_percent": None, "is_passed": False}
    return {"checks": checks, "speed": {"seconds_per_cell_iteration": 5e-7, "iterations": 12, "cells": cells}}


def verified(ctx: RunContext) -> dict[str, Any]:
    return _verification({"beam_deflection": 2.5}, cells=60_000)


def verified_wrongly(ctx: RunContext) -> dict[str, Any]:
    return _verification({"hole_stress": -7.5}, cells=300)


def verified_without_answer(ctx: RunContext) -> dict[str, Any]:
    """Not a single case is solved: this PC has no speed either."""
    return _verification({}, 0, unsolved=tuple(REFERENCES)) | {"speed": None}


def prepare_slowly() -> Iterator[None]:
    for _ in range(STEPS):
        time.sleep(0.05)
        _write_step()
        yield


def prepare_badly() -> Iterator[None]:
    _write_step()
    yield
    raise ValueError("this step does not work")


def prepare_nothing() -> Iterator[None]:
    yield


def scenario(ctx: RunContext, name: str = "quick") -> dict[str, Any]:
    """Runs another function of this file, so that one server can chain several of them."""
    return dict(globals()[name](ctx))


def scripted_import(ctx: RunContext, folder: str, **options: Any) -> dict[str, Any]:
    """The real import, unless the file holds the name of another behaviour."""
    from engine.geometry.importing import SOURCE_FILE, import_step  # slow to load: only when needed

    match (Path(folder) / SOURCE_FILE).read_bytes()[:10]:
        case b"slow":
            return slow(ctx)
        case b"crashing":
            return crashing(ctx)
        case b"nothing":
            return {"outcome": "part"}
    return import_step(ctx, folder, **options)


def out_of_memory(ctx: RunContext) -> dict[str, Any]:
    raise MemoryError


def disk_full(ctx: RunContext) -> dict[str, Any]:
    raise OSError(errno.ENOSPC, "full")


ANALYSES = {1: slow, 2: crashing, 3: out_of_memory, 4: disk_full}
"""By the force of the first load, in newtons: a test chooses what happens with its study."""


def scripted_analysis(ctx: RunContext, folder: str, target: str, study: Any, **_: Any) -> dict[str, Any]:
    """The answer of the engine without its computation, unless the force asks for something else."""
    if not (Path(folder) / "mesh.bin").is_file():
        raise ValueError("this is not the folder of a part")
    shutil.copyfile(Path(__file__).parents[1] / "fixtures" / "surface.bin", Path(target) / "surface.bin")
    force = next(study.loads).force_n
    if force in ANALYSES:
        return ANALYSES[force](ctx)
    cases = [
        {
            "case_id": case.id,
            "max_displacement_mm": force / 100,
            "max_stress_mpa": 4.0,
            "max_stress_at": (8.0, 0.0, 8.0),
            "is_stress_reliable": True,
            "discarded_peak_mpa": 8.0,
            "max_tension_mpa": 4.0,
            "max_compression_mpa": -1.0,
            "imbalance_percent": 0.001,
        }
        for case in study.load_cases
    ]
    speed = {"seconds_per_cell_iteration": 5e-7, "iterations": 12, "cells": 101_000}
    return {"cell_size_mm": 0.68, "cell_count": 101_000, "cases": cases, "speed": speed}
