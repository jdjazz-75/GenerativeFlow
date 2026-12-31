import json
from concurrent.futures import ThreadPoolExecutor

import pytest

DEFAULTS = {
    "language": "fr",
    "theme": "light",
    "left_panel": {"width": 260, "collapsed": False},
    "right_panel": {"width": 300, "collapsed": False},
    "force_unit": "kg",
}
CHOSEN = {
    "language": "en",
    "theme": "system",
    "left_panel": {"width": 200, "collapsed": True},
    "right_panel": {"width": 480, "collapsed": False},
    "force_unit": "N",
}


@pytest.fixture
def file(shared_importer):
    """As before the first launch, on the server of the other tests: each start takes a third of a second."""
    path = shared_importer.server.settings.data_dir / "preferences.json"
    path.unlink(missing_ok=True)
    yield path
    path.unlink(missing_ok=True)


@pytest.fixture
def server(shared_importer, file):
    return shared_importer.server


def test_first_launch_is_in_french_with_the_light_theme(server):
    response = server.client.get("/api/preferences")
    assert (response.status_code, response.json()) == (200, DEFAULTS)


def test_choices_are_kept_by_the_next_launch(start_server):
    saved = start_server().client.put("/api/preferences", json=CHOSEN)
    assert (saved.status_code, saved.json()) == (200, CHOSEN)
    assert start_server().client.get("/api/preferences").json() == CHOSEN


@pytest.mark.parametrize(
    "content",
    [
        b"",
        b"{broken",
        b"\xff\xfe\x00",
        b"[]",
        b"null",
        b'{"language": "de"}',
        b'{"left_panel": {"width": 9}}',
    ],
)
def test_an_unusable_file_gives_the_default_values_and_a_line_in_the_log(server, file, caplog, content):
    file.write_bytes(content)
    response = server.client.get("/api/preferences")
    assert (response.status_code, response.json()) == (200, DEFAULTS)
    assert "preferences.json" in caplog.text
    assert server.client.put("/api/preferences", json=CHOSEN).status_code == 200
    assert server.client.get("/api/preferences").json() == CHOSEN


def test_a_file_of_an_older_version_keeps_its_choices(server, file):
    file.write_text(json.dumps({"language": "en", "removed_since": 1}), encoding="utf-8")
    assert server.client.get("/api/preferences").json() == DEFAULTS | {"language": "en"}


@pytest.mark.parametrize(
    ("change", "field"),
    [
        ({"language": "de"}, "language"),
        ({"theme": "blue"}, "theme"),
        ({"force_unit": "lb"}, "force_unit"),
        ({"left_panel": {"width": 199, "collapsed": False}}, "left_panel.width"),
        ({"right_panel": {"width": 481, "collapsed": False}}, "right_panel.width"),
        ({"right_panel": {"width": 300}}, "right_panel.collapsed"),
    ],
)
def test_refused_values_change_nothing(server, change, field):
    response = server.client.put("/api/preferences", json=DEFAULTS | change)
    assert response.status_code == 422
    assert response.json() == {"code": "invalid_request", "params": {"field": field}}
    assert server.client.get("/api/preferences").json() == DEFAULTS


def test_several_tabs_can_read_and_save_at_the_same_time(server):
    def save_and_read(width):
        panel = {"left_panel": {"width": width, "collapsed": False}}
        saved = server.client.put("/api/preferences", json=DEFAULTS | panel)
        return saved.status_code, server.client.get("/api/preferences").status_code

    with ThreadPoolExecutor(8) as tabs:
        assert set(tabs.map(save_and_read, range(200, 300))) == {(200, 200)}
    assert [path.name for path in server.settings.data_dir.glob("preferences*")] == ["preferences.json"]
