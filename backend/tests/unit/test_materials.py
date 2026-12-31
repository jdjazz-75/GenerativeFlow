"""The library of materials: what it accepts, and what it keeps on the disk."""

import json
from concurrent.futures import ThreadPoolExecutor

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.core.errors import AppError
from app.schemas.material import Material, MaterialChange
from app.services.materials import (
    PETG,
    PLA,
    default_material,
    delete_material,
    read_library,
    reset_material,
    save_material,
)

ASA = Material(
    name="ASA",
    young_modulus_mpa=2020.5,
    poisson_ratio=0.35,
    tensile_strength_mpa=42,
    layer_strength_percent=50,
    density_g_cm3=1.07,
    note="Fiche du fabricant",
)


@pytest.fixture
def settings(tmp_path) -> Settings:
    return Settings(data_dir=tmp_path / "data")


@pytest.fixture
def file(settings):
    return settings.data_dir / "materials.json"


def _create(settings, material=ASA, **changes):
    return save_material(settings, MaterialChange(material=material.model_copy(update=changes)))


def _change(settings, previous_name, material):
    return save_material(settings, MaterialChange(previous_name=previous_name, material=material))


def _names(settings) -> list[str]:
    return [entry.material.name for entry in read_library(settings).materials]


def _entry(settings, name):
    return next(entry for entry in read_library(settings).materials if entry.material.name == name)


def _refusal(action) -> tuple[int, str, dict]:
    with pytest.raises(AppError) as error:
        action()
    return error.value.status, error.value.info.code, error.value.info.params


def test_pla_and_petg_are_there_from_the_start(settings, file):
    library = read_library(settings)
    assert [entry.material for entry in library.materials] == [PLA, PETG]
    assert all(entry.is_builtin and not entry.is_modified for entry in library.materials)
    assert not library.was_reset
    assert not file.exists()
    assert PLA.model_dump(exclude={"note"}) == {
        "name": "PLA",
        "young_modulus_mpa": 3000,
        "poisson_ratio": 0.35,
        "tensile_strength_mpa": 45,
        "layer_strength_percent": 55,
        "density_g_cm3": 1.24,
    }


def test_a_supplied_material_is_changed_then_restored(settings):
    better = PLA.model_copy(update={"young_modulus_mpa": 3100, "note": "Fiche"})
    library = _change(settings, "PLA", better)
    assert library == read_library(settings)
    assert _entry(settings, "PLA").material == better
    assert (_entry(settings, "PLA").is_modified, _entry(settings, "PETG").is_modified) == (True, False)
    assert reset_material(settings, "PLA") == read_library(settings)
    assert (_entry(settings, "PLA").material, _entry(settings, "PLA").is_modified) == (PLA, False)


def test_a_new_project_uses_the_pla_of_the_library(settings):
    assert default_material(settings) == PLA
    better = PLA.model_copy(update={"young_modulus_mpa": 3100})
    _change(settings, "PLA", better)
    assert default_material(settings) == better


def test_own_materials_are_created_changed_and_deleted(settings):
    for name in ("Nylon", "élastique", "ASA", "ABS"):
        _create(settings, name=name)
    assert _names(settings) == ["PLA", "PETG", "ABS", "ASA", "élastique", "Nylon"]
    assert not _entry(settings, "ASA").is_builtin
    assert not _entry(settings, "ASA").is_modified

    _change(settings, "asa", ASA.model_copy(update={"name": "ASA gris", "density_g_cm3": 1.1}))
    assert "ASA" not in _names(settings)
    assert _entry(settings, "ASA gris").material.density_g_cm3 == 1.1
    library = delete_material(settings, "ASA gris")
    assert library == read_library(settings)
    assert _names(settings) == ["PLA", "PETG", "ABS", "élastique", "Nylon"]


def test_only_the_case_of_an_own_name_can_change(settings):
    _create(settings)
    _change(settings, "ASA", ASA.model_copy(update={"name": "Asa"}))
    assert _names(settings) == ["PLA", "PETG", "Asa"]


def test_spaces_around_a_name_do_not_count(settings):
    _create(settings, Material(**ASA.model_dump() | {"name": "  ASA "}))
    assert _names(settings)[2] == "ASA"


@pytest.mark.parametrize("name", ["asa", "pla", "PETG"])
def test_a_name_is_used_once_whatever_its_case(settings, name):
    _create(settings)
    _create(settings, name="Nylon")
    before = read_library(settings)
    taken = ASA.model_copy(update={"name": name})
    expected = (409, "material_name_taken", {"name": name.upper()})  # as it is written in the library
    assert _refusal(lambda: _create(settings, taken)) == expected
    assert _refusal(lambda: _change(settings, "Nylon", taken)) == expected
    assert read_library(settings) == before


