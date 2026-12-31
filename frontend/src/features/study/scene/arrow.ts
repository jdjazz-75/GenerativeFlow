import type { Vector } from "@/lib/study/direction";

/** Of the radius of the part: visible without hiding it. */
const LONGEST = 0.4;
/** Of the longest one: a tiny force next to a huge one can still be seen. */
const SHORTEST = 0.25;

/** The length follows the force, once it is known. `largest` is the largest one of the study. */
export function arrowLength(force_n: number, largest_n: number, radius_mm: number) {
  const share = force_n > 0 && largest_n > 0 ? force_n / largest_n : 1;
  return LONGEST * radius_mm * Math.min(1, Math.max(SHORTEST, share));
}

export interface Arrow {
  start: Vector;
  /** Where the point is. */
  end: Vector;
}

/** A face that is only brushed is not pushed. */
const PUSHES = -1e-3;

/**
 * An arrow that touches a face: with its point when the load pushes on it, with its other end when it
 * pulls. Without a normal, as for a hole, it starts from there.
 */
export function arrowAt(touch: Vector, normal: Vector | null, direction: Vector, length: number): Arrow {
  const isPushing = normal !== null && dot(normal, direction) < PUSHES;
  const away = moved(touch, direction, isPushing ? -length : length);
  return isPushing ? { start: away, end: touch } : { start: touch, end: away };
}

/** A place `distance` after the end that does not touch the face. */
export function beyond({ start, end }: Arrow, isPushing: boolean, distance: number): Vector {
  const [near, far] = isPushing ? [end, start] : [start, end];
  const length = Math.hypot(far[0] - near[0], far[1] - near[1], far[2] - near[2]);
  return moved(far, [far[0] - near[0], far[1] - near[1], far[2] - near[2]], distance / length);
}

interface HoleShape {
  center: Vector;
  axis: Vector;
  length_mm: number;
  diameter_mm: number;
}

/** Where a load leaves a hole, so that the part does not hide its arrow. In the middle, if it goes into the wall. */
export function outOfHole(hole: HoleShape, direction: Vector): Vector {
  const along = Math.abs(dot(hole.axis, direction));
  const across = Math.sqrt(Math.max(0, 1 - along * along));
  const isOut = along * hole.diameter_mm > across * hole.length_mm;
  return isOut ? moved(hole.center, direction, hole.length_mm / 2 / along) : hole.center;
}

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const moved = (from: Vector, along: Vector, distance: number): Vector => [
  from[0] + along[0] * distance,
  from[1] + along[1] * distance,
  from[2] + along[2] * distance,
];
