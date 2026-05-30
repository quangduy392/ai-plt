from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class KBCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    embedding_model_id: Optional[str] = None
    chunk_size: int = Field(default=512, ge=64, le=4096)
    chunk_overlap: int = Field(default=64, ge=0, le=512)
    chunker_type: str = Field(default="recursive", pattern=r"^(recursive|token|sentence)$")


class KBUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    embedding_model_id: Optional[str] = None
    chunk_size: Optional[int] = Field(None, ge=64, le=4096)
    chunk_overlap: Optional[int] = Field(None, ge=0, le=512)


class KBResponse(BaseModel):
    id: str
    ws_id: str
    name: str
    description: Optional[str]
    embedding_model_id: Optional[str]
    chunk_size: int
    chunk_overlap: int
    chunker_type: str
    status: str
    document_count: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class DocumentResponse(BaseModel):
    id: str
    kb_id: str
    name: str
    source_type: str
    source_url: Optional[str]
    mime_type: Optional[str]
    size_bytes: Optional[int]
    status: str
    chunk_count: int
    error_message: Optional[str]
    indexed_at: Optional[datetime]
    created_at: datetime

    model_config = {"from_attributes": True}


class DocumentUploadResponse(BaseModel):
    id: str
    name: str
    status: str
    task_id: Optional[str] = None
