"""Is the installation complete and up to date? Standard library only: dependencies may be missing."""

import hashlib
from collections.abc import Iterator
from pathlib import Path
from typing import Literal

type MissingPart = Literal["dependencies", "interface", "interface_outdated"]


def missing_parts(project_dir: Path) -> list[MissingPart]:
    missing: list[MissingPart] = []
    backend, frontend = project_dir / "backend", project_dir / "frontend"
    if _installed_fingerprint(backend) != _fingerprint(backend / "requirements.lock"):
        missing.append("dependencies")
    page = frontend / "dist" / "index.html"
    if not page.is_file():
        missing.append("interface")
    elif max(path.stat().st_mtime for path in _interface_sources(frontend)) > page.stat().st_mtime:
        missing.append("interface_outdated")
    return missing


def _fingerprint(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest().upper()


def _installed_fingerprint(backend: Path) -> str | None:
    """Written by install.ps1 once every dependency is installed."""
    try:
        return (backend / ".venv" / ".installed").read_text(encoding="utf-8").strip()
    except OSError:
        return None


def _interface_sources(frontend: Path) -> Iterator[Path]:
    for folder in ("src", "public"):
        for path in (frontend / folder).rglob("*"):
            if path.is_file() and ".test." not in path.name:
                yield path
    for name in ("index.html", "package-lock.json", "vite.config.ts"):
        if (path := frontend / name).is_file():
            yield path
