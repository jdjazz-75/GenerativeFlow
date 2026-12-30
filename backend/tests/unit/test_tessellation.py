import struct
import time
from pathlib import Path

import numpy as np
import pytest
from nanocct.OSD import OSD_ThreadPool

from engine.geometry import tessellation
from engine.geometry.faces import cylinder_patches
from engine.geometry.holes import find_holes
from engine.geometry.step_reader import read_step
from engine.geometry.tessellation import DisplayMesh, tessellate_part, tessellate_solids
from tests.fixtures.make_parts import NOT_SOLID, SHAPES

FIXTURES = Path(__file__).parents[1] / "fixtures"


def mesh_of(parts, name) -> tuple[DisplayMesh, object]:
    solid = read_step(parts / f"{name}.step").solids[0].shape
    return tessellate_part(solid, solid.bounding_box().center()), solid


def mesh_volume(mesh: DisplayMesh) -> float:
    corners = mesh.positions[mesh.triangles].astype(np.float64)
    return np.einsum("ij,ij->", corners[:, 0], np.cross(corners[:, 1], corners[:, 2])) / 6


def assert_closed(mesh: DisplayMesh) -> None:
    corners = mesh.positions[mesh.triangles].astype(np.float64)
    _, index = np.unique(np.round(corners.reshape(-1, 3), 4), axis=0, return_inverse=True)
    index = index.reshape(-1, 3)
    edges = np.concatenate([index[:, [0, 1]], index[:, [1, 2]], index[:, [2, 0]]])
    # Every edge is used once in each direction: no opening, and one orientation.
    _, counts = np.unique(edges, axis=0, return_counts=True)
    assert (counts == 1).all()
    assert {tuple(edge) for edge in edges} == {(b, a) for a, b in edges}


CASES = ["drilled_block", "split_holes", "fillets", "clevis", "far_away", "plate_200"]


@pytest.mark.parametrize("name", CASES)
def test_the_ranges_of_the_faces_follow_each_other(parts, name):
    mesh, solid = mesh_of(parts, name)
    assert len(mesh.ranges) == len(solid.faces())
    triangle = vertex = 0
    for part in mesh.ranges:
        assert (part.first_triangle, part.first_vertex) == (triangle, vertex)
        corners = mesh.triangles[triangle : triangle + part.triangle_count]
        triangle += part.triangle_count
        vertex += part.vertex_count
        assert part.triangle_count > 0
        assert corners.min() >= part.first_vertex
        assert corners.max() < vertex
    assert (triangle, vertex) == (len(mesh.triangles), len(mesh.positions))


@pytest.mark.parametrize("name", CASES)
def test_the_mesh_is_closed_oriented_outwards_and_close_to_the_part(parts, name):
    mesh, solid = mesh_of(parts, name)
    assert mesh_volume(mesh) == pytest.approx(solid.volume, rel=2e-3)
    assert_closed(mesh)


@pytest.mark.parametrize("name", CASES)
def test_normals_are_unitary_and_point_outwards(parts, name):
    mesh, _ = mesh_of(parts, name)
    assert np.linalg.norm(mesh.normals, axis=1) == pytest.approx(1, abs=1e-5)
    corners = mesh.positions[mesh.triangles]
    flat = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
    flat /= np.linalg.norm(flat, axis=1, keepdims=True)
    smooth = mesh.normals[mesh.triangles].mean(axis=1)
    assert np.einsum("ij,ij->i", flat, smooth).min() > 0.9


@pytest.mark.parametrize("name", [*sorted(SHAPES.keys() - NOT_SOLID), "inches", "noisy_countersink"])
def test_each_sound_face_is_shown_with_its_own_area_and_no_hole_between_them(parts, name):
    """Far from what gives a damaged file away."""
    path = FIXTURES / f"{name}.step" if name == "noisy_countersink" else parts / f"{name}.step"
    for solid in (named.shape for named in read_step(path).solids):
        mesh = tessellate_part(solid, solid.bounding_box().center())
        assert mesh.areas() == pytest.approx([face.area for face in solid.faces()], rel=0.01)
        assert mesh.open_edges() == 0


def test_a_reversed_circle_shows_the_wrong_part_of_a_wall(parts):
    mesh, solid = mesh_of(parts, "reversed_circle")
    gaps = [abs(shown / face.area - 1) for shown, face in zip(mesh.areas(), solid.faces(), strict=True)]
    assert max(gaps) > 0.4


