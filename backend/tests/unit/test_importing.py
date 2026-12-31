"""The import job, called directly: what it writes, and when it stops."""

import json
import shutil

import build123d as bd
import numpy as np
import pytest

from engine.geometry import tessellation
from engine.geometry.importing import DESCRIPTION_FILE, MESH_FILE, SOURCE_FILE, import_step
from engine.geometry.step_reader import read_step
from engine.progress import Cancelled, EngineError, RunContext
from tests.support.samples import SOUND_PARTS


@pytest.fixture
def imported(parts, tmp_path):
    """Import a sample part, and return the outcome with the description that was written."""

    def run(name: str, context: RunContext | None = None, **options) -> tuple[str, dict]:
        shutil.copyfile(parts / f"{name}.step", tmp_path / SOURCE_FILE)
        result = import_step(context or RunContext(), str(tmp_path), **options)
        assert (tmp_path / MESH_FILE).read_bytes()[:4] == b"GFM1"
        return result["outcome"], json.loads((tmp_path / DESCRIPTION_FILE).read_text(encoding="utf-8"))

    return run


def test_a_single_solid_is_a_part(imported):
    outcome, part = imported("drilled_block")
    assert outcome == "part"
    assert part["size_mm"] == pytest.approx([80, 40, 20])
    assert part["origin_mm"] == pytest.approx([0, 0, 0])
    assert (part["unit"], part["is_size_doubtful"], part["has_ignored_shapes"]) == ("mm", False, False)
    assert [round(hole["diameter_mm"], 3) for hole in part["holes"]] == [3, 5, 5, 5, 5.5, 10]
    assert all(face["mesh"]["triangle_count"] > 0 for face in part["faces"])


def test_several_solids_are_a_choice_from_the_largest(imported):
    outcome, choice = imported("two_solids")
    assert outcome == "choice"
    assert [solid["name"] for solid in choice["solids"]] == ["Bloc", "Équerre"]
    largest = choice["solids"][0]
    outcome, part = imported("two_solids", solid_index=largest["index"])
    assert outcome == "part"
    assert part["volume_mm3"] == pytest.approx(largest["volume_mm3"])
    assert part["size_mm"] == pytest.approx([20, 12, 10])


def test_a_solid_that_is_no_longer_in_the_file_is_refused(imported):
    with pytest.raises(EngineError, match="step_unreadable"):
        imported("bracket", solid_index=4)


@pytest.mark.parametrize(("name", "doubtful"), [("tiny", True), ("huge", True), ("bracket", False)])
def test_an_unlikely_size_is_doubtful(imported, name, doubtful):
    assert imported(name)[1]["is_size_doubtful"] is doubtful


def test_the_unit_of_the_drawing_can_be_corrected(imported):
    _, part = imported("tiny", unit="inch")
    assert part["size_mm"] == pytest.approx([12.7, 7.62, 5.08])
    assert (part["unit"], part["is_size_doubtful"]) == ("inch", False)


def test_the_progress_only_grows_through_every_stage(imported):
    reports: list[tuple[float, str]] = []
    imported("fillets", RunContext(report=lambda fraction, stage: reports.append((fraction, stage))))
    fractions = [fraction for fraction, _ in reports]
    assert fractions == sorted(fractions)
    assert list(dict.fromkeys(stage for _, stage in reports)) == ["reading", "analysing", "meshing"]


@pytest.mark.parametrize("name", ["lost_circle", "reversed_circle"])
def test_a_solid_with_a_wrong_measure_is_refused(imported, tmp_path, name):
    """The kernel reads it without an error, and would give a false area or volume."""
    with pytest.raises(EngineError, match="step_unreadable"):
        imported(name)
    assert not (tmp_path / DESCRIPTION_FILE).exists()


def test_a_part_shown_with_a_hole_in_it_is_refused(imported, parts, tmp_path):
    """All its measures are right, and the face that loses a corner keeps more than 90 % of its area."""
    solid = read_step(parts / "lost_edge.step").solids[0].shape
    mesh = tessellation.tessellate_part(solid, solid.bounding_box().center())
    shown = [area / face.area for area, face in zip(mesh.areas(), solid.faces(), strict=True)]
    assert 0.9 < min(shown) < 0.95
    assert mesh.open_edges() > 0
    with pytest.raises(EngineError, match="step_unreadable"):
        imported("lost_edge")
    assert not (tmp_path / DESCRIPTION_FILE).exists()


@pytest.mark.parametrize("name", SOUND_PARTS)
def test_no_sound_part_is_refused(imported, name):
    outcome, description = imported(name)
    if outcome == "choice":
        for solid in description["solids"]:
            assert imported(name, solid_index=solid["index"])[0] == "part"


def test_a_face_that_the_mesher_leaves_empty_is_not_a_damaged_file(imported, monkeypatch):
    """Its area is right: only the display is incomplete, and the log says so."""
    gather = tessellation._face_mesh
    empty = np.empty((0, 3)), np.empty((0, 3)), np.empty((0, 3), dtype=np.int64)
    monkeypatch.setattr(
        tessellation,
        "_face_mesh",
        lambda face: empty if face.geom_type == bd.GeomType.CYLINDER else gather(face),
    )
    assert imported("clevis")[0] == "part"


def test_a_cancelled_or_failed_import_describes_nothing(imported, tmp_path):
    with pytest.raises(Cancelled):
        imported("fillets", RunContext(is_cancelled=lambda: True))
    with pytest.raises(EngineError, match="no_closed_solid"):
        imported("open_shell")
    assert not (tmp_path / DESCRIPTION_FILE).exists()
