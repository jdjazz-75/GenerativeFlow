"""Drives the import and the projects of a real server, as the interface does."""

import json
from pathlib import Path

import httpx


class Importer:
    def __init__(self, server, parts):
        self.server, self.client, self.parts = server, server.client, parts

    def send(self, content: bytes, file_name: str) -> httpx.Response:
        return self.client.post("/api/model/import", params={"file_name": file_name}, content=content)

    def wait(self, response: httpx.Response) -> dict:
        assert response.status_code == 202, response.text
        return self.server.wait_job(response.json()["id"], timeout=30)

    def run(self, name: str) -> dict:
        return self.wait(self.send((self.parts / name).read_bytes(), name))

    def part(self, name: str) -> dict:
        assert self.run(name)["status"] == "succeeded"
        return self.state()["part"]

    def choice(self, name: str = "two_solids.step") -> dict:
        assert self.run(name)["status"] == "succeeded"
        return self.state()["choice"]

    def state(self) -> dict:
        return self.client.get("/api/model").json()

    def drop_choice(self) -> None:
        assert self.client.delete("/api/model/choice").status_code == 204

    def folders(self) -> set[str]:
        return {path.name for path in self.server.settings.session_dir.iterdir()}

    def revision(self, name: str = "model_revision") -> int:
        with self.client.stream("GET", "/api/events") as events:
            for line in events.iter_lines():
                if line.startswith("data:"):
                    return json.loads(line.removeprefix("data:"))[name]
        raise AssertionError("no event")

    # Projects

    @property
    def projects_dir(self) -> Path:
        return self.server.settings.default_projects_dir

    def project(self) -> dict | None:
        return self.client.get("/api/project").json()

    def listed(self) -> dict[str, dict]:
        return {project["name"]: project for project in self.client.get("/api/projects").json()["projects"]}

    def open(self, name: str) -> dict:
        return self.wait(self.client.post("/api/projects/open", json={"name": name}))

    def close(self) -> httpx.Response:
        return self.client.delete("/api/project")

    def save(self, project: dict, **content: object) -> httpx.Response:
        change = {
            "project_id": project["id"],
            "revision": project["revision"],
            "content": project["content"] | content,
        }
        return self.client.put("/api/project/content", json=change)


def error_of(response: httpx.Response) -> tuple[int, str]:
    return response.status_code, response.json()["code"]
