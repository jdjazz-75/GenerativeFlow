"""Reads `project.json`, whatever the version of the application that wrote it.

To change the format: raise CURRENT_VERSION, add to UPGRADES the function that turns the previous
version into the new one, and keep a real file of the new version in tests/fixtures. A new field with
a default value does not need all that.
"""

import json
from collections.abc import Callable, Mapping
from typing import Any

from app.schemas.project import SCHEMA_VERSION, ProjectFile

CURRENT_VERSION = SCHEMA_VERSION


def _to_version_2(data: dict[str, Any]) -> dict[str, Any]:
    """The study was only a material. Written in full: the defaults of the application may change."""
    others = {key: value for key, value in data.items() if key != "study"}
    case = {"id": "case-1", "number": 1, "name": None, "weight": 1.0, "loads": []}
    study = {
        "id": "study-1",
        "number": 1,
        "name": None,
        "material": data["study"]["material"],
        "target_mass_percent": 30.0,
        "supports": [],
        "load_cases": [case],
        "preserved": [],
        "obstacles": [],
    }
    return others | {"studies": [study], "active_study_id": "study-1"}


UPGRADES: Mapping[int, Callable[[dict[str, Any]], dict[str, Any]]] = {1: _to_version_2}


class UnreadableProject(Exception):
    pass


class TooRecentProject(Exception):
    pass


def version_of(data: object) -> int:
    version = data.get("schema_version") if isinstance(data, dict) else None
    if type(version) is not int or version < 1:
        raise UnreadableProject("no version")
    return version


def parse(content: bytes) -> dict[str, Any]:
    """The file as it is written, once its version is known to be readable."""
    try:
        data = json.loads(content.decode("utf-8-sig"))  # an editor may have added a byte order mark
    except (ValueError, RecursionError) as error:
        raise UnreadableProject(str(error)) from error
    if version_of(data) > CURRENT_VERSION:
        raise TooRecentProject(version_of(data))
    return dict(data)


def read_project(content: bytes) -> ProjectFile:
    data = parse(content)
    try:
        for version in range(version_of(data), CURRENT_VERSION):
            data = UPGRADES[version](data) | {"schema_version": version + 1}
        return ProjectFile.model_validate(data)
    except (ValueError, TypeError, LookupError, AttributeError) as error:
        raise UnreadableProject(str(error)) from error
