"""Settings of the CAD kernel (OpenCASCADE)."""

import os

from nanocct.Message import Message, Message_PrinterOStream
from nanocct.OSD import OSD_ThreadPool


def silence_kernel() -> None:
    """Stop the kernel from printing. A click in the console would block it, and the process with it."""
    Message.DefaultMessenger_s().RemovePrinters(Message_PrinterOStream.get_type_descriptor_s())


def limit_kernel_threads() -> None:
    """Leave threads free for the rest of the PC: the kernel would take them all.

    The worker process sets the same variable for the numerical libraries.
    """
    allowed = int(os.environ.get("OMP_NUM_THREADS") or max(1, (os.cpu_count() or 1) - 2))
    pool = OSD_ThreadPool.DefaultPool_s()
    if pool.NbThreads() != allowed:
        pool.Init(allowed)
    pool.SetNbDefaultThreadsToLaunch(allowed)
