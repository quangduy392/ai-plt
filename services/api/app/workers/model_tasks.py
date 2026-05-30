from __future__ import annotations

import httpx

from app.workers.celery_app import celery_app


@celery_app.task(name="app.workers.model_tasks.import_model", bind=True, max_retries=2)
def import_model(self, model_id: str, source_id: str):
    """Download model weights from HuggingFace and update status."""
    from app.core.config import settings

    api_base = settings.API_INTERNAL_URL

    def update_model(status: str, **kwargs):
        try:
            httpx.patch(
                f"{api_base}/internal/models/{model_id}",
                json={"status": status, **kwargs},
                timeout=10,
            )
        except Exception:
            pass

    try:
        # In a real implementation this would trigger a K8s Job or
        # download from HuggingFace Hub using huggingface_hub.
        # Here we mark it as ready to simulate success.
        update_model("ready")
        return {"model_id": model_id, "status": "ready"}
    except Exception as exc:
        update_model("failed", error_message=str(exc))
        raise self.retry(exc=exc, countdown=120)


@celery_app.task(name="app.workers.model_tasks.deploy_endpoint", bind=True, max_retries=2)
def deploy_endpoint(self, endpoint_id: str):
    """Create a K8s deployment for the inference endpoint."""
    from app.core.config import settings

    api_base = settings.API_INTERNAL_URL

    try:
        # In production: create K8s Deployment + Service via kubernetes client
        # and update the endpoint URL once the pod is ready.
        # Here we simulate by marking as running.
        httpx.patch(
            f"{api_base}/internal/endpoints/{endpoint_id}",
            json={"status": "running", "url": f"http://vllm-{endpoint_id[:8]}:8001/v1"},
            timeout=10,
        )
        return {"endpoint_id": endpoint_id, "status": "running"}
    except Exception as exc:
        raise self.retry(exc=exc, countdown=60)


@celery_app.task(name="app.workers.model_tasks.undeploy_endpoint", bind=True, max_retries=2)
def undeploy_endpoint(self, endpoint_id: str):
    """Remove K8s resources for an inference endpoint."""
    from app.core.config import settings

    api_base = settings.API_INTERNAL_URL

    try:
        # In production: delete K8s Deployment + Service
        httpx.patch(
            f"{api_base}/internal/endpoints/{endpoint_id}",
            json={"status": "terminated"},
            timeout=10,
        )
        return {"endpoint_id": endpoint_id, "status": "terminated"}
    except Exception as exc:
        raise self.retry(exc=exc, countdown=30)
