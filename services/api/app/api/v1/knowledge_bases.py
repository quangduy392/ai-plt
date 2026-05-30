from __future__ import annotations

import os
import uuid
from typing import Optional

import sqlalchemy as sa
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.minio import upload_file as minio_upload, delete_file as minio_delete
from app.dependencies.auth import get_current_user
from app.dependencies.tenant import get_workspace
from app.models.base import new_uuid
from app.models.knowledge_base import Document, KnowledgeBase
from app.models.org import Workspace
from app.models.user import User
from app.schemas.knowledge_base import (
    DocumentResponse,
    DocumentUploadResponse,
    KBCreate,
    KBResponse,
    KBUpdate,
)

router = APIRouter()

_ALLOWED_MIME = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
    "text/markdown",
    "text/html",
}


# ── Knowledge bases ────────────────────────────────────────────────────────────

@router.get("/workspaces/{ws_id}/knowledge-bases", response_model=list[KBResponse])
async def list_kbs(
    ws: Workspace = Depends(get_workspace),
    db: AsyncSession = Depends(get_db),
) -> list[KBResponse]:
    result = await db.execute(
        sa.select(KnowledgeBase).where(KnowledgeBase.ws_id == ws.id).order_by(KnowledgeBase.created_at.desc())
    )
    kbs = result.scalars().all()
    return [KBResponse.model_validate(kb) for kb in kbs]


