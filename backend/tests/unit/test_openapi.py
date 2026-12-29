"""The generated files must match their source of truth."""

import json
import tomllib
from pathlib import Path

from app.tools.export_openapi import OPENAPI_PATH, render_openapi

BACKEND_DIR = Path(__file__).parents[2]


def test_exported_openapi_is_up_to_date():
    exported = OPENAPI_PATH.read_text(encoding="utf-8")
    assert json.loads(exported) == json.loads(render_openapi()), "Lancer « npm run gen:api » dans frontend/"


def test_direct_dependencies_match_the_lock_file():
    project = tomllib.loads((BACKEND_DIR / "pyproject.toml").read_text(encoding="utf-8"))
    locked = set((BACKEND_DIR / "requirements.lock").read_text(encoding="utf-8").split())
    direct = set(project["project"]["dependencies"]) | set(project["dependency-groups"]["dev"])
    assert direct - locked == set()
