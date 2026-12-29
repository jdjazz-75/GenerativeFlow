"""Job functions used only by the tests. They run inside the real worker process."""

import os
import time
from typing import Any

from engine.progress import EngineError, RunContext


def quick(ctx: RunContext) -> dict[str, Any]:
    for step in range(5):
        ctx.checkpoint(step / 5, "counting")
        time.sleep(0.06)
    return {"threads": os.environ["NUMBA_NUM_THREADS"], "pid": os.getpid()}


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


def crashing(ctx: RunContext) -> dict[str, Any]:
    ctx.report(0.2, "counting")
    os._exit(9)
