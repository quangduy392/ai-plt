from __future__ import annotations

import io
import os
import uuid

import httpx
from celery import shared_task
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, PointStruct, VectorParams

from ..pipeline.chunkers import get_chunker
from ..pipeline.embedders import EmbeddingClient


def get_qdrant() -> QdrantClient:
    return QdrantClient(url=os.environ.get("QDRANT_URL", "http://qdrant:6333"))


def get_minio():
    import boto3
    return boto3.client(
        "s3",
        endpoint_url=f"http://{os.environ.get('MINIO_ENDPOINT', 'minio:9000')}",
        aws_access_key_id=os.environ.get("MINIO_ACCESS_KEY", "minioadmin"),
        aws_secret_access_key=os.environ.get("MINIO_SECRET_KEY", "minioadmin"),
        region_name="us-east-1",
    )


def extract_text(content: bytes, mime_type: str) -> str:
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
        # Plain text, Markdown, HTML, etc.
        return content.decode("utf-8", errors="replace")


@shared_task(
    name="app.workers.document_tasks.process_document",
    bind=True,
    max_retries=3,
    acks_late=True,
)
def process_document(
    self,
    doc_id: str,
    kb_id: str,
    storage_path: str,
    mime_type: str,
    chunk_size: int = 512,
    chunk_overlap: int = 64,
):
    """Full document processing pipeline:
    download → extract → chunk → embed → upsert to Qdrant → update status.
    """
    api_base = os.environ.get("API_INTERNAL_URL", "http://api:8000")

    def update_doc(status: str, **kwargs):
        try:
            httpx.patch(
                f"{api_base}/internal/documents/{doc_id}",
                json={"status": status, **kwargs},
                timeout=10,
            )
        except Exception:
            pass  # Best-effort — don't fail the task over a status update

    try:
        # 1. Download from MinIO
        s3 = get_minio()
        bucket_prefix = os.environ.get("MINIO_BUCKET_PREFIX", "tekverse")
        bucket = f"{bucket_prefix}-documents"
        obj = s3.get_object(Bucket=bucket, Key=storage_path)
        content: bytes = obj["Body"].read()

        # 2. Extract text
        text = extract_text(content, mime_type)
        if not text.strip():
            update_doc("indexed", chunk_count=0)
            return {"doc_id": doc_id, "chunks": 0, "status": "indexed"}

        # 3. Chunk text
        chunker = get_chunker("recursive", chunk_size=chunk_size, chunk_overlap=chunk_overlap)
        chunks = chunker.split(text)
        if not chunks:
            update_doc("indexed", chunk_count=0)
            return {"doc_id": doc_id, "chunks": 0, "status": "indexed"}

        # 4. Embed chunks
        embedder = EmbeddingClient()
        all_embeddings = embedder.embed_all(chunks)

        # 5. Upsert vectors to Qdrant
        qdrant = get_qdrant()
        collection_name = f"kb-{kb_id}"
        vector_size = len(all_embeddings[0])

        # Ensure collection exists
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
        # Upsert in batches to avoid request size limits
        batch_size = 100
        for i in range(0, len(points), batch_size):
            qdrant.upsert(collection_name=collection_name, points=points[i:i + batch_size])

        # 6. Update document status
        update_doc("indexed", chunk_count=len(chunks))
        return {"doc_id": doc_id, "chunks": len(chunks), "status": "indexed"}

    except Exception as exc:
        update_doc("failed", error_message=str(exc)[:2048])
        raise self.retry(exc=exc, countdown=60 * (self.request.retries + 1))
