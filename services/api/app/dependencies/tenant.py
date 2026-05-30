from __future__ import annotations

import sqlalchemy as sa
from fastapi import Depends, HTTPException, Path
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.dependencies.auth import get_current_user
from app.models.org import Organization, Workspace
from app.models.user import OrgMembership, User


async def get_org(
    org_id: str = Path(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Organization:
    result = await db.execute(sa.select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")

    # Platform admin bypasses membership check
    if not current_user.is_platform_admin:
        membership = await db.execute(
            sa.select(OrgMembership).where(
                OrgMembership.org_id == org_id,
                OrgMembership.user_id == current_user.id,
            )
        )
        if not membership.scalar_one_or_none():
            raise HTTPException(status_code=403, detail="Not a member of this organization")

    return org


async def get_workspace(
    ws_id: str = Path(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Workspace:
    result = await db.execute(sa.select(Workspace).where(Workspace.id == ws_id))
    ws = result.scalar_one_or_none()
    if not ws:
        result = await db.execute(sa.select(Workspace).where(Workspace.slug == ws_id))
        ws = result.scalar_one_or_none()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")
    return ws
