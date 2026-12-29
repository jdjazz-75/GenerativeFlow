"""How a long computation reports its progress and learns that it must stop."""

from collections.abc import Callable, Mapping
from dataclasses import dataclass, field


class Cancelled(Exception):
    """Raised inside a computation when the user asked to stop it."""


class EngineError(Exception):
    """Expected failure, with a stable code the interface can translate."""

    def __init__(self, code: str, params: Mapping[str, str | float] | None = None) -> None:
        super().__init__(code)
        self.code = code
        self.params = dict(params or {})


def _ignore_progress(fraction: float, stage: str) -> None:
    return None


def _never_cancelled() -> bool:
    return False


@dataclass(frozen=True, slots=True)
class RunContext:
    """Callbacks given to every long computation. The defaults suit direct calls and tests."""

    report: Callable[[float, str], None] = field(default=_ignore_progress)
    is_cancelled: Callable[[], bool] = field(default=_never_cancelled)

    def checkpoint(self, fraction: float, stage: str) -> None:
        """Report progress, then stop here if the user cancelled. Call it several times per second."""
        self.report(fraction, stage)
        if self.is_cancelled():
            raise Cancelled
