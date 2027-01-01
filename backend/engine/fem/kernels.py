"""The loops of the computation, compiled by Numba. No rule of mechanics here: only sums over cells and nodes.

Displacements and forces are arrays [d, z, y, x], where d is x, y or z: one value per node, and one more
node than cells along each axis. Cells are (k, j, i). When cells that share nodes add to the same array,
they are sorted by colour: two cells of a colour have no node in common, and can be done at the same time.
"""

import numpy as np
from numba import prange

from engine.compiled import compiled, parallel

# Products by the stiffness


def live_ranges(share: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """First and last cells with matter of each row along x: most of a grid is often empty."""
    live = share > 0
    some = live.any(axis=2)
    first = np.where(some, live.argmax(axis=2), 0)
    last = np.where(some, share.shape[2] - live[:, :, ::-1].argmax(axis=2), 0)
    return first.astype(np.int64), last.astype(np.int64)


@parallel
def add_full_cells(
    field: np.ndarray,
    share: np.ndarray,
    blocks: np.ndarray,
    first: np.ndarray,
    last: np.ndarray,
    out: np.ndarray,
) -> None:
    """Forces of the cells that are whole cubes, more or less stiff. Whatever was in `out` is lost.

    Done row by row along x, so that the processor handles several cells at once. Sums and differences of
    the corners turn the matrix of a cube into 8 blocks of 3 x 3: see `element.cube_blocks`.
    """
    nz, ny, _nx = share.shape
    for k in prange(nz + 1):
        out[:, k] = 0.0
    for colour in range(4):
        odd_j, odd_k = colour & 1, colour >> 1
        rows_j, rows_k = (ny - odd_j + 1) // 2, (nz - odd_k + 1) // 2
        for row in prange(rows_j * rows_k):
            k, j = 2 * (row // rows_j) + odd_k, 2 * (row % rows_j) + odd_j
            low, high = first[k, j], last[k, j]
            n = high - low
            if n <= 0:
                continue
            corner = np.empty((8, 3, n))
            for m in range(8):
                for d in range(3):
                    line = field[d, k + (m >> 2), j + (m >> 1 & 1)]
                    start = low + (m & 1)
                    for i in range(n):
                        corner[m, d, i] = line[start + i]
            _mix_rows(corner, n)
            for c in range(8):
                x, y, z = corner[c ^ 1, 0], corner[c ^ 2, 1], corner[c ^ 4, 2]
                b = blocks[c]
                for i in range(n):
                    s = share[k, j, low + i]
                    a0, a1, a2 = x[i], y[i], z[i]
                    x[i] = s * (b[0, 0] * a0 + b[0, 1] * a1 + b[0, 2] * a2)
                    y[i] = s * (b[1, 0] * a0 + b[1, 1] * a1 + b[1, 2] * a2)
                    z[i] = s * (b[2, 0] * a0 + b[2, 1] * a1 + b[2, 2] * a2)
            _mix_rows(corner, n)
            for m in range(8):
                for d in range(3):
                    line = out[d, k + (m >> 2), j + (m >> 1 & 1)]
                    start = low + (m & 1)
                    for i in range(n):
                        line[start + i] += corner[m, d, i]


@compiled
def _mix_rows(corner: np.ndarray, n: int) -> None:
    """Sums and differences along x, y, then z, for a whole row of cells."""
    for bit in (1, 2, 4):
        for m in range(8):
            if m & bit:
                continue
            for d in range(3):
                near, far = corner[m, d], corner[m | bit, d]
                for i in range(n):
                    a, b = near[i], far[i]
                    near[i], far[i] = a + b, a - b


@compiled
def _mix(corner: np.ndarray) -> None:
    for bit in (1, 2, 4):
        for m in range(8):
            if m & bit:
                continue
            for d in range(3):
                a, b = corner[m, d], corner[m | bit, d]
                corner[m, d], corner[m | bit, d] = a + b, a - b


@parallel
def add_cut_cells(
    field: np.ndarray, places: np.ndarray, starts: np.ndarray, stiffness: np.ndarray, out: np.ndarray
) -> None:
    """Forces of the cells that the surface goes through: 18 x 18 matrices on `element.DEFORMATIONS`."""
    for colour in range(8):
        for cell in prange(starts[colour], starts[colour + 1]):
            k, j, i = places[cell]
            corner, change, force = np.empty((8, 3)), np.empty(18), np.zeros(18)
            for m in range(8):
                for d in range(3):
                    corner[m, d] = field[d, k + (m >> 2), j + (m >> 1 & 1), i + (m & 1)]
            _mix(corner)
            for d in range(3):
                change[d] = -corner[1 << d, d] / 4
                e = (d + 1) % 3
                change[3 + d] = -(corner[1 << e, d] + corner[1 << d, e]) / 4
                change[6 + d], change[9 + d] = corner[3, d], corner[5, d]
                change[12 + d], change[15 + d] = corner[6, d], corner[7, d]
            matrix = stiffness[cell]
            for a in range(18):
                total = 0.0
                for b in range(18):
                    total += matrix[a, b] * change[b]
                force[a] = total
            corner[0] = 0
            for d in range(3):
                e, f = (d + 1) % 3, (d + 2) % 3
                corner[1 << d, d] = -force[d] / 4
                corner[1 << e, d] = -force[3 + d] / 4
                corner[1 << f, d] = -force[3 + f] / 4
                corner[3, d], corner[5, d] = force[6 + d], force[9 + d]
                corner[6, d], corner[7, d] = force[12 + d], force[15 + d]
            _mix(corner)
            for m in range(8):
                for d in range(3):
                    out[d, k + (m >> 2), j + (m >> 1 & 1), i + (m & 1)] += corner[m, d]


@parallel
def add_own_cells(
    field: np.ndarray, places: np.ndarray, starts: np.ndarray, matrices: np.ndarray, out: np.ndarray
) -> None:
    """Product by a 24 x 24 matrix per cell: the springs of the supports, or the smoothing below them."""
    for colour in range(8):
        for cell in prange(starts[colour], starts[colour + 1]):
            k, j, i = places[cell]
            matrix, known = matrices[cell], np.empty(24)
            for m in range(8):
                for d in range(3):
                    known[3 * m + d] = field[d, k + (m >> 2), j + (m >> 1 & 1), i + (m & 1)]
            for m in range(8):
                for d in range(3):
                    total = 0.0
                    for b in range(24):
                        total += matrix[3 * m + d, b] * known[b]
                    out[d, k + (m >> 2), j + (m >> 1 & 1), i + (m & 1)] += total


# From one grid to the next


@parallel
def restrict(fine: np.ndarray, coarse: np.ndarray) -> None:
    """Gather the forces of a grid on the one whose cells are twice as large: transpose of the next one."""
    _, nz, ny, nx = coarse.shape
    _, fine_z, fine_y, fine_x = fine.shape
    for plane in prange(3 * nz):
        d, k = plane // nz, plane % nz
        for j in range(ny):
            line = coarse[d, k, j]
            line[:] = 0.0
            for kk in range(max(2 * k - 1, 0), min(2 * k + 2, fine_z)):
                for jj in range(max(2 * j - 1, 0), min(2 * j + 2, fine_y)):
                    weight = (1.0 if kk == 2 * k else 0.5) * (1.0 if jj == 2 * j else 0.5)
                    source = fine[d, kk, jj]
                    line[0] += weight * (source[0] + 0.5 * source[1])
                    for i in range(1, nx - 1):
                        line[i] += weight * (source[2 * i] + 0.5 * (source[2 * i - 1] + source[2 * i + 1]))
                    line[nx - 1] += weight * (source[fine_x - 1] + 0.5 * source[fine_x - 2])


@parallel
def add_interpolated(coarse: np.ndarray, live: np.ndarray, out: np.ndarray) -> None:
    """Add the displacements of the coarse grid to the nodes of the fine one that have matter."""
    _, nz, ny, _ = out.shape
    nx = coarse.shape[3]
    for plane in prange(3 * nz):
        d, k = plane // nz, plane % nz
        mean = np.empty(nx)
        for j in range(ny):
            a, b = coarse[d, k >> 1, j >> 1], coarse[d, (k + 1) >> 1, j >> 1]
            c, e = coarse[d, k >> 1, (j + 1) >> 1], coarse[d, (k + 1) >> 1, (j + 1) >> 1]
            for i in range(nx):
                mean[i] = 0.25 * (a[i] + b[i] + c[i] + e[i])
            line, is_live = out[d, k, j], live[k, j]
            for i in range(nx - 1):
                if is_live[2 * i]:
                    line[2 * i] += mean[i]
                if is_live[2 * i + 1]:
                    line[2 * i + 1] += 0.5 * (mean[i] + mean[i + 1])
            if is_live[2 * nx - 2]:
                line[2 * nx - 2] += mean[nx - 1]


# Vectors, all in one row


@parallel
def dot(one: np.ndarray, other: np.ndarray) -> float:
    total = 0.0
    for n in prange(one.size):
        total += one[n] * other[n]
    return total


@parallel
def subtract_from(whole: np.ndarray, part: np.ndarray) -> None:
    """What is left of `whole`, written over `part`."""
    for n in prange(part.size):
        part[n] = whole[n] - part[n]


@parallel
def relax(place: np.ndarray, inverse: np.ndarray, left: np.ndarray) -> None:
    for n in prange(place.size):
        place[n] += inverse[n] * left[n]


@parallel
def advance(place: np.ndarray, left: np.ndarray, way: np.ndarray, cost: np.ndarray, step: float) -> float:
    """Go one step along a way. Gives the square of the forces that are left to balance."""
    squares = 0.0
    for n in prange(place.size):
        place[n] += step * way[n]
        left[n] -= step * cost[n]
        squares += left[n] * left[n]
    return squares


@parallel
def follow(way: np.ndarray, slope: np.ndarray, share: float) -> None:
    for n in prange(way.size):
        way[n] = slope[n] + share * way[n]


# Points of the surface. Their places are counted in cells from the corner of the grid


@compiled
def _gap(at: float, cell: int) -> float:
    """From a point to a cell, along an axis."""
    return float(max(cell - at, at - cell - 1, 0.0))


@compiled
def nearest_cells(points: np.ndarray, share: np.ndarray) -> np.ndarray:
    """The cell (k, j, i) of each point. On a side, or next to a crumb that was removed: its neighbour."""
    nz, ny, nx = share.shape
    cells = np.empty((len(points), 3), dtype=np.int64)
    for p in range(len(points)):
        x, y, z = points[p]
        i0 = min(max(int(np.floor(x)), 0), nx - 1)
        j0 = min(max(int(np.floor(y)), 0), ny - 1)
        k0 = min(max(int(np.floor(z)), 0), nz - 1)
        cells[p, 0], cells[p, 1], cells[p, 2] = k0, j0, i0
        if share[k0, j0, i0] > 0:
            continue
        for reach in (1, 3, 8):
            best = np.inf
            for k in range(max(k0 - reach, 0), min(k0 + reach + 1, nz)):
                for j in range(max(j0 - reach, 0), min(j0 + reach + 1, ny)):
                    for i in range(max(i0 - reach, 0), min(i0 + reach + 1, nx)):
                        if share[k, j, i] <= 0:
                            continue
                        gap = _gap(x, i) ** 2 + _gap(y, j) ** 2 + _gap(z, k) ** 2
                        if gap < best:
                            best = gap
                            cells[p, 0], cells[p, 1], cells[p, 2] = k, j, i
            if best < np.inf:
                break
    return cells


@compiled
def _influence(point: np.ndarray, cell: np.ndarray, m: int) -> float:
    """Of corner m on a point. Outside its cell too: forces and moments then stay exact."""
    x, y, z = point[0] - cell[2], point[1] - cell[1], point[2] - cell[0]
    along_x = x if m & 1 else 1 - x
    along_y = y if m & 2 else 1 - y
    along_z = z if m & 4 else 1 - z
    return float(along_x * along_y * along_z)


@compiled
def add_forces(points: np.ndarray, cells: np.ndarray, forces: np.ndarray, out: np.ndarray) -> None:
    """Share the force of each point between the corners of its cell."""
    for p in range(len(points)):
        k, j, i = cells[p]
        for m in range(8):
            weight = _influence(points[p], cells[p], m)
            for d in range(3):
                out[d, k + (m >> 2), j + (m >> 1 & 1), i + (m & 1)] += weight * forces[p, d]


@parallel
def read_field(field: np.ndarray, points: np.ndarray, cells: np.ndarray, out: np.ndarray) -> None:
    """Displacement of each point, from those of the corners of its cell."""
    for p in prange(len(points)):
        k, j, i = cells[p]
        for d in range(3):
            total = 0.0
            for m in range(8):
                weight = _influence(points[p], cells[p], m)
                total += weight * field[d, k + (m >> 2), j + (m >> 1 & 1), i + (m & 1)]
            out[p, d] = total


@compiled
def add_springs(
    points: np.ndarray,
    numbers: np.ndarray,
    cells: np.ndarray,
    stiffness: np.ndarray,
    normals: np.ndarray,
    is_sliding: np.ndarray,
    matrices: np.ndarray,
) -> None:
    """Add a spring at each point to the matrix of its cell, in all directions or along the normal only."""
    weights = np.empty(8)
    for p in range(len(points)):
        matrix = matrices[numbers[p]]
        for m in range(8):
            weights[m] = _influence(points[p], cells[p], m)
        for m in range(8):
            for n in range(8):
                shared = stiffness[p] * weights[m] * weights[n]
                if is_sliding[p]:
                    for d in range(3):
                        for e in range(3):
                            matrix[3 * m + d, 3 * n + e] += shared * normals[p, d] * normals[p, e]
                else:
                    for d in range(3):
                        matrix[3 * m + d, 3 * n + d] += shared


@parallel
def gather_stiffness(
    places: np.ndarray,
    share: np.ndarray,
    cube: np.ndarray,
    cut_number: np.ndarray,
    cut: np.ndarray,
    deformations: np.ndarray,
    own_number: np.ndarray,
    own: np.ndarray,
    out: np.ndarray,
) -> None:
    """Everything that resists a move of the corners of some cells, their neighbours included: 24 x 24 each.

    `cut_number` and `own_number` give the matrix of each cell, or -1. The first one may be empty.
    """
    nz, ny, nx = share.shape
    for cell in prange(len(places)):
        k0, j0, i0 = places[cell]
        whole = np.empty((24, 24))
        for around in range(27):
            dk, dj, di = around // 9 - 1, around // 3 % 3 - 1, around % 3 - 1
            k, j, i = k0 + dk, j0 + dj, i0 + di
            if not (0 <= k < nz and 0 <= j < ny and 0 <= i < nx):
                continue
            whole[:] = share[k, j, i] * cube
            if cut_number.size and cut_number[k, j, i] >= 0:
                half = cut[cut_number[k, j, i]].astype(np.float64) @ deformations
                whole += deformations.T @ half
            if own_number[k, j, i] >= 0:
                whole += own[own_number[k, j, i]]
            for m in range(8):
                x, y, z = di + (m & 1), dj + (m >> 1 & 1), dk + (m >> 2)
                if not (0 <= x <= 1 and 0 <= y <= 1 and 0 <= z <= 1):
                    continue
                row = 3 * (x + 2 * y + 4 * z)
                for n in range(8):
                    u, v, w = di + (n & 1), dj + (n >> 1 & 1), dk + (n >> 2)
                    if not (0 <= u <= 1 and 0 <= v <= 1 and 0 <= w <= 1):
                        continue
                    column = 3 * (u + 2 * v + 4 * w)
                    for d in range(3):
                        for e in range(3):
                            out[cell, row + d, column + e] += whole[3 * m + d, 3 * n + e]


# Stress


@parallel
def centre_strains(
    field: np.ndarray, share: np.ndarray, cut_number: np.ndarray, centres: np.ndarray, out: np.ndarray
) -> None:
    """Strain at the centre of the matter of each cell, for a side of 1."""
    nz, ny, nx = share.shape
    for k in prange(nz):
        slope = np.empty((3, 3))
        for j in range(ny):
            for i in range(nx):
                if share[k, j, i] <= 0:
                    continue
                x, y, z = 0.5, 0.5, 0.5
                if cut_number[k, j, i] >= 0:
                    x, y, z = centres[cut_number[k, j, i]]
                slope[:] = 0
                for m in range(8):
                    fx, gx = (x, 1.0) if m & 1 else (1 - x, -1.0)
                    fy, gy = (y, 1.0) if m & 2 else (1 - y, -1.0)
                    fz, gz = (z, 1.0) if m & 4 else (1 - z, -1.0)
                    for d in range(3):
                        value = field[d, k + (m >> 2), j + (m >> 1 & 1), i + (m & 1)]
                        slope[d, 0] += gx * fy * fz * value
                        slope[d, 1] += fx * gy * fz * value
                        slope[d, 2] += fx * fy * gz * value
                for d in range(3):
                    out[d, k, j, i] = slope[d, d]
                    e = (d + 1) % 3
                    out[3 + d, k, j, i] = slope[d, e] + slope[e, d]


@compiled
def _cell_at(x: float, y: float, z: float, share: np.ndarray) -> tuple[int, int, int]:
    """The cell of a place if it has matter, or -1 three times."""
    nz, ny, nx = share.shape
    k, j, i = int(np.floor(z)), int(np.floor(y)), int(np.floor(x))
    if 0 <= k < nz and 0 <= j < ny and 0 <= i < nx and share[k, j, i] > 0:
        return k, j, i
    return -1, -1, -1


@compiled
def _depth_below(point: np.ndarray, across: np.ndarray, share: np.ndarray, wanted: float) -> float:
    """How far to go inwards from a point of the surface: no further than the middle of a thin wall."""
    for step in range(1, int(8 * wanted) + 1):
        gone = step / 4
        x, y, z = point[0] - gone * across[0], point[1] - gone * across[1], point[2] - gone * across[2]
        if _cell_at(x, y, z, share)[0] < 0:
            return float(min(gone / 2, wanted))
    return wanted


@compiled
def _reach_cells(k0: int, j0: int, i0: int, share: np.ndarray, far: int, found: np.ndarray) -> int:
    """Cells with matter around one of them, without ever jumping over a gap. Gives how many there are."""
    nz, ny, nx = share.shape
    side = 2 * far + 1
    seen = np.zeros((side, side, side), dtype=np.bool_)
    found[0, 0], found[0, 1], found[0, 2] = k0, j0, i0
    seen[far, far, far] = True
    count, done = 1, 0
    while done < count:
        k, j, i = found[done]
        done += 1
        for dk, dj, di in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)):
            kk, jj, ii = k + dk, j + dj, i + di
            a, b, c = kk - k0 + far, jj - j0 + far, ii - i0 + far
            if not (0 <= a < side and 0 <= b < side and 0 <= c < side) or seen[a, b, c]:
                continue
            seen[a, b, c] = True
            if 0 <= kk < nz and 0 <= jj < ny and 0 <= ii < nx and share[kk, jj, ii] > 0:
                found[count, 0], found[count, 1], found[count, 2] = kk, jj, ii
                count += 1
    return count


