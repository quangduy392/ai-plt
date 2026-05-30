from __future__ import annotations

from typing import Optional

from sqlalchemy import BigInteger, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, new_uuid


class AIModel(Base, TimestampMixin):
    __tablename__ = "ai_models"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    display_name: Mapped[str] = mapped_column(String(255), nullable=False)
    version: Mapped[str] = mapped_column(String(50), nullable=False, default="1.0.0")
    type: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    architecture: Mapped[str] = mapped_column(String(100), nullable=False)
    parameter_count: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    context_length: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    languages: Mapped[Optional[list[str]]] = mapped_column(ARRAY(String), nullable=True)
    license: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    source: Mapped[str] = mapped_column(String(50), nullable=False, default="platform")
    source_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    hardware_requirements: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    benchmarks: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    tags: Mapped[Optional[list[str]]] = mapped_column(ARRAY(String), nullable=True)
    org_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    storage_path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="ready")
    created_by: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    # Relationships
    endpoints: Mapped[list["InferenceEndpoint"]] = relationship(
        "InferenceEndpoint", back_populates="model", cascade="all, delete-orphan"
    )


class InferenceEndpoint(Base, TimestampMixin):
    __tablename__ = "inference_endpoints"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    model_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("ai_models.id", ondelete="CASCADE"), nullable=False
    )
    org_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    mode: Mapped[str] = mapped_column(String(20), nullable=False, default="shared")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    gpu_type: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    gpu_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    replicas: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    config: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)

    # Relationships
    model: Mapped["AIModel"] = relationship("AIModel", back_populates="endpoints")
