from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class DatasetCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    format: str = Field(default="jsonl", pattern=r"^(jsonl|csv|parquet|alpaca)$")


class DatasetResponse(BaseModel):
    id: str
    org_id: str
    name: str
    format: str
    size_bytes: Optional[int]
    row_count: Optional[int]
    validation_errors: int
    status: str
    storage_path: Optional[str]
    created_by: Optional[str]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
