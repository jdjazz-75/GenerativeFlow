"""How fast this PC computes, to say beforehand how long a computation will take."""

import json
from collections.abc import Mapping
from datetime import UTC, datetime

from app.core.config import Settings
from app.core.files import write_atomically

FILE_NAME = "speed.json"
FEWEST_CELLS = 20_000
"""With fewer, the time goes elsewhere than in the computation."""


def keep_speed(settings: Settings, speed: Mapping[str, float]) -> None:
    if speed["cells"] < FEWEST_CELLS:
        return
    content = {**speed, "date": datetime.now(UTC).isoformat()}
    write_atomically(settings.data_dir / FILE_NAME, json.dumps(content, indent=2))
