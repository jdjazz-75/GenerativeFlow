"""What the part must withstand. Forces in N, lengths in mm, places in the frame of the STEP file.

The bounds only refuse what makes no sense. They are described in
specs/004-definition-etude/data-model.md.
"""

from enum import StrEnum
from typing import Annotated, Literal, Self

from pydantic import (
    BaseModel,
    Field,
    NonNegativeInt,
    PositiveFloat,
    PositiveInt,
    StringConstraints,
    model_validator,
)

from app.schemas.material import Material
from app.schemas.model import Vector3

MAX_MM = 1e8
"""100 km: a guard, that no real part comes near."""

type Identifier = Annotated[str, StringConstraints(min_length=1, max_length=64)]
type StudyName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
type FaceNumbers = Annotated[list[NonNegativeInt], Field(min_length=1)]
type Thickness = Annotated[float, Field(gt=0, le=1000, allow_inf_nan=False)]
type Length = Annotated[float, Field(gt=0, le=MAX_MM, allow_inf_nan=False)]
type Place = Annotated[float, Field(ge=-MAX_MM, le=MAX_MM, allow_inf_nan=False)]
type Component = Annotated[float, Field(allow_inf_nan=False)]

USUAL_THICKNESS_MM = 3.0


class StudyElement(BaseModel, frozen=True):
    id: Identifier
    number: PositiveInt
    """Shown with the kind of the element. It stays the same when another one is deleted."""


class SupportKind(StrEnum):
    FIXED = "fixed"
    SLIDING = "sliding"
    """Each point is only held across the surface."""


class Support(StudyElement, frozen=True):
    faces: FaceNumbers
    kind: SupportKind = SupportKind.FIXED
    preserved_thickness_mm: Thickness = USUAL_THICKNESS_MM


class DirectionKind(StrEnum):
    FACE = "face"
    """Into the matter of a plane, or along a hole."""
    X = "x"
    Y = "y"
    Z = "z"
    VECTOR = "vector"


class LoadDirection(BaseModel, frozen=True):
    kind: DirectionKind = DirectionKind.FACE
    vector: tuple[Component, Component, Component] | None = None
    """Only for `vector`. Its length does not matter."""
    is_reversed: bool = False

    @model_validator(mode="after")
    def _check_vector(self) -> Self:
        if (self.vector is not None) != (self.kind is DirectionKind.VECTOR):
            raise ValueError("a vector is needed for this kind of direction, and for no other")
        if self.vector is not None and not any(self.vector):
            raise ValueError("this vector has no direction")
        return self


class Load(StudyElement, frozen=True):
    faces: FaceNumbers
    force_n: float = Field(gt=0, le=1_000_000, allow_inf_nan=False)
    """In all, whatever the number of faces."""
    direction: LoadDirection = LoadDirection()
    preserved_thickness_mm: Thickness = USUAL_THICKNESS_MM


class LoadCase(StudyElement, frozen=True):
    """Loads that act together."""

    name: StudyName | None = None
    """None until the user chooses one: the interface shows its number, in its own language."""
    weight: float = Field(default=1, ge=0.1, le=10, allow_inf_nan=False)
    """How much it counts in the search of the shape, compared with the others."""
    loads: list[Load] = []


class PreservedRegion(StudyElement, frozen=True):
    """Chosen by the user. The faces of supports and loads are preserved without it."""

    faces: FaceNumbers
    thickness_mm: Thickness = USUAL_THICKNESS_MM


class CylinderObstacle(StudyElement, frozen=True):
    """On the axis of a hole, from its edge outwards."""

    shape: Literal["cylinder"] = "cylinder"
    hole_faces: FaceNumbers
    is_other_side: bool = False
    """False on the side the axis of the hole points to."""
    offset_mm: Place = 0
    """From the edge of the hole to the start of the cylinder, positive outwards."""
    diameter_mm: Length
    length_mm: Length


class BoxObstacle(StudyElement, frozen=True):
    """Its sides follow X, Y and Z."""

    shape: Literal["box"] = "box"
    center_mm: tuple[Place, Place, Place]
    size_mm: tuple[Length, Length, Length]


type Obstacle = Annotated[CylinderObstacle | BoxObstacle, Field(discriminator="shape")]


class Study(StudyElement, frozen=True):
    name: StudyName | None = None
    material: Material
    """A copy: the library may change without changing the study."""
    target_mass_percent: float = Field(default=30, ge=5, le=90, allow_inf_nan=False)
    """Of the whole part, obstacles included."""
    supports: list[Support] = []
    load_cases: list[LoadCase] = Field(min_length=1)
    preserved: list[PreservedRegion] = []
    obstacles: list[Obstacle] = []


class CheckCode(StrEnum):
    """Closed list, like the error codes: the frontend must translate every value."""

    NO_SUPPORT = "no_support"
    LOAD_CASE_EMPTY = "load_case_empty"
    PART_FREE = "part_free"
    OBSTACLE_ON_PRESERVED = "obstacle_on_preserved"
    PRESERVED_TOO_HEAVY = "preserved_too_heavy"
    OBSTACLES_TOO_LARGE = "obstacles_too_large"
    FACE_MISSING = "face_missing"
    LOAD_WITHOUT_DIRECTION = "load_without_direction"
    SINGLE_LOAD_CASE = "single_load_case"
    LOAD_ON_SUPPORT = "load_on_support"
    PRESERVED_THIN = "preserved_thin"


class Movement(BaseModel, frozen=True):
    kind: Literal["slide", "turn"]
    axis: Vector3
    """Unit vector: the direction of a slide, or the one a turn goes around."""


class Check(BaseModel, frozen=True):
    code: CheckCode
    is_blocking: bool
    """No calculation can start. Otherwise, it is only a warning."""
    elements: list[str]
    """Identifiers of what it is about. The first one is the one to correct."""
    params: dict[str, float]
    movements: list[Movement]
    """What still moves. Only for `part_free`."""


class StudyReport(BaseModel, frozen=True):
    checks: list[Check]
    preserved_volume_mm3: float
    """What is preserved in several places counts once."""
    available_volume_mm3: float
    """The part without its obstacles."""


class StudyCheckRequest(BaseModel):
    part_id: str
    study: Study


class ShownRegion(BaseModel):
    faces: FaceNumbers
    thickness_mm: Thickness


class PreservedMeshRequest(BaseModel):
    part_id: str
    regions: list[ShownRegion]


class WallsRequest(BaseModel):
    part_id: str


class WallReport(BaseModel, frozen=True):
    """Of a part, whatever its study."""

    thinnest_mm: PositiveFloat | None
    """Null when two of the largest cells fit in every wall, or when the part is not closed."""
    place: Vector3 | None
    """On one side of this wall, in the frame of the STEP file."""
    outwards: Vector3 | None
    """Unit vector: where the outside of the part is, at this place."""