@router.post("/workspaces/{ws_id}/knowledge-bases", response_model=KBResponse, status_code=status.HTTP_201_CREATED)
async def create_kb(
    body: KBCreate,
    ws: Workspace = Depends(get_workspace),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> KBResponse:
    kb = KnowledgeBase(
        id=new_uuid(),
        ws_id=ws.id,
        name=body.name,
        description=body.description,
        embedding_model_id=body.embedding_model_id,
        chunk_size=body.chunk_size,
        chunk_overlap=body.chunk_overlap,
        chunker_type=body.chunker_type,
    )
    db.add(kb)
    await db.flush()
    await db.refresh(kb)
    return KBResponse.model_validate(kb)


@router.get("/workspaces/{ws_id}/knowledge-bases/{kb_id}", response_model=KBResponse)
async def get_kb(
    kb_id: str,
    ws: Workspace = Depends(get_workspace),
    db: AsyncSession = Depends(get_db),
) -> KBResponse:
    result = await db.execute(
        sa.select(KnowledgeBase).where(KnowledgeBase.id == kb_id, KnowledgeBase.ws_id == ws.id)
    )
    kb = result.scalar_one_or_none()
    if not kb:
        raise HTTPException(status_code=404, detail="Knowledge base not found")
    return KBResponse.model_validate(kb)


@router.patch("/workspaces/{ws_id}/knowledge-bases/{kb_id}", response_model=KBResponse)
async def update_kb(
    kb_id: str,
    body: KBUpdate,
    ws: Workspace = Depends(get_workspace),
    db: AsyncSession = Depends(get_db),
) -> KBResponse:
    result = await db.execute(
        sa.select(KnowledgeBase).where(KnowledgeBase.id == kb_id, KnowledgeBase.ws_id == ws.id)
    )
    kb = result.scalar_one_or_none()
    if not kb:
        raise HTTPException(status_code=404, detail="Knowledge base not found")
    if body.name is not None:
        kb.name = body.name
    if body.description is not None:
        kb.description = body.description
    if body.embedding_model_id is not None:
        kb.embedding_model_id = body.embedding_model_id
    if body.chunk_size is not None:
        kb.chunk_size = body.chunk_size
    if body.chunk_overlap is not None:
        kb.chunk_overlap = body.chunk_overlap
    db.add(kb)
    await db.flush()
    await db.refresh(kb)
    return KBResponse.model_validate(kb)


@router.delete("/workspaces/{ws_id}/knowledge-bases/{kb_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_kb(
    kb_id: str,
    ws: Workspace = Depends(get_workspace),
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(
        sa.select(KnowledgeBase).where(KnowledgeBase.id == kb_id, KnowledgeBase.ws_id == ws.id)
    )
    kb = result.scalar_one_or_none()
    if not kb:
        raise HTTPException(status_code=404, detail="Knowledge base not found")

    # Clean up Qdrant collection
    try:
        from app.core.qdrant import get_qdrant
        qdrant = get_qdrant()
        await qdrant.delete_collection(f"kb-{kb_id}")
    except Exception:
        pass

    await db.delete(kb)


# ── Documents ──────────────────────────────────────────────────────────────────

@router.get("/workspaces/{ws_id}/knowledge-bases/{kb_id}/documents", response_model=list[DocumentResponse])
async def list_documents(
    kb_id: str,
    ws: Workspace = Depends(get_workspace),
    db: AsyncSession = Depends(get_db),
) -> list[DocumentResponse]:
    # Verify KB belongs to workspace
    kb_result = await db.execute(
        sa.select(KnowledgeBase).where(KnowledgeBase.id == kb_id, KnowledgeBase.ws_id == ws.id)
    )
    if not kb_result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Knowledge base not found")

    result = await db.execute(
        sa.select(Document).where(Document.kb_id == kb_id).order_by(Document.created_at.desc())
    )
    docs = result.scalars().all()
    return [DocumentResponse.model_validate(d) for d in docs]


@router.post(
    "/workspaces/{ws_id}/knowledge-bases/{kb_id}/documents",
    response_model=DocumentUploadResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def upload_document(
    kb_id: str,
    file: UploadFile = File(...),
    ws: Workspace = Depends(get_workspace),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DocumentUploadResponse:
    kb_result = await db.execute(
        sa.select(KnowledgeBase).where(KnowledgeBase.id == kb_id, KnowledgeBase.ws_id == ws.id)
    )
    kb = kb_result.scalar_one_or_none()
    if not kb:
        raise HTTPException(status_code=404, detail="Knowledge base not found")

    mime_type = file.content_type or "application/octet-stream"
    if mime_type not in _ALLOWED_MIME:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {mime_type}")

    content = await file.read()
    doc_id = new_uuid()
    object_key = f"kbs/{kb_id}/{doc_id}/{file.filename}"

    # Upload to MinIO
    try:
        minio_upload(content, object_key, bucket_suffix="documents", content_type=mime_type)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Storage upload failed: {e}")

    doc = Document(
        id=doc_id,
        kb_id=kb_id,
        name=file.filename or "unnamed",
        mime_type=mime_type,
        size_bytes=len(content),
        storage_path=object_key,
        status="pending",
    )
    db.add(doc)

    # Increment document count
    kb.document_count = (kb.document_count or 0) + 1
    db.add(kb)

    await db.flush()

    # Dispatch Celery task
    task_id = None
    try:
        from app.workers.document_tasks import process_document
        result = process_document.delay(
            doc_id, kb_id, object_key, mime_type, kb.chunk_size, kb.chunk_overlap
        )
        task_id = result.id
    except Exception:
        pass

    return DocumentUploadResponse(id=doc_id, name=doc.name, status="pending", task_id=task_id)


@router.delete(
    "/workspaces/{ws_id}/knowledge-bases/{kb_id}/documents/{doc_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_document(
    kb_id: str,
    doc_id: str,
    ws: Workspace = Depends(get_workspace),
    db: AsyncSession = Depends(get_db),
) -> None:
    kb_result = await db.execute(
        sa.select(KnowledgeBase).where(KnowledgeBase.id == kb_id, KnowledgeBase.ws_id == ws.id)
    )
    kb = kb_result.scalar_one_or_none()
    if not kb:
        raise HTTPException(status_code=404, detail="Knowledge base not found")

    result = await db.execute(
        sa.select(Document).where(Document.id == doc_id, Document.kb_id == kb_id)
    )
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    # Delete from MinIO
    if doc.storage_path:
        try:
            minio_delete(doc.storage_path, bucket_suffix="documents")
        except Exception:
            pass

    # Delete vectors from Qdrant
    try:
        from app.core.qdrant import get_qdrant
        from qdrant_client.models import Filter, FieldCondition, MatchValue
        qdrant = get_qdrant()
        await qdrant.delete(
            collection_name=f"kb-{kb_id}",
            points_selector=Filter(
                must=[FieldCondition(key="doc_id", match=MatchValue(value=doc_id))]
            ),
        )
    except Exception:
        pass

    # Decrement document count
    kb.document_count = max(0, (kb.document_count or 1) - 1)
    db.add(kb)

    await db.delete(doc)


@router.post("/workspaces/{ws_id}/knowledge-bases/{kb_id}/sync", status_code=status.HTTP_202_ACCEPTED)
async def sync_kb(
    kb_id: str,
    ws: Workspace = Depends(get_workspace),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Re-index all pending/failed documents in this knowledge base."""
    kb_result = await db.execute(
        sa.select(KnowledgeBase).where(KnowledgeBase.id == kb_id, KnowledgeBase.ws_id == ws.id)
    )
    kb = kb_result.scalar_one_or_none()
    if not kb:
        raise HTTPException(status_code=404, detail="Knowledge base not found")

    result = await db.execute(
        sa.select(Document).where(
            Document.kb_id == kb_id,
            Document.status.in_(["pending", "failed"]),
        )
    )
    docs = result.scalars().all()

    dispatched = 0
    for doc in docs:
        try:
            from app.workers.document_tasks import process_document
            process_document.delay(
                doc.id, kb_id, doc.storage_path or "", doc.mime_type or "text/plain",
                kb.chunk_size, kb.chunk_overlap,
            )
            dispatched += 1
        except Exception:
            pass

    kb.status = "syncing"
    db.add(kb)
    return {"dispatched": dispatched, "kb_id": kb_id}
