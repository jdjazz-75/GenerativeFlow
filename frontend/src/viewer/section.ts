/** The section plane: what it hides, where it may go, and what the mouse still reaches. Display only. */
import { type Intersection, type Mesh, Plane, type Ray, type Raycaster, Vector3 } from "three";
import { useMemo } from "react";
import { acceleratedRaycast } from "three-mesh-bvh";
import { create } from "zustand";

import type { Part } from "@/lib/api/client";

import type { CameraView } from "./cameraController";
import { useViewer } from "./viewerStore";

export const AXES = ["x", "y", "z"] as const;

export type Axis = (typeof AXES)[number];
/** Towards the end of the axis (1) or its beginning (-1). */
type Side = 1 | -1;

export interface Section {
  axis: Axis;
  /** Along the axis, in mm. */
  position: number;
  hiddenSide: Side;
}

type Extent = Pick<Part, "size_mm" | "origin_mm">;

/** Where the plane may stop: round numbers, and both ends of the part. Each stop has a whole number. */
export function stopsAlong({ size_mm, origin_mm }: Extent, axis: Axis) {
  const index = AXES.indexOf(axis);
  const [size, middle] = [size_mm[index] ?? 0, origin_mm[index] ?? 0];
  const [min, max] = [middle - size / 2, middle + size / 2];
  const perMm = 10 ** -Math.floor(Math.log10(size / 200)); // from 200 to 2000 stops
  const [first, last] = [Math.floor(min * perMm), Math.ceil(max * perMm)];
  return {
    first,
    last,
    at: (stop: number) => Math.min(max, Math.max(min, stop / perMm)),
    of: (position: number) => (position <= min ? first : position >= max ? last : Math.round(position * perMm)),
  };
}

/** The side of the part that the camera sees along an axis. */
export function sideFacing({ azimuth, polar }: Pick<CameraView, "azimuth" | "polar">, axis: Axis): Side {
  const towardsCamera = { x: Math.sin(polar) * Math.cos(azimuth), y: Math.sin(polar) * Math.sin(azimuth), z: Math.cos(polar) };
  return towardsCamera[axis] >= 0 ? 1 : -1;
}

/**
 * The plane as three.js wants it: turned towards what is kept. It stands a hair's breadth on the hidden side:
 * on a flat face of the part, the graphics card would show and hide this face at random.
 */
export function clippingPlane({ axis, position, hiddenSide }: Section, margin: number) {
  const normal = new Vector3().setComponent(AXES.indexOf(axis), -hiddenSide);
  return new Plane(normal, hiddenSide * position + margin);
}

interface SectionState {
  /** With the part it belongs to: another part starts whole. */
  section: (Section & { contentId: string }) | null;
  /** Cut in the middle of the part. The side of the camera is hidden, so that the inside is visible. */
  cut: (part: Extent & Pick<Part, "id">, axis: Axis) => void;
  moveTo: (position: number) => void;
  flip: () => void;
  close: () => void;
}

export const useSection = create<SectionState>()((set) => {
  const change = (changes: (section: Section) => Partial<Section>) =>
    set(({ section }) => ({ section: section && { ...section, ...changes(section) } }));
  return {
    section: null,
    cut: (part, axis) => {
      const stops = stopsAlong(part, axis);
      const position = stops.at(stops.of(part.origin_mm[AXES.indexOf(axis)] ?? 0));
      const view = useViewer.getState().controller?.view();
      set({ section: { contentId: part.id, axis, position, hiddenSide: view ? sideFacing(view, axis) : 1 } });
    },
    moveTo: (position) => change(() => ({ position })),
    flip: () => change(({ hiddenSide }) => ({ hiddenSide: hiddenSide === 1 ? -1 : 1 })),
    close: () => set({ section: null }),
  };
});

export const useSectionOf = (contentId: string | undefined) =>
  useSection(({ section }) => (section?.contentId === contentId ? section : null));

/** Compared with the part. Ten times less is lost in single precision; ten times more opens a hole that is only touched. */
const MARGIN = 1e-5;

/** The section plane of a part of this radius, for everything that it cuts. Null when there is none. */
export function useClippingPlane(contentId: string, radius: number) {
  const section = useSectionOf(contentId);
  return useMemo(() => section && clippingPlane(section, MARGIN * radius), [section, radius]);
}

/** Distances along a ray where it is on the kept side, or null when it never is. */
export function keptStretch(ray: Ray, plane: Plane, near: number, far: number): [number, number] | null {
  const distance = plane.distanceToPoint(ray.origin);
  const approach = plane.normal.dot(ray.direction);
  if (approach === 0) return distance >= 0 ? [near, far] : null;
  const crossing = -distance / approach;
  const [start, end] = approach > 0 ? [Math.max(near, crossing), far] : [near, Math.min(far, crossing)];
  return start <= end ? [start, end] : null;
}

/** For a closed mesh drawn on both sides. A hit without `faceIndex` is on the matter that was cut. */
export function sectionRaycast(plane: Plane) {
  return function (this: Mesh, raycaster: Raycaster, hits: Intersection[]) {
    const { near, far, ray } = raycaster;
    const kept = keptStretch(ray, plane, near, far);
    if (!kept) return;
    [raycaster.near, raycaster.far] = kept;
    acceleratedRaycast.call(this, raycaster, hits);
    Object.assign(raycaster, { near, far });
    for (const hit of hits) {
      // The back of a face comes first: the ray entered the matter through the plane.
      if (hit.object === this && hit.face && hit.face.normal.dot(ray.direction) > 0) hit.faceIndex = null;
    }
  };
}
