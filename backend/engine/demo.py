"""Countdown used to check the whole chain without any real computation."""

import time
from typing import Any

from engine.progress import RunContext


def countdown(ctx: RunContext, duration_s: float = 10.0) -> dict[str, Any]:
    start = time.perf_counter()
    while (elapsed := time.perf_counter() - start) < duration_s:
        ctx.checkpoint(elapsed / duration_s, "counting")
        time.sleep(0.05)
    return {"duration_s": round(elapsed, 1)}
