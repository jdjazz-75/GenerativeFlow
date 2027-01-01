"""What the application does with studies by itself: everything else comes from the interface."""

import uuid

from app.schemas.material import Material
from app.schemas.study import MAX_MM, BoxObstacle, CylinderObstacle, LoadCase, Obstacle, Study


def first_study(material: Material) -> Study:
    case = LoadCase(id=uuid.uuid4().hex, number=1)
    return Study(id=uuid.uuid4().hex, number=1, material=material, load_cases=[case])


def rescaled(study: Study, factor: float) -> Study:
    """The same study once the part has changed its size. All the rest is attached to faces."""
    return study.model_copy(update={"obstacles": [_rescaled(one, factor) for one in study.obstacles]})


def _rescaled(obstacle: Obstacle, factor: float) -> Obstacle:
    def scale(length: float) -> float:
        return max(-MAX_MM, min(MAX_MM, length * factor))  # otherwise the project could not be read again

    match obstacle:
        case CylinderObstacle():
            lengths = ("offset_mm", "diameter_mm", "length_mm")
            return obstacle.model_copy(update={name: scale(getattr(obstacle, name)) for name in lengths})
        case BoxObstacle():
            return obstacle.model_copy(
                update={name: tuple(map(scale, getattr(obstacle, name))) for name in ("center_mm", "size_mm")}
            )
