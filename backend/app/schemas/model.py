"""The imported part. Lengths in mm, areas in mm², volumes in mm³."""

from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, Field, NonNegativeInt, PositiveFloat

type Vector3 = tuple[float, float, float]


class LengthUnit(StrEnum):
    MILLIMETRE = "mm"
    CENTIMETRE = "cm"
    METRE = "m"
    INCH = "inch"
    FOOT = "foot"
    MICROMETRE = "micrometre"


class FaceKind(StrEnum):
    PLANE = "plane"
    CYLINDER = "cylinder"
    OTHER = "other"


class MeshRange(BaseModel, frozen=True):
    """Where a face, or a solid, is in the mesh. Ranges follow each other without any gap."""

    first_triangle: NonNegativeInt
    triangle_count: NonNegativeInt
    first_vertex: NonNegativeInt
    vertex_count: NonNegativeInt


class Face(BaseModel, frozen=True):
    """Its number is its rank in the part, the same every time the file is imported."""

    kind: FaceKind
    area_mm2: PositiveFloat
    center: Vector3
    direction: Vector3 | None
    """Outward normal of a plane, axis of a cylinder."""
    radius_mm: PositiveFloat | None
    smooth_neighbours: list[NonNegativeInt]
    """Faces on the other side of an edge that is not sharp."""
    mesh: MeshRange


class Hole(BaseModel, frozen=True):
    """Cylindrical wall of a round hole, whatever the number of faces it is made of."""

    faces: list[NonNegativeInt] = Field(min_length=1)
    diameter_mm: PositiveFloat
    axis: Vector3
    center: Vector3
    length_mm: PositiveFloat


class Part(BaseModel, frozen=True):
    id: str
    """Also the name of its mesh."""
    file_name: str
    size_mm: Vector3
    origin_mm: Vector3
    """Centre of the part. The positions of the mesh are relative to it."""
    volume_mm3: PositiveFloat
    unit: LengthUnit | None
    """Unit of the drawing. None when the file does not say it clearly: it cannot be corrected."""
    is_size_doubtful: bool
    has_ignored_shapes: bool
    faces: list[Face]
    holes: list[Hole]


class SolidCandidate(BaseModel, frozen=True):
    index: NonNegativeInt
    name: str | None
    size_mm: Vector3
    volume_mm3: PositiveFloat
    mesh: MeshRange


class SolidChoice(BaseModel, frozen=True):
    id: str
    """Also the name of the mesh of all the solids."""
    file_name: str
    origin_mm: Vector3
    solids: list[SolidCandidate] = Field(min_length=2)
    """From the largest to the smallest."""


class ModelState(BaseModel, frozen=True):
    part: Part | None
    choice: SolidChoice | None
    """The file holds several solids. The current part stays until one of them is imported."""


class SolidSelection(BaseModel):
    choice_id: str
    index: NonNegativeInt


class UnitCorrection(BaseModel):
    part_id: str
    unit: Literal[LengthUnit.MILLIMETRE, LengthUnit.CENTIMETRE, LengthUnit.METRE, LengthUnit.INCH]
