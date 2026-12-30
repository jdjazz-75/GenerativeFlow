"""One mesh for the 3D view, with the triangles of each face side by side."""

import logging
import struct
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import cast

import build123d as bd
import numpy as np
from build123d.topology import downcast
from nanocct.BRep import BRep_Builder, BRep_Tool
from nanocct.BRepLib import BRepLib_ToolTriangulatedShape
from nanocct.BRepMesh import BRepMesh_IncrementalMesh
from nanocct.BRepTools import BRepTools
from nanocct.Geom2d import Geom2d_Curve, Geom2d_Line, Geom2d_TrimmedCurve
from nanocct.gp import gp_Dir2d, gp_Pnt2d
from nanocct.IMeshTools import IMeshTools_MeshAlgoType, IMeshTools_Parameters
from nanocct.Poly import Poly_Triangulation
from nanocct.TopAbs import TopAbs_Orientation
from nanocct.TopLoc import TopLoc_Location
from nanocct.TopoDS import TopoDS_Shape

from engine.geometry.faces import faces_around_edges, is_same_surface, revolution_surface
from engine.geometry.kernel import limit_kernel_threads

logger = logging.getLogger(__name__)

TOLERANCE_MM = 0.05
ANGLE_TOLERANCE = 0.2
SIGNATURE = b"GFM1"
FACES_PER_CHECKPOINT = 50
MANY_EDGES = 50
PLANE_AREA_TOLERANCE = 0.01
FLAT_CURVE_DIGITS = 10
"""Far more precise than the kernel itself (1e-7 mm), even over a part of one metre."""


@dataclass(frozen=True, slots=True)
class MeshRange:
    first_triangle: int
    triangle_count: int
    first_vertex: int
    vertex_count: int


@dataclass(frozen=True, slots=True)
class DisplayMesh:
    """Positions are relative to an origin close to the part, to stay sharp in single precision."""

    positions: np.ndarray
    normals: np.ndarray
    triangles: np.ndarray
    edges: np.ndarray
    """Two points per segment."""
    ranges: list[MeshRange]

    def areas(self) -> list[float]:
        """What the triangles of each range cover, in mm²."""
        a, b, c = (self.positions[self.triangles[:, corner]].astype(np.float64) for corner in range(3))
        total = np.append(0, np.cumsum(np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2))
        return [
            float(total[part.first_triangle + part.triangle_count] - total[part.first_triangle])
            for part in self.ranges
        ]

    def open_edges(self) -> int:
        """Number of triangle sides without another triangle against them: they surround a hole.

        Neighbouring faces share the exact same points along their edges: nothing has to be rounded.
        """
        order = np.lexsort(self.positions.T)
        ordered = self.positions[order]
        places = np.empty(len(order), dtype=np.int64)
        places[order] = np.append(0, np.cumsum((ordered[1:] != ordered[:-1]).any(axis=1)))
        corners = places[self.triangles]
        starts, ends = corners.ravel(), corners[:, [1, 2, 0]].ravel()
        sides = np.minimum(starts, ends) * len(order) + np.maximum(starts, ends)
        # A triangle can be flat, at the pole of a sphere: it has a side without any length.
        _, uses = np.unique(sides[starts != ends], return_counts=True)
        return int(np.count_nonzero(uses % 2))

    def write(self, path: Path) -> None:
        with path.open("wb") as file:
            sizes = (len(self.positions), len(self.triangles), len(self.edges))
            file.write(struct.pack("<4s3I", SIGNATURE, *sizes))
            for values, kind in (
                (self.positions, "<f4"),
                (self.normals, "<f4"),
                (self.triangles, "<u4"),
                (self.edges, "<f4"),
            ):
                file.write(values.astype(kind, copy=False).tobytes())


def _ignore(fraction: float) -> None:
    return None


def tessellate_part(
    solid: bd.Solid, origin: bd.Vector, advance: Callable[[float], None] = _ignore
) -> DisplayMesh:
    """One range per face."""
    _mesh(solid)
    faces = solid.faces()
    return _gather([[face] for face in faces], [_visible_edges(faces)], origin, advance)


def tessellate_solids(
    solids: Sequence[bd.Solid], origin: bd.Vector, advance: Callable[[float], None] = _ignore
) -> DisplayMesh:
    """One range per solid."""
    groups = []
    for solid in solids:
        _mesh(solid)
        groups.append(list(solid.faces()))
        advance(0)
    return _gather(groups, [_visible_edges(faces) for faces in groups], origin, advance)


