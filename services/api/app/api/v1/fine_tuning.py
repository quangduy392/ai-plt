from __future__ import annotations

import sqlalchemy as sa
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.dependencies.auth import get_current_user
from pydantic import BaseModel

from app.dependencies.tenant import get_org, get_workspace
from app.models.base import new_uuid
from app.models.dataset import Dataset
from app.models.fine_tuning import FineTuningJob
from app.models.model import AIModel
from app.models.org import Organization, Workspace
from app.models.user import User
from app.schemas.fine_tuning import FineTuningJobCreate, FineTuningJobResponse


class _WsJobHyperparams(BaseModel):
    epochs: int = 3
    learning_rate: float = 2e-4
    batch_size: int = 8
    lora_rank: int = 16
    lora_alpha: int = 32


class _WsJobCreate(BaseModel):
    name: str
    base_model_id: str
    dataset_id: str
    hyperparameters: _WsJobHyperparams = _WsJobHyperparams()

router = APIRouter()


@router.get("/orgs/{org_id}/fine-tuning/jobs", response_model=list[FineTuningJobResponse])
async def list_jobs(
    org: Organization = Depends(get_org),
    db: AsyncSession = Depends(get_db),
) -> list[FineTuningJobResponse]:
    result = await db.execute(
        sa.select(FineTuningJob)
        .where(FineTuningJob.org_id == org.id)
        .order_by(FineTuningJob.created_at.desc())
    )
    jobs = result.scalars().all()
    return [FineTuningJobResponse.model_validate(j) for j in jobs]


@router.post("/orgs/{org_id}/fine-tuning/jobs", response_model=FineTuningJobResponse, status_code=status.HTTP_202_ACCEPTED)
async def create_job(
    body: FineTuningJobCreate,
    org: Organization = Depends(get_org),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FineTuningJobResponse:
    # Validate base model
    model_result = await db.execute(
        sa.select(AIModel).where(
            AIModel.id == body.base_model_id,
            sa.or_(AIModel.org_id == org.id, AIModel.org_id.is_(None)),
        )
    )
    base_model = model_result.scalar_one_or_none()
    if not base_model:
        raise HTTPException(status_code=404, detail="Base model not found")

    # Validate dataset
    dataset_result = await db.execute(
        sa.select(Dataset).where(Dataset.id == body.dataset_id, Dataset.org_id == org.id)
    )
    dataset = dataset_result.scalar_one_or_none()
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found")
    if dataset.status not in ("ready",):
        raise HTTPException(status_code=409, detail="Dataset is not ready")

    job = FineTuningJob(
        id=new_uuid(),
        org_id=org.id,
        base_model_id=body.base_model_id,
        output_model_name=body.output_model_name,
        dataset_id=body.dataset_id,
        config=body.config.model_dump(),
        status="queued",
        created_by=current_user.id,
    )
    db.add(job)
    await db.flush()
    await db.refresh(job)

    # Dispatch to Celery
    try:
        from app.workers.fine_tuning_tasks import submit_fine_tuning_job
        submit_fine_tuning_job.delay(job.id)
    except Exception:
        pass

    return FineTuningJobResponse.model_validate(job)


@router.get("/orgs/{org_id}/fine-tuning/jobs/{job_id}", response_model=FineTuningJobResponse)
async def get_job(
    job_id: str,
    org: Organization = Depends(get_org),
    db: AsyncSession = Depends(get_db),
) -> FineTuningJobResponse:
    result = await db.execute(
        sa.select(FineTuningJob).where(FineTuningJob.id == job_id, FineTuningJob.org_id == org.id)
    )
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return FineTuningJobResponse.model_validate(job)


@router.delete("/orgs/{org_id}/fine-tuning/jobs/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_job(
    job_id: str,
    org: Organization = Depends(get_org),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(
        sa.select(FineTuningJob).where(FineTuningJob.id == job_id, FineTuningJob.org_id == org.id)
    )
    job = result.scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.status in ("completed", "failed", "cancelled"):
        raise HTTPException(status_code=409, detail=f"Cannot cancel a job in '{job.status}' state")

    job.status = "cancelled"
    db.add(job)


@router.get("/workspaces/{ws_id}/fine-tuning/jobs", response_model=list[FineTuningJobResponse])
async def list_workspace_jobs(
    ws: Workspace = Depends(get_workspace),
    db: AsyncSession = Depends(get_db),
) -> list[FineTuningJobResponse]:
    result = await db.execute(
        sa.select(FineTuningJob)
        .where(FineTuningJob.org_id == ws.org_id)
        .order_by(FineTuningJob.created_at.desc())
    )
    return [FineTuningJobResponse.model_validate(j) for j in result.scalars().all()]


@router.post("/workspaces/{ws_id}/fine-tuning/jobs", response_model=FineTuningJobResponse, status_code=status.HTTP_202_ACCEPTED)
async def create_workspace_job(
    body: _WsJobCreate,
    ws: Workspace = Depends(get_workspace),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FineTuningJobResponse:
    hp = body.hyperparameters
    job = FineTuningJob(
        id=new_uuid(),
        org_id=ws.org_id,
        output_model_name=body.name,
        base_model_id=body.base_model_id,
        dataset_id=body.dataset_id,
        config={
            "method": "lora",
            "epochs": hp.epochs,
            "learning_rate": hp.learning_rate,
            "batch_size": hp.batch_size,
            "lora_r": hp.lora_rank,
            "lora_alpha": hp.lora_alpha,
        },
        status="queued",
        created_by=current_user.id,
    )
    db.add(job)
    await db.flush()
    await db.refresh(job)
    return FineTuningJobResponse.model_validate(job)
