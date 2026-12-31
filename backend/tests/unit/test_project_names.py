import pytest

from app.core.errors import AppError
from app.services.project_names import MAX_LENGTH, check_name, name_from_file, numbered


@pytest.mark.parametrize(
    "name", ["Équerre", "Support v1.2", "a", " x", "COM10", "console", "模型", "a" * 100]
)
def test_usual_names_are_accepted(name):
    check_name(name)


@pytest.mark.parametrize(
    ("name", "code", "params"),
    [
        ("", "name_empty", {}),
        ("   ", "name_empty", {}),
        ("a/b", "name_character", {"character": "/"}),
        ("a\\b", "name_character", {"character": "\\"}),
        ("a:b", "name_character", {"character": ":"}),
        ("what?", "name_character", {"character": "?"}),
        ('"x"', "name_character", {"character": '"'}),
        ("..\\x", "name_character", {"character": "\\"}),
        ("a\tb", "name_character", {"character": "U+0009"}),
        ("CON", "name_reserved", {"name": "CON"}),
        ("nul.txt", "name_reserved", {"name": "nul.txt"}),
        ("LPT¹", "name_reserved", {"name": "LPT¹"}),
        ("end.", "name_ending", {}),
        ("end ", "name_ending", {}),
        ("..", "name_ending", {}),
        ("a" * 101, "name_too_long", {"limit": 100}),
    ],
)
def test_a_name_that_windows_refuses_is_explained(name, code, params):
    with pytest.raises(AppError) as refusal:
        check_name(name)
    assert (refusal.value.info.code, refusal.value.info.params) == (code, params)


@pytest.mark.parametrize(
    ("file_name", "name"),
    [
        ("Équerre.step", "Équerre"),
        ("E\u0301querre.STP", "Équerre"),  # written with a separate accent, as on a Mac
        ("v1.2.step", "v1.2"),
        ("end .step", "end"),
        ("end...step", "end"),
        ("  .step", "GenerativeFlow"),
        ("CON.step", "_CON"),
        ("nul.txt.step", "_nul.txt"),
        ('a:b*"c".step', "a_b__c_"),
        ("x" * 200 + ".step", "x" * MAX_LENGTH),
    ],
)
def test_a_project_takes_the_name_of_its_file(file_name, name):
    assert name_from_file(file_name) == name
    check_name(name)


def test_a_name_already_taken_gets_a_number():
    names = numbered("Équerre")
    assert [next(names) for _ in range(3)] == ["Équerre", "Équerre (2)", "Équerre (3)"]
    names = numbered("Équerre (2)")
    assert [next(names) for _ in range(3)] == ["Équerre (2)", "Équerre (3)", "Équerre (4)"]


def test_a_long_name_leaves_room_for_its_number():
    names = numbered("x" * 97 + " yz")
    assert next(names) == "x" * 97 + " yz"
    assert next(names) == "x" * 96 + " (2)"
    names = numbered("x" * 95 + " yzyz")
    next(names)
    assert next(names) == "x" * 95 + " (2)"  # without a double space
