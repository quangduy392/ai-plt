from __future__ import annotations

import sqlalchemy as sa
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.dependencies.auth import get_current_user
from app.dependencies.tenant import get_workspace
from app.models.app import App, AppVersion
from app.models.base import new_uuid
from app.models.org import Workspace
from app.models.user import User
from app.schemas.app import (
    AppCreate,
    AppPublishRequest,
    AppPublishResponse,
    AppResponse,
    AppUpdate,
)

router = APIRouter()


@router.get("/workspaces/{ws_id}/apps", response_model=list[AppResponse])
async def list_apps(
    ws: Workspace = Depends(get_workspace),
    db: AsyncSession = Depends(get_db),
) -> list[AppResponse]:
    result = await db.execute(
        sa.select(App).where(App.ws_id == ws.id).order_by(App.created_at.desc())
    )
    apps = result.scalars().all()
    return [AppResponse.model_validate(a) for a in apps]


@router.post("/workspaces/{ws_id}/apps", response_model=AppResponse, status_code=status.HTTP_201_CREATED)
async def create_app(
    body: AppCreate,
    ws: Workspace = Depends(get_workspace),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AppResponse:
    app = App(
        id=new_uuid(),
        ws_id=ws.id,
        type=body.type,
        name=body.name,
        description=body.description,
        flow_state=body.flow_state,
        created_by=current_user.id,
    )
    db.add(app)
    await db.flush()
    await db.refresh(app)
    return AppResponse.model_validate(app)


@router.get("/workspaces/{ws_id}/apps/{app_id}", response_model=AppResponse)
async def get_app(
    app_id: str,
    ws: Workspace = Depends(get_workspace),
    db: AsyncSession = Depends(get_db),
) -> AppResponse:
    result = await db.execute(
        sa.select(App).where(App.id == app_id, App.ws_id == ws.id)
    )
    app = result.scalar_one_or_none()
    if not app:
        raise HTTPException(status_code=404, detail="App not found")
    return AppResponse.model_validate(app)


@router.patch("/workspaces/{ws_id}/apps/{app_id}", response_model=AppResponse)
async def update_app(
    app_id: str,
    body: AppUpdate,
    ws: Workspace = Depends(get_workspace),
    db: AsyncSession = Depends(get_db),
) -> AppResponse:
    result = await db.execute(
        sa.select(App).where(App.id == app_id, App.ws_id == ws.id)
    )
    app = result.scalar_one_or_none()
    if not app:
        raise HTTPException(status_code=404, detail="App not found")

    if body.name is not None:
        app.name = body.name
    if body.description is not None:
        app.description = body.description
    if body.flow_state is not None:
        app.flow_state = body.flow_state

    db.add(app)
    await db.flush()
    await db.refresh(app)
    return AppResponse.model_validate(app)


@router.post("/workspaces/{ws_id}/apps/{app_id}/publish", response_model=AppPublishResponse)
async def publish_app(
    app_id: str,
    body: AppPublishRequest,
    ws: Workspace = Depends(get_workspace),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AppPublishResponse:
    result = await db.execute(
        sa.select(App).where(App.id == app_id, App.ws_id == ws.id)
    )
    app = result.scalar_one_or_none()
    if not app:
        raise HTTPException(status_code=404, detail="App not found")

    new_version = (app.version or 1) + 1
    app.version = new_version
    app.status = "published"
    app.published_url = f"/apps/{app.id}/chat"
    db.add(app)

    snapshot = AppVersion(
        id=new_uuid(),
        app_id=app.id,
        version=new_version,
        flow_state=app.flow_state,
        changelog=body.changelog,
        published_by=current_user.id,
    )
    db.add(snapshot)
    await db.flush()
    await db.refresh(app)

    return AppPublishResponse(
        id=app.id,
        version=app.version,
        status=app.status,
        published_url=app.published_url,
        changelog=body.changelog,
    )


@router.delete("/workspaces/{ws_id}/apps/{app_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_app(
    app_id: str,
    ws: Workspace = Depends(get_workspace),
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(
        sa.select(App).where(App.id == app_id, App.ws_id == ws.id)
    )
    app = result.scalar_one_or_none()
    if not app:
        raise HTTPException(status_code=404, detail="App not found")
    await db.delete(app)
