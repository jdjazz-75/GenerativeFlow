"""The checklist through the API, with its own process. The rules are in tests/unit/test_checks.py."""

import json
import multiprocessing
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import httpx
import psutil
import pytest

from engine.geometry.mesh_file import decode_mesh
from tests.support.importer import error_of

STUDY = json.loads((Path(__file__).parents[1] / "fixtures" / "project_v2.json").read_bytes())["studies"][0]


def _holes(part: dict, axis: list[float]) -> list[int]:
    return [face for hole in part["holes"] if hole["axis"] == pytest.approx(axis) for face in hole["faces"]]


def _top(part: dict) -> int:
    planes = [n for n, face in enumerate(part["faces"]) if face["direction"] == pytest.approx([0, 0, 1])]
    return max(planes, key=lambda number: part["faces"][number]["area_mm2"])


def sound_study(part: dict) -> dict:
    """The wall of the bracket is screwed, and 10 kg stand on its plate."""
    load = {"id": "load", "number": 1, "faces": [_top(part)], "force_n": 98.1}
    return {
        "id": "study",
        "number": 1,
        "material": STUDY["material"],
        "supports": [{"id": "wall", "number": 1, "faces": _holes(part, [1, 0, 0])}],
        "load_cases": [{"id": "weight", "number": 1, "loads": [load]}],
    }


def check(importer, part: dict, study: dict):
    return importer.client.post("/api/study/check", json={"part_id": part["id"], "study": study})


def codes(response) -> list[str]:
    assert response.status_code == 200, response.text
    return [one["code"] for one in response.json()["checks"]]


@pytest.fixture
def part(importer) -> dict:
    return importer.part("bracket.step")


def test_a_sound_study_has_nothing_that_blocks(importer, part):
    report = check(importer, part, sound_study(part)).json()
    assert [(one["code"], one["is_blocking"]) for one in report["checks"]] == [("single_load_case", False)]
    assert 0 < report["preserved_volume_mm3"] < part["volume_mm3"] == report["available_volume_mm3"]


def test_a_wrong_study_is_explained(importer, part):
    study = sound_study(part)
    study["supports"][0] |= {"faces": _holes(part, [1, 0, 0])[:1], "kind": "sliding"}
    study["obstacles"] = [
        {"id": "box", "number": 1, "shape": "box", "center_mm": [40, 0, 10], "size_mm": [10, 10, 10]}
    ]
    checks = {one["code"]: one for one in check(importer, part, study).json()["checks"]}
    assert set(checks) == {"part_free", "obstacle_on_preserved", "single_load_case"}
    assert checks["part_free"]["movements"] == [
        {"kind": "slide", "axis": [1, 0, 0]},
        {"kind": "turn", "axis": [1, 0, 0]},
    ]
    assert checks["obstacle_on_preserved"] == {
        "code": "obstacle_on_preserved",
        "is_blocking": True,
        "elements": ["box", "load"],
        "params": {},
        "movements": [],
    }


def test_nothing_is_saved_nor_changed(importer, part):
    project, before = importer.project(), importer.revision("project_revision")
    check(importer, part, sound_study(part))
    assert importer.project() == project
    assert importer.revision("project_revision") == before


def test_the_study_of_another_part_is_refused(importer, part):
    study = sound_study(part)
    other = importer.part("fillets.step")
    assert error_of(check(importer, part, study)) == (409, "model_changed")
    assert "face_missing" not in codes(check(importer, other, study | {"supports": []}))
    importer.close()
    assert error_of(check(importer, other, study)) == (409, "model_changed")


def test_a_study_that_makes_no_sense_is_refused(importer, part):
    study = sound_study(part)
    study["load_cases"][0]["loads"][0]["force_n"] = -1
    assert error_of(check(importer, part, study)) == (422, "invalid_request")


def test_requests_are_all_answered(importer, part):
    """Several pages, or a user faster than the engine."""
    sound, wrong = sound_study(part), sound_study(part) | {"supports": []}
    with ThreadPoolExecutor(8) as pool:
        answers = list(pool.map(lambda n: codes(check(importer, part, wrong if n % 2 else sound)), range(24)))
    assert answers == [["single_load_case"], ["no_support", "single_load_case"]] * 12


def test_a_study_is_checked_during_a_long_job(importer, part):
    job = importer.send(b"slow", "part.step").json()
    importer.server.wait_job(job["id"], "running")
    assert codes(check(importer, part, sound_study(part))) == ["single_load_case"]
    importer.client.post(f"/api/jobs/{job['id']}/cancel")
    importer.server.wait_job(job["id"])


