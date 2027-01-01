/** What was computed at one point of the part. Everything is relative to the origin of its mesh. */
import { moved, type Vector } from "@/lib/study/direction";

import type { Surface, SurfaceCase } from "./surfaceFile";

/** On the surface of one analysis: a triangle, and how much each of its corners counts. */
export interface Spot {
  triangle: number;
  weights: Vector;
}

/** On the part, whatever the analysis. */
export interface Place {
  at: Vector;
  /** Out of the matter, of length 1. */
  outwards: Vector;
}

export interface ProbedValues {
  /** Which way it moves, in mm. */
  moved: Vector;
  /** How far, in mm. */
  displacement: number;
  /** Von Mises, in MPa. */
  stress: number;
  /** The strongest tension (more than zero) or compression (less than zero), in MPa. */
  pull: number;
  /** Too close to a support or a load for the stress to be trusted. */
  isUnreliable: boolean;
}

/** Distances along a line of sight. */
export type Stretch = readonly [near: number, far: number];

/**
 * What an eye sees on a line, of length 1, between two distances. Null when there is nothing. And null when the
 * first thing is the back of a face: the section plane has opened the matter there, where nothing is known.
 */
export function spotSeen(surface: Surface, from: Vector, along: Vector, [near, far]: Stretch): Spot | null {
  let first: Hit | null = null;
  forEachHit(surface, from, along, (hit) => {
    if (hit.distance >= near && hit.distance <= far && (!first || hit.distance < first.distance)) first = { ...hit };
  });
  return spotOf(first);
}

/** The same place on the surface of another analysis, whose triangles differ. Null when it is further than `reach`. */
export function spotAt(surface: Surface, { at, outwards }: Place, reach: number): Spot | null {
  const inwards: Vector = [-outwards[0], -outwards[1], -outwards[2]];
  const from = moved(at, outwards, reach);
  const awayFrom = ({ distance }: Hit) => Math.abs(distance - reach);
  let closest: Hit | null = null;
  forEachHit(surface, from, inwards, (hit) => {
    if (hit.isBack || awayFrom(hit) > reach) return;
    if (!closest || awayFrom(hit) < awayFrom(closest)) closest = { ...hit };
  });
  return spotOf(closest);
}

export function placeOf(surface: Surface, { triangle, weights }: Spot): Place {
  const [a, b, c] = cornersOf(surface, triangle).map((corner) => vectorAt(surface.positions, corner)) as Triple<Vector>;
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
  const length = Math.hypot(...normal);
  return {
    at: mixed([a, b, c], weights),
    outwards: [normal[0] / length + 0, normal[1] / length + 0, normal[2] / length + 0], // never -0
  };
}

export function valuesAt(surface: Surface, one: SurfaceCase, { triangle, weights }: Spot): ProbedValues {
  const corners = cornersOf(surface, triangle);
  const mix = (values: Float32Array) =>
    corners.reduce((sum, corner, index) => sum + (values[corner] ?? 0) * (weights[index] ?? 0), 0);
  const move = mixed(corners.map((corner) => vectorAt(one.displacement, corner)) as Triple<Vector>, weights);
  return {
    moved: move,
    displacement: Math.hypot(...move),
    stress: mix(one.stress),
    pull: mix(one.pull),
    isUnreliable: mix(one.unreliable) > ROUNDING,
  };
}

type Triple<T> = [T, T, T];

interface Hit {
  triangle: number;
  distance: number;
  /** Of the second and of the third corner. */
  u: number;
  v: number;
  /** The line comes out of the matter. */
  isBack: boolean;
}

/** Share of a triangle. Without it, a line could go between two neighbours. */
const ROUNDING = 1e-7;

/**
 * Every triangle on a line, in any order (Möller and Trumbore, 1997). A single point is read after a click: looking
 * at each triangle is much faster than sorting them beforehand. The same object is given each time.
 */
function forEachHit({ positions, triangles }: Surface, from: Vector, along: Vector, visit: (hit: Hit) => void) {
  const [fx, fy, fz] = from;
  const [dx, dy, dz] = along;
  const hit: Hit = { triangle: 0, distance: 0, u: 0, v: 0, isBack: false };
  const read = (at: number) => positions[at] ?? 0;
  for (let corner = 0; corner < triangles.length; corner += 3) {
    const a = 3 * (triangles[corner] ?? 0);
    const b = 3 * (triangles[corner + 1] ?? 0);
    const c = 3 * (triangles[corner + 2] ?? 0);
    const [ax, ay, az] = [read(a), read(a + 1), read(a + 2)];
    const [ux, uy, uz] = [read(b) - ax, read(b + 1) - ay, read(b + 2) - az];
    const [vx, vy, vz] = [read(c) - ax, read(c + 1) - ay, read(c + 2) - az];
    const [px, py, pz] = [dy * vz - dz * vy, dz * vx - dx * vz, dx * vy - dy * vx];
    const size = ux * px + uy * py + uz * pz; // more than zero when the line meets the front
    if (size === 0) continue;
    const [sx, sy, sz] = [fx - ax, fy - ay, fz - az];
    const u = (sx * px + sy * py + sz * pz) / size;
    if (u < -ROUNDING || u > 1 + ROUNDING) continue;
    const [qx, qy, qz] = [sy * uz - sz * uy, sz * ux - sx * uz, sx * uy - sy * ux];
    const v = (dx * qx + dy * qy + dz * qz) / size;
    if (v < -ROUNDING || u + v > 1 + ROUNDING) continue;
    hit.triangle = corner / 3;
    hit.distance = (vx * qx + vy * qy + vz * qz) / size;
    [hit.u, hit.v, hit.isBack] = [u, v, size < 0];
    visit(hit);
  }
}

const spotOf = (hit: Hit | null): Spot | null =>
  hit && !hit.isBack ? { triangle: hit.triangle, weights: [1 - hit.u - hit.v, hit.u, hit.v] } : null;

const cornersOf = ({ triangles }: Surface, triangle: number): Triple<number> => [
  triangles[3 * triangle] ?? 0,
  triangles[3 * triangle + 1] ?? 0,
  triangles[3 * triangle + 2] ?? 0,
];

const vectorAt = (values: Float32Array, point: number): Vector => [
  values[3 * point] ?? 0,
  values[3 * point + 1] ?? 0,
  values[3 * point + 2] ?? 0,
];

const mixed = (corners: Triple<Vector>, weights: Vector): Vector => {
  const along = (axis: 0 | 1 | 2) =>
    corners[0][axis] * weights[0] + corners[1][axis] * weights[1] + corners[2][axis] * weights[2];
  return [along(0), along(1), along(2)];
};
