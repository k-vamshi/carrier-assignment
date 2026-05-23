from fastapi import Header

from app.core.errors import unauthorized_error
from app.core.security import get_expected_api_key


async def require_api_key(x_api_key: str | None = Header(default=None)) -> None:
    expected = get_expected_api_key()
    if not expected:
        raise unauthorized_error()
    if x_api_key != expected:
        raise unauthorized_error()
