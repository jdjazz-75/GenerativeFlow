"""Problems whose answer is known from theory: the proof that the computation can be trusted.

The tests and the panel « About » run these same cases, through the same chain as the parts of the user.
None of their sizes falls on the grid, and they are turned away from its axes, as real parts are.
"""

import math
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from typing import Any

import numpy as np
from manifold3d import Manifold

from engine.fem.simulation import Hold, Push, Response, Simulation
from engine.fem.stress import von_mises
from engine.geometry.sampling import Patch, flat_patch, spread
from engine.material import Material
from engine.progress import EngineError, RunContext

type Turn = tuple[float, float, float]
"""Around x, then y, then z, in degrees."""

TOLERANCES = {
    "beam_deflection": 5.0,
    "beam_stress": 5.0,
    "bar_elongation": 2.0,
    "hole_stress": 5.0,
    "reactions": 0.1,
}
"""In percent, by code, in the order of the report."""
UNITS = {
    "beam_deflection": "mm",
    "beam_stress": "MPa",
    "bar_elongation": "mm",
    "hole_stress": "MPa",
    "reactions": "N",
}

PLASTIC = Material(young_mpa=2000, poisson=0.35)
BEAM_LENGTH, BEAM_WIDTH, BEAM_THICKNESS = 100.0, 12.0, 10.0
BAR_LENGTH, BAR_THICKNESS = 80.0, 8.0
HOLE_DIAMETER, PLATE_WIDTH, PLATE_LENGTH, PLATE_THICKNESS = 10.0, 50.0, 120.0, 2.5

TURNED: Turn = (8, 5, 11)
FINE_MM = 0.6
"""From 30 000 to 80 000 cells each: as in a real analysis."""


@dataclass(frozen=True, slots=True)
class Check:
    code: str
    expected: float
    computed: float | None = None
    """None, like the error, when the computation gives no answer."""
    error_percent: float | None = None

    @property
    def gap(self) -> float:
        """Whatever its sign. Nothing is worse than no answer."""
        return math.inf if self.error_percent is None else abs(self.error_percent)

    @property
    def is_passed(self) -> bool:
        return self.gap <= TOLERANCES[self.code]


@dataclass(frozen=True, slots=True)
class Trial:
    checks: list[Check]
    response: Response | None
    """None when the computation gives no answer, or one that does not balance the forces."""


def verify(ctx: RunContext) -> dict[str, Any]:
    """Run every case. The result is not an error when one of them fails: it is the answer."""
    cases: list[Callable[..., Trial]] = [beam, bar, drilled_plate]
    checks: dict[str, Check] = {}
    speed = None
    for number, case in enumerate(cases):
        trial = case(FINE_MM, TURNED, ctx.part(number / len(cases), (number + 1) / len(cases)))
        speed = trial.response.speed if trial.response else speed
        for check in trial.checks:
            known = checks.get(check.code)
            if known is None or check.gap > known.gap:
                checks[check.code] = check
    return {"checks": [_described(checks[code]) for code in TOLERANCES], "speed": speed}


def _described(check: Check) -> dict[str, Any]:
    return {
        "code": check.code,
        "unit": UNITS[check.code],
        "expected": check.expected,
        "computed": check.computed,
        "error_percent": check.error_percent,
        "tolerance_percent": TOLERANCES[check.code],
        "is_passed": check.is_passed,
    }


def beam(cell_mm: float, turn: Turn, ctx: RunContext | None = None) -> Trial:
    """Fixed by one end, pushed down at the other."""
    length, width, thickness, force = BEAM_LENGTH, BEAM_WIDTH, BEAM_THICKNESS, 20.0
    specimen = _Specimen(Manifold.cube((length, width, thickness)), turn)
    down, end = specimen.turned(np.array([0, 0, -force])), specimen.side(0, length)
    middle = specimen.turned(np.array([[length / 2, width / 2, thickness]]))
    upwards = specimen.turned(np.array([[0, 0, 1.0]]))
    expected = {
        "beam_deflection": beam_deflection(
            force, length, width, thickness, PLASTIC.young_mpa, PLASTIC.poisson
        ),
        "beam_stress": force * length / 2 * (thickness / 2) / (width * thickness**3 / 12),
    }

    def computed(response: Response) -> dict[str, float]:
        return {
            "beam_deflection": _mean_move(response, end, down),
            "beam_stress": float(von_mises(response.stress_at(middle, upwards))[0]),
        }

    return specimen.trial(cell_mm, [Hold(specimen.side(0, 0))], Push(end, down), expected, computed, ctx)


def bar(cell_mm: float, turn: Turn, ctx: RunContext | None = None) -> Trial:
    """Pulled by one end. Its other supports let it get thinner."""
    force = 300.0
    specimen = _Specimen(Manifold.cube((BAR_LENGTH, BAR_THICKNESS, BAR_THICKNESS)), turn)
    pull, end = specimen.turned(np.array([force, 0, 0])), specimen.side(0, BAR_LENGTH)
    holds = [Hold(specimen.side(axis, 0), is_sliding=True) for axis in range(3)]
    expected = {"bar_elongation": force * BAR_LENGTH / (PLASTIC.young_mpa * BAR_THICKNESS**2)}

    def computed(response: Response) -> dict[str, float]:
        return {"bar_elongation": _mean_move(response, end, pull)}

    return specimen.trial(cell_mm, holds, Push(end, pull), expected, computed, ctx)


