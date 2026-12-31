/** The spaces to keep empty: where they are, how they start, and what a handle does to them. */
import type { BoxObstacle, CylinderObstacle, Hole, Obstacle, Part } from "@/lib/api/client";
import type { Faces } from "@/lib/model/selection";
import { isClear } from "@/viewer/probe";

import { dot, moved, type Vector } from "./direction";
import { given, givenVector, type NumberInput, type VectorInput } from "./numberInput";

/** Limit of the engine, for places and lengths: only a guard against absurd numbers. */
export const MAX_MM = 1e8;

export interface ObstacleInput {
  kind: "obstacle";
  /** The element that is changed. Null for a new one. */
  id: string | null;
  shape: Obstacle["shape"];
  /** Null until the user chooses: the free side of the hole. */
  isOtherSide: boolean | null;
  offset: NumberInput;
  /** Null until something else is wanted: what suits the hole. */
  diameter: NumberInput | null;
  length: NumberInput | null;
  center: VectorInput;
  size: VectorInput;
  /** What the handles of the 3D view do. */
  handles: "move" | "resize";
}

/** Where an obstacle is, in the file. */
export type Space =
  | { shape: "cylinder"; start: Vector; outwards: Vector; diameter_mm: number; length_mm: number }
  | { shape: "box"; center: Vector; size: Vector };

type CylinderPlace = Pick<CylinderObstacle, "is_other_side" | "offset_mm" | "length_mm">;
type HolePlace = Pick<Hole, "axis" | "center" | "length_mm">;

const outwardsOf = ({ axis: [x, y, z] }: HolePlace, isOtherSide: boolean): Vector =>
  isOtherSide ? [0 - x, 0 - y, 0 - z] : [x, y, z];

/**
 * Where a cylinder starts and ends. The engine follows the same rule: `cylinder_ends`, in
 * backend/engine/geometry/layers.py. The same cases check both.
 */
export function cylinderEnds({ is_other_side, offset_mm, length_mm }: CylinderPlace, hole: HolePlace) {
  const outwards = outwardsOf(hole, is_other_side);
  const start = moved(hole.center, outwards, hole.length_mm / 2 + offset_mm);
  return { start, end: moved(start, outwards, length_mm), outwards };
}

/** The hole that all these faces belong to. */
export const holeOf = (part: Part, faces: Faces) =>
  faces.length === 0 ? undefined : part.holes.find((hole) => faces.every((face) => hole.faces.includes(face)));

/** Null for a cylinder whose hole is gone. */
export function spaceOf(part: Part, obstacle: Obstacle): Space | null {
  if (obstacle.shape === "box") return { shape: "box", center: obstacle.center_mm, size: obstacle.size_mm };
  const hole = holeOf(part, obstacle.hole_faces);
  if (!hole) return null;
  const { start, outwards } = cylinderEnds(obstacle, hole);
  return { shape: "cylinder", start, outwards, diameter_mm: obstacle.diameter_mm, length_mm: obstacle.length_mm };
}

/** A power of ten, for this size of part: 0.1 mm for one of 100 mm. Handles stop at each step. */
export const stepOf = ({ size_mm }: Pick<Part, "size_mm">) => 10 ** Math.floor(Math.log10(Math.max(...size_mm) / 500));

/** Without the noise of the last digits, as 0.30000000000000004. */
const clean = (value: number) => Number(value.toPrecision(12)) + 0;
const roundTo = (value: number, step: number) => clean(Math.round(value / step) * step);
/** Of the values that nobody chose: they are read more easily. */
const roundStep = (part: Part) => 10 * stepOf(part);

/** The way out that nothing closes. The way of the axis when both are free. */
const startsOnOtherSide = (part: Part, { axis, center }: Hole) =>
  !isClear(part.id, center, axis) && isClear(part.id, center, [-axis[0], -axis[1], -axis[2]]);

/** Room for the head of a screw, from the edge of the hole to beyond the part. */
function usualCylinder(part: Part, hole: Hole, is_other_side: boolean) {
  const { start, outwards } = cylinderEnds({ is_other_side, offset_mm: 0, length_mm: 0 }, hole);
  const toMiddle = dot(outwards, part.origin_mm) - dot(outwards, start);
  const halfPart = outwards.reduce((sum, along, axis) => sum + (Math.abs(along) * (part.size_mm[axis] ?? 0)) / 2, 0);
  const diameter_mm = Number((2 * hole.diameter_mm).toPrecision(6));
  const step = roundStep(part);
  const length_mm = clean(Math.ceil(clean((Math.max(0, toMiddle + halfPart) + diameter_mm) / step)) * step);
  return { diameter_mm, length_mm };
}

/** Beside the part, on the same ground: it takes nothing away until it is moved. */
function usualBox(part: Part) {
  const step = roundStep(part);
  const side = Math.max(step, roundTo(Math.max(...part.size_mm) / 4, step));
  const [x, y, z] = part.origin_mm;
  const place = (value: number) => roundTo(value, stepOf(part));
  const center: Vector = [place(x + part.size_mm[0] / 2 + side), place(y), place(z - part.size_mm[2] / 2 + side / 2)];
  return { center, size: [side, side, side] as const };
}

