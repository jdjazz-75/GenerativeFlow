"""Feasibility prototype: matrix-free 3D SIMP topology optimization with a multigrid solver.

Reference material for feature 005, not product code. Units: mm, N, MPa.
Elements are cubes of edge `h`; arrays are indexed [z, y, x].

    python solver_multigrid.py            # beam check, then a small benchmark
"""

from __future__ import annotations

import time

import numba as nb
import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as sla
from scipy.ndimage import convolve

E_MIN = 1e-6  # relative stiffness of void, keeps the system non-singular


def element_stiffness(nu: float, h: float = 1.0) -> np.ndarray:
    """24x24 stiffness of a trilinear cube with E = 1 (2x2x2 Gauss integration)."""
    corners = np.array([[i, j, k] for k in (0, 1) for j in (0, 1) for i in (0, 1)]) * 2 - 1
    lam, mu = nu / ((1 + nu) * (1 - 2 * nu)), 1 / (2 * (1 + nu))
    d = np.diag([2 * mu] * 3 + [mu] * 3).astype(float)
    d[:3, :3] += lam
    ke = np.zeros((24, 24))
    gauss = np.array([-1, 1]) / np.sqrt(3)
    for p in np.array(np.meshgrid(gauss, gauss, gauss)).T.reshape(-1, 3):
        b = np.zeros((6, 24))
        for m, c in enumerate(corners):
            q = 1 + c * p
            x, y, z = np.array([c[0] * q[1] * q[2], c[1] * q[0] * q[2], c[2] * q[0] * q[1]]) / 4
            b[:, 3 * m : 3 * m + 3] = [[x, 0, 0], [0, y, 0], [0, 0, z], [y, x, 0], [0, z, y], [z, 0, x]]
        ke += b.T @ d @ b / 8
    return ke * h


