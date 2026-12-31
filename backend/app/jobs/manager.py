"""Runs long jobs in a separate process, one at a time, and keeps their state.

A single supervisor thread owns the worker process. The other threads only change the job under the
lock, then wake the supervisor.
"""

import logging
import multiprocessing
import threading
import time
import uuid
from collections.abc import Callable, Iterator, Mapping, Sequence
from contextlib import contextmanager
from enum import StrEnum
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
from app.schemas.jobs import Job, JobKind, JobStage, JobStatus

logger = logging.getLogger(__name__)

RESTART_DELAY_S = 1.0
CANCEL_GRACE_S = 1.5  # then the process is stopped by force: the user waits less than 2 s in all
MAX_RUNNING_PROGRESS = 0.99  # 100 % is for a success only


def _known[T: StrEnum](values: type[T], value: str) -> T | None:
    """The engine sends plain text. A value missing from the closed list must not stop the supervisor."""
    try:
        return values(value)
    except ValueError:
        logger.error("Unknown %s sent by the engine: %s", values.__name__, value)
        return None


class _Worker:
    """One worker process with its own channels: a killed process may leave them unusable."""

    def __init__(self, compute_threads: int, log_dir: Path, name: str, targets: Sequence[str]) -> None:
        context = multiprocessing.get_context("spawn")
        self.connection, child_connection = context.Pipe()
        self.cancel = context.Event()
        self.ready = False
        self.process = context.Process(
            target=worker_main,
            args=(child_connection, self.cancel, compute_threads, log_dir, name, targets),
            name=f"generativeflow-{name}",
            daemon=True,
        )
        self.process.start()
        child_connection.close()

    def stop(self) -> None:
        self.process.kill()
        self.process.join(5)
        self.connection.close()


