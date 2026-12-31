"""Names of the parts of tests/fixtures/make_parts.py, for the tests that go through all of them."""

import pytest

from tests.fixtures.make_parts import NOT_SOLID, SHAPES

SOUND_PARTS = [
    pytest.param(name, marks=pytest.mark.slow) if name == "plate_500" else name
    for name in sorted(SHAPES.keys() - NOT_SOLID)
]