export function newObstacleInput(part: Part): ObstacleInput {
  const { center, size } = usualBox(part);
  return {
    kind: "obstacle",
    id: null,
    shape: part.holes.length > 0 ? "cylinder" : "box",
    isOtherSide: null,
    offset: given(0),
    diameter: null,
    length: null,
    center: givenVector(center),
    size: givenVector(size),
    handles: "move",
  };
}

export function obstacleInputOf(part: Part, obstacle: Obstacle): ObstacleInput {
  const input = { ...newObstacleInput(part), id: obstacle.id, shape: obstacle.shape };
  if (obstacle.shape === "box") {
    return { ...input, center: givenVector(obstacle.center_mm), size: givenVector(obstacle.size_mm) };
  }
  return {
    ...input,
    isOtherSide: obstacle.is_other_side,
    offset: given(obstacle.offset_mm),
    diameter: given(obstacle.diameter_mm),
    length: given(obstacle.length_mm),
  };
}

export const isPlace = ({ value }: NumberInput) => value !== null && Math.abs(value) <= MAX_MM;
export const isLength = ({ value }: NumberInput) => value !== null && value > 0 && value <= MAX_MM;

export type ObstacleProblem = { code: "no_hole" | "one_hole" | "place" | "length" };

/** About the hole of a cylinder alone. */
export function holeProblem(part: Part, faces: Faces): ObstacleProblem | null {
  if (faces.length === 0) return { code: "no_hole" };
  return holeOf(part, faces) ? null : { code: "one_hole" };
}

export function obstacleProblem(input: ObstacleInput, part: Part, faces: Faces): ObstacleProblem | null {
  const isCylinder = input.shape === "cylinder";
  const about = isCylinder ? holeProblem(part, faces) : null;
  if (about) return about;
  if (!(isCylinder ? [input.offset] : input.center).every(isPlace)) return { code: "place" };
  const lengths = isCylinder ? [input.diameter, input.length].filter((one) => one !== null) : input.size;
  return lengths.every(isLength) ? null : { code: "length" };
}

/** What can be drawn: a number that cannot be read yet is replaced by a harmless one. */
const readable = (input: NumberInput | null, isRight: (one: NumberInput) => boolean, otherwise: number) =>
  input?.value !== undefined && input.value !== null && isRight(input) ? input.value : otherwise;

const readableVector = (inputs: VectorInput, isRight: (one: NumberInput) => boolean, otherwise: Vector) =>
  inputs.map((one, axis) => readable(one, isRight, otherwise[axis] ?? 0)) as [number, number, number];

/** The obstacle that is being written, or null for a cylinder that has no hole yet. */
export function obstacleOf(
  input: ObstacleInput,
  part: Part,
  faces: Faces,
  identity: Pick<Obstacle, "id" | "number">,
): Obstacle | null {
  if (input.shape === "box") {
    const usual = usualBox(part);
    const box: BoxObstacle = {
      ...identity,
      shape: "box",
      center_mm: readableVector(input.center, isPlace, usual.center),
      size_mm: readableVector(input.size, isLength, usual.size),
    };
    return box;
  }
  const hole = holeOf(part, faces);
  if (!hole) return null;
  const is_other_side = input.isOtherSide ?? startsOnOtherSide(part, hole);
  const usual = usualCylinder(part, hole, is_other_side);
  const cylinder: CylinderObstacle = {
    ...identity,
    shape: "cylinder",
    hole_faces: [...hole.faces],
    is_other_side,
    offset_mm: readable(input.offset, isPlace, 0),
    diameter_mm: readable(input.diameter, isLength, usual.diameter_mm),
    length_mm: readable(input.length, isLength, usual.length_mm),
  };
  return cylinder;
}

/** What a handle holds when it is taken. */
export interface Grabbed {
  input: ObstacleInput;
  obstacle: Obstacle;
}

/**
 * What moving a handle writes in the fields. `by` is along the sides of a box, or has the way of a cylinder
 * as its third component. What was not moved is left as it was typed.
 */
export function movedBy({ input, obstacle }: Grabbed, by: Vector, step: number): Partial<ObstacleInput> {
  if (obstacle.shape === "cylinder") return { offset: given(roundTo(obstacle.offset_mm + by[2], step)) };
  return { center: changed(input.center, obstacle.center_mm, (place, axis) => (by[axis] ? roundTo(place + by[axis], step) : place)) };
}

/** The same for a change of size. The first component is across a cylinder. A handle never turns a shape inside out. */
export function resizedBy({ input, obstacle }: Grabbed, by: Vector, step: number): Partial<ObstacleInput> {
  const resized = (length: number, ratio = 1) => (ratio === 1 ? length : Math.max(step, roundTo(length * ratio, step)));
  if (obstacle.shape === "box") {
    return { size: changed(input.size, obstacle.size_mm, (length, axis) => resized(length, by[axis])) };
  }
  return {
    ...(by[0] === 1 ? {} : { diameter: given(resized(obstacle.diameter_mm, by[0])) }),
    ...(by[2] === 1 ? {} : { length: given(resized(obstacle.length_mm, by[2])) }),
  };
}

const changed = (inputs: VectorInput, values: Vector, change: (value: number, axis: number) => number) =>
  inputs.map((input, axis) => {
    const before = values[axis] ?? 0;
    const after = change(before, axis);
    return after === before ? input : given(after);
  }) as VectorInput;