@compiled
def _solve(system: np.ndarray, values: np.ndarray) -> None:
    """Gauss without any exchange of rows: a sum of squares never needs it. The answer replaces `values`."""
    size, columns = values.shape
    for a in range(size):
        for b in range(a + 1, size):
            ratio = system[b, a] / system[a, a]
            for c in range(a + 1, size):
                system[b, c] -= ratio * system[a, c]
            for s in range(columns):
                values[b, s] -= ratio * values[a, s]
    for a in range(size - 1, -1, -1):
        for s in range(columns):
            for c in range(a + 1, size):
                values[a, s] -= system[a, c] * values[c, s]
            values[a, s] /= system[a, a]


@parallel
def surface_strains(
    points: np.ndarray,
    normals: np.ndarray,
    cells: np.ndarray,
    strains: np.ndarray,
    share: np.ndarray,
    cut_number: np.ndarray,
    centres: np.ndarray,
    reach: float,
    depth: float,
    flatness: np.ndarray,
    out: np.ndarray,
) -> None:
    """Strain at points of the surface: a variation of the second degree, adjusted on the cells around.

    They are looked for around a place below the surface, because cells that hold almost no matter are the
    least accurate. `cells` are those of the points. `flatness` keeps to zero the slopes, then the
    curvatures, that too few cells would decide of.
    """
    far = int(np.ceil(reach))
    for p in prange(len(points)):
        point, across = points[p], normals[p]
        middle = point - _depth_below(point, across, share, depth) * across
        k0, j0, i0 = _cell_at(middle[0], middle[1], middle[2], share)
        if k0 < 0:
            k0, j0, i0 = cells[p]
        found = np.empty(((2 * far + 1) ** 3, 3), dtype=np.int64)
        system, values, term = np.zeros((10, 10)), np.zeros((10, 6)), np.ones(10)
        for one in range(_reach_cells(k0, j0, i0, share, far, found)):
            k, j, i = found[one]
            cx, cy, cz = 0.5, 0.5, 0.5
            if cut_number[k, j, i] >= 0:
                cx, cy, cz = centres[cut_number[k, j, i]]
            x, y, z = i + cx - point[0], j + cy - point[1], k + cz - point[2]
            distance = (i + cx - middle[0]) ** 2 + (j + cy - middle[1]) ** 2 + (k + cz - middle[2]) ** 2
            outside = x * across[0] + y * across[1] + z * across[2]
            if distance >= reach * reach or outside > 0.5:
                continue
            weight = share[k, j, i] * (1 - distance / (reach * reach)) ** 3
            term[1], term[2], term[3] = x, y, z
            term[4], term[5], term[6] = x * x, y * y, z * z
            term[7], term[8], term[9] = x * y, y * z, z * x
            for a in range(10):
                for b in range(10):
                    system[a, b] += weight * term[a] * term[b]
                for s in range(6):
                    values[a, s] += weight * term[a] * strains[s, k, j, i]
        if system[0, 0] <= 0:
            for s in range(6):
                out[p, s] = strains[s, k0, j0, i0]
            continue
        for a in range(1, 10):
            system[a, a] += flatness[0 if a < 4 else 1] * system[0, 0]
        _solve(system, values)
        for s in range(6):
            out[p, s] = values[0, s]
