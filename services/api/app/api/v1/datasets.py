from __future__ import annotations

import json

import sqlalchemy as sa
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.minio import upload_file as minio_upload
from app.dependencies.auth import get_current_user
from app.dependencies.tenant import get_org, get_workspace
from app.models.base import new_uuid
from app.models.dataset import Dataset
from app.models.org import Organization, Workspace
from app.models.user import User
from app.schemas.dataset import DatasetResponse

router = APIRouter()

_ALLOWED_FORMATS = {"jsonl", "csv", "parquet", "alpaca"}


def _validate_jsonl(content: bytes) -> tuple[int, int]:
    """Return (row_count, error_count) for a JSONL file."""
    rows = 0
    errors = 0
    for line in content.decode("utf-8", errors="replace").splitlines():
        line = line.strip()
        if not line:
            continue
        rows += 1
        try:
            json.loads(line)
        except json.JSONDecodeError:
            errors += 1
    return rows, errors


@router.get("/orgs/{org_id}/datasets", response_model=list[DatasetResponse])
async def list_datasets(
    org: Organization = Depends(get_org),
    db: AsyncSession = Depends(get_db),
) -> list[DatasetResponse]:
    result = await db.execute(
        sa.select(Dataset).where(Dataset.org_id == org.id).order_by(Dataset.created_at.desc())
    )
    datasets = result.scalars().all()
    return [DatasetResponse.model_validate(d) for d in datasets]


@router.post("/orgs/{org_id}/datasets", response_model=DatasetResponse, status_code=status.HTTP_201_CREATED)
async def upload_dataset(
    name: str = Form(...),
    format: str = Form(default="jsonl"),
    file: UploadFile = File(...),
    org: Organization = Depends(get_org),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DatasetResponse:
    if format not in _ALLOWED_FORMATS:
        raise HTTPException(status_code=400, detail=f"Unsupported format: {format}")

    content = await file.read()
    dataset_id = new_uuid()
    object_key = f"datasets/{org.id}/{dataset_id}/{file.filename}"

    # Upload to MinIO
    try:
        minio_upload(content, object_key, bucket_suffix="datasets", content_type="application/octet-stream")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Storage upload failed: {e}")

    # Validate
    row_count = None
    validation_errors = 0
    if format == "jsonl":
        row_count, validation_errors = _validate_jsonl(content)

    dataset = Dataset(
        id=dataset_id,
        org_id=org.id,
        name=name,
        format=format,
        size_bytes=len(content),
        row_count=row_count,
        validation_errors=validation_errors,
        storage_path=object_key,
        status="ready" if validation_errors == 0 else "error",
        created_by=current_user.id,
    )
    db.add(dataset)
    await db.flush()
    await db.refresh(dataset)
    return DatasetResponse.model_validate(dataset)


@router.get("/orgs/{org_id}/datasets/{dataset_id}", response_model=DatasetResponse)
async def get_dataset(
    dataset_id: str,
    org: Organization = Depends(get_org),
    db: AsyncSession = Depends(get_db),
) -> DatasetResponse:
    result = await db.execute(
        sa.select(Dataset).where(Dataset.id == dataset_id, Dataset.org_id == org.id)
    )
    dataset = result.scalar_one_or_none()
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found")
    return DatasetResponse.model_validate(dataset)


@router.delete("/orgs/{org_id}/datasets/{dataset_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_dataset(
    dataset_id: str,
    org: Organization = Depends(get_org),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(
        sa.select(Dataset).where(Dataset.id == dataset_id, Dataset.org_id == org.id)
    )
    dataset = result.scalar_one_or_none()
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found")
    await db.delete(dataset)


@router.get("/workspaces/{ws_id}/datasets", response_model=list[DatasetResponse])
async def list_workspace_datasets(
    ws: Workspace = Depends(get_workspace),
    db: AsyncSession = Depends(get_db),
) -> list[DatasetResponse]:
    result = await db.execute(
        sa.select(Dataset).where(Dataset.org_id == ws.org_id).order_by(Dataset.created_at.desc())
    )
    return [DatasetResponse.model_validate(d) for d in result.scalars().all()]
