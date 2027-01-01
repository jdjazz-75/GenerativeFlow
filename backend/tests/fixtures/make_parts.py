"""STEP files used by the tests, built with the CAD kernel instead of being stored in the repository.

One exception, next to this file: noisy_countersink.step, cut out of a part exported by Fusion. Its
rounding noise makes the mesher fail, and could not be reproduced with a generated part.

.venv\\Scripts\\python.exe tests\\fixtures\\make_parts.py FOLDER
"""

import math
import re
import sys
from collections.abc import Callable
from pathlib import Path

import build123d as bd
from nanocct.BRep import BRep_Builder
from nanocct.Interface import Interface_Static
from nanocct.Message import Message, Message_PrinterOStream
from nanocct.ShapeUpgrade import ShapeUpgrade_ShapeDivideAngle
from nanocct.STEPControl import STEPControl_Controller, STEPControl_StepModelType, STEPControl_Writer
from nanocct.TopoDS import TopoDS_Solid

BOTTOM = (bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN)


def drilled_block() -> bd.Shape:
    """80 x 40 x 20 mm. Through 5 mm (two), blind 3 mm, countersunk 5 mm, counterbored 5.5 and 10 mm."""
    with bd.BuildPart() as part:
        bd.Box(80, 40, 20)
        with bd.Locations((-25, 0, 0), (25, 0, 0)):
            bd.Hole(2.5)
        with bd.Locations((0, 10, 10)):
            bd.Hole(1.5, depth=8)
        with bd.Locations((0, -8, 10)):
            bd.CounterSinkHole(2.5, 5)
        with bd.Locations((12, -8, 10)):
            bd.CounterBoreHole(2.75, 5, 4)
    return part.part


def bracket() -> bd.Shape:
    """L-shaped bracket, 60 x 40 x 50 mm, with 5 mm holes along Z and X."""
    with bd.BuildPart() as part:
        bd.Box(60, 40, 8, align=(bd.Align.MIN, bd.Align.CENTER, bd.Align.MIN))
        bd.Box(8, 40, 50, align=(bd.Align.MIN, bd.Align.CENTER, bd.Align.MIN))
        for y in (-12, 12):
            with bd.Locations((45, y, 0)):
                bd.Cylinder(2.5, 20, mode=bd.Mode.SUBTRACT)
            with bd.Locations(bd.Location((0, y, 35), (0, 90, 0))):
                bd.Cylinder(2.5, 20, mode=bd.Mode.SUBTRACT)
    return part.part


def fillets() -> bd.Shape:
    """Rounded edges, a round boss and a slot: cylinders, but not a single hole."""
    with bd.BuildPart() as part:
        bd.Box(60, 40, 20)
        bd.fillet(part.edges().filter_by(bd.Axis.Z), 5)
        bd.fillet(part.faces().sort_by(bd.Axis.Z)[-1].edges(), 2)
        with bd.Locations((0, 5, 10)):
            bd.Cylinder(8, 10, align=BOTTOM)
        with bd.BuildSketch(bd.Plane.XY.offset(10)), bd.Locations((0, -12)):
            bd.SlotOverall(20, 6)
        bd.extrude(amount=-5, mode=bd.Mode.SUBTRACT)
    return part.part


def split_holes() -> bd.Shape:
    """The drilled block with every cylinder cut in two halves, as many CAD programs write it."""
    divide = ShapeUpgrade_ShapeDivideAngle(math.pi, drilled_block().wrapped)
    divide.Perform()
    return bd.Shape.cast(divide.Result())


def clevis() -> bd.Shape:
    """Two arms, 10 mm apart, crossed by one 6 mm bore."""
    with bd.BuildPart() as part:
        bd.Box(30, 30, 10, align=BOTTOM)
        for x in (-10, 10):
            with bd.Locations((x, 0, 10)):
                bd.Box(10, 30, 30, align=BOTTOM)
        with bd.Locations(bd.Location((0, 0, 28), (0, 90, 0))):
            bd.Cylinder(3, 40, mode=bd.Mode.SUBTRACT)
    return part.part


def ribbed_plate() -> bd.Shape:
    """60 x 40 x 6 mm, with a rib of 1.5 mm on top: too thin for the coarsest cells only."""
    return bd.Pos(0, 0, 3) * bd.Box(60, 40, 6) + bd.Pos(0, 0, 11) * bd.Box(60, 1.5, 10)


def _named(shape: bd.Shape, name: str) -> bd.Shape:
    shape.label = name
    return shape


def two_solids() -> bd.Shape:
    small, large = bd.Box(10, 10, 10), bd.Pos(30, 0, 0) * bd.Box(20, 12, 10)
    return bd.Compound(children=[_named(small, "Équerre"), _named(large, "Bloc")], label="Ensemble")


def nested_assembly() -> bd.Shape:
    """Solids placed by two levels of assembly."""
    inner = bd.Compound(children=[_named(bd.Pos(20, 0, 0) * bd.Box(10, 10, 10), "Cube")], label="Interne")
    ball = _named(bd.Pos(0, 0, 9) * bd.Sphere(3), "Bille")
    return bd.Compound(children=[bd.Pos(0, 50, 0) * inner, ball], label="Ensemble")


