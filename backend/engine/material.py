"""The matter of a part, as the engine receives it. Loaded by the API too: standard library only."""

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Material:
    young_mpa: float
    poisson: float

    @property
    def is_possible(self) -> bool:
        return 0 < self.young_mpa < float("inf") and -1 < self.poisson < 0.5