def test_the_preserved_matter_can_be_drawn(importer, part):
    def preserved(*regions):
        body = {"part_id": part["id"], "regions": list(regions)}
        return importer.client.post("/api/study/preserved", json=body)

    answer = preserved(
        {"faces": _holes(part, [0, 0, 1]), "thickness_mm": 3}, {"faces": [99], "thickness_mm": 1}
    )
    assert (answer.status_code, answer.headers["content-type"]) == (200, "application/octet-stream")
    mesh = decode_mesh(answer.content)
    places = mesh.positions + part["origin_mm"]
    assert places.min(axis=0) == pytest.approx([39.5, -17.5, 0], abs=0.1)
    assert places.max(axis=0) == pytest.approx([50.5, 17.5, 8], abs=0.1)
    assert abs((mesh.normals**2).sum(axis=1) - 1).max() < 1e-3
    assert len(decode_mesh(preserved().content).triangles) == 0
    late = {"part_id": "gone", "regions": []}
    assert error_of(importer.client.post("/api/study/preserved", json=late)) == (409, "model_changed")


def walls(importer, part: dict):
    return importer.client.post("/api/study/walls", json={"part_id": part["id"]})


def test_a_wall_too_thin_for_the_coarsest_cells_is_found(importer):
    """The rib of 1.5 mm. Two cells of the quality « preview » make 1.7 mm."""
    report = walls(importer, importer.part("ribbed_plate.step")).json()
    assert report["thinnest_mm"] == pytest.approx(1.5, abs=1e-3)
    assert report["place"][1] == pytest.approx(0.75 * report["outwards"][1], abs=1e-3)
    assert abs(report["outwards"][1]) == pytest.approx(1)
    assert 6 < report["place"][2] < 16


def test_a_part_without_any_thin_wall_says_so(importer, part):
    assert walls(importer, part).json() == {"thinnest_mm": None, "place": None, "outwards": None}


def test_the_walls_of_another_part_are_refused(importer, part):
    importer.close()
    assert error_of(walls(importer, part)) == (409, "model_changed")


@pytest.fixture
def frozen(importer, part):
    """The process for the checks, suspended once it has answered."""
    assert codes(check(importer, part, sound_study(part))) == ["single_load_case"]
    [worker] = [child for child in multiprocessing.active_children() if child.name == "generativeflow-checks"]
    process = psutil.Process(worker.pid)
    process.suspend()
    yield process
    if process.is_running():
        process.resume()


def test_a_request_that_nobody_waits_for_is_dropped(importer, part, frozen):
    """The page asks again after each change, and gives up the previous answer."""
    study, started = sound_study(part), []
    with importer.server.checks.listening(lambda: started.append(importer.server.checks.current.id)):
        for _ in range(5):
            with pytest.raises(httpx.ReadTimeout):
                importer.client.post(
                    "/api/study/check", json={"part_id": part["id"], "study": study}, timeout=0.2
                )
        frozen.resume()
        assert codes(check(importer, part, study)) == ["single_load_case"]
    assert len(set(started)) == 2  # the first one was already running


def test_a_check_that_crashes_is_told_and_the_next_one_works(importer, part, frozen):
    study = sound_study(part)
    with ThreadPoolExecutor(1) as pool:
        answer = pool.submit(check, importer, part, study)
        time.sleep(0.3)
        frozen.kill()
        assert error_of(answer.result()) == (500, "worker_crashed")
    assert codes(check(importer, part, study)) == ["single_load_case"]
    assert importer.project() is not None


@pytest.mark.slow
def test_the_checklist_of_a_large_part_does_not_slow_down_the_rest(importer):
    """SC-005, and 200 ms for the rest of the API (principle IV)."""
    part = importer.part("plate_500.step")
    holes = [hole["faces"][0] for hole in part["holes"]]
    study = sound_study(part)
    study["supports"][0]["faces"] = holes[:3]
    study["load_cases"][0]["loads"][0]["faces"] = [_top(part)]
    waits, stop = [], threading.Event()

    def ask() -> None:
        while not stop.is_set():
            start = time.monotonic()
            importer.client.get("/api/project")
            waits.append(time.monotonic() - start)
            time.sleep(0.01)

    def timed(changed: dict) -> float:
        start = time.monotonic()
        codes(check(importer, part, changed))
        return time.monotonic() - start

    asking = threading.Thread(target=ask)
    asking.start()
    try:
        first = timed(study)
        study["load_cases"][0]["loads"][0]["force_n"] = 5
        force = timed(study)
        study["supports"][0]["faces"] = holes[:4]
        face = timed(study)
        every_hole = timed(study | {"preserved": [{"id": "all", "number": 1, "faces": holes}]})
    finally:
        stop.set()
        asking.join()
    print(f"first {first:.2f} s, force {force:.2f} s, face {face:.2f} s, every hole {every_hole:.2f} s")
    print(f"the rest of the API: {max(waits) * 1000:.0f} ms at most")
    assert max(waits) < 0.2
    assert force < 0.3
    assert face < 2.0
