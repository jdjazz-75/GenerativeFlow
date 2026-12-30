"""Reads the closed solids of a STEP file, in millimetres."""

import logging
import re
from dataclasses import dataclass
from pathlib import Path

import build123d as bd
from nanocct.BRep import BRep_Tool
from nanocct.IFSelect import IFSelect_ReturnStatus
from nanocct.NCollection import NCollection_Sequence
from nanocct.STEPControl import STEPControl_Reader
from nanocct.TCollection import TCollection_AsciiString

from engine.geometry.kernel import silence_kernel
from engine.progress import EngineError

logger = logging.getLogger(__name__)

UNIT_MM = {"mm": 1.0, "cm": 10.0, "m": 1000.0, "inch": 25.4, "foot": 304.8, "micrometre": 0.001}
_KERNEL_NAMES = {
    "millimetre": "mm",
    "centimetre": "cm",
    "metre": "m",
    "inch": "inch",
    "foot": "foot",
    "micrometre": "micrometre",
}
_NUMBERED = re.compile(rb"'[^']*(?:'|\Z)|/\*.*?(?:\*/|\Z)|(#\d+)\s*=", re.DOTALL)
"""A text, a comment, or the number of a line. The first two may hold what looks like a number."""


@dataclass(frozen=True, slots=True)
class NamedSolid:
    name: str
    """Empty when the file gives none."""
    shape: bd.Solid


@dataclass(frozen=True, slots=True)
class StepContent:
    unit: str | None
    """Unit of the drawing. None when the file declares an unknown one, or several."""
    solids: list[NamedSolid]
    has_ignored_shapes: bool


def read_step(path: Path, unit: str | None = None) -> StepContent:
    """Read a file. `unit` replaces the unit it declares, when that one is wrong."""
    silence_kernel()
    _check_numbers(path)
    declared = _declared_unit(path)
    root = bd.import_step(str(path))
    named = _named_solids(root)
    solids = [solid for solid in named if _is_closed(solid.shape)]
    if not solids:
        raise EngineError("no_closed_solid")
    has_ignored_shapes = len(solids) < len(named) or _has_loose_shapes(root, named)
    if unit is not None and unit != declared:
        if declared is None:
            raise ValueError("the unit of the file is unknown: its size cannot be corrected")
        factor = UNIT_MM[unit] / UNIT_MM[declared]
        solids = [NamedSolid(solid.name, solid.shape.scale(factor, about=(0, 0, 0))) for solid in solids]
        declared = unit
    return StepContent(declared, solids, has_ignored_shapes)


def _check_numbers(path: Path) -> None:
    """Refuse a damaged file that uses a number twice: the kernel sometimes reads it for ever."""
    numbers = [number for number in _NUMBERED.findall(path.read_bytes()) if number]
    repeated = len(numbers) - len(set(numbers))
    if repeated:
        logger.warning("%d numbers are used twice in the file", repeated)
        raise EngineError("step_unreadable")


def _declared_unit(path: Path) -> str | None:
    """Check the file first: `import_step` returns an empty shape for a damaged one, without any error."""
    reader = STEPControl_Reader()
    # Asking anything else of a file that was not read crashes the kernel.
    if reader.ReadFile(str(path)) != IFSelect_ReturnStatus.IFSelect_RetDone:
        raise EngineError("step_unreadable")
    lengths, angles, solid_angles = (NCollection_Sequence[TCollection_AsciiString]() for _ in range(3))
    reader.FileUnits(lengths, angles, solid_angles)
    names = {name.ToCString().lower() for name in lengths}
    return _KERNEL_NAMES.get(names.pop()) if len(names) == 1 else None


def _named_solids(root: bd.Shape) -> list[NamedSolid]:
    """Solids at their place in the assembly, each with the name of the component that holds it."""
    solids = root.solids()
    names = [leaf.label for leaf in root.leaves for _ in leaf.solids()]
    if len(names) != len(solids):
        names = [""] * len(solids)
    return [NamedSolid(name, solid) for name, solid in zip(names, solids, strict=True)]


def _is_closed(solid: bd.Solid) -> bool:
    # The validity check of the kernel is not used: it rejects parts that are perfectly usable.
    shells = solid.shells()
    return bool(shells) and all(BRep_Tool.IsClosed_s(shell.wrapped) for shell in shells) and solid.volume > 0


def _has_loose_shapes(root: bd.Shape, solids: list[NamedSolid]) -> bool:
    in_solids = {edge for solid in solids for edge in solid.shape.edges()}
    return any(edge not in in_solids for edge in root.edges())