def test_an_accent_typed_in_two_ways_is_the_same_name(settings):
    _create(settings, name="\u00e9lastique")
    assert _refusal(lambda: _create(settings, name="e\u0301lastique"))[1] == "material_name_taken"


@pytest.mark.parametrize("name", ["PLA", "PETG"])
def test_a_supplied_material_is_neither_renamed_nor_deleted(settings, name):
    for new_name in ("Mon filament", name.swapcase()):
        renamed = PLA.model_copy(update={"name": new_name})
        assert _refusal(lambda renamed=renamed: _change(settings, name, renamed))[:2] == (
            409,
            "material_builtin",
        )
    assert _refusal(lambda: delete_material(settings, name))[:2] == (409, "material_builtin")
    assert read_library(settings).materials[0].material == PLA


def test_a_material_that_is_gone_is_said_to_be(settings):
    expected = (404, "material_not_found", {"name": "ASA"})
    assert _refusal(lambda: _change(settings, "ASA", ASA)) == expected
    assert _refusal(lambda: delete_material(settings, "ASA")) == expected
    assert _refusal(lambda: reset_material(settings, "ASA")) == expected
    _create(settings)
    assert _refusal(lambda: reset_material(settings, "ASA")) == expected  # it has no first values


@pytest.mark.parametrize(
    ("field", "values"),
    [
        ("name", ["", "   ", "x" * 61, None]),
        ("young_modulus_mpa", [0, -1, float("inf"), float("nan"), None, "much"]),
        ("poisson_ratio", [-0.01, 0.5, 1, float("nan"), None]),
        ("tensile_strength_mpa", [0, -1, float("inf"), None]),
        ("layer_strength_percent", [0, -1, 100.1, float("nan"), None]),
        ("density_g_cm3", [0, -1, float("inf"), None]),
        ("note", ["x" * 501]),
    ],
)
def test_impossible_values_are_refused(field, values):
    for value in values:
        with pytest.raises(ValidationError):
            Material(**ASA.model_dump() | {field: value})
    with pytest.raises(ValidationError):
        Material(**{key: value for key, value in ASA.model_dump().items() if key != field} | {"name": ""})


def test_unlikely_values_are_accepted(settings):
    """The interface gives a warning: the user may know better."""
    _create(settings, young_modulus_mpa=3, poisson_ratio=0, layer_strength_percent=0.55, density_g_cm3=1240)
    assert _entry(settings, "ASA").material.young_modulus_mpa == 3


def _written(**changes) -> bytes:
    good = {"schema_version": 1, "materials": [ASA.model_dump()]}
    return json.dumps(good | changes).encode()


@pytest.mark.parametrize(
    "content",
    [
        b"",
        b"{broken",
        b"\xff\xfe",
        b"[]",
        _written()[:60],
        _written(materials=[ASA.model_dump() | {"poisson_ratio": 7}]),
        _written(materials=[ASA.model_dump(), ASA.model_dump() | {"name": "asa"}]),
        _written(schema_version=99),
    ],
)
def test_a_damaged_file_is_put_aside_and_told(settings, file, caplog, content):
    file.parent.mkdir()
    file.write_bytes(content)
    for _ in range(2):  # still told by the next launch
        library = read_library(settings)
        assert [entry.material for entry in library.materials] == [PLA, PETG]
        assert library.was_reset
    aside = file.with_name("materials.damaged.json")
    assert aside.read_bytes() == content
    assert "materials.json" in caplog.text

    assert not _create(settings).was_reset  # the user has seen it, and goes on
    assert not read_library(settings).was_reset
    assert aside.read_bytes() == content


def test_a_supplied_material_missing_from_the_file_comes_back(settings, file):
    file.parent.mkdir()
    file.write_bytes(_written())
    assert _names(settings) == ["PLA", "PETG", "ASA"]
    assert not read_library(settings).was_reset


def test_a_file_that_cannot_be_read_now_is_never_replaced(settings, file, monkeypatch):
    """Held by another program: starting from PLA and PETG would lose the others at the next change."""
    _create(settings)
    before = file.read_bytes()

    def held(*args):
        raise PermissionError(13, "held")

    monkeypatch.setattr("app.core.files.REPLACE_TIMEOUT_S", 0.05)
    with monkeypatch.context() as patch:
        patch.setattr(type(file), "read_bytes", held)
        with pytest.raises(PermissionError):
            _create(settings, name="Nylon")
    assert file.read_bytes() == before
    assert not file.with_name("materials.damaged.json").exists()


def test_changes_made_at_the_same_time_are_all_kept(settings):
    names = [f"Filament {number}" for number in range(12)]
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(lambda name: _create(settings, name=name), names))
    assert set(names) < set(_names(settings))
