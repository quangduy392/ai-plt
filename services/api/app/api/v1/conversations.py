from __future__ import annotations

import json
import time
import uuid

import httpx
import sqlalchemy as sa
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.dependencies.auth import get_current_user
from app.models.app import App
from app.models.base import new_uuid
from app.models.conversation import Conversation, Message
from app.models.user import User

router = APIRouter()


def _build_rag_prompt(user_message: str, context_chunks: list[str]) -> str:
    """Build a RAG-augmented prompt from retrieved context."""
    context_text = "\n\n---\n\n".join(context_chunks)
    return (
        f"Use the following context to answer the user's question.\n\n"
        f"Context:\n{context_text}\n\n"
        f"Question: {user_message}"
    )


async def _retrieve_context(
    kb_id: str,
    query: str,
    embedding_model: str,
    top_k: int = 5,
) -> list[str]:
    """Embed query and retrieve top-k chunks from Qdrant."""
    try:
        from app.core.qdrant import get_qdrant

        # Embed the query
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                f"{settings.VLLM_BASE_URL}/embeddings",
                json={"model": embedding_model, "input": query},
            )
            resp.raise_for_status()
            query_vector = resp.json()["data"][0]["embedding"]

        qdrant = get_qdrant()
        results = await qdrant.search(
            collection_name=f"kb-{kb_id}",
            query_vector=query_vector,
            limit=top_k,
        )
        return [hit.payload.get("content", "") for hit in results if hit.payload]
    except Exception:
        return []


