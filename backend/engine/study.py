"""A study, as the engine receives it. Forces in N, lengths in mm, places in the frame of the STEP file.

Loaded by the API too, to write these descriptions: nothing but the standard library here.
"""

from collections.abc import Iterator
from dataclasses import dataclass
from typing import Literal

type Vector3 = tuple[float, float, float]
type Faces = tuple[int, ...]


@dataclass(frozen=True, slots=True)
class Support:
    id: str
    faces: Faces
    is_sliding: bool
    """Each point is only held across the surface."""
    preserved_mm: float


@dataclass(frozen=True, slots=True)
class Direction:
    kind: Literal["face", "x", "y", "z", "vector"]
    vector: Vector3 | None = None
    is_reversed: bool = False


@dataclass(frozen=True, slots=True)
class Load:
    id: str
    faces: Faces
    force_n: float
    """In all, whatever the number of faces."""
    direction: Direction
    preserved_mm: float


@dataclass(frozen=True, slots=True)
class LoadCase:
    id: str
    weight: float
    loads: tuple[Load, ...]


@dataclass(frozen=True, slots=True)
class PreservedRegion:
    id: str
    faces: Faces
    thickness_mm: float


@dataclass(frozen=True, slots=True)
class Cylinder:
    """On the axis of a hole, from its edge outwards."""

    id: str
    faces: Faces
    is_other_side: bool
    offset_mm: float
    diameter_mm: float
    length_mm: float


@dataclass(frozen=True, slots=True)
class Box:
    id: str
    center_mm: Vector3
    size_mm: Vector3


type Obstacle = Cylinder | Box


@dataclass(frozen=True, slots=True)
class Study:
    target_fraction: float
    """Of the volume of the whole part."""
    supports: tuple[Support, ...]
    load_cases: tuple[LoadCase, ...]
    preserved: tuple[PreservedRegion, ...]
    obstacles: tuple[Obstacle, ...]

    @property
    def loads(self) -> Iterator[Load]:
        return (load for case in self.load_cases for load in case.loads)

    @property
    def kept_regions(self) -> list[PreservedRegion]:
        """Chosen by the user, or needed by a support or a load."""
        holding: list[Support | Load] = [*self.supports, *self.loads]
        needed = [PreservedRegion(one.id, one.faces, one.preserved_mm) for one in holding]
        return [*needed, *self.preserved]
