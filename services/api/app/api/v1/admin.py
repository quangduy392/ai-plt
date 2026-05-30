from __future__ import annotations

from typing import Optional

import sqlalchemy as sa
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.dependencies.auth import require_platform_admin
from app.models.audit import AuditLog
from app.models.billing import UsageRecord
from app.models.org import Organization
from app.models.user import User
from app.schemas.org import OrgResponse

router = APIRouter()


@router.get("/organizations", response_model=list[OrgResponse])
async def admin_list_orgs(
    status: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_platform_admin),
) -> list[OrgResponse]:
    query = sa.select(Organization)
    if status:
        query = query.where(Organization.status == status)
    query = query.order_by(Organization.created_at.desc())
    result = await db.execute(query)
    orgs = result.scalars().all()
    return [OrgResponse.model_validate(o) for o in orgs]


@router.patch("/organizations/{org_id}/status")
async def admin_update_org_status(
    org_id: str,
    body: dict,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_platform_admin),
) -> dict:
    result = await db.execute(sa.select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")

    new_status = body.get("status")
    if new_status not in ("active", "suspended", "deleted"):
        raise HTTPException(status_code=400, detail="Invalid status value")

    org.status = new_status
    db.add(org)
    return {"id": org.id, "status": org.status}


@router.patch("/organizations/{org_id}/plan")
async def admin_update_org_plan(
    org_id: str,
    body: dict,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_platform_admin),
) -> dict:
    result = await db.execute(sa.select(Organization).where(Organization.id == org_id))
    org = result.scalar_one_or_none()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")

    new_plan = body.get("plan")
    if new_plan not in ("free", "starter", "professional", "enterprise"):
        raise HTTPException(status_code=400, detail="Invalid plan")

    org.plan = new_plan
    if "gpu_quota_hours" in body:
        org.gpu_quota_hours = int(body["gpu_quota_hours"])
    if "storage_quota_gb" in body:
        org.storage_quota_gb = int(body["storage_quota_gb"])
    db.add(org)
    return {"id": org.id, "plan": org.plan, "gpu_quota_hours": org.gpu_quota_hours}


@router.get("/audit-logs")
async def admin_list_audit_logs(
    org_id: Optional[str] = Query(None),
    event_type: Optional[str] = Query(None),
    limit: int = Query(default=50, le=500),
    offset: int = Query(default=0),
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_platform_admin),
) -> dict:
    query = sa.select(AuditLog)
    if org_id:
        query = query.where(AuditLog.org_id == org_id)
    if event_type:
        query = query.where(AuditLog.event_type == event_type)
    query = query.order_by(AuditLog.created_at.desc()).limit(limit).offset(offset)
    result = await db.execute(query)
    logs = result.scalars().all()

    count_query = sa.select(sa.func.count(AuditLog.id))
    if org_id:
        count_query = count_query.where(AuditLog.org_id == org_id)
    if event_type:
        count_query = count_query.where(AuditLog.event_type == event_type)
    count_result = await db.execute(count_query)
    total = count_result.scalar_one()

    return {
        "items": [
            {
                "id": log.id,
                "event_type": log.event_type,
                "actor_email": log.actor_email,
                "actor_ip": log.actor_ip,
                "resource_type": log.resource_type,
                "resource_id": log.resource_id,
                "org_id": log.org_id,
                "result": log.result,
                "created_at": log.created_at.isoformat() if log.created_at else None,
            }
            for log in logs
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/usage")
async def admin_usage_summary(
    org_id: Optional[str] = Query(None),
    resource_type: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_platform_admin),
) -> dict:
    query = sa.select(
        UsageRecord.resource_type,
        UsageRecord.unit,
        sa.func.sum(UsageRecord.quantity).label("total"),
        sa.func.count(UsageRecord.id).label("count"),
    ).group_by(UsageRecord.resource_type, UsageRecord.unit)

    if org_id:
        query = query.where(UsageRecord.org_id == org_id)
    if resource_type:
        query = query.where(UsageRecord.resource_type == resource_type)

    result = await db.execute(query)
    rows = result.all()
    return {
        "summary": [
            {
                "resource_type": row.resource_type,
                "unit": row.unit,
                "total": float(row.total),
                "count": row.count,
            }
            for row in rows
        ]
    }


@router.get("/users")
async def admin_list_users(
    search: Optional[str] = Query(None),
    limit: int = Query(default=50, le=500),
    offset: int = Query(default=0),
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_platform_admin),
) -> dict:
    query = sa.select(User)
    if search:
        query = query.where(
            sa.or_(User.email.ilike(f"%{search}%"), User.full_name.ilike(f"%{search}%"))
        )
    query = query.order_by(User.created_at.desc()).limit(limit).offset(offset)
    result = await db.execute(query)
    users = result.scalars().all()

    return {
        "items": [
            {
                "id": u.id,
                "email": u.email,
                "full_name": u.full_name,
                "is_active": u.is_active,
                "is_platform_admin": u.is_platform_admin,
                "created_at": u.created_at.isoformat() if u.created_at else None,
            }
            for u in users
        ],
        "total": len(users),
    }


@router.patch("/users/{user_id}")
async def admin_update_user(
    user_id: str,
    body: dict,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_platform_admin),
) -> dict:
    result = await db.execute(sa.select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if "is_active" in body:
        user.is_active = bool(body["is_active"])
    if "is_platform_admin" in body:
        user.is_platform_admin = bool(body["is_platform_admin"])
    db.add(user)
    return {"id": user.id, "is_active": user.is_active, "is_platform_admin": user.is_platform_admin}
