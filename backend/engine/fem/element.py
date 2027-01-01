"""Stiffness of one cell, for a Young modulus of 1 and a side of 1. It grows with both.

A cell is a cube with a node at each corner. Corner m is at x = bit 0, y = bit 1, z = bit 2 of m, and
unknown 3m + d is its displacement along x, y or z. Strains are in the order xx, yy, zz, xy, yz, zx.
Nine inner modes let it bend: they are eliminated here, so the rest of the engine never sees them.
"""

from functools import cache

import numpy as np

CORNERS = np.array([[m & 1, m >> 1 & 1, m >> 2] for m in range(8)], dtype=np.float64)
SIGNS = np.array([[(-1) ** (a & b).bit_count() for b in range(8)] for a in range(8)], dtype=np.float64)
"""Sums and differences of the corners: row 0 is their sum, row 1 what changes along x, and so on."""
STRAIN_AXES = ((0, 0), (1, 1), (2, 2), (0, 1), (1, 2), (2, 0))
HOURGLASS = (3, 5, 6, 7)
"""Rows of SIGNS that are neither a move nor a uniform strain."""
REGULARISATION = 1e-6


def _deformations() -> np.ndarray:
    """What changes the shape of a cell: 6 mean strains, then 12 other ways. Rigid moves give exactly zero."""
    rows = []
    for d, axis in STRAIN_AXES:
        row = np.zeros((8, 3))
        row[:, d] -= SIGNS[1 << axis] / 4
        if d != axis:
            row[:, axis] -= SIGNS[1 << d] / 4
        rows.append(row)
    for mode in HOURGLASS:
        for d in range(3):
            row = np.zeros((8, 3))
            row[:, d] = SIGNS[mode]
            rows.append(row)
    return np.array(rows).reshape(18, 24)


DEFORMATIONS = _deformations()


def elasticity(poisson: float) -> np.ndarray:
    """Stress from strain, for a Young modulus of 1."""
    shear = 1 / (2 * (1 + poisson))
    matrix = np.diag([2 * shear] * 3 + [shear] * 3)
    matrix[:3, :3] += poisson / ((1 + poisson) * (1 - 2 * poisson))
    return matrix


def strain_matrix(gradients: np.ndarray) -> np.ndarray:
    """Strain from the displacements that go with some functions, given the gradient of each function."""
    matrix = np.zeros((6, len(gradients), 3))
    for row, (d, axis) in enumerate(STRAIN_AXES):
        matrix[row, :, d] += gradients[:, axis]
        if d != axis:
            matrix[row, :, axis] += gradients[:, d]
    return matrix.reshape(6, -1)


def corner_gradients(place: np.ndarray) -> np.ndarray:
    """How the influence of each corner changes around a place of the cell, from 0 to 1."""
    reach = np.where(CORNERS == 1, place, 1 - place)
    slope = 2 * CORNERS - 1
    return np.stack([slope[:, a] * reach[:, a - 2] * reach[:, a - 1] for a in range(3)], axis=1)


@cache
def _stiffness_by_moment(poisson: float) -> np.ndarray:
    """Stiffness over any matter: one matrix for each of its 27 moments, to be added up.

    Their unknowns are the 24 of the corners, then the 9 inner modes, twice: what varies with the place,
    and what does not, as these modes are centred on the matter.
    """
    parts: dict[tuple[int, int, int], np.ndarray] = {}

    def add(powers: tuple[int, int, int], column: int, gradients: np.ndarray) -> None:
        parts.setdefault(powers, np.zeros((6, 42)))[:, column : column + 3] += strain_matrix(gradients)

    slope = 2 * CORNERS - 1
    for m in range(8):
        for axis in range(3):
            others = [a for a in range(3) if a != axis]
            for choice in range(4):
                powers, value = [0, 0, 0], slope[m, axis]
                for position, a in enumerate(others):
                    is_linear = choice >> position & 1
                    powers[a] = is_linear
                    # The influence of a corner along an axis is x or 1 - x.
                    value *= slope[m, a] if is_linear else 1 - CORNERS[m, a]
                if value:
                    gradient = np.zeros((1, 3))
                    gradient[0, axis] = value
                    add((powers[0], powers[1], powers[2]), 3 * m, gradient)
    for axis in range(3):
        gradient = np.eye(3)[axis : axis + 1]
        add((int(axis == 0), int(axis == 1), int(axis == 2)), 24 + 3 * axis, gradient)
        add((0, 0, 0), 33 + 3 * axis, gradient)

    law = elasticity(poisson)
    matrices = np.zeros((27, 42, 42))
    for first, one in parts.items():
        for second, other in parts.items():
            a, b, c = (p + q for p, q in zip(first, second, strict=True))
            matrices[9 * a + 3 * b + c] += one.T @ law @ other
    return matrices


def _stiffness(moments: np.ndarray, poisson: float) -> np.ndarray:
    """24 x 24 matrices of cells whose matter has these moments, without their inner modes."""
    whole = np.tensordot(moments, _stiffness_by_moment(poisson), axes=1)
    centre = matter_centre(moments)
    modes = np.zeros((len(moments), 42, 9))
    for mode in range(9):
        modes[:, 24 + mode, mode] = 1
        modes[:, 33 + mode, mode] = -centre[:, mode // 3]
    towards = whole @ modes
    coupling = towards[:, :24]
    inner = modes.transpose(0, 2, 1) @ towards
    trace = np.trace(inner, axis1=1, axis2=2)
    inner += REGULARISATION * trace[:, None, None] * np.eye(9)  # matter as thin as a sheet
    matrices = whole[:, :24, :24] - coupling @ np.linalg.solve(inner, coupling.transpose(0, 2, 1))
    return np.asarray((matrices + matrices.transpose(0, 2, 1)) / 2)


def matter_centre(moments: np.ndarray) -> np.ndarray:
    """Centre of the matter of each cell, from 0 to 1 along x, y and z."""
    return np.asarray(moments[:, [9, 3, 1]] / moments[:, :1])


@cache
def cube_stiffness(poisson: float) -> np.ndarray:
    full = [1 / ((a + 1) * (b + 1) * (c + 1)) for a in range(3) for b in range(3) for c in range(3)]
    return np.asarray(_stiffness(np.array([full]), poisson)[0])


def cube_blocks(poisson: float) -> np.ndarray:
    """The same matrix once seen through SIGNS: eight blocks of 3 x 3, and nothing else.

    Block c links the displacements along d of the rows c ^ (1 << d) of SIGNS.
    """
    change = np.kron(SIGNS, np.eye(3)) / 8
    seen = change @ cube_stiffness(poisson) @ change.T
    blocks = np.zeros((8, 3, 3))
    for c in range(8):
        rows = [3 * (c ^ 1 << d) + d for d in range(3)]
        blocks[c] = seen[np.ix_(rows, rows)]
    return blocks


def cut_stiffness(moments: np.ndarray, poisson: float, backing: float) -> np.ndarray:
    """18 x 18 matrices of cut cells, on their DEFORMATIONS.

    Single precision is then enough: no rounding can make a rigid move cost anything. `backing` is the
    share of a full cell lent to the empty part, which would leave some corners loose.
    """
    inverse = np.linalg.pinv(DEFORMATIONS)
    full = inverse.T @ cube_stiffness(poisson) @ inverse
    matrices = inverse.T @ _stiffness(moments, poisson) @ inverse
    backed: np.ndarray = matrices + backing * (1 - moments[:, :1, None]) * full
    return backed.astype(np.float32)
