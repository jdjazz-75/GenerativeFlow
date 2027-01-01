"""The worker process: runs one job at a time, away from the API."""

import logging
import multiprocessing
import os
import signal
import threading
import time
from collections.abc import Callable, Iterator, Sequence
from dataclasses import dataclass
from importlib import import_module
from itertools import chain
from multiprocessing.connection import Connection
from multiprocessing.synchronize import Event
from pathlib import Path
from typing import Any

from app.core.files import is_disk_full
from app.core.logs import setup_logging
from app.jobs.messages import (
    JobCancelled,
    JobFailed,
    JobProgress,
    JobSucceeded,
    RunJob,
    WorkerMessage,
    WorkerReady,
)
from engine.progress import Cancelled, EngineError, RunContext

logger = logging.getLogger(__name__)

THREAD_LIMIT_VARIABLES = ("NUMBA_NUM_THREADS", "OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS")
MIN_REPORT_INTERVAL_S = 0.05
END = object()


@dataclass(frozen=True, slots=True)
class WorkerSetup:
    name: str
    compute_threads: int
    log_dir: Path
    compiled_dir: Path
    preparation: str | None = None


def worker_main(connection: Connection, cancel: Event, setup: WorkerSetup, targets: Sequence[str]) -> None:
    signal.signal(signal.SIGINT, signal.SIG_IGN)  # Ctrl+C reaches every process of the console
    threading.Thread(target=_exit_with_parent, daemon=True).start()
    for name in THREAD_LIMIT_VARIABLES:  # read by the numerical libraries when they are imported
        os.environ[name] = str(setup.compute_threads)
    os.environ.setdefault("NUMBA_CACHE_DIR", str(setup.compiled_dir))
    setup_logging(setup.log_dir, setup.name)
    connection.send(WorkerReady())
    steps = chain(_load(targets), _prepare(setup.preparation))
    while True:
        try:
            while not connection.poll() and next(steps, END) is not END:
                pass
            request = connection.recv()
        except (EOFError, OSError):
            return
        connection.send(_run(request, connection, cancel))


def _load(targets: Sequence[str]) -> Iterator[None]:
    """The CAD kernel takes more than a second to load: do it while the user is choosing a file.

    One module at a time: a job that is already there only waits for its own.
    """
    start = time.monotonic()
    for module_name in dict.fromkeys(target.partition(":")[0] for target in targets):
        try:
            import_module(module_name)
        except Exception:  # only the jobs that need it will fail
            logger.exception("%s cannot be loaded", module_name)
        yield
    logger.info("Engine loaded in %.1f s", time.monotonic() - start)


def _prepare(target: str | None) -> Iterator[None]:
    """Do in advance what would delay the first computation, one step at a time."""
    if target is None:
        return
    start = time.monotonic()
    try:
        yield from _function(target)()
    except Exception:  # the jobs will do without
        logger.exception("The engine could not be prepared")
    else:
        logger.info("Engine prepared after %.1f s", time.monotonic() - start)


def _function(target: str) -> Callable[..., Any]:
    module_name, _, function_name = target.partition(":")
    function: Callable[..., Any] = getattr(import_module(module_name), function_name)
    return function


def _exit_with_parent() -> None:
    """Never outlive the server, even if it was killed."""
    parent = multiprocessing.parent_process()
    if parent is not None:
        parent.join()
        os._exit(1)


def _cause(error: Exception) -> str:
    """What any job may run out of. The user can do something about it."""
    if isinstance(error, MemoryError):
        return "out_of_memory"
    return "disk_full" if isinstance(error, OSError) and is_disk_full(error) else "job_failed"


def _run(request: RunJob, connection: Connection, cancel: Event) -> WorkerMessage:
    last_report = 0.0

    def report(fraction: float, stage: str) -> None:
        nonlocal last_report
        now = time.monotonic()
        if now - last_report >= MIN_REPORT_INTERVAL_S:
            last_report = now
            connection.send(JobProgress(request.job_id, fraction, stage))

    logger.info("Job %s started: %s", request.job_id, request.target)
    try:
        result = _function(request.target)(RunContext(report, cancel.is_set), **request.params)
    except Cancelled:
        logger.info("Job %s cancelled", request.job_id)
        return JobCancelled(request.job_id)
    except EngineError as error:
        logger.warning("Job %s failed: %s %s", request.job_id, error.code, error.params)
        return JobFailed(request.job_id, error.code, error.params)
    except Exception as error:
        logger.exception("Job %s failed unexpectedly", request.job_id)
        return JobFailed(request.job_id, _cause(error))
    logger.info("Job %s succeeded", request.job_id)
    return JobSucceeded(request.job_id, result)