def test_a_hole_stays_within_the_tolerance(parts):
    mesh, solid = mesh_of(parts, "split_holes")
    centre = np.array(tuple(solid.bounding_box().center()))
    for hole in find_holes(cylinder_patches(solid.faces())):
        for face in hole.faces:
            part = mesh.ranges[face]
            triangles = mesh.triangles[part.first_triangle : part.first_triangle + part.triangle_count]
            middles = mesh.positions[triangles].mean(axis=1) + centre - np.array(hole.center)
            distance = np.linalg.norm(np.cross(middles, np.array(hole.axis)), axis=1)
            assert (hole.diameter_mm / 2 - distance).max() < 0.05


def test_seams_are_not_drawn(parts):
    whole, _ = mesh_of(parts, "clevis")
    segments = whole.edges.reshape(-1, 2, 3)
    along_x = np.abs(segments[:, 1] - segments[:, 0]) @ np.array([1, 0, 0]) > 5
    on_bore = np.hypot(segments[:, :, 1], segments[:, :, 2] - 8).max(axis=1) < 3.1
    assert not (along_x & on_bore).any()

    halves, _ = mesh_of(parts, "split_holes")
    upright = halves.edges.reshape(-1, 2, 3)
    vertical = np.abs(upright[:, 1, 2] - upright[:, 0, 2]) > 1
    assert vertical.sum() == 4  # only the corners of the block


def test_a_plate_with_many_holes_is_meshed_fast_enough(parts):
    """The default algorithm of the kernel takes 7 s on this part (constitution: 5 s for a whole import)."""
    solid = read_step(parts / "plate_500.step").solids[0].shape
    start = time.process_time()  # the work itself, however busy the computer is
    mesh = tessellate_part(solid, solid.bounding_box().center())
    assert time.process_time() - start < 3.5
    assert len(mesh.ranges) == 490
    assert mesh_volume(mesh) == pytest.approx(solid.volume, rel=2e-3)


@pytest.mark.parametrize("name", ["plate_200", "fillets", "split_holes"])
def test_the_mesh_does_not_depend_on_the_number_of_threads(parts, monkeypatch, name):
    meshes = []
    for threads in (1, 4):
        monkeypatch.setenv("OMP_NUM_THREADS", str(threads))
        meshes.append(mesh_of(parts, name)[0])
        assert OSD_ThreadPool.DefaultPool_s().NbThreads() == threads
    alone, together = meshes
    assert alone.ranges == together.ranges
    for part in ("positions", "normals", "triangles", "edges"):
        assert np.array_equal(getattr(alone, part), getattr(together, part))


def test_a_wrong_result_of_the_fast_algorithm_is_replaced(parts, monkeypatch):
    """It gives nothing for the arms of the clevis."""
    monkeypatch.setattr(tessellation, "MANY_EDGES", 0)
    mesh, solid = mesh_of(parts, "clevis")
    assert all(part.triangle_count for part in mesh.ranges)
    assert mesh_volume(mesh) == pytest.approx(solid.volume, rel=2e-3)


def test_rounding_noise_does_not_leave_a_face_empty(caplog):
    """A countersink cut out of a real Fusion part: the kernel gives up on it, without an error."""
    solid = read_step(FIXTURES / "noisy_countersink.step").solids[0].shape
    mesh = tessellate_part(solid, solid.bounding_box().center())
    assert all(part.triangle_count for part in mesh.ranges)
    assert_closed(mesh)
    assert mesh_volume(mesh) == pytest.approx(solid.volume, rel=2e-3)
    assert not caplog.records


def test_several_solids_share_one_mesh(parts):
    solids = [solid.shape for solid in read_step(parts / "two_solids.step").solids]
    mesh = tessellate_solids(solids, solids[0].bounding_box().center())
    assert len(mesh.ranges) == 2
    assert sum(part.triangle_count for part in mesh.ranges) == len(mesh.triangles)


def test_the_file_follows_its_contract(parts, tmp_path):
    mesh, _ = mesh_of(parts, "drilled_block")
    path = tmp_path / "mesh.bin"
    mesh.write(path)
    content = path.read_bytes()
    signature, vertices, triangles, edge_points = struct.unpack_from("<4s3I", content)
    assert signature == b"GFM1"
    assert (vertices, triangles, edge_points) == (len(mesh.positions), len(mesh.triangles), len(mesh.edges))
    assert edge_points % 2 == 0
    assert len(content) == 16 + 12 * (2 * vertices + triangles + edge_points)
    offset = 16 + 24 * vertices
    read = np.frombuffer(content, "<u4", triangles * 3, offset).reshape(-1, 3)
    assert (read == mesh.triangles).all()
