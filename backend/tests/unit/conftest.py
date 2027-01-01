from collections.abc import Callable

import build123d as bd
import pytest

from engine.geometry.kernel import silence_kernel
from engine.geometry.part import Part
from tests.support.engine_parts import read_again


@pytest.fixture(scope="session")
def known_part(parts, tmp_path_factory) -> Callable[[str], Part]:
    """A part of make_parts.py, read once for all the tests."""
    folder, known = tmp_path_factory.mktemp("known"), {}

    def read(name: str) -> Part:
        if name not in known:
            known[name] = read_again(parts / f"{name}.step", folder / name)
        return known[name]

    return read


@pytest.fixture
def part_of(tmp_path) -> Callable[[bd.Shape], Part]:
    """Any shape, written in a STEP file first."""
    silence_kernel()

    def read(shape: bd.Shape) -> Part:
        number = sum(1 for _ in tmp_path.glob("*.step"))
        step = tmp_path / f"{number}.step"
        bd.export_step(shape, str(step))
        return read_again(step, tmp_path / f"part-{number}")

    return read
