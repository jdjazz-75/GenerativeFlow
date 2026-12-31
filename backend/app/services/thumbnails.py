"""Picture of the part of a project, `thumbnail.png`. A project can do without it."""

import logging
from pathlib import Path

logger = logging.getLogger(__name__)

THUMBNAIL_FILE = "thumbnail.png"
MAX_THUMBNAIL_BYTES = 1_000_000
PNG_START = b"\x89PNG\r\n\x1a\n"
PNG_END = b"IEND\xaeB`\x82"


def is_thumbnail(content: bytes) -> bool:
    """The end is checked too: a cut picture would show a part of the part."""
    return len(content) <= MAX_THUMBNAIL_BYTES and content.startswith(PNG_START) and content.endswith(PNG_END)


def read_thumbnail(project: Path) -> bytes | None:
    """None when it is missing or damaged."""
    path = project / THUMBNAIL_FILE
    try:
        content = path.read_bytes() if path.stat().st_size <= MAX_THUMBNAIL_BYTES else b""
    except OSError:
        return None
    return content if is_thumbnail(content) else None


def thumbnail_version(project: Path) -> str | None:
    """Another one for each picture. The picture itself is not read: there may be a hundred of them."""
    try:
        return str((project / THUMBNAIL_FILE).stat().st_mtime_ns)
    except OSError:
        return None


def forget_thumbnail(project: Path) -> None:
    try:
        (project / THUMBNAIL_FILE).unlink(missing_ok=True)
    except OSError as error:  # the next picture takes its place
        logger.warning("The old picture of %s stays for now: %s", project, error)