def _mesh(solid: bd.Solid) -> None:
    """Mesh the whole solid at once: neighbouring faces share the same points along their edges."""
    limit_kernel_threads()
    planes = [face for face in solid.faces() if face.geom_type == bd.GeomType.PLANE]
    if pierced := [plane for plane in planes if len(plane.edges()) > MANY_EDGES]:
        _mesh_pierced_planes(pierced)
    BRepMesh_IncrementalMesh(solid.wrapped, _mesh_parameters())
    for face in solid.faces():
        if BRep_Tool.Triangulation_s(face.wrapped, TopLoc_Location()) is None:
            _round_flat_curves(face)
            BRepMesh_IncrementalMesh(face.wrapped, _mesh_parameters())


def _round_flat_curves(face: bd.Face) -> None:
    """Remove rounding noise from the edges, as they are drawn on the unrolled surface.

    Fusion does not write these curves: the kernel computes them while it reads the file. A seam that
    leans by 1e-16 is enough for the mesher to give up on a cone, without saying so.
    """
    builder = BRep_Builder()
    support = _oriented(face.wrapped, TopAbs_Orientation.TopAbs_FORWARD)
    for edge in face.edges():
        line = _oriented(edge.wrapped, TopAbs_Orientation.TopAbs_FORWARD)
        curve = _rounded_line(BRep_Tool.CurveOnSurface_s(line, support)[0])
        if curve is None:
            continue
        tolerance = BRep_Tool.Tolerance_s(line)
        if not BRep_Tool.IsClosed_s(line, support):
            builder.UpdateEdge(line, curve, support, tolerance)
            continue
        # A seam is drawn twice, once on each side of the unrolled surface.
        back = _oriented(line, TopAbs_Orientation.TopAbs_REVERSED)
        other = _rounded_line(BRep_Tool.CurveOnSurface_s(back, support)[0])
        if other is not None:
            builder.UpdateEdge(line, curve, other, support, tolerance)


def _oriented[Shape: TopoDS_Shape](shape: Shape, orientation: TopAbs_Orientation) -> Shape:
    return cast(Shape, downcast(shape.Oriented(orientation)))


def _rounded_line(curve: Geom2d_Curve) -> Geom2d_Line | None:
    while isinstance(curve, Geom2d_TrimmedCurve):
        curve = curve.BasisCurve()
    if not isinstance(curve, Geom2d_Line):
        return None
    point, direction = curve.Location(), curve.Direction()
    return Geom2d_Line(
        gp_Pnt2d(round(point.X(), FLAT_CURVE_DIGITS), round(point.Y(), FLAT_CURVE_DIGITS)),
        gp_Dir2d(round(direction.X(), FLAT_CURVE_DIGITS), round(direction.Y(), FLAT_CURVE_DIGITS)),
    )


def _mesh_pierced_planes(planes: Sequence[bd.Face]) -> None:
    """The default algorithm takes a quadratic time on such faces: 7 s for a plate with 500 holes.

    The other one is ten times faster, but it sometimes gives nothing, without saying so. A wrong
    result is dropped: the default algorithm then does the work with the rest of the solid.
    """
    algorithm = IMeshTools_MeshAlgoType.IMeshTools_MeshAlgoType_Delabella
    BRepMesh_IncrementalMesh(bd.Compound(planes).wrapped, _mesh_parameters(algorithm))
    for plane in planes:
        points, _, corners = _face_mesh(plane)
        a, b, c = (points[corners[:, i]] for i in range(3))
        area = np.linalg.norm(np.cross(b - a, c - a), axis=1).sum() / 2
        if abs(area - plane.area) > PLANE_AREA_TOLERANCE * plane.area:
            BRepTools.Clean_s(plane.wrapped)


def _mesh_parameters(
    algorithm: IMeshTools_MeshAlgoType = IMeshTools_MeshAlgoType.IMeshTools_MeshAlgoType_DEFAULT,
) -> IMeshTools_Parameters:
    parameters = IMeshTools_Parameters()
    parameters.Deflection = TOLERANCE_MM
    parameters.Angle = ANGLE_TOLERANCE
    parameters.MeshAlgo = algorithm
    parameters.InParallel = True  # one face per thread, for the same result
    return parameters


