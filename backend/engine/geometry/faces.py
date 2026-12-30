"""What each face is. Its number is its rank in the solid, the same every time a file is read."""

import itertools
import math
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from typing import Literal

import build123d as bd
import numpy as np
from nanocct.BRep import BRep_Tool
from nanocct.BRepAdaptor import BRepAdaptor_Surface
from nanocct.BRepGProp import BRepGProp, BRepGProp_Face
from nanocct.GeomAbs import GeomAbs_SurfaceType
from nanocct.gp import gp_Dir, gp_Pnt, gp_Vec
from nanocct.GProp import GProp_GProps
from nanocct.TopAbs import TopAbs_Orientation

from engine.geometry.holes import SAME_LINE_MM, CylinderPatch, Vector3

type FaceKind = Literal["plane", "cylinder", "other"]

SMOOTH_COSINE = math.cos(math.radians(1))
"""Fusion approximates some fillets: they are up to 0.4 degree away from the faces they join."""
PLACES_ALONG_EDGE = (0.05, 0.5, 0.95)
"""An edge can be smooth at one end and sharp at the other. A surface may have no normal at the very end."""


@dataclass(frozen=True, slots=True)
class Face:
    kind: FaceKind
    area_mm2: float
    center: Vector3
    """Centre of gravity of the surface."""
    direction: Vector3 | None
    """Outward normal of a plane, axis of a cylinder."""
    radius_mm: float | None
    smooth_neighbours: list[int]
    """Faces on the other side of an edge that is not sharp."""


def describe_faces(faces: Sequence[bd.Face]) -> list[Face]:
    neighbours = _smooth_neighbours(faces)
    return [_describe(face, sorted(joined)) for face, joined in zip(faces, neighbours, strict=True)]


def faces_around_edges(faces: Sequence[bd.Face]) -> dict[bd.Edge, list[int]]:
    """Numbers of the faces that share each edge. A seam closes a face on itself: it has only one."""
    around: dict[bd.Edge, list[int]] = {}
    for number, face in enumerate(faces):
        for edge in face.edges():
            numbers = around.setdefault(edge, [])
            if number not in numbers:
                numbers.append(number)
    return around


def outline_length(face: bd.Face) -> float:
    """Length of all its edges, holes included."""
    measure = GProp_GProps()
    BRepGProp.LinearProperties_s(face.wrapped, measure)
    return measure.Mass()


def cylinder_patches(faces: Sequence[bd.Face]) -> list[CylinderPatch]:
    return list(_cylinder_patches(faces))


@dataclass(frozen=True, slots=True)
class RevolutionSurface:
    """Cylinder, cone, sphere or torus: the surfaces a STEP file often cuts in two halves."""

    type: GeomAbs_SurfaceType
    place: Vector3
    axis: Vector3
    sizes: tuple[float, float]


def revolution_surface(face: bd.Face) -> RevolutionSurface | None:
    surface = BRepAdaptor_Surface(face.wrapped)
    kind = surface.GetType()
    match kind:
        case GeomAbs_SurfaceType.GeomAbs_Cylinder:
            cylinder = surface.Cylinder()
            axis = _canonical(np.array(_components(cylinder.Axis().Direction())))
            location = np.array(_components(cylinder.Location()))
            closest = _tuple(location - (location @ axis) * axis)
            return RevolutionSurface(kind, closest, _tuple(axis), (cylinder.Radius(), 0))
        case GeomAbs_SurfaceType.GeomAbs_Cone:
            cone = surface.Cone()
            axis = _canonical(np.array(_components(cone.Axis().Direction())))
            return RevolutionSurface(kind, _components(cone.Apex()), _tuple(axis), (abs(cone.SemiAngle()), 0))
        case GeomAbs_SurfaceType.GeomAbs_Sphere:
            sphere = surface.Sphere()
            return RevolutionSurface(kind, _components(sphere.Location()), (0, 0, 1), (sphere.Radius(), 0))
        case GeomAbs_SurfaceType.GeomAbs_Torus:
            torus = surface.Torus()
            axis = _canonical(np.array(_components(torus.Axis().Direction())))
            sizes = (torus.MajorRadius(), torus.MinorRadius())
            return RevolutionSurface(kind, _components(torus.Location()), _tuple(axis), sizes)
        case _:
            return None


def is_same_surface(a: RevolutionSurface | None, b: RevolutionSurface | None) -> bool:
    if a is None or b is None or a.type != b.type:
        return False
    return all(
        math.dist(first, second) <= SAME_LINE_MM
        for first, second in ((a.place, b.place), (a.axis, b.axis), (a.sizes, b.sizes))
    )


