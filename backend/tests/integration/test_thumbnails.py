"""The picture of each project, given by the 3D view and shown on the home screen."""

import shutil
import struct
import zlib

import pytest

from app.services.thumbnails import MAX_THUMBNAIL_BYTES
from tests.support.importer import error_of


def _png(shade: int, comment: bytes = b"") -> bytes:
    """One pixel."""

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    header = chunk(b"IHDR", struct.pack(">2I5B", 1, 1, 8, 0, 0, 0, 0))
    pixels = chunk(b"IDAT", zlib.compress(bytes([0, shade])))
    return b"\x89PNG\r\n\x1a\n" + header + chunk(b"tEXt", comment) + pixels + chunk(b"IEND", b"")


def _opened(importer, name="bracket.step") -> dict:
    importer.part(name)
    return importer.project()


def _send(importer, part_id: str, content: bytes):
    return importer.client.put("/api/project/thumbnail", params={"part_id": part_id}, content=content)


def _shown(importer, name: str) -> bytes | None:
    """What the home screen shows. None for the icon that stands for any part."""
    version = importer.listed()[name]["thumbnail"]
    if version is None:
        return None
    answer = importer.client.get("/api/projects/thumbnail", params={"name": name, "version": version})
    return answer.content if answer.status_code == 200 else None


def test_the_picture_of_a_new_project_is_asked_once_and_kept(importer):
    project = _opened(importer)
    assert project["needs_thumbnail"] is True
    assert project["part_id"] == importer.state()["part"]["id"]
    before = importer.listed()["bracket"]
    assert before["thumbnail"] is None
    revision = importer.revision("project_revision")

    assert _send(importer, project["part_id"], _png(1)).status_code == 204
    assert importer.revision("project_revision") > revision
    assert importer.project() == project | {"needs_thumbnail": False}
    after = importer.listed()["bracket"]
    assert after == before | {
        "thumbnail": after["thumbnail"]
    }  # looking at a project does not change its date
    params = {"name": "bracket", "version": after["thumbnail"]}
    answer = importer.client.get("/api/projects/thumbnail", params=params)
    assert (answer.status_code, answer.content) == (200, _png(1))
    assert answer.headers["content-type"] == "image/png"
    assert "immutable" in answer.headers["cache-control"]

    # Another page that was slower changes nothing.
    assert _send(importer, project["part_id"], _png(2)).status_code == 204
    assert importer.listed()["bracket"] == after
    assert _shown(importer, "bracket") == _png(1)


def test_only_a_picture_of_the_right_part_is_accepted(importer):
    project = _opened(importer, "fillets.step")
    previous, part_id = project["part_id"], _opened(importer)["part_id"]
    assert error_of(_send(importer, previous, _png(1))) == (409, "project_changed")
    assert error_of(_send(importer, part_id, b"")) == (422, "invalid_request")
    assert error_of(_send(importer, part_id, b"<svg/>")) == (422, "invalid_request")
    assert error_of(_send(importer, part_id, _png(1)[:-4])) == (422, "invalid_request")
    assert error_of(_send(importer, part_id, _png(1, b"x" * MAX_THUMBNAIL_BYTES))) == (413, "file_too_large")
    assert error_of(_send(importer, part_id, b"x" * 5 * MAX_THUMBNAIL_BYTES)) == (413, "file_too_large")
    assert importer.project()["needs_thumbnail"] is True
    assert not list(importer.projects_dir.rglob("thumbnail*"))
    importer.close()
    assert error_of(_send(importer, part_id, _png(1))) == (409, "project_changed")


def test_another_unit_asks_for_another_picture(importer):
    project = _opened(importer, "tiny.step")
    _send(importer, project["part_id"], _png(1))
    correction = {"part_id": project["part_id"], "unit": "inch"}
    assert importer.wait(importer.client.post("/api/model/unit", json=correction))["status"] == "succeeded"
    later = importer.project()
    assert later == project | {"part_id": importer.state()["part"]["id"], "needs_thumbnail": True}
    assert later["part_id"] != project["part_id"]
    assert importer.listed()["tiny"]["thumbnail"] is None
    assert error_of(_send(importer, project["part_id"], _png(1))) == (409, "project_changed")
    assert _send(importer, later["part_id"], _png(2)).status_code == 204
    assert _shown(importer, "tiny") == _png(2)


def test_the_picture_follows_the_project(importer):
    _send(importer, _opened(importer)["part_id"], _png(1))
    assert importer.client.post("/api/projects/duplicate", json={"name": "bracket"}).status_code == 200
    renaming = {"name": "bracket", "new_name": "Équerre & co"}
    assert importer.client.post("/api/projects/rename", json=renaming).status_code == 204
    assert importer.project()["needs_thumbnail"] is False
    assert _shown(importer, "bracket (2)") == _shown(importer, "Équerre & co") == _png(1)
    importer.close()
    assert importer.open("bracket (2)")["status"] == "succeeded"
    assert importer.project()["needs_thumbnail"] is False


@pytest.mark.parametrize(
    "damage",
    [None, b"", b"not a picture", _png(1)[:40], b"x" * 2 * MAX_THUMBNAIL_BYTES],
    ids=["missing", "empty", "other", "cut", "large"],
)
def test_a_missing_or_damaged_picture_is_made_again_at_the_next_opening(importer, damage):
    _send(importer, _opened(importer)["part_id"], _png(1))
    importer.close()
    path = importer.projects_dir / "bracket" / "thumbnail.png"
    path.unlink()
    if damage is not None:
        path.write_bytes(damage)
    assert importer.listed()["bracket"]["state"] == "ready"
    assert _shown(importer, "bracket") is None
    assert importer.open("bracket")["status"] == "succeeded"
    project = importer.project()
    assert project["needs_thumbnail"] is True
    assert _send(importer, project["part_id"], _png(3)).status_code == 204
    assert _shown(importer, "bracket") == _png(3)


def test_a_picture_is_only_given_for_what_the_list_announced(importer):
    _send(importer, _opened(importer)["part_id"], _png(1))
    version = importer.listed()["bracket"]["thumbnail"]
    for name, asked in (
        ("bracket", "1"),
        ("unknown", version),
        ("..", version),
        ("..\\projects\\bracket", version),
    ):
        answer = importer.client.get("/api/projects/thumbnail", params={"name": name, "version": asked})
        assert error_of(answer) == (404, "project_not_found")


def test_a_picture_with_nowhere_to_go_is_refused(importer):
    project = _opened(importer)
    shutil.rmtree(importer.projects_dir / "bracket")
    assert error_of(_send(importer, project["part_id"], _png(1))) == (409, "project_folder_missing")
    assert importer.project() == project
    assert not (importer.projects_dir / "bracket").exists()
