from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.base import new_uuid
from app.models.model import AIModel


@pytest.mark.asyncio
async def test_list_catalog(client: AsyncClient, auth_headers: dict, db: AsyncSession):
    # Seed a public model
    model = AIModel(
        id=new_uuid(),
        name="test-llm",
        display_name="Test LLM",
        type="llm",
        architecture="llama",
        status="ready",
        org_id=None,  # public
        source="platform",
    )
    db.add(model)
    await db.flush()

    response = await client.get("/v1/models/catalog", headers=auth_headers)
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) >= 1
    names = [m["name"] for m in data]
    assert "test-llm" in names


@pytest.mark.asyncio
async def test_list_catalog_filter_by_type(
    client: AsyncClient, auth_headers: dict, db: AsyncSession
):
    # Seed models of different types
    for m_type in ("llm", "embedding"):
        db.add(
            AIModel(
                id=new_uuid(),
                name=f"test-{m_type}",
                display_name=f"Test {m_type.upper()}",
                type=m_type,
                architecture="bert",
                status="ready",
                org_id=None,
                source="platform",
            )
        )
    await db.flush()

    resp = await client.get("/v1/models/catalog?type=embedding", headers=auth_headers)
    assert resp.status_code == 200
    data = resp.json()
    for m in data:
        assert m["type"] == "embedding"


@pytest.mark.asyncio
async def test_list_catalog_unauthenticated(client: AsyncClient):
    response = await client.get("/v1/models/catalog")
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_list_org_models(
    client: AsyncClient, auth_headers: dict, db: AsyncSession, test_org
):
    # Seed an org-specific model
    model = AIModel(
        id=new_uuid(),
        name="my-custom-model",
        display_name="My Custom Model",
        type="llm",
        architecture="llama",
        status="ready",
        org_id=test_org.id,
        source="custom",
    )
    db.add(model)
    await db.flush()

    resp = await client.get(f"/v1/orgs/{test_org.id}/models", headers=auth_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    names = [m["name"] for m in data]
    assert "my-custom-model" in names


@pytest.mark.asyncio
async def test_get_model(client: AsyncClient, auth_headers: dict, db: AsyncSession, test_org):
    model = AIModel(
        id=new_uuid(),
        name="specific-model",
        display_name="Specific Model",
        type="embedding",
        architecture="bert",
        status="ready",
        org_id=test_org.id,
        source="platform",
    )
    db.add(model)
    await db.flush()

    resp = await client.get(f"/v1/orgs/{test_org.id}/models/{model.id}", headers=auth_headers)
    assert resp.status_code == 200
    assert resp.json()["id"] == model.id
    assert resp.json()["name"] == "specific-model"


@pytest.mark.asyncio
async def test_get_model_not_found(client: AsyncClient, auth_headers: dict, test_org):
    resp = await client.get(
        f"/v1/orgs/{test_org.id}/models/nonexistent-id", headers=auth_headers
    )
    assert resp.status_code == 404
    assert "error" in resp.json()
