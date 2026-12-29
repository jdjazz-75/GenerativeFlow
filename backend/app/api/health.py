from fastapi import APIRouter

from app.api.dependencies import InstanceId
from app.core.config import app_version
from app.schemas.common import Health

router = APIRouter(tags=["health"])

APP_NAME = "generativeflow"


@router.get("/health")
async def health(instance_id: InstanceId) -> Health:
    return Health(app=APP_NAME, version=app_version(), instance_id=instance_id)
