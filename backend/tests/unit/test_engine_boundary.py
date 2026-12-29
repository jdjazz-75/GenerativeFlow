"""The engine must stay a pure Python package (constitution, principle IV)."""

import ast
from pathlib import Path

ENGINE_DIR = Path(__file__).parents[2] / "engine"
FORBIDDEN = {"app", "fastapi", "pydantic", "starlette", "uvicorn"}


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
