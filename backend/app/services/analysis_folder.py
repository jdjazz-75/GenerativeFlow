"""Analyses of a project on the disk: one folder each, in `analyses`.

The engine fills the folder, then `analysis.json` is written: without it, the computation was interrupted.
Described in specs/005-analyse-statique/data-model.md.
"""

import logging
import re
import shutil
import uuid
from collections.abc import Callable, Collection, Iterator
from pathlib import Path

from pydantic import ValidationError

from app.core.files import write_atomically
from app.schemas.analysis import Analysis
from engine.surface_format import is_whole

logger = logging.getLogger(__name__)

ANALYSES_FOLDER = "analyses"
ANALYSIS_FILE = "analysis.json"
SURFACE_FILE = "surface.bin"
"""Written by engine/fem/analysis.py, which the API process never loads."""
OURS = re.compile(r"[0-9a-f]{32}")
"""Anything else in there belongs to the user."""


def make_folder(project: Path) -> Path:
    """For a new analysis. Its name is its identifier."""
    folder = project / ANALYSES_FOLDER / uuid.uuid4().hex
    folder.parent.mkdir(exist_ok=True)  # not the project itself, if it is gone
    folder.mkdir()
    return folder


def folder_of(project: Path, analysis: Analysis) -> Path:
    return project / ANALYSES_FOLDER / analysis.id


def write_analysis(folder: Path, analysis: Analysis) -> None:
    write_atomically(folder / ANALYSIS_FILE, analysis.model_dump_json(indent=2), create_folder=False)


def remove_folder(folder: Path) -> None:
    """A file still being sent to a page stays: the next opening of the project deals with it."""
    shutil.rmtree(folder, ignore_errors=True)


def read_analyses(project: Path, studies: Collection[str]) -> list[Analysis]:
    """The last one of each of these studies. What nobody can see any more is removed."""
    found: dict[str, Analysis] = {}
    for folder in _folders(project):
        if not (folder / ANALYSIS_FILE).exists():  # interrupted, or half removed
            remove_folder(folder)
            continue
        analysis = _read(folder)
        if analysis is None:
            continue
        known = found.get(analysis.study.id)
        if analysis.study.id not in studies or (known is not None and known.date >= analysis.date):
            remove_folder(folder)
            continue
        if known is not None:
            remove_folder(folder_of(project, known))
        found[analysis.study.id] = analysis
    return list(found.values())


def copy_analyses(project: Path, copy: Path, copy_file: Callable[[Path, Path], None]) -> None:
    """One may be replaced, or still be computed: the copy does without it."""
    for folder in _folders(project):
        if _read(folder) is None:
            continue
        target = copy / ANALYSES_FOLDER / folder.name
        target.mkdir(parents=True)
        try:
            for name in (SURFACE_FILE, ANALYSIS_FILE):
                copy_file(folder / name, target / name)
        except FileNotFoundError:
            remove_folder(target)


def _folders(project: Path) -> Iterator[Path]:
    try:
        entries = sorted((project / ANALYSES_FOLDER).iterdir())
    except OSError:  # none yet
        return
    yield from (entry for entry in entries if OURS.fullmatch(entry.name) and entry.is_dir())


def _read(folder: Path) -> Analysis | None:
    try:
        analysis = Analysis.model_validate_json((folder / ANALYSIS_FILE).read_bytes())
    except (OSError, ValidationError) as error:
        logger.warning("%s cannot be used: %s", folder, error)
        return None
    if analysis.id != folder.name or not is_whole(folder / SURFACE_FILE):
        logger.warning("%s is damaged", folder)
        return None
    return analysis
