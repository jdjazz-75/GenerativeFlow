"""Materials. Stresses in MPa, densities in g/cm³: the units of the filament makers."""

from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

type PositiveNumber = Annotated[float, Field(gt=0, allow_inf_nan=False)]


class Material(BaseModel, frozen=True):
    """Impossible values are refused here. Unlikely ones only deserve a warning, given by the interface."""

    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
    young_modulus_mpa: PositiveNumber
    poisson_ratio: float = Field(ge=0, lt=0.5, allow_inf_nan=False)
    tensile_strength_mpa: PositiveNumber
    """In the plane of the layers."""
    layer_strength_percent: float = Field(gt=0, le=100, allow_inf_nan=False)
    """Strength between the layers, compared with the one in their plane."""
    density_g_cm3: PositiveNumber
    note: str = Field(default="", max_length=500)


class LibraryMaterial(BaseModel, frozen=True):
    material: Material
    is_builtin: bool
    """Supplied with the application: neither renamed nor deleted."""
    is_modified: bool
    """Supplied, and different from its first values."""


class MaterialLibrary(BaseModel, frozen=True):
    materials: list[LibraryMaterial]
    """The supplied ones, then the others in alphabetical order."""
    was_reset: bool
    """The file was damaged: it was put aside, and nothing has been changed since."""


class MaterialFile(BaseModel):
    """`materials.json`."""

    schema_version: Literal[1] = 1
    materials: list[Material]


class MaterialChange(BaseModel):
    previous_name: str | None = None
    """None for a new material."""
    material: Material


class MaterialName(BaseModel):
    name: str
