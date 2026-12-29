from enum import StrEnum

from pydantic import BaseModel, Field


class Language(StrEnum):
    FRENCH = "fr"
    ENGLISH = "en"


class Theme(StrEnum):
    LIGHT = "light"
    DARK = "dark"
    SYSTEM = "system"


class PanelLayout(BaseModel):
    width: int = Field(ge=200, le=480)
    """In pixels. Kept while the panel is collapsed, to open it again as it was."""
    collapsed: bool


class Preferences(BaseModel):
    language: Language
    theme: Theme
    left_panel: PanelLayout
    right_panel: PanelLayout
