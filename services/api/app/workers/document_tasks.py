from __future__ import annotations

import io
import os
import uuid

import httpx

from app.workers.celery_app import celery_app


def _get_minio():
    import boto3
    from app.core.config import settings
    protocol = "https" if settings.MINIO_USE_SSL else "http"
    return boto3.client(
        "s3",
        endpoint_url=f"{protocol}://{settings.MINIO_ENDPOINT}",
        aws_access_key_id=settings.MINIO_ACCESS_KEY,
        aws_secret_access_key=settings.MINIO_SECRET_KEY,
        region_name="us-east-1",
    )


def _get_qdrant():
    from qdrant_client import QdrantClient
    from app.core.config import settings
    return QdrantClient(url=settings.QDRANT_URL)


def _extract_text(content: bytes, mime_type: str) -> str:
    if mime_type == "application/pdf":
        import pypdf
        reader = pypdf.PdfReader(io.BytesIO(content))
        return "\n".join(page.extract_text() or "" for page in reader.pages)
    elif mime_type in (
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ):
        import docx
        doc = docx.Document(io.BytesIO(content))
        return "\n".join(para.text for para in doc.paragraphs)
    else:
        return content.decode("utf-8", errors="replace")


def _chunk_text(text: str, chunk_size: int = 512, chunk_overlap: int = 64) -> list[str]:
    """Recursive character text splitter."""
    separators = ["\n\n", "\n", ".", "!", "?", " ", ""]

    def split_recursive(txt: str, seps: list[str]) -> list[str]:
        if len(txt) <= chunk_size:
            return [txt] if txt.strip() else []

        separator = ""
        remaining_seps: list[str] = []
        for i, sep in enumerate(seps):
            if sep == "" or sep in txt:
                separator = sep
                remaining_seps = seps[i + 1:]
                break

        chunks: list[str] = []
        splits = txt.split(separator) if separator else list(txt)
        current: list[str] = []
        current_len = 0

        for split_part in splits:
            split_len = len(split_part)
            if current_len + split_len + len(separator) > chunk_size and current:
                chunk_text = separator.join(current)
                if chunk_text.strip():
                    chunks.append(chunk_text)
                # Build overlap
                overlap_text = ""
                overlap_len = 0
                for part in reversed(current):
                    if overlap_len + len(part) > chunk_overlap:
                        break
                    overlap_text = part + separator + overlap_text
                    overlap_len += len(part) + len(separator)
                current = [overlap_text.strip()] if overlap_text.strip() else []
                current_len = len(overlap_text)

            current.append(split_part)
            current_len += split_len + len(separator)

        if current:
            chunk_text = separator.join(current)
            if chunk_text.strip():
                chunks.append(chunk_text)

        return chunks

    return split_recursive(text, separators)


@celery_app.task(name="app.workers.document_tasks.process_document", bind=True, max_retries=3)
def process_document(
    self,
    doc_id: str,
    kb_id: str,
    storage_path: str,
    mime_type: str,
    chunk_size: int = 512,
    chunk_overlap: int = 64,
):
    from app.core.config import settings

    api_base = settings.API_INTERNAL_URL

    def update_doc(status: str, **kwargs):
        try:
            httpx.patch(
                f"{api_base}/internal/documents/{doc_id}",
                json={"status": status, **kwargs},
                timeout=10,
            )
        except Exception:
            pass

    try:
        # 1. Download from MinIO
        s3 = _get_minio()
        bucket = f"{settings.MINIO_BUCKET_PREFIX}-documents"
        obj = s3.get_object(Bucket=bucket, Key=storage_path)
        content = obj["Body"].read()

        # 2. Extract text
        text = _extract_text(content, mime_type)

        # 3. Chunk
        chunks = _chunk_text(text, chunk_size, chunk_overlap)
        if not chunks:
            update_doc("indexed", chunk_count=0)
            return {"doc_id": doc_id, "chunks": 0, "status": "indexed"}

        # 4. Embed in batches
        batch_size = 32
        all_embeddings: list[list[float]] = []
        for i in range(0, len(chunks), batch_size):
            batch = chunks[i:i + batch_size]
            resp = httpx.post(
                f"{settings.VLLM_BASE_URL}/embeddings",
                json={"model": settings.DEFAULT_EMBEDDING_MODEL, "input": batch},
                timeout=60,
            )
            resp.raise_for_status()
            data = resp.json()
            all_embeddings.extend(item["embedding"] for item in data["data"])

        # 5. Upsert to Qdrant
        from qdrant_client.models import Distance, PointStruct, VectorParams

        qdrant = _get_qdrant()
        collection_name = f"kb-{kb_id}"
        vector_size = len(all_embeddings[0])

        try:
            qdrant.get_collection(collection_name)
        except Exception:
            qdrant.create_collection(
                collection_name=collection_name,
                vectors_config=VectorParams(size=vector_size, distance=Distance.COSINE),
            )

        points = [
            PointStruct(
                id=str(uuid.uuid4()),
                vector=embedding,
                payload={
                    "doc_id": doc_id,
                    "kb_id": kb_id,
                    "chunk_index": idx,
                    "content": chunk,
                },
            )
            for idx, (chunk, embedding) in enumerate(zip(chunks, all_embeddings))
        ]
        qdrant.upsert(collection_name=collection_name, points=points)

        # 6. Update document status
        update_doc("indexed", chunk_count=len(chunks))
        return {"doc_id": doc_id, "chunks": len(chunks), "status": "indexed"}

    except Exception as exc:
        update_doc("failed", error_message=str(exc))
        raise self.retry(exc=exc, countdown=60)
