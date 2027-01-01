"""The mesh written for the 3D view, read again by the checks."""

import numpy as np
import pytest

from engine.geometry.mesh_file import Mesh, decode_mesh, encode_mesh
from tests.support.engine_parts import opened

TRIANGLE = Mesh(
    positions=np.array([[0, 0, 0], [1, 0, 0], [0, 1.5, 0]], dtype=np.float32),
    normals=np.array([[0, 0, 1]] * 3, dtype=np.float32),
    triangles=np.array([[0, 1, 2]], dtype=np.uint32),
    edges=np.array([[0, 0, 0], [1, 0, 0]], dtype=np.float32),
)


def test_a_mesh_is_read_as_it_was_written():
    again = decode_mesh(encode_mesh(TRIANGLE))
    for name in ("positions", "normals", "triangles", "edges"):
        assert np.array_equal(getattr(again, name), getattr(TRIANGLE, name))


def test_an_empty_mesh_has_a_file_too():
    nothing = Mesh(*(np.empty((0, 3)) for _ in range(4)))
    assert len(encode_mesh(nothing)) == 16
    assert len(decode_mesh(encode_mesh(nothing)).triangles) == 0


@pytest.mark.parametrize(
    "damage", [lambda c: c[:-1], lambda c: c + b"0", lambda c: b"GFM9" + c[4:], lambda c: b""]
)
def test_a_damaged_mesh_is_refused(damage):
    with pytest.raises(ValueError, match="mesh"):
        decode_mesh(damage(encode_mesh(TRIANGLE)))


@pytest.mark.parametrize("name", ["bracket", "drilled_block", "fillets", "split_holes"])
def test_a_part_is_read_from_its_folder(known_part, name):
    part = known_part(name)
    assert part.solid is not None
    assert part.solid.volume() == pytest.approx(part.volume_mm3, rel=1e-3)
    assert all(face.area_mm2 > 0 for face in part.faces)
    points, normals, triangles = part.face_mesh(0)
    assert triangles.max() < len(points) == len(normals)


def test_the_holes_of_a_part_are_known(known_part):
    part = known_part("bracket")
    assert [round(hole.diameter_mm, 6) for hole in part.holes] == [5, 5, 5, 5]
    assert part.hole_of(part.holes[1].faces) is part.holes[1]
    assert part.hole_of([0, 1, 2]) is None


def test_a_part_far_from_the_origin_stays_precise(known_part):
    part = known_part("far_away")
    assert part.origin == pytest.approx([100_000, -50_000, 20_000])
    assert part.solid.volume() == pytest.approx(6000, rel=1e-6)


def test_a_part_that_is_not_closed_has_no_solid(known_part):
    part = known_part("bracket")
    assert opened(part).solid is None
