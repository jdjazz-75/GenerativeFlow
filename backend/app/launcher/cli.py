"""What `start.bat` runs: check, start once, open the browser, then serve until the window closes."""

import contextlib
import logging
import socket
import threading
import time
import webbrowser
from enum import IntEnum

from app.core.config import PROJECT_DIR, Settings
from app.core.logs import setup_logging
from app.launcher.install_check import missing_parts
from app.launcher.instance import InstanceLock, find_running_url
from app.launcher.messages import TEXTS, preferred_language

logger = logging.getLogger(__name__)

OTHER_INSTANCE_TIMEOUT_S = 15.0
SPLASH_MARK = "/#start"  # the interface shows its splash screen, then forgets this mark


class ExitCode(IntEnum):
    OK = 0
    INCOMPLETE = 2
    NOT_ANSWERING = 3
    NO_PORT = 4
    FAILED = 5


def main() -> int:
    # Python writes to the window what no log receives, and there is no log file yet.
    logging.getLogger().addHandler(logging.NullHandler())
    settings = Settings.from_env()
    texts = TEXTS[preferred_language(settings.data_dir)]

    if missing := missing_parts(PROJECT_DIR):
        _say(texts["missing"])
        for part in missing:
            _say(f"  - {texts[part]}")
        _say(texts["run_install"].format(command=PROJECT_DIR / "install.bat"))
        return ExitCode.INCOMPLETE

    try:
        return _start_or_join(settings, texts)
    except OSError:
        logger.exception("The application folder cannot be used")
        _say(texts["folder_unusable"].format(folder=settings.data_dir))
    except (Exception, SystemExit):  # Uvicorn leaves by SystemExit when the application cannot start
        logger.exception("The application stopped")
        log = settings.log_dir / "app.log"
        _say(texts["unexpected"].format(install=PROJECT_DIR / "install.bat", log=log))
    return ExitCode.FAILED


def _start_or_join(settings: Settings, texts: dict[str, str]) -> int:
    lock = InstanceLock(settings.data_dir)
    if not lock.acquire():
        return _join_running_instance(settings, texts)
    try:
        setup_logging(settings.log_dir, "app")
        return _serve(settings, texts, lock)
    finally:
        lock.release()


def _say(text: str) -> None:
    print(text, flush=True)


def _join_running_instance(settings: Settings, texts: dict[str, str]) -> int:
    deadline = time.monotonic() + OTHER_INSTANCE_TIMEOUT_S
    while time.monotonic() < deadline:  # the other one may still be starting
        if url := find_running_url(settings.data_dir):
            _say(texts["already_running"].format(url=url))
            _open_browser(settings, url)
            return ExitCode.OK
        time.sleep(0.1)
    _say(texts["not_answering"])
    return ExitCode.NOT_ANSWERING


def _serve(settings: Settings, texts: dict[str, str], lock: InstanceLock) -> int:
    _say(texts["starting"])
    # Imported here: they need the dependencies, checked just before.
    import uvicorn

    from app.launcher.ports import PORTS, USUAL_PORT, open_first_free_socket
    from app.main import create_app

    listener = open_first_free_socket()
    if listener is None:
        _say(texts["no_port"].format(first=PORTS[0], last=PORTS[-1]))
        return ExitCode.NO_PORT
    port = _port_of(listener)
    if port != USUAL_PORT:
        _say(texts["other_port"].format(usual=USUAL_PORT, port=port))

    app = create_app(settings)
    lock.publish(port, app.state.instance_id)
    # After the welcome message, nothing is written to the console: a click in a Windows console
    # blocks every program that writes to it. Logs go to the log file.
    server = uvicorn.Server(
        uvicorn.Config(app, log_config=None, access_log=False, timeout_graceful_shutdown=1)
    )

    def announce() -> None:
        while not server.started:
            time.sleep(0.02)
        url = f"http://127.0.0.1:{port}"
        _say(texts["ready"].format(url=url))
        _open_browser(settings, url + SPLASH_MARK)

    threading.Thread(target=announce, daemon=True).start()
    with contextlib.suppress(KeyboardInterrupt):  # Ctrl+C is a normal way to stop
        server.run(sockets=[listener])
    return ExitCode.OK


def _port_of(listener: socket.socket) -> int:
    return int(listener.getsockname()[1])


def _open_browser(settings: Settings, url: str) -> None:
    if settings.open_browser:
        webbrowser.open(url)
