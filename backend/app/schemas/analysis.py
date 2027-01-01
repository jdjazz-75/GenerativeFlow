"""What a computation says of a whole part. Described in specs/005-analyse-statique/data-model.md.

The values of each point of its surface are in a file of their own: see contracts/surface.md.
"""

from enum import StrEnum

from pydantic import (
    AwareDatetime,
    BaseModel,
    Field,
    NonNegativeFloat,
    NonPositiveFloat,
    PositiveFloat,
    PositiveInt,
)

from app.schemas.model import Vector3
from app.schemas.study import Identifier, Study


class Quality(StrEnum):
    """How many cells the part is cut into."""

    PREVIEW = "preview"
    STANDARD = "standard"
    FINE = "fine"
    VERY_FINE = "very_fine"


class QualityInfo(BaseModel, frozen=True):
    """What a quality means for the open part."""

    quality: Quality
    cell_size_mm: PositiveFloat
    memory_gb: PositiveFloat
    """An estimate: the empty cells around the part count too."""
    is_affordable: bool
    """This PC has this memory free at the moment."""


class CaseResult(BaseModel, frozen=True):
    case_id: Identifier
    max_displacement_mm: NonNegativeFloat
    max_stress_mpa: NonNegativeFloat
    """Von Mises, away from what holds or pushes the part."""
    max_stress_at: Vector3
    """In the frame of the STEP file."""
    is_stress_reliable: bool
    """False when the whole part is too close to a support or a load: the maximum is then the one of all."""
    discarded_peak_mpa: NonNegativeFloat | None
    """A higher stress, too close to a support or a load to be trusted."""
    max_tension_mpa: NonNegativeFloat
    max_compression_mpa: NonPositiveFloat
    imbalance_percent: NonNegativeFloat
    """Between the reactions and the forces."""


class Analysis(BaseModel, frozen=True):
    """`analysis.json`."""

    id: Identifier
    date: AwareDatetime
    study: Study
    """As it was when the computation started."""
    quality: Quality
    cell_size_mm: float = Field(gt=0)
    cell_count: PositiveInt
    """Those that hold some matter."""
    cases: list[CaseResult] = Field(min_length=1)
    """In the order of the study."""


class AnalysisRequest(BaseModel):
    part_id: str
    study: Study
    """The one on the screen, which may not be saved yet."""
    quality: Quality
