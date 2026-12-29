"""The worker process: runs one job at a time, away from the API."""

import logging
import multiprocessing
import os
import signal
import threading
import time
from importlib import import_module
from multiprocessing.connection import Connection
from multiprocessing.synchronize import Event
from pathlib import Path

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


def worker_main(connection: Connection, cancel: Event, compute_threads: int, log_dir: Path) -> None:
    signal.signal(signal.SIGINT, signal.SIG_IGN)  # Ctrl+C reaches every process of the console
    threading.Thread(target=_exit_with_parent, daemon=True).start()
    for name in THREAD_LIMIT_VARIABLES:  # read by the numerical libraries when they are imported
        os.environ[name] = str(compute_threads)
    setup_logging(log_dir, "worker")
    connection.send(WorkerReady())
    while True:
        try:
            request = connection.recv()
        except (EOFError, OSError):
            return
        connection.send(_run(request, connection, cancel))


def _exit_with_parent() -> None:
    """Never outlive the server, even if it was killed."""
    parent = multiprocessing.parent_process()
    if parent is not None:
        parent.join()
        os._exit(1)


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
        module_name, _, function_name = request.target.partition(":")
        function = getattr(import_module(module_name), function_name)
        result = function(RunContext(report, cancel.is_set), **request.params)
    except Cancelled:
        logger.info("Job %s cancelled", request.job_id)
        return JobCancelled(request.job_id)
    except EngineError as error:
        logger.warning("Job %s failed: %s %s", request.job_id, error.code, error.params)
        return JobFailed(request.job_id, error.code, error.params)
    except Exception:
        logger.exception("Job %s failed unexpectedly", request.job_id)
        return JobFailed(request.job_id, "job_failed")
    logger.info("Job %s succeeded", request.job_id)
    return JobSucceeded(request.job_id, result)
