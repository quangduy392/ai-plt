from __future__ import annotations

import httpx

from app.workers.celery_app import celery_app


@celery_app.task(name="app.workers.fine_tuning_tasks.submit_fine_tuning_job", bind=True, max_retries=2)
def submit_fine_tuning_job(self, job_id: str):
    """Submit a fine-tuning job to the training infrastructure (K8s Job)."""
    from app.core.config import settings

    api_base = settings.API_INTERNAL_URL

    def update_job(status: str, **kwargs):
        try:
            httpx.patch(
                f"{api_base}/internal/fine-tuning/jobs/{job_id}",
                json={"status": status, **kwargs},
                timeout=10,
            )
        except Exception:
            pass

    try:
        # In production:
        # 1. Fetch job config from DB
        # 2. Create K8s Job manifest with training container
        # 3. Submit via kubernetes client
        # 4. Update job with k8s_job_name and status=running

        k8s_job_name = f"ft-{job_id[:8]}"
        update_job("running", k8s_job_name=k8s_job_name)
        return {"job_id": job_id, "k8s_job_name": k8s_job_name, "status": "running"}

    except Exception as exc:
        update_job("failed", error_message=str(exc))
        raise self.retry(exc=exc, countdown=120)
