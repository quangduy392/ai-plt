from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User


@pytest.mark.asyncio
async def test_register_success(client: AsyncClient, db: AsyncSession):
    response = await client.post(
        "/v1/auth/register",
        json={
            "email": "newuser@example.com",
            "password": "SecurePass123",
            "full_name": "New User",
            "org_name": "New Org",
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["token_type"] == "bearer"


@pytest.mark.asyncio
async def test_register_duplicate_email(client: AsyncClient, test_user: User):
    response = await client.post(
        "/v1/auth/register",
        json={
            "email": test_user.email,
            "password": "SecurePass123",
            "full_name": "Duplicate",
            "org_name": "Duplicate Org",
        },
    )
    assert response.status_code == 409


@pytest.mark.asyncio
async def test_login_success(client: AsyncClient, test_user: User):
    response = await client.post(
        "/v1/auth/token",
        json={"email": test_user.email, "password": "password123"},
    )
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"


@pytest.mark.asyncio
async def test_login_wrong_password(client: AsyncClient, test_user: User):
    response = await client.post(
        "/v1/auth/token",
        json={"email": test_user.email, "password": "wrongpassword"},
    )
    assert response.status_code == 401
    assert "error" in response.json()


@pytest.mark.asyncio
async def test_login_unknown_user(client: AsyncClient):
    response = await client.post(
        "/v1/auth/token",
        json={"email": "nobody@example.com", "password": "password123"},
    )
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_get_me(client: AsyncClient, auth_headers: dict, test_user: User):
    response = await client.get("/v1/auth/me", headers=auth_headers)
    assert response.status_code == 200
    data = response.json()
    assert data["email"] == test_user.email
    assert data["full_name"] == test_user.full_name


@pytest.mark.asyncio
async def test_get_me_unauthenticated(client: AsyncClient):
    response = await client.get("/v1/auth/me")
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_refresh_token(client: AsyncClient, test_user: User):
    # Login first
    login_resp = await client.post(
        "/v1/auth/token",
        json={"email": test_user.email, "password": "password123"},
    )
    assert login_resp.status_code == 200
    refresh_token = login_resp.json()["refresh_token"]

    # Use refresh token
    resp = await client.post(
        "/v1/auth/refresh",
        json={"refresh_token": refresh_token},
    )
    assert resp.status_code == 200
    new_data = resp.json()
    assert "access_token" in new_data
    assert new_data["access_token"] != login_resp.json()["access_token"]


@pytest.mark.asyncio
async def test_create_api_key(client: AsyncClient, auth_headers: dict, test_org):
    response = await client.post(
        "/v1/auth/api-keys",
        headers=auth_headers,
        json={
            "name": "Test Key",
            "org_id": test_org.id,
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert "raw_key" in data
    assert data["raw_key"].startswith("vip_")
    assert data["name"] == "Test Key"


@pytest.mark.asyncio
async def test_list_api_keys(client: AsyncClient, auth_headers: dict, test_org):
    # Create a key first
    await client.post(
        "/v1/auth/api-keys",
        headers=auth_headers,
        json={"name": "Listed Key", "org_id": test_org.id},
    )

    response = await client.get("/v1/auth/api-keys", headers=auth_headers)
    assert response.status_code == 200
    data = response.json()
    assert "items" in data
    assert data["total"] >= 1
    # raw_key should NOT be present in list response
    for item in data["items"]:
        assert "raw_key" not in item


@pytest.mark.asyncio
async def test_delete_api_key(client: AsyncClient, auth_headers: dict, test_org):
    # Create
    create_resp = await client.post(
        "/v1/auth/api-keys",
        headers=auth_headers,
        json={"name": "To Delete", "org_id": test_org.id},
    )
    key_id = create_resp.json()["id"]

    # Delete
    del_resp = await client.delete(f"/v1/auth/api-keys/{key_id}", headers=auth_headers)
    assert del_resp.status_code == 204

    # Verify gone from list
    list_resp = await client.get("/v1/auth/api-keys", headers=auth_headers)
    ids = [k["id"] for k in list_resp.json()["items"]]
    assert key_id not in ids