def _smooth_neighbours(faces: Sequence[bd.Face]) -> list[set[int]]:
    neighbours: list[set[int]] = [set() for _ in faces]
    # Created once: the kernel goes through every edge of the face each time.
    surfaces = [BRepGProp_Face(face.wrapped) for face in faces]
    for edge, around in faces_around_edges(faces).items():
        for a, b in itertools.combinations(around, 2):
            sides = [_normals_along(edge, faces[side], surfaces[side]) for side in (a, b)]
            if all(_is_smooth(first, second) for first, second in zip(*sides, strict=True)):
                neighbours[a].add(b)
                neighbours[b].add(a)
    return neighbours


def _normals_along(edge: bd.Edge, face: bd.Face, surface: BRepGProp_Face) -> list[gp_Vec]:
    """Outward normals of the exact surface. A null vector where there is none."""
    normals = [gp_Vec() for _ in PLACES_ALONG_EDGE]
    curve, start, end = BRep_Tool.CurveOnSurface_s(edge.wrapped, face.wrapped)
    if curve is not None:
        for place, normal in zip(PLACES_ALONG_EDGE, normals, strict=True):
            point = curve.Value(start + place * (end - start))
            surface.Normal(point.X(), point.Y(), gp_Pnt(), normal)
    return normals


def _is_smooth(first: gp_Vec, second: gp_Vec) -> bool:
    """False without a normal: it is better to miss a face than to add a wrong one."""
    return bool(first.Dot(second) > SMOOTH_COSINE * first.Magnitude() * second.Magnitude())


def _describe(face: bd.Face, smooth_neighbours: list[int]) -> Face:
    measure = GProp_GProps()
    BRepGProp.SurfaceProperties_s(face.wrapped, measure)
    area, center = measure.Mass(), _components(measure.CentreOfMass())
    surface = BRepAdaptor_Surface(face.wrapped)
    match surface.GetType():
        case GeomAbs_SurfaceType.GeomAbs_Plane:
            plane = surface.Plane()
            # The normal of the surface itself is X x Y: opposite to the axis of a left-handed plane.
            outwards = 1 if _is_reversed(face) != plane.Position().Direct() else -1
            x, y, z = _components(plane.Axis().Direction())
            return Face(
                "plane", area, center, (outwards * x, outwards * y, outwards * z), None, smooth_neighbours
            )
        case GeomAbs_SurfaceType.GeomAbs_Cylinder:
            cylinder = surface.Cylinder()
            axis = _canonical(np.array(_components(cylinder.Axis().Direction())))
            return Face("cylinder", area, center, _tuple(axis), cylinder.Radius(), smooth_neighbours)
        case _:
            return Face("other", area, center, None, None, smooth_neighbours)


def _cylinder_patches(faces: Sequence[bd.Face]) -> Iterator[CylinderPatch]:
    for index, face in enumerate(faces):
        surface = BRepAdaptor_Surface(face.wrapped)
        if surface.GetType() != GeomAbs_SurfaceType.GeomAbs_Cylinder:
            continue
        cylinder = surface.Cylinder()
        own_axis = np.array(_components(cylinder.Axis().Direction()))
        axis = _canonical(own_axis)
        location = np.array(_components(cylinder.Location()))
        height = float(location @ axis)
        same_way = float(own_axis @ axis)
        ends = [height + same_way * v for v in (surface.FirstVParameter(), surface.LastVParameter())]

        across, up = _frame(axis)
        x = np.array(_components(cylinder.XAxis().Direction()))
        y = np.array(_components(cylinder.YAxis().Direction()))
        first, last = surface.FirstUParameter(), surface.LastUParameter()
        # Angles grow the other way when the cylinder turns against the common axis.
        begin = first if float(np.cross(x, y) @ axis) > 0 else last
        towards = math.cos(begin) * x + math.sin(begin) * y
        yield CylinderPatch(
            face=index,
            radius_mm=cylinder.Radius(),
            point=_tuple(location - height * axis),
            axis=_tuple(axis),
            start_mm=min(ends),
            end_mm=max(ends),
            start_angle=math.atan2(float(towards @ up), float(towards @ across)),
            sweep=last - first,
            is_concave=_is_reversed(face) == cylinder.Direct(),
        )


def _is_reversed(face: bd.Face) -> bool:
    return bool(face.wrapped.Orientation() == TopAbs_Orientation.TopAbs_REVERSED)


def _components(value: gp_Dir | gp_Pnt) -> Vector3:
    return value.X(), value.Y(), value.Z()


def _tuple(vector: np.ndarray) -> Vector3:
    x, y, z = (float(value) for value in vector)
    return x, y, z


def _canonical(axis: np.ndarray) -> np.ndarray:
    """One direction for the two ways of writing the same axis."""
    cleaned = np.where(np.abs(axis) < 1e-9, 0.0, axis)
    first = cleaned[np.flatnonzero(cleaned)[0]]
    return np.asarray(cleaned if first > 0 else 0.0 - cleaned)


def _frame(axis: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Two directions across an axis, always the same for the same axis."""
    helper = np.zeros(3)
    helper[int(np.argmin(np.abs(axis)))] = 1.0
    across = np.cross(axis, helper)
    across /= np.linalg.norm(across)
    return across, np.cross(axis, across)
