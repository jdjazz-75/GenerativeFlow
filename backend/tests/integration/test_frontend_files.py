import mimetypes

import pytest


@pytest.fixture
def dist(settings):
    (settings.frontend_dir / "assets").mkdir(parents=True)
    (settings.frontend_dir / "index.html").write_text("<!doctype html><title>x</title>", encoding="utf-8")
    (settings.frontend_dir / "assets" / "index-abc123.js").write_text("export {};", encoding="utf-8")
    return settings.frontend_dir


def test_interface_is_served_and_never_cached(dist, start_server):
    response = start_server().client.get("/")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert response.headers["cache-control"] == "no-cache"


def test_scripts_keep_their_type_whatever_the_registry_says(dist, start_server):
    mimetypes.add_type("text/plain", ".js")  # what some Windows software does to the registry
    response = start_server().client.get("/assets/index-abc123.js")
    assert response.headers["content-type"].startswith("text/javascript")
    assert "immutable" in response.headers["cache-control"]


def test_unknown_api_path_never_returns_the_interface(dist, start_server):
    response = start_server().client.get("/api/unknown")
    assert response.status_code == 404
    assert response.json()["code"] == "not_found"
