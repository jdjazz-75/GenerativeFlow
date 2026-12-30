import time
from pathlib import Path

REPLACE_TIMEOUT_S = 2.0


def write_atomically(path: Path, text: str) -> None:
    """Replace a file at once: a crash in the middle leaves the previous content."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(text, encoding="utf-8")
    deadline = time.monotonic() + REPLACE_TIMEOUT_S
    while True:
        try:
            temporary.replace(path)
            return
        except PermissionError:
            # Windows refuses while another program reads the file: another launch, an antivirus.
            if time.monotonic() > deadline:
                raise
            time.sleep(0.01)
