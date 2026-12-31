"""What is missing from a study, what makes no sense in it, and what is surprising.

Each rule is one function. It gives codes, that the interface turns into sentences: it has no rule of
its own. No stress is computed here, so that all of this is known before any calculation.
"""

from collections.abc import Callable, Iterator, Sequence
from dataclasses import dataclass, field, replace

from engine.geometry.layers import Zones
from engine.geometry.part import Part
from engine.study import Box, Study
from engine.validation.directions import force_direction, surfaces_of
from engine.validation.movement import Movement, free_movements

THIN_MM = 2.0

BLOCKING = (
    "no_support",
    "load_case_empty",
    "part_free",
    "obstacle_on_preserved",
    "preserved_too_heavy",
    "obstacles_too_large",
    "face_missing",
    "load_without_direction",
)
WARNINGS = ("single_load_case", "load_on_support", "preserved_thin")
CODES = (*BLOCKING, *WARNINGS)


@dataclass(frozen=True, slots=True)
class Check:
    code: str
    elements: tuple[str, ...] = ()
    """What it is about. The first one is the one to correct."""
    params: dict[str, float] = field(default_factory=dict)
    movements: tuple[Movement, ...] = ()

    @property
    def is_blocking(self) -> bool:
        return self.code in BLOCKING


@dataclass(frozen=True, slots=True)
class Report:
    checks: list[Check]
    preserved_volume_mm3: float
    available_volume_mm3: float


def _ignore() -> None:
    return None


def review(study: Study, zones: Zones, advance: Callable[[], None] = _ignore) -> Report:
    """Everything there is to say. `advance` is called between two rules that may take time."""
    part = zones.part
    # An element without its faces is only reported once: the other rules do as if it was not there.
    sound = _without(study, missing := _lost_elements(study, part))
    checks = [Check("face_missing", (element,)) for element in missing]
    checks += _supports(study)
    checks += _load_cases(study)
    checks += _movements(sound, part)
    checks += _directions(sound, part)
    checks += _loads_on_supports(sound)
    checks += _thin_regions(sound)
    advance()
    preserved = float(zones.kept(sound.kept_regions).volume())
    advance()
    checks += _overlaps(sound, zones)
    advance()
    available = zones.available(sound.obstacles)
    checks += _masses(sound, part, preserved, available)
    return Report(checks, preserved, available)


def _lost_elements(study: Study, part: Part) -> list[str]:
    """Elements of a project changed by hand: the interface only offers the faces of the part."""
    count = len(part.faces)
    lost = [region.id for region in study.kept_regions if any(face >= count for face in region.faces)]
    holes = [obstacle for obstacle in study.obstacles if not isinstance(obstacle, Box)]
    return lost + [obstacle.id for obstacle in holes if part.hole_of(obstacle.faces) is None]


def _without(study: Study, lost: Sequence[str]) -> Study:
    if not lost:
        return study
    return replace(
        study,
        supports=tuple(one for one in study.supports if one.id not in lost),
        load_cases=tuple(
            replace(case, loads=tuple(one for one in case.loads if one.id not in lost))
            for case in study.load_cases
        ),
        preserved=tuple(one for one in study.preserved if one.id not in lost),
        obstacles=tuple(one for one in study.obstacles if one.id not in lost),
    )


def _supports(study: Study) -> Iterator[Check]:
    if not study.supports:
        yield Check("no_support")


def _load_cases(study: Study) -> Iterator[Check]:
    for case in study.load_cases:
        if not case.loads:
            yield Check("load_case_empty", (case.id,))
    if len(study.load_cases) == 1:
        yield Check("single_load_case")


def _movements(study: Study, part: Part) -> Iterator[Check]:
    if study.supports and (movements := free_movements(part, study.supports)):
        yield Check("part_free", tuple(one.id for one in study.supports), movements=tuple(movements))


def _directions(study: Study, part: Part) -> Iterator[Check]:
    for load in study.loads:
        if force_direction(load.direction, surfaces_of(part, load.faces)) is None:
            yield Check("load_without_direction", (load.id,))


def _loads_on_supports(study: Study) -> Iterator[Check]:
    for load in study.loads:
        for support in study.supports:
            if not set(load.faces).isdisjoint(support.faces):
                yield Check("load_on_support", (load.id, support.id))


def _thin_regions(study: Study) -> Iterator[Check]:
    for region in study.kept_regions:
        if region.thickness_mm < THIN_MM:
            yield Check("preserved_thin", (region.id,), {"thickness_mm": region.thickness_mm})


def _overlaps(study: Study, zones: Zones) -> Iterator[Check]:
    for obstacle in study.obstacles:
        for region in study.kept_regions:
            if zones.overlap(obstacle, region):
                yield Check("obstacle_on_preserved", (obstacle.id, region.id))


def _masses(study: Study, part: Part, preserved: float, available: float) -> Iterator[Check]:
    target = study.target_fraction * part.volume_mm3
    if preserved > target:
        yield Check("preserved_too_heavy", params={"preserved_mm3": preserved, "target_mm3": target})
    if available < target:
        obstacles = tuple(one.id for one in study.obstacles)
        yield Check("obstacles_too_large", obstacles, {"available_mm3": available, "target_mm3": target})
