import subprocess
import sys
from pathlib import Path

import pytest

from engine.geometry.step_reader import read_step
from engine.progress import EngineError

BACKEND_DIR = Path(__file__).parents[2]


def size_of(solid) -> tuple[float, ...]:
    return tuple(round(value, 6) for value in solid.shape.bounding_box().size)


@pytest.mark.parametrize(
    ("name", "unit", "size"),
    [
        ("drilled_block", "mm", (80, 40, 20)),
        ("inches", "inch", (25.4, 50.8, 76.2)),
        ("huge", "mm", (2000, 1000, 500)),
        ("tiny", "mm", (0.5, 0.3, 0.2)),
        ("far_away", "mm", (10, 20, 30)),
        ("thin_sheet", "mm", (100, 60, 0.01)),
    ],
)
def test_a_part_is_read_in_millimetres_with_its_original_unit(parts, name, unit, size):
    content = read_step(parts / f"{name}.step")
    assert content.unit == unit
    assert not content.has_ignored_shapes
    [solid] = content.solids
    assert size_of(solid) == size


def test_several_solids_keep_their_names_and_places(parts):
    content = read_step(parts / "two_solids.step")
    assert [(solid.name, size_of(solid)) for solid in content.solids] == [
        ("Équerre", (10, 10, 10)),
        ("Bloc", (20, 12, 10)),
    ]
    assert tuple(content.solids[1].shape.bounding_box().center()) == pytest.approx((30, 0, 0))


def test_solids_of_a_nested_assembly_are_placed_and_named(parts):
    solids = read_step(parts / "nested_assembly.step").solids
    places = {solid.name: tuple(round(v, 6) for v in solid.shape.bounding_box().center()) for solid in solids}
    assert places == {"Cube": (20, 50, 0), "Bille": (0, 0, 9)}


@pytest.mark.parametrize(
    ("name", "code"),
    [
        ("text", "step_unreadable"),
        ("empty", "step_unreadable"),
        ("truncated", "step_unreadable"),
        ("open_shell", "no_closed_solid"),
        ("sketch", "no_closed_solid"),
        ("damaged", "no_closed_solid"),
        ("two_skins", "no_closed_solid"),
        ("same_number", "step_unreadable"),
    ],
)
def test_an_unusable_file_is_refused_with_its_reason(parts, name, code):
    with pytest.raises(EngineError) as error:
        read_step(parts / f"{name}.step")
    assert error.value.code == code


def test_numbers_in_texts_and_comments_are_not_those_of_the_file(parts, tmp_path):
    whole = (parts / "two_solids.step").read_text(encoding="utf-8")
    comment = "/* l'axe ;\n#12 = */"
    path = tmp_path / "part.step"
    path.write_text(
        whole.replace("'Bloc'", "'l''axe ; #12 = Bloc'").replace("DATA;", f"DATA;\n{comment}\n{comment}"),
        encoding="utf-8",
    )
    assert [solid.name for solid in read_step(path).solids] == ["Équerre", "l'axe ; #12 = Bloc"]


@pytest.mark.parametrize("name", ["solid_and_surface", "lost_solid"])
def test_loose_surfaces_and_an_open_solid_are_ignored_and_reported(parts, name):
    content = read_step(parts / f"{name}.step")
    assert [solid.name for solid in content.solids] == ["Bloc"]
    assert content.has_ignored_shapes


def test_another_unit_changes_the_size_and_nothing_else(parts):
    original = read_step(parts / "drilled_block.step")
    resized = read_step(parts / "drilled_block.step", unit="inch")
    assert resized.unit == "inch"
    before, after = original.solids[0].shape, resized.solids[0].shape
    assert after.volume == pytest.approx(before.volume * 25.4**3)
    assert resized.solids[0].volume_mm3 == pytest.approx(after.volume)
    for face, larger in zip(before.faces(), after.faces(), strict=True):
        assert larger.geom_type == face.geom_type
        assert larger.area == pytest.approx(face.area * 25.4**2)


@pytest.mark.slow
def test_the_kernel_never_writes_on_the_console(parts):
    code = (
        "import sys; from pathlib import Path; from engine.geometry.step_reader import read_step\n"
        "for name in sys.argv[2:]:\n"
        "    try: read_step(Path(sys.argv[1]) / name)\n"
        "    except Exception: pass\n"
    )
    names = ("text.step", "truncated.step", "damaged.step", "open_shell.step", "drilled_block.step")
    result = subprocess.run(
        [sys.executable, "-c", code, str(parts), *names], cwd=BACKEND_DIR, capture_output=True, check=True
    )
    assert (result.stdout, result.stderr) == (b"", b"")
