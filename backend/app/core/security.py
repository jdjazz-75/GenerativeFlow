"""Keep web pages of other sites away from the local API.

Listening on 127.0.0.1 is not enough: any page opened in the same browser can send requests to it.
"""

from urllib.parse import urlsplit

from starlette.datastructures import Headers
from starlette.types import ASGIApp, Receive, Scope, Send

from app.core.errors import error_response
from app.schemas.common import ErrorCode

ALLOWED_HOSTS = frozenset({"127.0.0.1", "localhost"})
SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})


class LocalOnlyMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http" and not _is_local(scope["method"], Headers(scope=scope)):
            await error_response(403, ErrorCode.FORBIDDEN_ORIGIN)(scope, receive, send)
            return
        await self.app(scope, receive, send)


def _is_local(method: str, headers: Headers) -> bool:
    host = headers.get("host", "")
    if host.partition(":")[0] not in ALLOWED_HOSTS:  # blocks DNS rebinding
        return False
    origin = headers.get("origin")
    if method in SAFE_METHODS or origin is None:
        return True
    return urlsplit(origin).netloc == host
