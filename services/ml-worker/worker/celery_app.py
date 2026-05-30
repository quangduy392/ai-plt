from __future__ import annotations

import os

from celery import Celery

BROKER_URL = os.environ.get("CELERY_BROKER_URL", "redis://localhost:6379/1")
RESULT_BACKEND = os.environ.get("CELERY_RESULT_BACKEND", "redis://localhost:6379/2")

celery_app = Celery("ai-platform-worker")
celery_app.config_from_object({
    "broker_url": BROKER_URL,
    "result_backend": RESULT_BACKEND,
    "task_serializer": "json",
    "result_serializer": "json",
    "accept_content": ["json"],
    "task_track_started": True,
    "task_routes": {
        "worker.tasks.document_processing.*": {"queue": "document"},
        "worker.tasks.model_management.*": {"queue": "model"},
        "worker.tasks.sync.*": {"queue": "sync"},
    },
})

# Auto-discover tasks
celery_app.autodiscover_tasks(["worker.tasks"])
