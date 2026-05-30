from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class ModelResponse(BaseModel):
    id: str
    name: str
    display_name: str
    version: str
    type: str
    architecture: str
    parameter_count: Optional[int]
    context_length: Optional[int]
    languages: Optional[list[str]]
    license: Optional[str]
    source: str
    source_id: Optional[str]
    hardware_requirements: Optional[dict]
    benchmarks: Optional[dict]
    tags: Optional[list[str]]
    org_id: Optional[str]
    status: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ModelImportRequest(BaseModel):
    source: str = Field(default="huggingface", pattern=r"^(huggingface|custom)$")
    source_id: str  # e.g. "meta-llama/Meta-Llama-3.1-8B-Instruct"
    display_name: Optional[str] = None
    type: str = Field(..., pattern=r"^(llm|embedding|reranker|vision|speech)$")


class DeployRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    mode: str = Field(default="shared", pattern=r"^(shared|dedicated)$")
    gpu_type: Optional[str] = None
    gpu_count: int = Field(default=1, ge=1, le=8)
    min_replicas: int = Field(default=1, ge=1)
    max_replicas: int = Field(default=3, ge=1)
    config: Optional[dict] = None


class EndpointResponse(BaseModel):
    id: str
    model_id: str
    org_id: str
    name: str
    mode: str
    status: str
    url: Optional[str]
    gpu_type: Optional[str]
    gpu_count: int
    replicas: int
    config: Optional[dict]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
