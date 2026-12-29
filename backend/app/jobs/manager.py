"""Runs long jobs in a separate process, one at a time, and keeps their state.

A single supervisor thread owns the worker process. The other threads only change the job under the
lock, then wake the supervisor.
"""

import logging
import multiprocessing
import threading
import time
import uuid
from collections.abc import Callable, Iterator, Mapping
from contextlib import contextmanager
from multiprocessing.connection import wait
from pathlib import Path
from typing import Any

from app.core.errors import AppError
from app.jobs.messages import (
    JobCancelled,
    JobFailed,
    JobProgress,
    JobSucceeded,
    RunJob,
    WorkerMessage,
    WorkerReady,
)
from app.jobs.worker import worker_main
from app.schemas.common import ErrorCode, ErrorInfo
from app.schemas.jobs import Job, JobKind, JobStatus

logger = logging.getLogger(__name__)

RESTART_DELAY_S = 1.0


class _Worker:
    """One worker process with its own channels: a killed process may leave them unusable."""

    def __init__(self, compute_threads: int, log_dir: Path) -> None:
        context = multiprocessing.get_context("spawn")
        self.connection, child_connection = context.Pipe()
        self.cancel = context.Event()
        self.ready = False
        self.process = context.Process(
            target=worker_main,
            args=(child_connection, self.cancel, compute_threads, log_dir),
            name="generativeflow-worker",
            daemon=True,
        )
        self.process.start()
        child_connection.close()

    def stop(self) -> None:
        self.process.kill()
        self.process.join(5)
        self.connection.close()


class JobManager:
    def __init__(self, registry: Mapping[str, str], compute_threads: int, log_dir: Path) -> None:
        self._registry = registry
        self._compute_threads = compute_threads
        self._log_dir = log_dir
        self._lock = threading.Lock()
        self._job: Job | None = None
        self._request: RunJob | None = None
        self._listeners: set[Callable[[], None]] = set()
        self._stopping = False
        self._wake_receiver, self._wake_sender = multiprocessing.Pipe(duplex=False)
        self._thread = threading.Thread(target=self._supervise, name="job-supervisor", daemon=True)

    # Called by the API

    def start(self) -> None:
        self._thread.start()

    def stop(self) -> None:
        self._stopping = True
        self._wake()
        self._thread.join(10)

    @property
    def current(self) -> Job | None:
        """The active job, or the last finished one."""
        return self._job

    def submit(self, kind: JobKind, params: Mapping[str, Any] | None = None) -> Job:
        with self._lock:
            if self._job is not None and not self._job.is_final:
                raise AppError(ErrorCode.JOB_BUSY, status=409)
            job = Job(
                id=uuid.uuid4().hex,
                kind=kind,
                status=JobStatus.QUEUED,
                progress=0,
                stage=None,
                result=None,
                error=None,
            )
            self._request = RunJob(job.id, self._registry[kind], dict(params or {}))
            self._job = job
        self._wake()
        self._notify()
        return job

    def get(self, job_id: str) -> Job:
        job = self._job
        if job is None or job.id != job_id:
            raise AppError(ErrorCode.JOB_NOT_FOUND, status=404)
        return job

    @contextmanager
    def listening(self, callback: Callable[[], None]) -> Iterator[None]:
        """Call `callback` from any thread after every change."""
        self._listeners.add(callback)
        try:
            yield
        finally:
            self._listeners.discard(callback)

    # Shared helpers

    def _update(self, job_id: str, **changes: Any) -> None:  # noqa: ANN401
        with self._lock:
            if self._job is None or self._job.id != job_id or self._job.is_final:
                return
            self._job = self._job.model_copy(update=changes)
        self._notify()

    def _notify(self) -> None:
        for listener in tuple(self._listeners):
            listener()

    def _wake(self) -> None:
        self._wake_sender.send_bytes(b"!")

    # Supervisor thread

    def _supervise(self) -> None:
        while not self._stopping:
            worker = _Worker(self._compute_threads, self._log_dir)
            try:
                self._run_worker(worker)
            finally:
                worker.stop()
            if self._stopping:
                return
            logger.warning("Worker process ended with code %s", worker.process.exitcode)
            self._close_interrupted_job(worker)
            if not worker.ready:  # do not loop at full speed if it cannot even start
                time.sleep(RESTART_DELAY_S)

    def _run_worker(self, worker: _Worker) -> None:
        """Serve one worker process until it ends."""
        while not self._stopping:
            if worker.ready:
                self._dispatch(worker)
            ready = wait([worker.connection, worker.process.sentinel, self._wake_receiver])
            if self._wake_receiver in ready:
                self._wake_receiver.recv_bytes()
            if worker.connection in ready and not self._read(worker):
                return
            if worker.process.sentinel in ready and not worker.connection.poll():
                return

    def _dispatch(self, worker: _Worker) -> None:
        with self._lock:
            request, self._request = self._request, None
        if request is not None:
            worker.cancel.clear()
            self._update(request.job_id, status=JobStatus.RUNNING)
            worker.connection.send(request)

    def _read(self, worker: _Worker) -> bool:
        """Handle one message. Return False when the process closed its end."""
        try:
            message: WorkerMessage = worker.connection.recv()
        except (EOFError, OSError):
            return False
        match message:
            case WorkerReady():
                worker.ready = True
            case JobProgress(job_id, fraction, stage):
                previous = self._job.progress if self._job else 0.0
                self._update(job_id, progress=min(1.0, max(previous, fraction)), stage=stage)
            case JobSucceeded(job_id, result):
                self._update(job_id, status=JobStatus.SUCCEEDED, progress=1.0, stage=None, result=result)
            case JobCancelled(job_id):
                self._update(job_id, status=JobStatus.CANCELLED, stage=None)
            case JobFailed(job_id, code, params):
                self._fail(job_id, ErrorCode(code), params)
        return True

    def _fail(self, job_id: str, code: ErrorCode, params: Mapping[str, str | float] | None = None) -> None:
        error = ErrorInfo(code=code, params=dict(params or {}))
        self._update(job_id, status=JobStatus.FAILED, stage=None, error=error)

    def _close_interrupted_job(self, worker: _Worker) -> None:
        job = self._job
        if job is None or job.is_final:
            return
        # A job still waiting is kept for the next process, unless processes cannot start at all.
        if job.status is JobStatus.QUEUED and worker.ready:
            return
        self._request = None
        self._fail(job.id, ErrorCode.WORKER_CRASHED)
