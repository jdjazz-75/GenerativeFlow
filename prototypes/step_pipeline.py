"""Feasibility prototype: STEP in -> pick faces -> voxels -> optimize -> exact holes -> 3MF/STL/STEP out.

Reference material for features 002 to 007, not product code.

    python step_pipeline.py OUT_DIR [VOXEL_MM] [ITERATIONS]
"""

from __future__ import annotations

import ctypes
import sys
import time
from pathlib import Path

import build123d as bd
import manifold3d as m3
import numba as nb
import numpy as np
import trimesh
from lib3mf import Lib3MF
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
from solver_multigrid import optimize


def make_bracket() -> bd.Part:
    """80x40x60 mm design block: two blind wall holes (X axis), two blind load holes (Z axis)."""
    with bd.BuildPart() as p:
        align = (bd.Align.MIN, bd.Align.CENTER, bd.Align.MIN)
        bd.Box(80, 40, 60, align=align)
        for y in (-12, 12):
            with bd.Locations((65, y, 0)):
                bd.Cylinder(2.6, 20, mode=bd.Mode.SUBTRACT)
            with bd.Locations(bd.Location((0, y, 45), (0, 90, 0))):
                bd.Cylinder(2.6, 20, mode=bd.Mode.SUBTRACT)
    return p.part


@nb.njit(cache=True)
def _crossings(tri, xs, ys, z0, h, nz, toggles):
    """Column ray casting along Z: toggle the voxel where each column crosses a triangle."""
    for t in range(tri.shape[0]):
        (ax, ay, az), (bx, by, bz), (cx, cy, cz) = tri[t]
        det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(det) < 1e-12:
            continue
        for j in range(ys.size):
            if ys[j] < min(ay, by, cy) or ys[j] > max(ay, by, cy):
                continue
            for i in range(xs.size):
                u = ((by - cy) * (xs[i] - cx) + (cx - bx) * (ys[j] - cy)) / det
                v = ((cy - ay) * (xs[i] - cx) + (ax - cx) * (ys[j] - cy)) / det
                if u >= 0 and v >= 0 and u + v <= 1:
                    k = int(np.ceil((u * az + v * bz + (1 - u - v) * cz - z0) / h - 0.5))
                    if k < nz:
                        toggles[max(k, 0), j, i] ^= True


def voxelize(mesh: trimesh.Trimesh, h: float, multiple: int = 16) -> tuple[np.ndarray, np.ndarray]:
    """Boolean grid [z, y, x], padded so every size is a multiple of `multiple` (needed by multigrid)."""
    size = np.ceil((mesh.extents / h + 2) / multiple).astype(int) * multiple
    origin = mesh.bounds.mean(0) - size * h / 2
    jitter = np.array([1.234e-5, 2.345e-5]) * h  # avoids rays hitting shared edges exactly
    xs, ys = (origin[a] + (np.arange(size[a]) + 0.5) * h + jitter[a] for a in (0, 1))
    toggles = np.zeros(size[::-1], bool)
    _crossings(np.asarray(mesh.triangles), xs, ys, origin[2], h, size[2], toggles)
    return np.logical_xor.accumulate(toggles, axis=0), origin


def face_mesh(face: bd.Face, tol: float = 0.05) -> trimesh.Trimesh:
    v, t = face.tessellate(tol, 0.2)
    return trimesh.Trimesh([tuple(p) for p in v], t, process=False)


def voxels_near(mesh: trimesh.Trimesh, centres: np.ndarray, distance: float, h: float) -> np.ndarray:
    pts, _ = trimesh.sample.sample_surface_even(mesh, int(max(200, 12 * mesh.area / h**2)), seed=0)
    d, _ = cKDTree(pts).query(centres, distance_upper_bound=distance)
    return np.isfinite(d)


def to_manifold(m: trimesh.Trimesh) -> m3.Manifold:
    m = m.copy()
    m.merge_vertices()
    return m3.Manifold(m3.Mesh(np.asarray(m.vertices, np.float32), np.asarray(m.faces, np.uint32)))


def hole_cylinder(face: trimesh.Trimesh, radius: float, scale: float = 1.0) -> m3.Manifold:
    """Cylinder coaxial with an axis-aligned hole face, `scale` times its depth."""
    axis = int(np.argmin([np.ptp(face.face_normals[:, a]) for a in range(3)]))
    rotation = [(0, 90, 0), (90, 0, 0), (0, 0, 0)][axis]
    return m3.Manifold.cylinder(float(face.extents[axis]) * scale, radius, radius, 128, True).rotate(rotation).translate(tuple(face.bounds.mean(0)))


def faceted_step(m: trimesh.Trimesh, path: Path) -> bd.Solid:
    v = [bd.Vector(*map(float, p)) for p in m.vertices]
    solid = bd.Solid(bd.Shell([bd.Face(bd.Wire.make_polygon([v[i] for i in t], close=True)) for t in m.faces]))
    bd.export_step(solid, str(path))
    return solid


def write_3mf(m: trimesh.Trimesh, path: Path) -> None:
    """3MF carries its unit, unlike STL."""
    wrapper = Lib3MF.Wrapper()
    model = wrapper.CreateModel()
    model.SetUnit(Lib3MF.ModelUnit.MilliMeter)
    obj = model.AddMeshObject()
    vertices = [Lib3MF.Position((ctypes.c_float * 3)(*map(float, p))) for p in m.vertices]
    triangles = [Lib3MF.Triangle((ctypes.c_uint32 * 3)(*map(int, t))) for t in m.faces]
    obj.SetGeometry(vertices, triangles)
    model.AddBuildItem(obj, wrapper.GetIdentityTransform())
    model.QueryWriter("3mf").WriteToFile(str(path))


