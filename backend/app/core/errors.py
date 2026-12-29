"""One error shape for the whole API: a stable code and its parameters. The frontend writes the text."""

import logging
from collections.abc import Mapping

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.schemas.common import ErrorCode, ErrorInfo

logger = logging.getLogger(__name__)


class AppError(Exception):
    def __init__(
        self, code: ErrorCode, params: Mapping[str, str | float] | None = None, status: int = 400
    ) -> None:
        super().__init__(code)
        self.info = ErrorInfo(code=code, params=dict(params or {}))
        self.status = status


def error_response(
    status: int, code: ErrorCode, params: Mapping[str, str | float] | None = None
) -> JSONResponse:
    return JSONResponse(ErrorInfo(code=code, params=dict(params or {})).model_dump(mode="json"), status)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def on_app_error(request: Request, exc: AppError) -> JSONResponse:
        return error_response(exc.status, exc.info.code, exc.info.params)

    @app.exception_handler(RequestValidationError)
    async def on_invalid_request(request: Request, exc: RequestValidationError) -> JSONResponse:
        logger.warning("Invalid request on %s: %s", request.url.path, exc.errors())
        field = ".".join(str(part) for part in exc.errors()[0]["loc"][1:])
        return error_response(422, ErrorCode.INVALID_REQUEST, {"field": field})

    @app.exception_handler(HTTPException)
    async def on_http_error(request: Request, exc: HTTPException) -> JSONResponse:
        code = ErrorCode.NOT_FOUND if exc.status_code in (404, 405) else ErrorCode.INVALID_REQUEST
        return error_response(exc.status_code, code)

    @app.exception_handler(Exception)
    async def on_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        logger.error("Unexpected error on %s", request.url.path, exc_info=exc)
        return error_response(500, ErrorCode.INTERNAL_ERROR)
