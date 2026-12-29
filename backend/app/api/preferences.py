from fastapi import APIRouter

from app.api.dependencies import AppSettings
from app.schemas.preferences import Preferences
from app.services import preferences as service

router = APIRouter(prefix="/preferences", tags=["preferences"])


@router.get("")
def read_preferences(settings: AppSettings) -> Preferences:
    return service.read_preferences(settings)


@router.put("")
def save_preferences(preferences: Preferences, settings: AppSettings) -> Preferences:
    return service.save_preferences(settings, preferences)
