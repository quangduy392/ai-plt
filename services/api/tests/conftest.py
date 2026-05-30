from __future__ import annotations

import asyncio
from typing import AsyncGenerator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.database import Base, get_db
from app.core.security import hash_password
from app.main import app
from app.models.base import new_uuid
from app.models.org import Organization, Workspace
from app.models.user import OrgMembership, User

TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"


@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture(scope="session")
async def test_engine():
    engine = create_async_engine(TEST_DATABASE_URL, echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    await engine.dispose()


@pytest_asyncio.fixture(scope="function")
async def db(test_engine) -> AsyncGenerator[AsyncSession, None]:
    session_maker = async_sessionmaker(
        bind=test_engine, class_=AsyncSession, expire_on_commit=False
    )
    async with session_maker() as session:
        yield session
        await session.rollback()


@pytest_asyncio.fixture(scope="function")
async def client(db: AsyncSession):
    async def override_get_db():
        yield db

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


@pytest_asyncio.fixture(scope="function")
async def test_user(db: AsyncSession) -> User:
    user = User(
        id=new_uuid(),
        email="test@example.com",
        hashed_password=hash_password("password123"),
        full_name="Test User",
    )
    db.add(user)
    await db.flush()
    return user


@pytest_asyncio.fixture(scope="function")
async def test_org(db: AsyncSession, test_user: User) -> Organization:
    org = Organization(
        id=new_uuid(),
        slug="test-org",
        name="Test Organization",
    )
    db.add(org)
    await db.flush()

    membership = OrgMembership(user_id=test_user.id, org_id=org.id, role="owner")
    db.add(membership)
    await db.flush()
    return org


@pytest_asyncio.fixture(scope="function")
async def test_workspace(db: AsyncSession, test_org: Organization) -> Workspace:
    ws = Workspace(
        id=new_uuid(),
        org_id=test_org.id,
        slug="default",
        name="Default Workspace",
    )
    db.add(ws)
    await db.flush()
    return ws


@pytest_asyncio.fixture(scope="function")
async def auth_headers(client, test_user: User, db: AsyncSession) -> dict[str, str]:
    """Return Authorization headers for test_user."""
    from app.core.security import create_access_token
    token = create_access_token(test_user.id)
    return {"Authorization": f"Bearer {token}"}
