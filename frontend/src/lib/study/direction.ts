/**
 * Which way a load pushes. The engine follows the same rule: backend/engine/validation/directions.py.
 * The same cases check both.
 */
import type { LoadDirection, Part } from "@/lib/api/client";
import type { Faces } from "@/lib/model/selection";

export type Vector = readonly [number, number, number];

export interface Surface {
  kind: "plane" | "hole" | "other";
  /** Outward normal of a plane, axis of a hole. */
  direction: Vector | null;
}

const SAME_WAY = Math.cos(Math.PI / 180);
const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] } as const;

export function surfacesOf(part: Part, faces: Faces): Surface[] {
  const holeAround = new Map(part.holes.flatMap((hole) => hole.faces.map((face) => [face, hole])));
  return faces.flatMap((number): Surface[] => {
    const hole = holeAround.get(number);
    if (hole) return [{ kind: "hole", direction: hole.axis }];
    const face = part.faces[number];
    if (!face) return [];
    return [face.kind === "plane" ? { kind: "plane", direction: face.direction } : { kind: "other", direction: null }];
  });
}

/** A vector of length 1. Null when the choice gives no direction for these faces. */
export function forceDirection(direction: LoadDirection, surfaces: readonly Surface[]): Vector | null {
  const { kind, vector, is_reversed } = direction;
  const found = kind === "face" ? sharedDirection(surfaces) : kind === "vector" ? vector : AXES[kind];
  if (!found) return null;
  const length = Math.hypot(...found);
  if (length === 0) return null;
  const along = (value: number) => (is_reversed ? -value : value) / length + 0; // never -0
  return [along(found[0]), along(found[1]), along(found[2])];
}

/** Into the matter of planes, or along holes. */
function sharedDirection([first, ...others]: readonly Surface[]): Vector | null {
  if (!first?.direction) return null;
  const [x, y, z] = first.direction;
  for (const { kind, direction } of others) {
    if (kind !== first.kind || !direction) return null;
    const cosine = x * direction[0] + y * direction[1] + z * direction[2];
    // The axis of a hole can be written both ways, but a plane has only one outside.
    if ((kind === "hole" ? Math.abs(cosine) : cosine) < SAME_WAY) return null;
  }
  return first.kind === "hole" ? [x, y, z] : [-x, -y, -z];
}
