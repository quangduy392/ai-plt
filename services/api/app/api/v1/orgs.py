from __future__ import annotations

import secrets

import sqlalchemy as sa
from fastapi import APIRouter, Depends, HTTPException, Query, status
from slugify import slugify
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.dependencies.auth import get_current_user, require_org_admin
from app.dependencies.tenant import get_org, get_workspace
from app.models.base import new_uuid
from app.models.org import Organization, Workspace
from app.models.user import OrgMembership, User, WorkspaceMembership
from app.schemas.org import (
    MemberInviteRequest,
    MemberResponse,
    OrgCreate,
    OrgResponse,
    OrgUpdate,
    WorkspaceCreate,
    WorkspaceResponse,
    WorkspaceUpdate,
)

router = APIRouter()


# ── Organizations ──────────────────────────────────────────────────────────────

@router.post("", response_model=OrgResponse, status_code=status.HTTP_201_CREATED)
async def create_org(
    body: OrgCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrgResponse:
    slug_exists = await db.execute(sa.select(Organization).where(Organization.slug == body.slug))
    if slug_exists.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Slug already taken")

    org = Organization(id=new_uuid(), slug=body.slug, name=body.name)
    db.add(org)
    await db.flush()

    membership = OrgMembership(user_id=current_user.id, org_id=org.id, role="owner")
    db.add(membership)
    await db.flush()
    await db.refresh(org)
    return OrgResponse.model_validate(org)


@router.get("", response_model=list[OrgResponse])
async def list_orgs(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[OrgResponse]:
    if current_user.is_platform_admin:
        result = await db.execute(sa.select(Organization).order_by(Organization.created_at.desc()))
        orgs = result.scalars().all()
    else:
        result = await db.execute(
            sa.select(Organization)
            .join(OrgMembership, OrgMembership.org_id == Organization.id)
            .where(OrgMembership.user_id == current_user.id)
            .order_by(Organization.created_at.desc())
        )
        orgs = result.scalars().all()
    return [OrgResponse.model_validate(o) for o in orgs]


@router.get("/{org_id}", response_model=OrgResponse)
async def get_org_detail(org: Organization = Depends(get_org)) -> OrgResponse:
    return OrgResponse.model_validate(org)


@router.patch("/{org_id}", response_model=OrgResponse)
async def update_org(
    body: OrgUpdate,
    org: Organization = Depends(get_org),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrgResponse:
    await require_org_admin(org, current_user, db)
    if body.name is not None:
        org.name = body.name
    if body.settings is not None:
        org.settings = body.settings
    db.add(org)
    await db.flush()
    await db.refresh(org)
    return OrgResponse.model_validate(org)


@router.delete("/{org_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_org(
    org: Organization = Depends(get_org),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    await require_org_admin(org, current_user, db)
    await db.delete(org)


# ── Members ────────────────────────────────────────────────────────────────────

@router.get("/{org_id}/members", response_model=list[MemberResponse])
async def list_members(
    org: Organization = Depends(get_org),
    db: AsyncSession = Depends(get_db),
) -> list[MemberResponse]:
    from app.models.user import User as UserModel

    result = await db.execute(
        sa.select(OrgMembership, UserModel)
        .join(UserModel, UserModel.id == OrgMembership.user_id)
        .where(OrgMembership.org_id == org.id)
    )
    rows = result.all()
    return [
        MemberResponse(
            user_id=m.user_id,
            email=u.email,
            full_name=u.full_name,
            role=m.role,
            joined_at=m.joined_at,
        )
        for m, u in rows
    ]


@router.post("/{org_id}/members", response_model=MemberResponse, status_code=status.HTTP_201_CREATED)
async def invite_member(
    body: MemberInviteRequest,
    org: Organization = Depends(get_org),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MemberResponse:
    await require_org_admin(org, current_user, db)

    from app.models.user import User as UserModel

    result = await db.execute(sa.select(UserModel).where(UserModel.email == body.email))
    target = result.scalar_one_or_none()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    existing = await db.execute(
        sa.select(OrgMembership).where(
            OrgMembership.org_id == org.id, OrgMembership.user_id == target.id
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="User is already a member")

    membership = OrgMembership(user_id=target.id, org_id=org.id, role=body.role)
    db.add(membership)
    await db.flush()
    await db.refresh(membership)
    return MemberResponse(
        user_id=target.id,
        email=target.email,
        full_name=target.full_name,
        role=membership.role,
        joined_at=membership.joined_at,
    )


@router.delete("/{org_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_member(
    user_id: str,
    org: Organization = Depends(get_org),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    await require_org_admin(org, current_user, db)
    result = await db.execute(
        sa.select(OrgMembership).where(
            OrgMembership.org_id == org.id, OrgMembership.user_id == user_id
        )
    )
    membership = result.scalar_one_or_none()
    if not membership:
        raise HTTPException(status_code=404, detail="Member not found")
    await db.delete(membership)


# ── Workspaces ─────────────────────────────────────────────────────────────────

@router.get("/{org_id}/workspaces", response_model=list[WorkspaceResponse])
async def list_workspaces(
    org: Organization = Depends(get_org),
    db: AsyncSession = Depends(get_db),
) -> list[WorkspaceResponse]:
    result = await db.execute(
        sa.select(Workspace).where(Workspace.org_id == org.id).order_by(Workspace.created_at.desc())
    )
    workspaces = result.scalars().all()
    return [WorkspaceResponse.model_validate(w) for w in workspaces]


@router.post("/{org_id}/workspaces", response_model=WorkspaceResponse, status_code=status.HTTP_201_CREATED)
async def create_workspace(
    body: WorkspaceCreate,
    org: Organization = Depends(get_org),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> WorkspaceResponse:
    await require_org_admin(org, current_user, db)

    slug_exists = await db.execute(
        sa.select(Workspace).where(Workspace.org_id == org.id, Workspace.slug == body.slug)
    )
    if slug_exists.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Workspace slug already exists in this org")

    ws = Workspace(
        id=new_uuid(),
        org_id=org.id,
        slug=body.slug,
        name=body.name,
        description=body.description,
    )
    db.add(ws)
    await db.flush()

    # Add creator as admin
    ws_membership = WorkspaceMembership(user_id=current_user.id, ws_id=ws.id, role="admin")
    db.add(ws_membership)
    await db.flush()
    await db.refresh(ws)
    return WorkspaceResponse.model_validate(ws)


@router.get("/{org_id}/workspaces/{ws_id}", response_model=WorkspaceResponse)
async def get_workspace_detail(
    org: Organization = Depends(get_org),
    ws: Workspace = Depends(get_workspace),
) -> WorkspaceResponse:
    if ws.org_id != org.id:
        raise HTTPException(status_code=404, detail="Workspace not found in this org")
    return WorkspaceResponse.model_validate(ws)


@router.patch("/{org_id}/workspaces/{ws_id}", response_model=WorkspaceResponse)
async def update_workspace(
    body: WorkspaceUpdate,
    org: Organization = Depends(get_org),
    ws: Workspace = Depends(get_workspace),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> WorkspaceResponse:
    await require_org_admin(org, current_user, db)
    if ws.org_id != org.id:
        raise HTTPException(status_code=404, detail="Workspace not found in this org")
    if body.name is not None:
        ws.name = body.name
    if body.description is not None:
        ws.description = body.description
    db.add(ws)
    await db.flush()
    await db.refresh(ws)
    return WorkspaceResponse.model_validate(ws)


@router.delete("/{org_id}/workspaces/{ws_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_workspace(
    org: Organization = Depends(get_org),
    ws: Workspace = Depends(get_workspace),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    await require_org_admin(org, current_user, db)
    if ws.org_id != org.id:
        raise HTTPException(status_code=404, detail="Workspace not found in this org")
    await db.delete(ws)
