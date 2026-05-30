from __future__ import annotations

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse

from app.core.config import settings
from app.dependencies.auth import get_current_user
from app.models.user import User

router = APIRouter()

_TIMEOUT = 300.0
_EMBED_TIMEOUT = 60.0


@router.post("/orgs/{org_id}/chat/completions")
async def chat_completions(
    org_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """OpenAI-compatible chat completions endpoint — proxies to vLLM with SSE support."""
    body = await request.json()

    if body.get("stream", False):
        async def stream_response():
            async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
                async with client.stream(
                    "POST",
                    f"{settings.VLLM_BASE_URL}/chat/completions",
                    json=body,
                    headers={"Content-Type": "application/json"},
                ) as resp:
                    if resp.status_code != 200:
                        error_body = await resp.aread()
                        yield error_body
                        return
                    async for chunk in resp.aiter_bytes():
                        yield chunk

        return StreamingResponse(stream_response(), media_type="text/event-stream")

    else:
        async with httpx.AsyncClient(timeout=_TIMEOUT) as client:
            try:
                resp = await client.post(
                    f"{settings.VLLM_BASE_URL}/chat/completions",
                    json=body,
                    headers={"Content-Type": "application/json"},
                )
                resp.raise_for_status()
                return resp.json()
            except httpx.HTTPStatusError as e:
                raise HTTPException(status_code=e.response.status_code, detail=str(e))
            except httpx.RequestError as e:
                raise HTTPException(status_code=503, detail=f"Inference service unavailable: {e}")


@router.post("/orgs/{org_id}/embeddings")
async def embeddings(
    org_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """OpenAI-compatible embeddings endpoint — proxies to vLLM."""
    body = await request.json()
    async with httpx.AsyncClient(timeout=_EMBED_TIMEOUT) as client:
        try:
            resp = await client.post(
                f"{settings.VLLM_BASE_URL}/embeddings",
                json=body,
                headers={"Content-Type": "application/json"},
            )
            resp.raise_for_status()
            return resp.json()
        except httpx.HTTPStatusError as e:
            raise HTTPException(status_code=e.response.status_code, detail=str(e))
        except httpx.RequestError as e:
            raise HTTPException(status_code=503, detail=f"Inference service unavailable: {e}")


@router.post("/orgs/{org_id}/rerank")
async def rerank(
    org_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """Reranking endpoint — proxies to reranker service."""
    body = await request.json()
    async with httpx.AsyncClient(timeout=_EMBED_TIMEOUT) as client:
        try:
            resp = await client.post(
                f"{settings.VLLM_BASE_URL}/rerank",
                json=body,
                headers={"Content-Type": "application/json"},
            )
            resp.raise_for_status()
            return resp.json()
        except httpx.RequestError as e:
            raise HTTPException(status_code=503, detail=f"Reranker service unavailable: {e}")
