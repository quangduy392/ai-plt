from __future__ import annotations

import uuid
from typing import Callable

from fastapi import Request, Response
from jose import JWTError
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

from app.core.config import settings
from app.core.security import decode_token


class RequestIDMiddleware(BaseHTTPMiddleware):
    """Adds a unique X-Request-ID header to every request/response."""

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response


class TenantContextMiddleware(BaseHTTPMiddleware):
    """Extracts org_id from the JWT bearer token and stores it on request.state."""

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        request.state.org_id = None
        request.state.user_id = None

        authorization: str = request.headers.get("Authorization", "")
        if authorization.startswith("Bearer "):
            token = authorization.removeprefix("Bearer ").strip()
            try:
                payload = decode_token(token)
                request.state.user_id = payload.get("sub")
                request.state.org_id = payload.get("org_id")
            except JWTError:
                pass  # Let auth dependency handle the actual 401

        return await call_next(request)
