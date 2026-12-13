from typing import Any

from fastapi import HTTPException


class ApiError(HTTPException):
    """HTTP error carrying a stable machine-readable code and human message."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: Any | None = None,
    ) -> None:
        self.code = code
        self.message = message
        self.details = details
        super().__init__(status_code=status_code, detail=message)


def not_found(message: str = "Resource not found") -> ApiError:
    return ApiError(404, "not_found", message)


def forbidden(message: str = "You do not have access to this resource") -> ApiError:
    return ApiError(403, "forbidden", message)


def bad_request(code: str, message: str, details: Any | None = None) -> ApiError:
    return ApiError(400, code, message, details)
