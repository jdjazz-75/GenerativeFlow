"""Materials for printing. They belong to the installation: a project keeps its own copy of one."""

import logging
import threading
import unicodedata
from pathlib import Path

from app.core.config import Settings
from app.core.errors import AppError
from app.core.files import when_free, write_atomically
from app.schemas.common import ErrorCode
from app.schemas.material import (
    LibraryMaterial,
    Material,
    MaterialChange,
    MaterialFile,
    MaterialLibrary,
)

logger = logging.getLogger(__name__)

FILE_NAME = "materials.json"
DAMAGED_NAME = "materials.damaged.json"

# Indicative values: those of the filament maker are better.

PLA = Material(
    name="PLA",
    young_modulus_mpa=3000,
    poisson_ratio=0.35,
    tensile_strength_mpa=45,
    layer_strength_percent=55,
    density_g_cm3=1.24,
)
PETG = Material(
    name="PETG",
    young_modulus_mpa=1900,
    poisson_ratio=0.38,
    tensile_strength_mpa=40,
    layer_strength_percent=60,
    density_g_cm3=1.27,
)

type _Materials = dict[str, Material]
"""By name, in the way `_key` writes it."""


def _key(name: str) -> str:
    """Two names with the same key are the same name."""
    return unicodedata.normalize("NFC", name).casefold()


SUPPLIED: _Materials = {_key(material.name): material for material in (PLA, PETG)}

# Each change starts from what the previous one has written.
_file_access = threading.Lock()


def read_library(settings: Settings) -> MaterialLibrary:
    with _file_access:
        return _library(settings, _read(settings))


def default_material(settings: Settings) -> Material:
    """For a new project: the PLA, with the values of the user."""
    with _file_access:
        return _read(settings)[_key(PLA.name)]


def save_material(settings: Settings, change: MaterialChange) -> MaterialLibrary:
    """Add a material, or replace the one with the previous name."""
    material, key = change.material, _key(change.material.name)
    with _file_access:
        materials = _read(settings)
        previous = None if change.previous_name is None else _find(materials, change.previous_name)
        if previous is not None:
            previous_key = _key(previous.name)
            if previous_key in SUPPLIED and material.name != previous.name:
                raise _supplied(previous)
            del materials[previous_key]
        if key in materials:
            raise AppError(ErrorCode.MATERIAL_NAME_TAKEN, {"name": materials[key].name}, status=409)
        return _write(settings, materials | {key: material})


def delete_material(settings: Settings, name: str) -> MaterialLibrary:
    with _file_access:
        materials = _read(settings)
        material = _find(materials, name)
        if _key(name) in SUPPLIED:
            raise _supplied(material)
        del materials[_key(name)]
        return _write(settings, materials)


def reset_material(settings: Settings, name: str) -> MaterialLibrary:
    """Give a supplied material its first values again."""
    with _file_access:
        return _write(settings, _read(settings) | {_key(name): _find(SUPPLIED, name)})


def _find(materials: _Materials, name: str) -> Material:
    try:
        return materials[_key(name)]
    except KeyError as error:
        raise AppError(ErrorCode.MATERIAL_NOT_FOUND, {"name": name}, status=404) from error


def _supplied(material: Material) -> AppError:
    return AppError(ErrorCode.MATERIAL_BUILTIN, {"name": material.name}, status=409)


def _read(settings: Settings) -> _Materials:
    """A file that another program holds raises an error: the next change would replace it."""
    path = settings.data_dir / FILE_NAME
    try:
        content = when_free(path.read_bytes)
    except FileNotFoundError:
        return dict(SUPPLIED)
    try:
        return SUPPLIED | _parse(content)
    except ValueError as error:
        logger.warning("%s cannot be used, first values: %s", path, error)
        when_free(lambda: path.replace(_damaged(settings)))
        return dict(SUPPLIED)


def _parse(content: bytes) -> _Materials:
    listed = MaterialFile.model_validate_json(content).materials
    materials = {_key(material.name): material for material in listed}
    if len(materials) < len(listed):
        raise ValueError("two materials have the same name")
    return materials


def _write(settings: Settings, materials: _Materials) -> MaterialLibrary:
    file = MaterialFile(materials=_sorted(materials))
    write_atomically(settings.data_dir / FILE_NAME, file.model_dump_json(indent=2))
    return _library(settings, materials)


def _library(settings: Settings, materials: _Materials) -> MaterialLibrary:
    entries = [
        LibraryMaterial(
            material=material,
            is_builtin=_key(material.name) in SUPPLIED,
            is_modified=SUPPLIED.get(_key(material.name), material) != material,
        )
        for material in _sorted(materials)
    ]
    was_reset = _damaged(settings).exists() and not (settings.data_dir / FILE_NAME).exists()
    return MaterialLibrary(materials=entries, was_reset=was_reset)


def _sorted(materials: _Materials) -> list[Material]:
    """An accent must not send a name after the Z."""
    supplied = [materials[key] for key in SUPPLIED]
    others = [material for key, material in materials.items() if key not in SUPPLIED]
    return supplied + sorted(others, key=lambda one: unicodedata.normalize("NFD", one.name).casefold())


def _damaged(settings: Settings) -> Path:
    return settings.data_dir / DAMAGED_NAME
