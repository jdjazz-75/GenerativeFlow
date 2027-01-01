import errno
import os
import time
from collections.abc import Callable
from pathlib import Path

REPLACE_TIMEOUT_S = 2.0
DISK_FULL = frozenset({39, 112})  # Windows has two codes for it


def write_atomically(path: Path, content: str | bytes, create_folder: bool = True) -> None:
    """Replace a file at once: a crash in the middle, even of the PC, leaves the previous content."""
    if create_folder:
        path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    with temporary.open("wb") as file:
        file.write(content.encode() if isinstance(content, str) else content)
        file.flush()
        os.fsync(file.fileno())  # otherwise a power cut could leave a file with the right name, but empty
    when_free(lambda: temporary.replace(path))


def when_free[T](action: Callable[[], T]) -> T:
    """Do it as soon as no other program holds the file or folder: another launch, an antivirus, OneDrive."""
    deadline = time.monotonic() + REPLACE_TIMEOUT_S
    while True:
        try:
            return action()
        except PermissionError:
            if time.monotonic() > deadline:
                raise
            time.sleep(0.01)


def is_disk_full(error: OSError) -> bool:
    return error.errno == errno.ENOSPC or error.winerror in DISK_FULL
