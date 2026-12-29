"""Choice of the local address."""

import socket
from collections.abc import Iterable

import psutil

USUAL_PORT = 8421
PORTS = range(USUAL_PORT, USUAL_PORT + 10)


def open_first_free_socket(ports: Iterable[int] = PORTS) -> socket.socket | None:
    """Return a socket already attached to 127.0.0.1, so that nobody can take the port meanwhile."""
    # Attaching is not a sufficient test: Windows accepts 127.0.0.1:port even when another
    # program listens on 0.0.0.0:port.
    used = {
        connection.laddr.port
        for connection in psutil.net_connections("tcp")
        if connection.status == psutil.CONN_LISTEN and connection.laddr
    }
    for port in ports:
        if port in used:
            continue
        candidate = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            candidate.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            candidate.bind(("127.0.0.1", port))
        except OSError:
            candidate.close()
            continue
        return candidate
    return None
