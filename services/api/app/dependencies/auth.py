from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

import sqlalchemy as sa
from fastapi import Depends, HTTPException, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer, APIKeyHeader
from jose import JWTError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.redis import get_redis
from app.core.security import decode_token, hash_api_key
from app.models.api_key import ApiKey
from app.models.org import Organization
from app.models.user import OrgMembership, User

_bearer = HTTPBearer(auto_error=False)
_api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


async def get_current_user(
    bearer: Optional[HTTPAuthorizationCredentials] = Security(_bearer),
    api_key_raw: Optional[str] = Security(_api_key_header),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Try JWT bearer first, then X-API-Key header."""

    # --- JWT path ---
    if bearer is not None:
        token = bearer.credentials
        try:
            payload = decode_token(token)
        except JWTError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired token",
                headers={"WWW-Authenticate": "Bearer"},
            )

        if payload.get("type") != "access":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token type",
            )

        # Check token blacklist (for logged-out refresh tokens, we block the sub)
        redis = await get_redis()
        blacklisted = await redis.get(f"blacklist:token:{token[:32]}")
        if blacklisted:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token revoked")

        user_id: str = payload.get("sub", "")
        result = await db.execute(sa.select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        if not user or not user.is_active:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")
        return user

    # --- API Key path ---
    if api_key_raw is not None:
        key_hash = hash_api_key(api_key_raw)
        result = await db.execute(
            sa.select(ApiKey).where(ApiKey.key_hash == key_hash)
        )
        api_key = result.scalar_one_or_none()
        if not api_key:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid API key")

        # Check expiry
        if api_key.expires_at and api_key.expires_at < datetime.now(tz=timezone.utc):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="API key expired")

        # Lazy-update last_used_at (best effort)
        api_key.last_used_at = datetime.now(tz=timezone.utc)
        db.add(api_key)

        user_result = await db.execute(sa.select(User).where(User.id == api_key.user_id))
        user = user_result.scalar_one_or_none()
        if not user or not user.is_active:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")
        return user

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required",
        headers={"WWW-Authenticate": "Bearer"},
    )


async def require_platform_admin(
    user: User = Depends(get_current_user),
) -> User:
    if not user.is_platform_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Platform admin access required")
    return user


async def require_org_admin(
    org: Organization,
    user: User,
    db: AsyncSession,
) -> None:
    if user.is_platform_admin:
        return
    result = await db.execute(
        sa.select(OrgMembership).where(
            OrgMembership.org_id == org.id,
            OrgMembership.user_id == user.id,
            OrgMembership.role.in_(["owner", "admin"]),
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Org admin access required")


async def require_developer(
    ws_id: str,
    user: User,
    db: AsyncSession,
) -> None:
    """Verify the user has at least developer access to the workspace."""
    from app.models.user import WorkspaceMembership

    if user.is_platform_admin:
        return
    result = await db.execute(
        sa.select(WorkspaceMembership).where(
            WorkspaceMembership.ws_id == ws_id,
            WorkspaceMembership.user_id == user.id,
        )
    )
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Workspace access required")
