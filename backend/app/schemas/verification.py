"""The engine against problems whose answer is known."""

from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel


class ReferenceCode(StrEnum):
    """Closed list, in the order they are shown."""

    BEAM_DEFLECTION = "beam_deflection"
    BEAM_STRESS = "beam_stress"
    BAR_ELONGATION = "bar_elongation"
    HOLE_STRESS = "hole_stress"
    REACTIONS = "reactions"


class ReferenceUnit(StrEnum):
    MILLIMETRE = "mm"
    MEGAPASCAL = "MPa"
    NEWTON = "N"


class ReferenceCheck(BaseModel, frozen=True):
    code: ReferenceCode
    unit: ReferenceUnit
    expected: float
    """From theory."""
    computed: float | None
    """Null, like the error, when the computation gives no answer. The case has failed then."""
    error_percent: float | None
    tolerance_percent: float
    is_passed: bool


class Verification(BaseModel, frozen=True):
    date: datetime
    checks: list[ReferenceCheck]
    is_passed: bool
    is_outdated: bool
    """The computation has changed since: this says nothing about the one of today."""
