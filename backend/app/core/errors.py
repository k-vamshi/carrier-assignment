from fastapi import status


class ApiError(Exception):
    def __init__(self, *, code: str, error: str, status_code: int) -> None:
        super().__init__(error)
        self.code = code
        self.error = error
        self.status_code = status_code


def unauthorized_error() -> ApiError:
    return ApiError(
        code="INVALID_API_KEY",
        error="Unauthorised",
        status_code=status.HTTP_401_UNAUTHORIZED,
    )


def not_found_error(resource: str) -> ApiError:
    return ApiError(
        code="NOT_FOUND",
        error=f"{resource} not found",
        status_code=status.HTTP_404_NOT_FOUND,
    )


def bad_request_error(message: str, code: str = "BAD_REQUEST") -> ApiError:
    return ApiError(
        code=code,
        error=message,
        status_code=status.HTTP_400_BAD_REQUEST,
    )
