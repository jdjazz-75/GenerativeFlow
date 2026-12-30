"""Materials. Stresses in MPa, densities in g/cm³: the units of the filament makers."""

from typing import Annotated

from pydantic import BaseModel, Field

type PositiveNumber = Annotated[float, Field(gt=0, allow_inf_nan=False)]


class Material(BaseModel, frozen=True):
    """Impossible values are refused here. Unlikely ones only deserve a warning, given by the interface."""

    name: str = Field(min_length=1, max_length=60)
    young_modulus_mpa: PositiveNumber
    poisson_ratio: float = Field(ge=0, lt=0.5, allow_inf_nan=False)
    tensile_strength_mpa: PositiveNumber
    """In the plane of the layers."""
    layer_strength_percent: float = Field(gt=0, le=100, allow_inf_nan=False)
    """Strength between the layers, compared with the one in their plane."""
    density_g_cm3: PositiveNumber
    note: str = Field(default="", max_length=500)
