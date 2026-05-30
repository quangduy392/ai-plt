from __future__ import annotations

from typing import Any
from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    APP_NAME: str = "Tekverse AI Platform"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False
    ENVIRONMENT: str = "production"

    # API
    API_V1_PREFIX: str = "/v1"
    CORS_ORIGINS: list[str] = ["http://localhost:3000", "http://localhost:5173"]

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://aiplatform:aiplatform@localhost:5432/aiplatform"

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"

    # Celery
    CELERY_BROKER_URL: str = "redis://localhost:6379/1"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/2"

    # JWT
    SECRET_KEY: str = "change-me-in-production-use-a-long-random-string"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30

    # MinIO / S3
    MINIO_ENDPOINT: str = "minio:9000"
    MINIO_ACCESS_KEY: str = "minioadmin"
    MINIO_SECRET_KEY: str = "minioadmin"
    MINIO_USE_SSL: bool = False
    MINIO_BUCKET_PREFIX: str = "tekverse"

    # Qdrant
    QDRANT_URL: str = "http://qdrant:6333"
    QDRANT_API_KEY: str | None = None

    # vLLM
    VLLM_BASE_URL: str = "http://vllm:8001/v1"
    DEFAULT_EMBEDDING_MODEL: str = "BAAI/bge-m3"

    # Internal API URL (for workers calling back)
    API_INTERNAL_URL: str = "http://api:8000"

    # Vault (optional)
    VAULT_URL: str | None = None
    VAULT_TOKEN: str | None = None

    # Keycloak (optional)
    KEYCLOAK_URL: str | None = None
    KEYCLOAK_REALM: str = "ai-platform"
    KEYCLOAK_CLIENT_ID: str = "ai-platform-api"
    KEYCLOAK_CLIENT_SECRET: str | None = None

    # Observability
    OTLP_ENDPOINT: str | None = None
    LOG_LEVEL: str = "INFO"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, v: Any) -> list[str]:
        if isinstance(v, str):
            stripped = v.strip()
            if stripped.startswith("["):
                import json
                return json.loads(stripped)
            return [origin.strip() for origin in stripped.split(",")]
        return v


settings = Settings()
