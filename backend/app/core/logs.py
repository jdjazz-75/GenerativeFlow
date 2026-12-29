"""Log files. Nothing goes to the console: a click in a Windows console blocks whoever writes to it."""

import logging
from logging.handlers import RotatingFileHandler
from pathlib import Path

MAX_BYTES = 1_000_000
BACKUP_COUNT = 5


def setup_logging(log_dir: Path, name: str) -> None:
    """Send every log of this process to `<name>.log`. Each process has its own file."""
    log_dir.mkdir(parents=True, exist_ok=True)
    handler = RotatingFileHandler(
        log_dir / f"{name}.log", maxBytes=MAX_BYTES, backupCount=BACKUP_COUNT, encoding="utf-8"
    )
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    root = logging.getLogger()
    for previous in root.handlers[:]:
        if isinstance(previous, RotatingFileHandler):
            root.removeHandler(previous)
            previous.close()
    root.addHandler(handler)
    root.setLevel(logging.INFO)