class JobManager:
    def __init__(
        self, registry: Mapping[str, str], compute_threads: int, log_dir: Path, name: str = "worker"
    ) -> None:
        """Two managers have two processes, with a name each: it is also the one of their log."""
        self._registry = registry
        self._compute_threads = compute_threads
        self._log_dir = log_dir
        self._name = name
        self._lock = threading.Lock()
        self._job: Job | None = None
        self._request: RunJob | None = None
        self._on_finish: Callable[[Job], object] | None = None
        self._cancel_deadline = 0.0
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

    def submit(
        self,
        kind: JobKind,
        params: Mapping[str, Any] | None = None,
        on_finish: Callable[[Job], object] | None = None,
    ) -> Job:
        """Start a job. `on_finish` receives it once, whatever its end, just before anyone else sees it.

        It runs under the lock of the manager: it must be short, and call nothing of the manager but `notify`.
        """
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
            self._on_finish = on_finish
            self._job = job
        self._wake()
        self.notify()
        return job

    def get(self, job_id: str) -> Job:
        job = self._job
        if job is None or job.id != job_id:
            raise AppError(ErrorCode.JOB_NOT_FOUND, status=404)
        return job

    def cancel(self, job_id: str) -> Job:
        """Ask the job to stop. A finished job stays as it is."""
        with self._lock:
            job = self.get(job_id)
            if job.is_final or job.status is JobStatus.CANCELLING:
                return job
            if job.status is JobStatus.QUEUED:
                self._request = None
                job = self._end(job.model_copy(update={"status": JobStatus.CANCELLED}))
            else:
                self._cancel_deadline = time.monotonic() + CANCEL_GRACE_S
                self._job = job = job.model_copy(update={"status": JobStatus.CANCELLING})
        self._wake()
        self.notify()
        return job

    @contextmanager
    def listening(self, callback: Callable[[], None]) -> Iterator[None]:
        """Call `callback` from any thread after every change."""
        self._listeners.add(callback)
        try:
            yield
        finally:
            self._listeners.discard(callback)

    def notify(self) -> None:
        """Wake whoever is listening: something that follows the jobs has changed."""
        for listener in tuple(self._listeners):
            listener()

    # Shared helpers

    def _update(self, job_id: str, **changes: Any) -> None:  # noqa: ANN401
        with self._lock:
            if self._job is None or self._job.id != job_id or self._job.is_final:
                return
            self._job = self._job.model_copy(update=changes)
        self.notify()

    def _finish(self, job_id: str, status: JobStatus, **changes: Any) -> None:  # noqa: ANN401
        """Close the job. Whatever its end, a job the user cancelled is cancelled."""
        with self._lock:
            job = self._job
            if job is None or job.id != job_id or job.is_final:
                return
            if job.status is JobStatus.CANCELLING:
                status, changes = JobStatus.CANCELLED, {}
            self._end(job.model_copy(update={"status": status, "stage": None, **changes}))
        self.notify()

    def _end(self, job: Job) -> Job:
        """Make a final state visible, once its owner has dealt with it. Called under the lock."""
        on_finish, self._on_finish = self._on_finish, None
        if on_finish is not None:
            try:
                on_finish(job)
            except Exception as reason:
                logger.exception("The end of job %s could not be handled", job.id)
                if job.status is JobStatus.SUCCEEDED:
                    unknown = ErrorInfo(code=ErrorCode.JOB_FAILED)
                    error = reason.info if isinstance(reason, AppError) else unknown
                    job = job.model_copy(
                        update={"status": JobStatus.FAILED, "progress": 0, "result": None, "error": error}
                    )
        self._job = job
        return job

    def _wake(self) -> None:
        self._wake_sender.send_bytes(b"!")

    # Supervisor thread

    def _supervise(self) -> None:
        while not self._stopping:
            worker = _Worker(self._compute_threads, self._log_dir, self._name, tuple(self._registry.values()))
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
        """Serve one worker process until it ends, or until it must be stopped by force."""
        while not self._stopping:
            if worker.ready and not self._dispatch(worker):
                return
            grace = self._cancel_grace_left()
            if grace is not None:
                worker.cancel.set()
                if grace <= 0:
                    logger.warning("The job ignores its cancellation: stopping its process")
                    return
            ready = wait([worker.connection, worker.process.sentinel, self._wake_receiver], grace)
            if self._wake_receiver in ready:
                self._wake_receiver.recv_bytes()
            if worker.connection in ready and not self._read(worker):
                return
            if worker.process.sentinel in ready and not worker.connection.poll():
                return

    def _dispatch(self, worker: _Worker) -> bool:
        """Send the waiting job, if any. Return False when the process is gone."""
        with self._lock:
            request, self._request = self._request, None
            if request is None or self._job is None:
                return True
            worker.cancel.clear()
            self._job = self._job.model_copy(update={"status": JobStatus.RUNNING})
        self.notify()
        try:
            worker.connection.send(request)
        except OSError:
            return False
        return True

    def _cancel_grace_left(self) -> float | None:
        """Seconds left to a job being cancelled. None when there is no such job."""
        job = self._job
        if job is None or job.status is not JobStatus.CANCELLING:
            return None
        return max(0.0, self._cancel_deadline - time.monotonic())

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
                progress = min(MAX_RUNNING_PROGRESS, max(previous, fraction))
                self._update(job_id, progress=progress, stage=_known(JobStage, stage))
            case JobSucceeded(job_id, result):
                self._finish(job_id, JobStatus.SUCCEEDED, progress=1.0, result=result)
            case JobCancelled(job_id):
                self._finish(job_id, JobStatus.CANCELLED)
            case JobFailed(job_id, code, params):
                self._fail(job_id, _known(ErrorCode, code) or ErrorCode.JOB_FAILED, params)
        return True

    def _fail(self, job_id: str, code: ErrorCode, params: Mapping[str, str | float] | None = None) -> None:
        self._finish(job_id, JobStatus.FAILED, error=ErrorInfo(code=code, params=dict(params or {})))

    def _close_interrupted_job(self, worker: _Worker) -> None:
        with self._lock:
            job = self._job
            # A job still waiting is kept for the next process, unless processes cannot start at all.
            if job is None or job.is_final or (job.status is JobStatus.QUEUED and worker.ready):
                return
            self._request = None
        self._fail(job.id, ErrorCode.WORKER_CRASHED)