@nb.njit(parallel=True, fastmath=True, cache=True)
def _matvec(u, e, ke, spring, out):
    """out = (K(e) + diag(spring)) u. Eight-colour sweep: same-colour elements share no node."""
    nz, ny, nx = e.shape
    sx, sxy = nx + 1, (nx + 1) * (ny + 1)
    for i in nb.prange(u.size):
        out[i] = spring[i] * u[i]
    for colour in range(8):
        ox, oy, oz = colour & 1, (colour >> 1) & 1, (colour >> 2) & 1
        for half_k in nb.prange((nz - oz + 1) // 2):
            k = 2 * half_k + oz
            dof, ul = np.empty(24, np.int64), np.empty(24)
            for j in range(oy, ny, 2):
                for i in range(ox, nx, 2):
                    for m in range(8):
                        n = (k + (m >> 2)) * sxy + (j + ((m >> 1) & 1)) * sx + i + (m & 1)
                        for d in range(3):
                            dof[3 * m + d] = 3 * n + d
                            ul[3 * m + d] = u[3 * n + d]
                    for a in range(24):
                        s = 0.0
                        for b in range(24):
                            s += ke[a, b] * ul[b]
                        out[dof[a]] += e[k, j, i] * s


@nb.njit(parallel=True, fastmath=True, cache=True)
def _element_energy(u, ke, nz, ny, nx):
    sx, sxy = nx + 1, (nx + 1) * (ny + 1)
    out = np.zeros((nz, ny, nx))
    for k in nb.prange(nz):
        ul = np.empty(24)
        for j in range(ny):
            for i in range(nx):
                for m in range(8):
                    n = (k + (m >> 2)) * sxy + (j + ((m >> 1) & 1)) * sx + i + (m & 1)
                    for d in range(3):
                        ul[3 * m + d] = u[3 * n + d]
                s = 0.0
                for a in range(24):
                    for b in range(24):
                        s += ul[a] * ke[a, b] * ul[b]
                out[k, j, i] = s
    return out


def _prolong(c: np.ndarray, coarse: tuple[int, ...]) -> np.ndarray:
    """Trilinear interpolation of nodal vectors from a coarse grid to the next finer one."""
    f = c.reshape(*coarse, 3)
    for axis in range(3):
        f = np.moveaxis(f, axis, 0)
        g = np.empty((2 * f.shape[0] - 1, *f.shape[1:]))
        g[::2], g[1::2] = f, 0.5 * (f[:-1] + f[1:])
        f = np.moveaxis(g, 0, axis)
    return np.ascontiguousarray(f).ravel()


def _restrict(f: np.ndarray, fine: tuple[int, ...]) -> np.ndarray:
    """Transpose of `_prolong`."""
    c = f.reshape(*fine, 3)
    for axis in range(3):
        c = np.moveaxis(c, axis, 0)
        g = c[::2].copy()
        g[:-1] += 0.5 * c[1::2]
        g[1:] += 0.5 * c[1::2]
        c = np.moveaxis(g, 0, axis)
    return np.ascontiguousarray(c).ravel()


def _nodes(shape: tuple[int, ...]) -> tuple[int, ...]:
    return tuple(n + 1 for n in shape)


def _diagonal(e: np.ndarray, ke: np.ndarray, spring: np.ndarray) -> np.ndarray:
    nz, ny, nx = e.shape
    d = np.zeros(_nodes(e.shape))
    for m in range(8):
        k, j, i = m >> 2, (m >> 1) & 1, m & 1
        d[k : nz + k, j : ny + j, i : nx + i] += e
    return np.repeat(d.ravel() * ke[0, 0], 3) + spring


def _assemble(e: np.ndarray, ke: np.ndarray, spring: np.ndarray) -> sp.csc_matrix:
    ids = np.arange(np.prod(_nodes(e.shape))).reshape(_nodes(e.shape))
    nz, ny, nx = e.shape
    n = np.stack(
        [ids[(m >> 2) : nz + (m >> 2), ((m >> 1) & 1) : ny + ((m >> 1) & 1), (m & 1) : nx + (m & 1)].ravel() for m in range(8)],
        1,
    )
    dof = (3 * n[:, :, None] + np.arange(3)).reshape(len(n), 24)
    k = sp.coo_matrix(((e.ravel()[:, None, None] * ke).ravel(), (np.repeat(dof, 24, 1).ravel(), np.tile(dof, (1, 24)).ravel())))
    return (k + sp.diags(spring)).tocsc()


class Multigrid:
    """V-cycle preconditioner. Supports are springs, so small anchors survive coarsening."""

    def __init__(self, e: np.ndarray, ke: np.ndarray, spring: np.ndarray, sweeps: int = 3, omega: float = 0.45):
        self.sweeps, self.omega = sweeps, omega
        self.e, self.ke, self.spring = [e], [ke], [spring]
        while all(n % 2 == 0 for n in self.e[-1].shape) and min(self.e[-1].shape) >= 6:
            z, y, x = self.e[-1].shape
            self.spring.append(_restrict(self.spring[-1], _nodes((z, y, x))))
            self.e.append(np.ascontiguousarray(self.e[-1].reshape(z // 2, 2, y // 2, 2, x // 2, 2).mean((1, 3, 5))))
            self.ke.append(2 * self.ke[-1])
        self.inv_diag = [1 / _diagonal(*lvl) for lvl in zip(self.e, self.ke, self.spring)]
        self.coarse = sla.splu(_assemble(self.e[-1], self.ke[-1], self.spring[-1]))
        self._tmp = [np.empty_like(s) for s in self.spring]

    def apply(self, u: np.ndarray, level: int = 0) -> np.ndarray:
        _matvec(u, self.e[level], self.ke[level], self.spring[level], self._tmp[level])
        return self._tmp[level]

    def cycle(self, b: np.ndarray, level: int = 0) -> np.ndarray:
        if level == len(self.e) - 1:
            return self.coarse.solve(b)
        s = self.omega * self.inv_diag[level]
        x = s * b
        for _ in range(self.sweeps - 1):
            x += s * (b - self.apply(x, level))
        r = _restrict(b - self.apply(x, level), _nodes(self.e[level].shape))
        x += _prolong(self.cycle(r, level + 1), _nodes(self.e[level + 1].shape))
        for _ in range(self.sweeps):
            x += s * (b - self.apply(x, level))
        return x


def solve(mg: Multigrid, f: np.ndarray, u: np.ndarray, tol: float = 1e-4, max_iter: int = 300) -> int:
    """Multigrid-preconditioned conjugate gradient, warm-started and updated in place in `u`."""
    r = f - mg.apply(u)
    z = mg.cycle(r)
    p, rz, target = z.copy(), r @ z, tol * np.linalg.norm(f)
    for it in range(max_iter):
        if np.linalg.norm(r) <= target:
            return it
        q = mg.apply(p)
        a = rz / (p @ q)
        u += a * p
        r -= a * q
        z = mg.cycle(r)
        rz, old = r @ z, rz
        p = z + rz / old * p
    return max_iter


def optimize(
    domain: np.ndarray,
    preserved: np.ndarray,
    anchors: np.ndarray,
    loads: list[np.ndarray],
    volume_fraction: float,
    *,
    h: float = 1.0,
    young: float = 1.0,
    nu: float = 0.35,
    radius: float = 1.8,
    max_iter: int = 50,
    tol: float = 1e-3,
    on_iteration=None,
) -> tuple[np.ndarray, list[np.ndarray]]:
    """Minimize the summed compliance of all load cases.

    domain/preserved: bool voxel masks. anchors: bool node mask. loads: nodal forces, shape nodes+(3,).
    """
    ke = young * element_stiffness(nu, h)
    spring = np.repeat(anchors.ravel(), 3) * (1e3 * young * h)
    free = domain & ~preserved
    x = np.where(domain, volume_fraction, 0.0)
    x[preserved] = 1.0
    g = np.mgrid[-1:2, -1:2, -1:2]
    kernel = np.maximum(0, radius - np.sqrt((g**2).sum(0)))
    weight = convolve(domain.astype(float), kernel, mode="constant") + 1e-12
    target = max(volume_fraction * domain.sum() - preserved.sum(), 0.02 * free.sum())
    us = [np.zeros(spring.size) for _ in loads]
    for it in range(max_iter):
        mg = Multigrid(E_MIN + x**3 * (1 - E_MIN), ke, spring)
        energy, cg = np.zeros(domain.shape), 0
        for f, u in zip(loads, us):
            cg = max(cg, solve(mg, f.ravel(), u, tol))
            energy += _element_energy(u, ke, *domain.shape)
        compliance = float((mg.e[0] * energy).sum())
        sens = convolve(3 * x**3 * energy, kernel, mode="constant") / weight / np.maximum(1e-3, x)
        lo, hi, xf = 0.0, 1e12, x[free]
        while hi - lo > 1e-4 * (hi + lo):
            mid = 0.5 * (lo + hi)
            new = np.clip(xf * np.sqrt(sens[free] / mid), np.maximum(1e-3, xf - 0.2), np.minimum(1, xf + 0.2))
            lo, hi = (mid, hi) if new.sum() > target else (lo, mid)
        change = float(np.abs(new - xf).max())
        x[free] = new
        if on_iteration:
            on_iteration(it + 1, compliance, cg, change)
        if change < 0.02:
            break
    return x, us


def check_beam() -> tuple[float, float]:
    """Solid 80x8x8 mm cantilever under 10 N, compared with Timoshenko beam theory. Returns mm."""
    length, side, h, young, nu, force = 80.0, 8.0, 1.0, 2000.0, 0.35, 10.0
    shape = (8, 8, 80)
    ke, nodes = young * element_stiffness(nu, h), _nodes(shape)
    anchors = np.zeros(nodes, bool)
    anchors[:, :, 0] = True
    f = np.zeros((*nodes, 3))
    f[:, :, -1, 2] = -force / (nodes[0] * nodes[1])
    u = np.zeros(f.size)
    solve(Multigrid(np.ones(shape), ke, np.repeat(anchors.ravel(), 3) * 1e3 * young * h), f.ravel(), u, tol=1e-8)
    inertia, shear = side**4 / 12, young / (2 * (1 + nu))
    theory = force * length**3 / (3 * young * inertia) + force * length / (5 / 6 * shear * side**2)
    return -float(u.reshape(*nodes, 3)[:, :, -1, 2].mean()), theory


if __name__ == "__main__":
    fem, theory = check_beam()
    print(f"beam check: FEM {fem:.4f} mm, theory {theory:.4f} mm, error {abs(fem / theory - 1):.2%}")
    shape = (24, 32, 64)
    nodes = _nodes(shape)
    fixed = np.zeros(nodes, bool)
    fixed[:, :, 0] = True
    load = np.zeros((*nodes, 3))
    load[nodes[0] // 2, :, -1, 2] = -1 / nodes[1]
    t = time.perf_counter()
    log: list[tuple] = []
    optimize(np.ones(shape, bool), np.zeros(shape, bool), fixed, [load], 0.3, on_iteration=lambda *a: log.append(a))
    dt = time.perf_counter() - t
    print(f"cantilever {np.prod(shape):,} voxels: {len(log)} it, {dt / len(log):.2f} s/it, CG max {max(r[2] for r in log)}, compliance {log[0][1]:.2f} -> {log[-1][1]:.2f}")
