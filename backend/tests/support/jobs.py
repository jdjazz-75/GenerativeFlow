"""Job functions used only by the tests. They run inside the real worker process."""

import hashlib
import os
import threading
import time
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
