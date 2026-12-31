"""The materials that every project can use."""

from fastapi import APIRouter

from app.api.dependencies import AppSettings
from app.schemas.material import MaterialChange, MaterialLibrary, MaterialName
from app.services import materials as service

router = APIRouter(prefix="/materials", tags=["materials"])


@router.get("")
def read_materials(settings: AppSettings) -> MaterialLibrary:
    return service.read_library(settings)


@router.put("")
def save_material(change: MaterialChange, settings: AppSettings) -> MaterialLibrary:
    return service.save_material(settings, change)


@router.post("/delete")
def delete_material(material: MaterialName, settings: AppSettings) -> MaterialLibrary:
    return service.delete_material(settings, material.name)


@router.post("/reset")
def reset_material(material: MaterialName, settings: AppSettings) -> MaterialLibrary:
    return service.reset_material(settings, material.name)
