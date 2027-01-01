import { Quaternion, Vector3 } from "three";

import { moved } from "@/lib/study/direction";
import type { Space } from "@/lib/study/obstacles";

const Z = new Vector3(0, 0, 1);

/** Its size, along its own axes: the third one is the way of a cylinder. */
export const sizeOf = (space: Space) =>
  space.shape === "box"
    ? new Vector3(...space.size)
    : new Vector3(space.diameter_mm, space.diameter_mm, space.length_mm);

/** Turn that puts Z along a cylinder. A box follows the axes of the part. */
export const turnOf = (space: Space) =>
  space.shape === "box" ? new Quaternion() : new Quaternion().setFromUnitVectors(Z, new Vector3(...space.outwards));

export const middleOf = (space: Space) =>
  space.shape === "box" ? space.center : moved(space.start, space.outwards, space.length_mm / 2);

/**
 * Where the handles are: on the point that stays in place when the size changes. A box keeps its middle,
 * and a cylinder its start.
 */
export const anchorOf = (space: Space) => new Vector3(...(space.shape === "box" ? space.center : space.start));