def main() -> None:
    out, h, iterations = Path(sys.argv[1]), float(sys.argv[2]) if len(sys.argv) > 2 else 1.25, int(sys.argv[3]) if len(sys.argv) > 3 else 40
    out.mkdir(parents=True, exist_ok=True)
    bd.export_step(make_bracket(), str(out / "input.step"))

    part = bd.import_step(str(out / "input.step"))
    faces = [face_mesh(f) for f in part.faces()]
    whole = trimesh.util.concatenate(faces)
    holes = [i for i, f in enumerate(part.faces()) if f.geom_type == bd.GeomType.CYLINDER]
    wall = [i for i in holes if faces[i].bounds[0][2] > 30]
    shelf = [i for i in holes if i not in wall]
    t = time.perf_counter()
    domain, origin = voxelize(whole, h)
    print(f"voxelize: {domain.size:,} cells, {domain.sum():,} inside, volume {domain.sum() * h**3:.0f} / {part.volume:.0f} mm3, {time.perf_counter() - t:.1f} s")

    idx = np.argwhere(domain)
    centres = origin + (idx[:, ::-1] + 0.5) * h
    collar = np.zeros(len(idx), bool)
    node_masks = {}
    for name, group in (("wall", wall), ("shelf", shelf)):
        mesh = trimesh.util.concatenate([faces[i] for i in group])
        collar |= voxels_near(mesh, centres, 3.0, h)
        nodes = np.zeros(tuple(n + 1 for n in domain.shape), bool)
        for k, j, i in idx[voxels_near(mesh, centres, h, h)]:
            nodes[k : k + 2, j : j + 2, i : i + 2] = True
        node_masks[name] = nodes
    preserved = np.zeros_like(domain)
    preserved[tuple(idx[collar].T)] = True

    cases = []
    for direction in ((0, 0, -100.0), (0, 40.0, 0)):  # 100 N down, 40 N sideways
        f = np.zeros((*node_masks["shelf"].shape, 3))
        f[node_masks["shelf"]] = np.array(direction) / node_masks["shelf"].sum()
        cases.append(f)
    log: list[tuple] = []
    t = time.perf_counter()
    x, _ = optimize(domain, preserved, node_masks["wall"], cases, 0.15, h=h, young=2000.0, max_iter=iterations, on_iteration=lambda *a: log.append(a))
    dt = time.perf_counter() - t
    print(f"optimize: {len(cases)} load cases, {len(log)} it in {dt:.0f} s ({dt / len(log):.2f} s/it), CG max {max(r[2] for r in log)}, compliance {log[0][1]:.1f} -> {log[-1][1]:.1f}, volume {x.sum() / domain.sum():.1%}")

    t = time.perf_counter()
    v, tri, *_ = marching_cubes(np.pad(x, 1), 0.5)
    organic = trimesh.Trimesh(origin + (v[:, ::-1] - 0.5) * h, tri[:, ::-1])
    organic.fix_normals()
    organic = max(organic.split(only_watertight=True), key=lambda c: abs(c.volume))
    trimesh.smoothing.filter_taubin(organic, iterations=20)
    shape = to_manifold(organic)
    for i in holes:  # rebuild exact collars, then trim by the original part: holes and flats become exact
        shape += hole_cylinder(faces[i], 5.6)
    shape = shape ^ to_manifold(whole)
    parts = sorted(shape.decompose(), key=lambda s: -s.volume())
    final = parts[0].simplify(0.05)
    raw = final.to_mesh()
    result = trimesh.Trimesh(raw.vert_properties[:, :3], raw.tri_verts)
    print(f"geometry: {len(result.faces)} triangles, watertight {result.is_watertight}, dropped fragments {len(parts) - 1}, volume {result.volume:.0f} mm3, {time.perf_counter() - t:.1f} s")
    for i in holes:
        c = faces[i]
        plug, inner, outer = (hole_cylinder(c, r, 0.9) for r in (2.54, 2.61, 3.2))
        ring = outer - inner
        print(f"  hole {i}: obstruction {(final ^ plug).volume():.4f} mm3, wall {(final ^ ring).volume() / ring.volume():.2%} solid")

    result.export(out / "result.stl")
    write_3mf(result, out / "result.3mf")
    print("exports:", ", ".join(f"{n} {(out / n).stat().st_size / 1e6:.1f} MB" for n in ("result.stl", "result.3mf")))
    light = result
    if len(result.faces) > 5000:
        import fast_simplification

        light = trimesh.Trimesh(*fast_simplification.simplify(np.asarray(result.vertices, np.float32), np.asarray(result.faces, np.int32), target_count=5000))
    t = time.perf_counter()
    solid = faceted_step(light, out / "result.step")
    back = bd.import_step(str(out / "result.step"))
    print(f"STEP: {len(light.faces)} facets, {(out / 'result.step').stat().st_size / 1e6:.1f} MB, valid {solid.is_valid}, re-imported volume {back.volume:.0f} mm3, {time.perf_counter() - t:.1f} s")


if __name__ == "__main__":
    main()
