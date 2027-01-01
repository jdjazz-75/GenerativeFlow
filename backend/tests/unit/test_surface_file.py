"""The results that the 3D view reads. The interface checks the same file."""

from dataclasses import fields

import numpy as np
import pytest

from engine.surface_format import is_whole
from tests.support.surfaces import CASES, SHARED_FILE, TETRAHEDRON, decode, shared_content


def assert_same(found, expected):
    for field in fields(expected):
        np.testing.assert_array_equal(getattr(found, field.name), getattr(expected, field.name))


def test_results_are_read_as_they_were_written():
    surface, cases = decode(shared_content())
    assert_same(surface, TETRAHEDRON)
    for found, expected in zip(cases, CASES, strict=True):
        assert_same(found, expected)


def test_the_file_shared_with_the_interface_is_up_to_date():
    assert SHARED_FILE.read_bytes() == shared_content()


def test_a_whole_file_is_recognised():
    assert is_whole(SHARED_FILE)


@pytest.mark.parametrize(
    "damage",
    [lambda c: c[:-4], lambda c: c + b"0000", lambda c: b"GFR9" + c[4:], lambda c: c[:10], lambda c: b""],
    ids=["cut", "too long", "another format", "without header", "empty"],
)
def test_a_damaged_file_is_recognised(tmp_path, damage):
    path = tmp_path / "surface.bin"
    path.write_bytes(damage(shared_content()))
    assert not is_whole(path)


def test_a_missing_file_is_not_whole(tmp_path):
    assert not is_whole(tmp_path / "surface.bin")
