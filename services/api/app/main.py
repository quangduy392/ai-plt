from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncGenerator

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from prometheus_fastapi_instrumentator import Instrumentator

from app.core.config import settings
from app.core.exceptions import register_exception_handlers
from app.core.middleware import RequestIDMiddleware, TenantContextMiddleware
from app.api.v1.router import api_router

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    logger.info("Starting up Tekverse AI Platform API", version=settings.APP_VERSION)

    # Warm up connections
    from app.core.redis import get_redis
    try:
        redis = await get_redis()
        await redis.ping()
        logger.info("Redis connection established")
    except Exception as e:
        logger.warning("Redis connection failed (non-fatal)", error=str(e))

    yield

    # Shutdown
    logger.info("Shutting down AI Platform API")
    from app.core.redis import close_redis
    from app.core.qdrant import close_qdrant
    await close_redis()
    await close_qdrant()


app = FastAPI(
    title="Tekverse AI Platform API",
    description=(
        "Enterprise AI Platform API — model registry, inference proxy, RAG, "
        "fine-tuning, knowledge bases, and app builder."
    ),
    version=settings.APP_VERSION,
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

# ── Middleware ─────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(TenantContextMiddleware)
app.add_middleware(RequestIDMiddleware)

# ── Exception handlers ─────────────────────────────────────────────────────────
register_exception_handlers(app)

# ── Prometheus metrics ─────────────────────────────────────────────────────────
Instrumentator(
    should_group_status_codes=True,
    should_ignore_untemplated=True,
    should_round_latency_decimals=True,
    excluded_handlers=["/health", "/metrics"],
).instrument(app).expose(app, endpoint="/metrics")

# ── Routers ────────────────────────────────────────────────────────────────────
app.include_router(api_router, prefix="/v1")


# ── Internal endpoints (called by workers) ─────────────────────────────────────
from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession
import sqlalchemy as sa
from app.core.database import get_db
from app.models.knowledge_base import Document
from app.models.model import AIModel, InferenceEndpoint
from app.models.fine_tuning import FineTuningJob


@app.patch("/internal/documents/{doc_id}", include_in_schema=False)
async def internal_update_document(
    doc_id: str, body: dict, db: AsyncSession = Depends(get_db)
) -> dict:
    result = await db.execute(sa.select(Document).where(Document.id == doc_id))
    doc = result.scalar_one_or_none()
    if not doc:
        return {"ok": False}
    for key, value in body.items():
        if hasattr(doc, key):
            setattr(doc, key, value)
    db.add(doc)
    return {"ok": True}


@app.patch("/internal/models/{model_id}", include_in_schema=False)
async def internal_update_model(
    model_id: str, body: dict, db: AsyncSession = Depends(get_db)
) -> dict:
    result = await db.execute(sa.select(AIModel).where(AIModel.id == model_id))
    model = result.scalar_one_or_none()
    if not model:
        return {"ok": False}
    for key, value in body.items():
        if hasattr(model, key):
            setattr(model, key, value)
    db.add(model)
    return {"ok": True}


@app.patch("/internal/endpoints/{endpoint_id}", include_in_schema=False)
async def internal_update_endpoint(
    endpoint_id: str, body: dict, db: AsyncSession = Depends(get_db)
) -> dict:
    result = await db.execute(sa.select(InferenceEndpoint).where(InferenceEndpoint.id == endpoint_id))
    endpoint = result.scalar_one_or_none()
    if not endpoint:
        return {"ok": False}
    for key, value in body.items():
        if hasattr(endpoint, key):
            setattr(endpoint, key, value)
    db.add(endpoint)
    return {"ok": True}


@app.patch("/internal/fine-tuning/jobs/{job_id}", include_in_schema=False)
async def internal_update_ft_job(
    job_id: str, body: dict, db: AsyncSession = Depends(get_db)
) -> dict:
    result = await db.execute(sa.select(FineTuningJob).where(FineTuningJob.id == job_id))
    job = result.scalar_one_or_none()
    if not job:
        return {"ok": False}
    for key, value in body.items():
        if hasattr(job, key):
            setattr(job, key, value)
    db.add(job)
    return {"ok": True}


# ── Health check ───────────────────────────────────────────────────────────────

@app.get("/health", tags=["Health"])
async def health_check() -> dict:
    return {"status": "ok", "version": settings.APP_VERSION}


@app.get("/health/ready", tags=["Health"])
async def readiness_check(db: AsyncSession = Depends(get_db)) -> dict:
    """Deep health check — verifies DB connectivity."""
    try:
        await db.execute(sa.text("SELECT 1"))
        return {"status": "ready", "db": "ok"}
    except Exception as e:
        from fastapi import HTTPException
        raise HTTPException(status_code=503, detail=f"Database unavailable: {e}")
