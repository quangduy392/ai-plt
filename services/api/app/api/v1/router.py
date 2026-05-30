from fastapi import APIRouter

from .auth import router as auth_router
from .orgs import router as orgs_router
from .models import router as models_router
from .inference import router as inference_router
from .datasets import router as datasets_router
from .fine_tuning import router as fine_tuning_router
from .knowledge_bases import router as kb_router
from .apps import router as apps_router
from .conversations import router as conv_router
from .admin import router as admin_router

api_router = APIRouter()
api_router.include_router(auth_router, prefix="/auth", tags=["Authentication"])
api_router.include_router(orgs_router, prefix="/orgs", tags=["Organizations"])
api_router.include_router(models_router, tags=["Models"])
api_router.include_router(inference_router, tags=["Inference"])
api_router.include_router(datasets_router, tags=["Datasets"])
api_router.include_router(fine_tuning_router, tags=["Fine-tuning"])
api_router.include_router(kb_router, tags=["Knowledge Base"])
api_router.include_router(apps_router, tags=["Apps"])
api_router.include_router(conv_router, tags=["Conversations"])
api_router.include_router(admin_router, prefix="/admin", tags=["Admin"])
