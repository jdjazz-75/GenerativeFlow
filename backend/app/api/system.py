from fastapi import APIRouter

from app.api.dependencies import AppSettings
from app.schemas.system import SystemInfo
from app.services.system_info import open_log_folder, read_system_info

router = APIRouter(prefix="/system", tags=["system"])


@router.get("")
def read_system(settings: AppSettings) -> SystemInfo:
    return read_system_info(settings)


@router.post("/open-logs", status_code=204)
def open_logs(settings: AppSettings) -> None:
    open_log_folder(settings)
