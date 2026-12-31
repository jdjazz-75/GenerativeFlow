"""The checklist, on studies that are sound and on studies that are wrong on purpose."""

from dataclasses import replace

import pytest

from engine.geometry.layers import Zones
from engine.study import Box, PreservedRegion
from engine.validation.checks import CODES, Report, review
from tests.support.engine_parts import opened
from tests.support.studies import SOUND, WRONG, Example, complete, hole_faces, simple


@pytest.fixture(scope="module")
def zones(known_part):
    return Zones(known_part("bracket"))


def codes(report: Report, is_blocking: bool) -> dict[str, tuple[str, ...]]:
    return {check.code: check.elements for check in report.checks if check.is_blocking is is_blocking}


def found(report: Report, code: str):
    [check] = [check for check in report.checks if check.code == code]
    return check


@pytest.mark.parametrize("example", [*SOUND, *WRONG], ids=lambda example: example.name)
def test_only_what_is_wrong_is_reported(zones, example: Example):
    report = review(example.study(zones.part), zones)
    assert codes(report, is_blocking=True) == example.blocking
    assert codes(report, is_blocking=False) == example.warnings
    assert len(report.checks) == len(example.blocking) + len(example.warnings)


def test_every_rule_has_a_wrong_study():
    assert {code for example in WRONG for code in (*example.blocking, *example.warnings)} == set(CODES)


def test_a_study_that_was_just_created(zones):
    empty = replace(simple(zones.part), supports=())
    empty = replace(empty, load_cases=(replace(empty.load_cases[0], loads=()),))
    report = review(empty, zones)
    assert set(codes(report, is_blocking=True)) == {"no_support", "load_case_empty"}
    assert report.preserved_volume_mm3 == 0
    assert report.available_volume_mm3 == zones.part.volume_mm3


def test_what_still_moves_is_named(zones):
    wrong = {example.name: example.study(zones.part) for example in WRONG}
    face = found(review(wrong["one sliding face"], zones), "part_free").movements
    assert [(one.kind, one.axis) for one in face] == [
        ("slide", (1, 0, 0)),
        ("slide", (0, 1, 0)),
        ("turn", (0, 0, 1)),
    ]
    hole = found(review(wrong["one sliding hole"], zones), "part_free").movements
    assert [(one.kind, one.axis) for one in hole] == [("slide", (1, 0, 0)), ("turn", (1, 0, 0))]


def test_the_two_masses_can_be_told(zones):
    wrong = {example.name: example.study(zones.part) for example in WRONG}
    volume = zones.part.volume_mm3
    heavy = review(wrong["too much to preserve"], zones)
    params = found(heavy, "preserved_too_heavy").params
    assert params == {"preserved_mm3": heavy.preserved_volume_mm3, "target_mm3": pytest.approx(0.3 * volume)}
    assert params["preserved_mm3"] > params["target_mm3"]
    left = review(wrong["not enough matter left"], zones)
    params = found(left, "obstacles_too_large").params
    assert params == {"available_mm3": left.available_volume_mm3, "target_mm3": pytest.approx(0.9 * volume)}
    assert params["available_mm3"] < params["target_mm3"]


def test_the_thickness_of_a_thin_zone_can_be_told(zones):
    thin = next(example for example in WRONG if example.name == "a thin zone")
    assert found(review(thin.study(zones.part), zones), "preserved_thin").params == {"thickness_mm": 1.9}


def test_a_missing_face_does_not_hide_the_rest(zones):
    study = simple(zones.part)
    broken = replace(
        study,
        supports=(
            replace(study.supports[0], is_sliding=True),
            replace(study.supports[0], id="gone", faces=(99,)),
        ),
        preserved=(PreservedRegion("thin", hole_faces(zones.part, (0, 0, 1)), 1),),
    )
    report = review(broken, zones)
    assert codes(report, is_blocking=True) == {"face_missing": ("gone",), "part_free": ("wall",)}
    assert found(report, "preserved_thin").elements == ("thin",)
    assert report.preserved_volume_mm3 > 0


def test_each_overlap_is_reported_once(zones):
    """The box is on the plate, which is loaded, and around both holes of the plate."""
    study = complete(zones.part)
    over = replace(study, obstacles=(Box("tool", (45, 0, 4), (20, 40, 20)),))
    pairs = [check.elements for check in review(over, zones).checks if check.code == "obstacle_on_preserved"]
    assert sorted(pairs) == [("tool", "floor"), ("tool", "load"), ("tool", "shock")]


def test_a_study_can_be_checked_on_a_part_that_is_not_closed(zones):
    study = simple(zones.part)
    assert codes(review(study, Zones(opened(zones.part))), is_blocking=True) == {}
