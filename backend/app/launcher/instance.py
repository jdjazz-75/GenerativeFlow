"""Only one application per user, found again by the next launch.

Windows frees the lock when its process ends, even after a crash: no leftover can block a start.
"""

import http.client
import json
import msvcrt
from pathlib import Path
from typing import BinaryIO


class InstanceLock:
    def __init__(self, data_dir: Path) -> None:
        self._data_dir = data_dir
        self._file: BinaryIO | None = None

    def acquire(self) -> bool:
        self._data_dir.mkdir(parents=True, exist_ok=True)
        file = (self._data_dir / "runtime.lock").open("a+b")
        try:
            file.seek(0)
            msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            file.close()
            return False
        self._file = file
        return True

    def publish(self, port: int, instance_id: str) -> None:
        """Tell the next launches where to find this instance."""
        path = self._data_dir / "runtime.json"
        temporary = path.with_suffix(".tmp")
        temporary.write_text(json.dumps({"port": port, "instance_id": instance_id}), encoding="utf-8")
        temporary.replace(path)

    def release(self) -> None:
        if self._file is not None:
            self._file.close()
            self._file = None


def find_running_url(data_dir: Path, timeout_s: float = 1.0) -> str | None:
    """Address of the running instance, once it answers."""
    try:
        runtime = json.loads((data_dir / "runtime.json").read_text(encoding="utf-8"))
        port, expected = int(runtime["port"]), str(runtime["instance_id"])
    except (OSError, ValueError, KeyError, TypeError):
        return None
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=timeout_s)
    try:
        connection.request("GET", "/api/health")
        answer = json.loads(connection.getresponse().read())
        found = isinstance(answer, dict) and answer.get("instance_id") == expected
    except (OSError, ValueError, http.client.HTTPException):
        return None
    finally:
        connection.close()
    return f"http://127.0.0.1:{port}" if found else None