def open_shell() -> bd.Shape:
    return bd.Shell(bd.Box(20, 20, 20).faces()[1:])


def sketch() -> bd.Shape:
    return bd.Wire.make_circle(10)


def two_skins() -> bd.Shape:
    """Two closed surfaces laid on each other: a solid for the kernel, with nothing inside."""
    solid, builder = TopoDS_Solid(), BRep_Builder()
    builder.MakeSolid(solid)
    outside, inside = (bd.Box(size, size, size).shells()[0] for size in (10, 10 - 1e-6))
    builder.Add(solid, outside.wrapped)
    builder.Add(solid, inside.wrapped.Reversed())
    return bd.Solid(solid)


def solid_and_surface() -> bd.Shape:
    surface = bd.Pos(0, 0, 40) * bd.Face.make_rect(10, 10)
    return bd.Compound(children=[_named(bd.Box(10, 10, 10), "Bloc"), surface], label="Ensemble")


def far_away() -> bd.Shape:
    return bd.Pos(100_000, -50_000, 20_000) * bd.Box(10, 20, 30)


def _plate(columns: int, rows: int) -> bd.Shape:
    with bd.BuildPart() as part:
        bd.Box(columns * 8, rows * 8, 10)
        with bd.GridLocations(8, 8, columns, rows):
            bd.Hole(1.5)
    return part.part


SHAPES: dict[str, Callable[[], bd.Shape]] = {
    "drilled_block": drilled_block,
    "bracket": bracket,
    "fillets": fillets,
    "split_holes": split_holes,
    "clevis": clevis,
    "ribbed_plate": ribbed_plate,
    "two_solids": two_solids,
    "nested_assembly": nested_assembly,
    "open_shell": open_shell,
    "sketch": sketch,
    "two_skins": two_skins,
    "solid_and_surface": solid_and_surface,
    "far_away": far_away,
    "huge": lambda: bd.Box(2000, 1000, 500),
    "tiny": lambda: bd.Box(0.5, 0.3, 0.2),
    "thin_sheet": lambda: bd.Box(100, 60, 0.01),
    "plate_200": lambda: _plate(14, 14),
    "plate_500": lambda: _plate(22, 22),
}
NOT_SOLID = {"open_shell", "sketch", "two_skins"}


def _write_in_inches(shape: bd.Shape, path: Path) -> None:
    """build123d always declares millimetres: only the kernel writes a file that is really in inches."""
    STEPControl_Controller.Init_s()
    Interface_Static.SetCVal_s("write.step.unit", "INCH")
    try:
        writer = STEPControl_Writer()
        writer.Transfer(shape.wrapped, STEPControl_StepModelType.STEPControl_AsIs)
        writer.Write(str(path))
    finally:
        Interface_Static.SetCVal_s("write.step.unit", "MM")


def make_parts(folder: Path) -> Path:
    Message.DefaultMessenger_s().RemovePrinters(Message_PrinterOStream.get_type_descriptor_s())
    folder.mkdir(parents=True, exist_ok=True)
    for name, build in SHAPES.items():
        bd.export_step(build(), str(folder / f"{name}.step"))
    _write_in_inches(bd.Box(25.4, 50.8, 76.2), folder / "inches.step")

    whole = (folder / "drilled_block.step").read_text(encoding="utf-8")
    (folder / "truncated.step").write_text(whole[: len(whole) // 2], encoding="utf-8")
    # Damaged too, but the kernel can read what is left: it finds pieces of the part, and no solid.
    first_lines = whole[: len(whole) // 2].rpartition("\n")[0]
    end = "\nENDSEC;\nEND-ISO-10303-21;\n"
    (folder / "damaged.step").write_text(first_lines + end, encoding="utf-8")
    # A single line is wrong: the solid is still closed, but some of its measures are not true any more.
    # Without one of its edges, the measures stay right, but a face is shown without one of its corners.
    # Without one of its planes, a solid is open: only the other one of the file is left.
    # When two lines have the same number, the kernel sometimes reads for ever.
    for name, part, line, replacement in (
        ("lost_circle", "clevis", r"\n#\d+ = CIRCLE\(.*;", ""),
        ("reversed_circle", "clevis", r"(EDGE_CURVE\('',(#\d+),\2,#\d+,)\.T\.", r"\1.F."),
        ("lost_edge", "bracket", r"\n#\d+ = EDGE_CURVE\(.*;", ""),
        ("lost_solid", "two_solids", r"\n#\d+ = PLANE\(.*;", ""),
        ("same_number", "clevis", r"(\n#\d+)( = CIRCLE\([\s\S]*?)\n#\d+( = CIRCLE\()", r"\1\2\1\3"),
    ):
        whole = (folder / f"{part}.step").read_text(encoding="utf-8")
        altered, count = re.subn(line, replacement, whole, count=1)
        assert count == 1
        (folder / f"{name}.step").write_text(altered, encoding="utf-8")
    (folder / "text.step").write_text("Ceci n'est pas une pièce.\n", encoding="utf-8")
    (folder / "empty.step").write_bytes(b"")
    (folder / "mesh.stl").write_text("solid empty\nendsolid empty\n", encoding="ascii")
    return folder


if __name__ == "__main__":
    print(make_parts(Path(sys.argv[1])))
