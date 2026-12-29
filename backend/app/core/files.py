from pathlib import Path


def write_atomically(path: Path, text: str) -> None:
    """Replace a file at once: a crash in the middle leaves the previous content."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(text, encoding="utf-8")
    temporary.replace(path)