def _gather(
    groups: Sequence[Sequence[bd.Face]],
    edges: Sequence[Sequence[tuple[bd.Edge, bd.Face]]],
    origin: bd.Vector,
    advance: Callable[[float], None],
) -> DisplayMesh:
    offset = np.array([origin.X, origin.Y, origin.Z])
    positions: list[np.ndarray] = []
    normals: list[np.ndarray] = []
    triangles: list[np.ndarray] = []
    ranges = []
    vertex_total = triangle_total = done = 0
    face_total = sum(len(faces) for faces in groups)
    for faces in groups:
        first_vertex, first_triangle = vertex_total, triangle_total
        for face in faces:
            if done % FACES_PER_CHECKPOINT == 0:
                advance(done / face_total)
            done += 1
            points, directions, corners = _face_mesh(face)
            if len(corners) == 0:
                logger.warning("A face of %.6f mm2 has no triangle", face.area)
            positions.append(points - offset)
            normals.append(directions)
            triangles.append(corners + vertex_total)
            vertex_total += len(points)
            triangle_total += len(corners)
        ranges.append(
            MeshRange(
                first_triangle, triangle_total - first_triangle, first_vertex, vertex_total - first_vertex
            )
        )
    segments = [_segments(edge, face) - offset for visible in edges for edge, face in visible]
    return DisplayMesh(
        positions=np.concatenate(positions).astype(np.float32),
        normals=np.concatenate(normals).astype(np.float32),
        triangles=np.concatenate(triangles).astype(np.uint32),
        edges=np.concatenate(segments or [np.empty((0, 3))]).astype(np.float32),
        ranges=ranges,
    )


def _triangulation(face: bd.Face) -> tuple[Poly_Triangulation | None, np.ndarray, np.ndarray]:
    """Triangles of a face, with the rotation and the translation that put them in place."""
    location = TopLoc_Location()
    mesh = BRep_Tool.Triangulation_s(face.wrapped, location)
    placement = location.Transformation()
    matrix = np.array([[placement.Value(row, column) for column in range(1, 5)] for row in range(1, 4)])
    return mesh, matrix[:, :3], matrix[:, 3]


def _face_mesh(face: bd.Face) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    mesh, rotation, translation = _triangulation(face)
    if mesh is None:
        return np.empty((0, 3)), np.empty((0, 3)), np.empty((0, 3), dtype=np.int64)
    # Taken from the exact surface: averaging triangles would draw a line between two half cylinders.
    BRepLib_ToolTriangulatedShape.ComputeNormals_s(face.wrapped, mesh)
    points = np.array(mesh.InternalNodes(), dtype=np.float64).reshape(-1, 3)
    normals = np.array(mesh.InternalNormals(), dtype=np.float64).reshape(-1, 3)
    corners = np.array(mesh.InternalTriangles(), dtype=np.int64).reshape(-1, 3) - 1
    if face.wrapped.Orientation() == TopAbs_Orientation.TopAbs_REVERSED:
        corners, normals = corners[:, [0, 2, 1]], -normals
    normals = normals @ rotation.T
    normals /= np.linalg.norm(normals, axis=1, keepdims=True)
    return points @ rotation.T + translation, normals, corners


def _visible_edges(faces: Sequence[bd.Face]) -> list[tuple[bd.Edge, bd.Face]]:
    """Edges between two different surfaces, each with a face that carries its points.

    The others are seams: the STEP format needs them to close a cylinder, but nobody drew them.
    """
    surfaces = [revolution_surface(face) for face in faces]
    visible = []
    for edge, (first, *others) in faces_around_edges(faces).items():
        if any(not is_same_surface(surfaces[first], surfaces[other]) for other in others):
            visible.append((edge, faces[first]))
    return visible


def _segments(edge: bd.Edge, face: bd.Face) -> np.ndarray:
    mesh, rotation, translation = _triangulation(face)
    if mesh is None:
        return np.empty((0, 3))
    location = TopLoc_Location()
    BRep_Tool.Triangulation_s(face.wrapped, location)
    polygon = BRep_Tool.PolygonOnTriangulation_s(edge.wrapped, mesh, location)
    if polygon is None:
        return np.empty((0, 3))
    nodes = [mesh.Node(polygon.Node(i)) for i in range(1, polygon.NbNodes() + 1)]
    line = np.array([(node.X(), node.Y(), node.Z()) for node in nodes]) @ rotation.T + translation
    return np.stack([line[:-1], line[1:]], axis=1).reshape(-1, 3)
