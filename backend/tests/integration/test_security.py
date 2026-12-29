import pytest


def test_health_identifies_the_application(server):
    body = server.client.get("/api/health").json()
    assert body["app"] == "generativeflow"
    assert body["version"] and body["instance_id"]


@pytest.mark.parametrize("host", ["evil.example", "evil.example:8421", "192.168.1.20:8421", ""])
def test_foreign_host_is_refused(server, host):
    response = server.client.get("/api/health", headers={"Host": host})
    assert response.status_code == 403
    assert response.json() == {"code": "forbidden_origin", "params": {}}


@pytest.mark.parametrize("origin", ["https://evil.example", "null", "http://127.0.0.1:9999"])
def test_foreign_origin_cannot_act(server, origin):
    response = server.client.post("/api/jobs", json={"kind": "demo"}, headers={"Origin": origin})
    assert response.status_code == 403
    assert response.json()["code"] == "forbidden_origin"
    assert server.jobs.current is None


def test_same_origin_can_act(server):
    origin = str(server.client.base_url).rstrip("/")
    response = server.client.post("/api/jobs", json={"kind": "demo"}, headers={"Origin": origin})
    assert response.status_code == 202


def test_errors_share_one_shape(server):
    unknown = server.client.get("/api/nowhere")
    assert (unknown.status_code, unknown.json()) == (404, {"code": "not_found", "params": {}})
    invalid = server.client.post("/api/jobs", json={"kind": "coffee"})
    assert (invalid.status_code, invalid.json()["code"]) == (422, "invalid_request")
    missing = server.client.get("/api/jobs/unknown")
    assert (missing.status_code, missing.json()["code"]) == (404, "job_not_found")
