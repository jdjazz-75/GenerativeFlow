"""The engine must stay a pure Python package (constitution, principle IV)."""

import ast
import subprocess
import sys
from pathlib import Path

from app.jobs.registry import CHECKS

ENGINE_DIR = Path(__file__).parents[2] / "engine"
FORBIDDEN = {"app", "fastapi", "pydantic", "starlette", "uvicorn"}
OPTIONS = {"cwd": ENGINE_DIR.parent, "capture_output": True, "text": True, "check": True}


def _imported_packages(path: Path) -> set[str]:
    names: set[str] = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            names.update(alias.name.split(".")[0] for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
            names.add(node.module.split(".")[0])
    return names


def test_engine_does_not_import_the_application():
    files = list(ENGINE_DIR.rglob("*.py"))
    assert files
    offenders = {f.name: found for f in files if (found := _imported_packages(f) & FORBIDDEN)}
    assert offenders == {}


LIGHT = {
    f"engine{name}"
    for name in ("", ".fineness", ".material", ".progress", ".study", ".surface_format", ".units")
}
"""What the API may load: descriptions, without any computation."""


def test_the_api_loads_neither_the_engine_nor_its_libraries():
    """They would slow down its start, and could take it down with them."""
    script = "import app.main, sys; print(*sys.modules)"
    loaded = set(subprocess.run([sys.executable, "-c", script], **OPTIONS).stdout.split())
    assert {name for name in loaded if name.split(".")[0] == "engine"} <= LIGHT
    assert loaded.isdisjoint({"numpy", "scipy", "numba", "manifold3d", "build123d", "nanocct"})


def test_the_process_of_the_checks_loads_nothing_that_compiles():
    """Its first answer is the one that the user waits for when a project opens."""
    modules = {target.split(":")[0] for target in CHECKS.values()}
    script = f"import {', '.join(modules)}, sys; print(*sys.modules)"
    loaded = set(subprocess.run([sys.executable, "-c", script], **OPTIONS).stdout.split())
    assert loaded.isdisjoint({"numba", "llvmlite", "build123d", "nanocct"})