@router.post("/apps/{app_id}/chat")
async def chat(
    app_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Execute RAG pipeline from app flow_state and stream the response."""
    body = await request.json()
    user_message: str = body.get("message", "")
    conv_id: str | None = body.get("conversation_id")
    stream: bool = body.get("stream", True)

    # Load app
    app_result = await db.execute(sa.select(App).where(App.id == app_id))
    app = app_result.scalar_one_or_none()
    if not app:
        raise HTTPException(status_code=404, detail="App not found")

    flow = app.flow_state or {}
    model_id: str = flow.get("model_id", settings.DEFAULT_EMBEDDING_MODEL)
    llm_model: str = flow.get("llm_model", "Llama-3.1-8B-Instruct")
    kb_id: str | None = flow.get("kb_id")
    system_prompt: str = flow.get("system_prompt", "You are a helpful assistant.")
    temperature: float = float(flow.get("temperature", 0.7))
    max_tokens: int = int(flow.get("max_tokens", 2048))

    # Create or load conversation
    if conv_id:
        conv_result = await db.execute(sa.select(Conversation).where(Conversation.id == conv_id))
        conv = conv_result.scalar_one_or_none()
        if not conv or conv.app_id != app_id:
            raise HTTPException(status_code=404, detail="Conversation not found")
    else:
        # Create a new conversation
        ws_result = await db.execute(
            sa.select(App.ws_id).where(App.id == app_id)
        )
        ws_id_row = ws_result.scalar_one_or_none()

        from app.models.org import Workspace
        ws_res = await db.execute(sa.select(Workspace).where(Workspace.id == ws_id_row))
        ws = ws_res.scalar_one_or_none()

        conv = Conversation(
            id=new_uuid(),
            app_id=app_id,
            org_id=ws.org_id if ws else "unknown",
            user_id=current_user.id,
            title=user_message[:80],
            model_id=llm_model,
        )
        db.add(conv)
        await db.flush()

    # Persist user message
    user_msg = Message(
        id=new_uuid(),
        conv_id=conv.id,
        role="user",
        content=user_message,
    )
    db.add(user_msg)
    await db.flush()

    # Load message history
    history_result = await db.execute(
        sa.select(Message)
        .where(Message.conv_id == conv.id)
        .order_by(Message.created_at)
        .limit(20)
    )
    history = history_result.scalars().all()

    # Build messages for LLM
    messages = [{"role": "system", "content": system_prompt}]

    # RAG retrieval
    if kb_id and user_message:
        chunks = await _retrieve_context(kb_id, user_message, model_id)
        if chunks:
            rag_prompt = _build_rag_prompt(user_message, chunks)
            # Replace last user message with augmented prompt
            messages += [{"role": m.role, "content": m.content} for m in history[:-1]]
            messages.append({"role": "user", "content": rag_prompt})
        else:
            messages += [{"role": m.role, "content": m.content} for m in history]
    else:
        messages += [{"role": m.role, "content": m.content} for m in history]

    llm_payload = {
        "model": llm_model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
        "stream": stream,
    }

    conv_id_str = conv.id

    if stream:
        full_response = []

        async def stream_and_persist():
            nonlocal full_response
            try:
                async with httpx.AsyncClient(timeout=300) as client:
                    async with client.stream(
                        "POST",
                        f"{settings.VLLM_BASE_URL}/chat/completions",
                        json=llm_payload,
                    ) as resp:
                        async for line in resp.aiter_lines():
                            if line.startswith("data: "):
                                data_str = line[6:]
                                if data_str.strip() == "[DONE]":
                                    yield f"data: [DONE]\n\n"
                                    break
                                try:
                                    chunk = json.loads(data_str)
                                    delta = chunk["choices"][0].get("delta", {})
                                    if "content" in delta:
                                        full_response.append(delta["content"])
                                except Exception:
                                    pass
                                yield f"{line}\n\n"
            except Exception as e:
                yield f"data: {json.dumps({'error': str(e)})}\n\n"

            # Persist assistant message after stream
            async with db.begin_nested():
                assistant_content = "".join(full_response)
                if assistant_content:
                    asst_msg = Message(
                        id=new_uuid(),
                        conv_id=conv_id_str,
                        role="assistant",
                        content=assistant_content,
                    )
                    db.add(asst_msg)

        return StreamingResponse(
            stream_and_persist(),
            media_type="text/event-stream",
            headers={"X-Conversation-ID": conv.id},
        )
    else:
        try:
            async with httpx.AsyncClient(timeout=300) as client:
                resp = await client.post(
                    f"{settings.VLLM_BASE_URL}/chat/completions",
                    json=llm_payload,
                )
                resp.raise_for_status()
                llm_response = resp.json()

            assistant_content = llm_response["choices"][0]["message"]["content"]
            asst_msg = Message(
                id=new_uuid(),
                conv_id=conv.id,
                role="assistant",
                content=assistant_content,
            )
            db.add(asst_msg)
            await db.flush()

            return {
                "conversation_id": conv.id,
                "message": assistant_content,
                "model": llm_model,
                "usage": llm_response.get("usage", {}),
            }
        except httpx.RequestError as e:
            raise HTTPException(status_code=503, detail=f"LLM service unavailable: {e}")


@router.get("/apps/{app_id}/conversations", response_model=list[dict])
async def list_conversations(
    app_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    result = await db.execute(
        sa.select(Conversation)
        .where(Conversation.app_id == app_id, Conversation.user_id == current_user.id)
        .order_by(Conversation.updated_at.desc())
        .limit(50)
    )
    convs = result.scalars().all()
    return [
        {
            "id": c.id,
            "title": c.title,
            "model_id": c.model_id,
            "created_at": c.created_at.isoformat() if c.created_at else None,
            "updated_at": c.updated_at.isoformat() if c.updated_at else None,
        }
        for c in convs
    ]


@router.get("/conversations/{conv_id}/messages", response_model=list[dict])
async def get_messages(
    conv_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    conv_result = await db.execute(sa.select(Conversation).where(Conversation.id == conv_id))
    conv = conv_result.scalar_one_or_none()
    if not conv or conv.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Conversation not found")

    result = await db.execute(
        sa.select(Message).where(Message.conv_id == conv_id).order_by(Message.created_at)
    )
    messages = result.scalars().all()
    return [
        {
            "id": m.id,
            "role": m.role,
            "content": m.content,
            "token_count": m.token_count,
            "created_at": m.created_at,
        }
        for m in messages
    ]
