"""Language, theme and panels. They belong to the installation: the browser would lose them with the port."""

import json
import logging
import threading

from pydantic import ValidationError

from app.core.config import Settings
from app.core.files import write_atomically
from app.schemas.preferences import ForceUnit, Language, PanelLayout, Preferences, Theme

logger = logging.getLogger(__name__)

FILE_NAME = "preferences.json"
DEFAULTS = Preferences(
    language=Language.FRENCH,
    theme=Theme.LIGHT,
    left_panel=PanelLayout(width=260, collapsed=False),
    right_panel=PanelLayout(width=300, collapsed=False),
    force_unit=ForceUnit.KILOGRAM,  # a mistake then gives a part that is too strong, not too weak
)

# Windows refuses to replace a file while another request reads it.
_file_access = threading.Lock()


def read_preferences(settings: Settings) -> Preferences:
    path = settings.data_dir / FILE_NAME
    try:
        with _file_access:
            saved = json.loads(path.read_text(encoding="utf-8"))
        # A version that adds a preference must not lose the others.
        return Preferences.model_validate(DEFAULTS.model_dump() | saved)
    except FileNotFoundError:
        return DEFAULTS
    except (OSError, ValueError, TypeError, ValidationError) as error:
        logger.warning("%s cannot be used, default values: %s", path, error)
        return DEFAULTS


def save_preferences(settings: Settings, preferences: Preferences) -> Preferences:
    with _file_access:
        write_atomically(settings.data_dir / FILE_NAME, preferences.model_dump_json(indent=2))
    return preferences
