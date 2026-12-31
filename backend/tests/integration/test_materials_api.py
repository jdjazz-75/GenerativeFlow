"""The library through the API, and what a project keeps of it."""

import json

import pytest

from tests.support.importer import error_of

ASA = {
    "name": "ASA",
    "young_modulus_mpa": 2020,
    "poisson_ratio": 0.35,
    "tensile_strength_mpa": 42,
    "layer_strength_percent": 50,
    "density_g_cm3": 1.07,
    "note": "",
}


@pytest.fixture
def client(importer):
    for name in ("materials.json", "materials.damaged.json"):
        (importer.server.settings.data_dir / name).unlink(missing_ok=True)
    yield importer.client
    (importer.server.settings.data_dir / "materials.json").unlink(missing_ok=True)


def _names(library: dict) -> list[str]:
    return [entry["material"]["name"] for entry in library["materials"]]


def test_the_library_is_read_and_changed(client):
    library = client.get("/api/materials").json()
    assert (_names(library), library["was_reset"]) == (["PLA", "PETG"], False)

    created = client.put("/api/materials", json={"previous_name": None, "material": ASA})
    assert (created.status_code, _names(created.json())) == (200, ["PLA", "PETG", "ASA"])
    renamed = client.put(
        "/api/materials", json={"previous_name": "ASA", "material": ASA | {"name": "ASA gris"}}
    )
    assert _names(renamed.json()) == ["PLA", "PETG", "ASA gris"]
    assert client.get("/api/materials").json() == renamed.json()

    pla = library["materials"][0]["material"]
    changed = client.put(
        "/api/materials", json={"previous_name": "PLA", "material": pla | {"density_g_cm3": 1.3}}
    )
    assert changed.json()["materials"][0]["is_modified"] is True
    reset = client.post("/api/materials/reset", json={"name": "PLA"})
    assert reset.json()["materials"][0] == library["materials"][0]
    deleted = client.post("/api/materials/delete", json={"name": "ASA gris"})
    assert deleted.json() == library


def test_a_refusal_says_why(client):
    impossible = {"previous_name": None, "material": ASA | {"poisson_ratio": 0.5}}
    refused = client.put("/api/materials", json=impossible)
    assert error_of(refused) == (422, "invalid_request")
    assert refused.json()["params"] == {"field": "material.poisson_ratio"}
    taken = {"previous_name": None, "material": ASA | {"name": "pla"}}
    assert error_of(client.put("/api/materials", json=taken)) == (409, "material_name_taken")
    assert error_of(client.post("/api/materials/delete", json={"name": "PLA"})) == (409, "material_builtin")
    assert error_of(client.post("/api/materials/reset", json={"name": "ASA"})) == (404, "material_not_found")
    elsewhere = {"Origin": "http://example.com"}
    assert client.post("/api/materials/reset", json={"name": "PLA"}, headers=elsewhere).status_code == 403


def test_a_project_keeps_its_own_values(client, importer):
    pla = client.get("/api/materials").json()["materials"][0]["material"]
    better = pla | {"young_modulus_mpa": 3100}
    client.put("/api/materials", json={"previous_name": "PLA", "material": better})
    importer.part("bracket.step")
    project = importer.project()
    [study] = project["content"]["studies"]
    assert study["material"] == better  # the PLA of the user, not the first one

    client.put("/api/materials", json={"previous_name": None, "material": ASA})
    chosen = importer.save(project, studies=[study | {"material": ASA}])
    assert chosen.status_code == 200
    client.post("/api/materials/reset", json={"name": "PLA"})
    client.put("/api/materials", json={"previous_name": "ASA", "material": ASA | {"density_g_cm3": 2}})
    client.post("/api/materials/delete", json={"name": "ASA"})
    assert importer.project() == chosen.json()
    file = json.loads((importer.projects_dir / "bracket" / "project.json").read_text(encoding="utf-8"))
    assert file["studies"][0]["material"] == ASA
    importer.close()
    assert importer.open("bracket")["status"] == "succeeded"
    assert importer.project()["content"]["studies"][0]["material"] == ASA