def drilled_plate(cell_mm: float, turn: Turn, ctx: RunContext | None = None) -> Trial:
    """A plate with a hole in its middle, fixed by one end and pulled by the other.

    The whole plate, and not the quarter that its symmetry allows: the stress would be read on a support,
    where it is not reliable.
    """
    length, width, radius, force = PLATE_LENGTH, PLATE_WIDTH, HOLE_DIAMETER / 2, 1200.0
    hole = Manifold.cylinder(3 * PLATE_THICKNESS, radius, radius, 256)
    hole = hole.translate((length / 2, width / 2, -PLATE_THICKNESS))
    specimen = _Specimen(Manifold.cube((length, width, PLATE_THICKNESS)) - hole, turn)
    pull, end = specimen.turned(np.array([force, 0, 0])), specimen.side(0, length)
    # The theory is for a sheet: take the mean through the thickness, on both sides of the hole.
    heights = np.tile((np.arange(8) + 0.5) / 8 * PLATE_THICKNESS, 2)
    outwards = np.repeat([1.0, -1.0], 8)
    edge = np.stack([0 * heights + length / 2, width / 2 + outwards * radius, heights], axis=1)
    into_the_hole = np.stack([0 * outwards, -outwards, 0 * outwards], axis=1)
    far_away = force / (width * PLATE_THICKNESS)
    expected = {"hole_stress": hole_concentration(HOLE_DIAMETER / PLATE_WIDTH) * far_away}

    def computed(response: Response) -> dict[str, float]:
        stress = response.stress_at(specimen.turned(edge), specimen.turned(into_the_hole))
        return {"hole_stress": float(von_mises(stress).mean())}

    return specimen.trial(cell_mm, [Hold(specimen.side(0, 0))], Push(end, pull), expected, computed, ctx)


def beam_deflection(
    force: float, length: float, width: float, thickness: float, young: float, poisson: float
) -> float:
    """Timoshenko: bending, and shear with the factor of Cowper for a rectangle."""
    bending = force * length**3 / (3 * young * width * thickness**3 / 12)
    shear_factor = 10 * (1 + poisson) / (12 + 11 * poisson)
    shear = force * length / (shear_factor * young / (2 * (1 + poisson)) * width * thickness)
    return bending + shear


def hole_concentration(share: float) -> float:
    """Heywood: stress at the edge of a hole, compared with the one far away. `share` is of the width."""
    return (2 + (1 - share) ** 3) / (1 - share)


class _Specimen:
    """A solid turned away from the axes of the grid. Places are given as if it were not."""

    def __init__(self, solid: Manifold, turn: Turn) -> None:
        mesh = solid.to_mesh64()
        corners = np.asarray(mesh.vert_properties)[:, :3]
        self._straight = corners[np.asarray(mesh.tri_verts).astype(np.int64)]
        x, y, z = np.radians(turn)
        around_x = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]])
        around_y = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
        around_z = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]])
        self._turn = around_z @ around_y @ around_x

    def turned(self, vectors: np.ndarray) -> np.ndarray:
        turned: np.ndarray = vectors @ self._turn.T
        return turned

    def side(self, axis: int, at: float) -> Patch:
        """The flat side at a place along x, y or z."""
        is_there = (abs(self._straight[:, :, axis] - at) < 1e-6).all(axis=1)
        return flat_patch(self.turned(self._straight[is_there]))

    def trial(
        self,
        cell_mm: float,
        holds: list[Hold],
        push: Push,
        expected: Mapping[str, float],
        computed: Callable[[Response], Mapping[str, float]],
        ctx: RunContext | None,
    ) -> Trial:
        """Values by code, from theory and from the computation. Each case also checks its reactions."""
        ctx = ctx or RunContext()
        force = float(np.linalg.norm(push.force))
        triangles = self.turned(self._straight)
        unknown = [Check(code, value) for code, value in expected.items()]
        try:
            simulation = Simulation(triangles, cell_mm, PLASTIC, holds, ctx.part(0, 0.3))
            response = simulation.respond([push], ctx.part(0.3, 1))
        except EngineError:  # these problems have an answer: the engine is wrong, not the part
            return Trial([*unknown, Check("reactions", force)], None)
        # The gap counts directions and moments too, which the length of the reaction does not show.
        reaction = float(np.linalg.norm(response.balance.reaction))
        reactions = Check("reactions", force, reaction, 100 * response.balance.error)
        if not reactions.is_passed:  # the other values might look right: they mean nothing
            return Trial([*unknown, reactions], None)
        found = computed(response)
        checks = [
            Check(code, value, found[code], 100 * (found[code] - value) / value)
            for code, value in expected.items()
        ]
        return Trial([*checks, reactions], response)


def _mean_move(response: Response, patch: Patch, force: np.ndarray) -> float:
    """How far a side went, in the direction of the force."""
    samples = spread(patch, 1)
    moves = response.displacement_at(samples.points) @ force / np.linalg.norm(force)
    return float(np.average(moves, weights=samples.areas))
