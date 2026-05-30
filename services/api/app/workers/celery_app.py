from celery import Celery
from app.core.config import settings

celery_app = Celery("ai-platform")
celery_app.config_from_object({
    "broker_url": settings.CELERY_BROKER_URL,
    "result_backend": settings.CELERY_RESULT_BACKEND,
    "task_serializer": "json",
    "result_serializer": "json",
    "accept_content": ["json"],
    "task_track_started": True,
    "task_routes": {
        "app.workers.document_tasks.*": {"queue": "document"},
        "app.workers.model_tasks.*": {"queue": "model"},
        "app.workers.fine_tuning_tasks.*": {"queue": "training"},
        "app.workers.sync_tasks.*": {"queue": "sync"},
    },
})
