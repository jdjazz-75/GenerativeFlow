"""Serves the built interface, so that the application has a single process and a single address."""

import mimetypes
from pathlib import Path

from starlette.responses import Response
from starlette.staticfiles import StaticFiles
from starlette.types import Scope

# Python reads these types from the Windows registry, where some software replaces them.
# A browser refuses to run a module script that is not served as JavaScript.
CONTENT_TYPES = {".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".html": "text/html"}


class InterfaceFiles(StaticFiles):
    def __init__(self, directory: Path) -> None:
        super().__init__(directory=directory, html=True)
        for extension, content_type in CONTENT_TYPES.items():
            mimetypes.add_type(content_type, extension)

    async def get_response(self, path: str, scope: Scope) -> Response:
        response = await super().get_response(path, scope)
        # Built files carry a hash in their name. The page itself must always be fresh.
        hashed = Path(path).parts[:1] == ("assets",)
        response.headers["cache-control"] = "public, max-age=31536000, immutable" if hashed else "no-cache"
        return response
