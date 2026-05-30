from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class AppCreate(BaseModel):
    type: str = Field(default="rag", pattern=r"^(rag|rag_pipeline|chat|agent|workflow)$")
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    flow_state: Optional[dict] = None


class AppUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    flow_state: Optional[dict] = None


class AppResponse(BaseModel):
    id: str
    ws_id: str
    type: str
    name: str
    description: Optional[str]
    flow_state: Optional[dict]
    version: int
    status: str
    published_url: Optional[str]
    created_by: Optional[str]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class AppPublishRequest(BaseModel):
    changelog: Optional[str] = None


class AppPublishResponse(BaseModel):
    id: str
    version: int
    status: str
    published_url: Optional[str]
    changelog: Optional[str]
