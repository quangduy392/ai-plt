from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class TrainingConfig(BaseModel):
    method: str = Field(default="lora", pattern=r"^(lora|qlora|full)$")
    epochs: int = Field(default=3, ge=1, le=100)
    batch_size: int = Field(default=8, ge=1, le=256)
    learning_rate: float = Field(default=2e-4, gt=0, le=1.0)
    warmup_steps: int = Field(default=100, ge=0)
    max_seq_length: int = Field(default=2048, ge=128, le=32768)
    lora_r: int = Field(default=16, ge=1)
    lora_alpha: int = Field(default=32, ge=1)
    lora_dropout: float = Field(default=0.05, ge=0.0, le=1.0)
    gradient_accumulation_steps: int = Field(default=4, ge=1)
    gpu_type: Optional[str] = None
    gpu_count: int = Field(default=1, ge=1, le=8)


class FineTuningJobCreate(BaseModel):
    base_model_id: str
    output_model_name: str = Field(..., min_length=1, max_length=255)
    dataset_id: str
    config: TrainingConfig = Field(default_factory=TrainingConfig)


class FineTuningJobResponse(BaseModel):
    id: str
    org_id: str
    base_model_id: str
    output_model_id: Optional[str]
    output_model_name: str
    dataset_id: str
    config: dict
    status: str
    progress: Optional[dict]
    error_message: Optional[str]
    k8s_job_name: Optional[str]
    created_by: Optional[str]
    started_at: Optional[datetime]
    completed_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
