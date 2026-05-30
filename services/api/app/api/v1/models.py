from __future__ import annotations

from typing import Optional

import sqlalchemy as sa
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.dependencies.auth import get_current_user
from app.dependencies.tenant import get_org, get_workspace
from app.models.base import new_uuid
from app.models.model import AIModel, InferenceEndpoint
from app.models.org import Organization, Workspace
from app.models.user import User
from app.schemas.model import DeployRequest, EndpointResponse, ModelImportRequest, ModelResponse

router = APIRouter()


# ── Public catalog ─────────────────────────────────────────────────────────────

@router.get("/models/catalog", response_model=list[ModelResponse])
async def list_catalog(
    type: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[ModelResponse]:
    """List platform-wide public models (org_id IS NULL)."""
    query = sa.select(AIModel).where(AIModel.org_id.is_(None), AIModel.status == "ready")
    if type:
        query = query.where(AIModel.type == type)
    if search:
        query = query.where(
            sa.or_(
                AIModel.name.ilike(f"%{search}%"),
                AIModel.display_name.ilike(f"%{search}%"),
            )
        )
    query = query.order_by(AIModel.created_at.desc())
    result = await db.execute(query)
    models = result.scalars().all()
    return [ModelResponse.model_validate(m) for m in models]


# ── Org-scoped models ──────────────────────────────────────────────────────────

@router.get("/orgs/{org_id}/models", response_model=list[ModelResponse])
async def list_org_models(
    org: Organization = Depends(get_org),
    type: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
) -> list[ModelResponse]:
    query = sa.select(AIModel).where(AIModel.org_id == org.id)
    if type:
        query = query.where(AIModel.type == type)
    query = query.order_by(AIModel.created_at.desc())
    result = await db.execute(query)
    models = result.scalars().all()
    return [ModelResponse.model_validate(m) for m in models]


@router.post("/orgs/{org_id}/models/import", response_model=ModelResponse, status_code=status.HTTP_202_ACCEPTED)
async def import_model(
    body: ModelImportRequest,
    org: Organization = Depends(get_org),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ModelResponse:
    """Import a model from HuggingFace — creates a record and triggers background download."""
    display_name = body.display_name or body.source_id.split("/")[-1]

    model = AIModel(
        id=new_uuid(),
        name=body.source_id.replace("/", "--"),
        display_name=display_name,
        type=body.type,
        architecture="unknown",
        source=body.source,
        source_id=body.source_id,
        org_id=org.id,
        status="importing",
        created_by=current_user.id,
    )
    db.add(model)
    await db.flush()
    await db.refresh(model)

    # Trigger background import task
    try:
        from app.workers.model_tasks import import_model as import_task
        import_task.delay(model.id, body.source_id)
    except Exception:
        pass  # worker not available in dev; record still created

    return ModelResponse.model_validate(model)


@router.get("/orgs/{org_id}/models/{model_id}", response_model=ModelResponse)
async def get_model(
    model_id: str,
    org: Organization = Depends(get_org),
    db: AsyncSession = Depends(get_db),
) -> ModelResponse:
    result = await db.execute(
        sa.select(AIModel).where(
            AIModel.id == model_id,
            sa.or_(AIModel.org_id == org.id, AIModel.org_id.is_(None)),
        )
    )
    model = result.scalar_one_or_none()
    if not model:
        raise HTTPException(status_code=404, detail="Model not found")
    return ModelResponse.model_validate(model)


@router.delete("/orgs/{org_id}/models/{model_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_model(
    model_id: str,
    org: Organization = Depends(get_org),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(
        sa.select(AIModel).where(AIModel.id == model_id, AIModel.org_id == org.id)
    )
    model = result.scalar_one_or_none()
    if not model:
        raise HTTPException(status_code=404, detail="Model not found")
    await db.delete(model)


# ── Inference endpoints ────────────────────────────────────────────────────────

@router.post("/orgs/{org_id}/models/{model_id}/deploy", response_model=EndpointResponse, status_code=status.HTTP_202_ACCEPTED)
async def deploy_model(
    model_id: str,
    body: DeployRequest,
    org: Organization = Depends(get_org),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> EndpointResponse:
    result = await db.execute(
        sa.select(AIModel).where(
            AIModel.id == model_id,
            sa.or_(AIModel.org_id == org.id, AIModel.org_id.is_(None)),
        )
    )
    model = result.scalar_one_or_none()
    if not model:
        raise HTTPException(status_code=404, detail="Model not found")
    if model.status != "ready":
        raise HTTPException(status_code=409, detail="Model is not in ready state")

    endpoint = InferenceEndpoint(
        id=new_uuid(),
        model_id=model.id,
        org_id=org.id,
        name=body.name,
        mode=body.mode,
        gpu_type=body.gpu_type,
        gpu_count=body.gpu_count,
        replicas=body.min_replicas,
        config={
            "min_replicas": body.min_replicas,
            "max_replicas": body.max_replicas,
            **(body.config or {}),
        },
        status="deploying",
    )
    db.add(endpoint)
    await db.flush()
    await db.refresh(endpoint)

    # Trigger Celery deploy task
    try:
        from app.workers.model_tasks import deploy_endpoint
        deploy_endpoint.delay(endpoint.id)
    except Exception:
        pass

    return EndpointResponse.model_validate(endpoint)


@router.get("/orgs/{org_id}/endpoints", response_model=list[EndpointResponse])
async def list_endpoints(
    org: Organization = Depends(get_org),
    db: AsyncSession = Depends(get_db),
) -> list[EndpointResponse]:
    result = await db.execute(
        sa.select(InferenceEndpoint)
        .where(InferenceEndpoint.org_id == org.id)
        .order_by(InferenceEndpoint.created_at.desc())
    )
    endpoints = result.scalars().all()
    return [EndpointResponse.model_validate(e) for e in endpoints]


@router.delete("/orgs/{org_id}/endpoints/{endpoint_id}", status_code=status.HTTP_202_ACCEPTED)
async def undeploy_endpoint(
    endpoint_id: str,
    org: Organization = Depends(get_org),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    result = await db.execute(
        sa.select(InferenceEndpoint).where(
            InferenceEndpoint.id == endpoint_id, InferenceEndpoint.org_id == org.id
        )
    )
    endpoint = result.scalar_one_or_none()
    if not endpoint:
        raise HTTPException(status_code=404, detail="Endpoint not found")
    endpoint.status = "terminating"
    db.add(endpoint)
    await db.flush()

    try:
        from app.workers.model_tasks import undeploy_endpoint as undeploy_task
        undeploy_task.delay(endpoint.id)
    except Exception:
        pass


# ── Workspace-scoped shortcuts ─────────────────────────────────────────────────

@router.get("/workspaces/{ws_id}/models", response_model=list[ModelResponse])
async def list_workspace_models(
    ws: Workspace = Depends(get_workspace),
    type: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
) -> list[ModelResponse]:
    query = sa.select(AIModel).where(
        sa.or_(AIModel.org_id.is_(None), AIModel.org_id == ws.org_id)
    )
    if type:
        query = query.where(AIModel.type == type)
    query = query.order_by(AIModel.org_id.nulls_last(), AIModel.created_at.desc())
    result = await db.execute(query)
    return [ModelResponse.model_validate(m) for m in result.scalars().all()]


@router.get("/workspaces/{ws_id}/endpoints", response_model=list[EndpointResponse])
async def list_workspace_endpoints(
    ws: Workspace = Depends(get_workspace),
    db: AsyncSession = Depends(get_db),
) -> list[EndpointResponse]:
    result = await db.execute(
        sa.select(InferenceEndpoint)
        .where(InferenceEndpoint.org_id == ws.org_id)
        .order_by(InferenceEndpoint.created_at.desc())
    )
    return [EndpointResponse.model_validate(e) for e in result.scalars().all()]

    return {"id": endpoint.id, "status": "terminating"}
