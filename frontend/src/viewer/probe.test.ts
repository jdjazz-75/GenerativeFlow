import { BufferAttribute, BufferGeometry } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { isInSight, probe } from "./probe";

/** A slot, 3 mm wide and 20 mm deep, opened in a block whose top is at zero. Seen in the plane of x and z. */
const PROFILE = [
  [-10, 0],
  [0, 0],
  [0, -20],
  [3, -20],
  [3, 0],
  [13, 0],
  [13, -30],
  [-10, -30],
] as const;

function block() {
  const positions = PROFILE.flatMap(([x, z], index) => {
    const [nextX, nextZ] = PROFILE[(index + 1) % PROFILE.length] ?? [0, 0];
    const [a, b, c, d] = [[x, -50, z], [nextX, -50, nextZ], [nextX, 50, nextZ], [x, 50, z]] as const;
    return [a, b, c, a, c, d].flat();
  });
  const surface = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  surface.boundsTree = new MeshBVH(surface, { indirect: true });
  return surface;
}

describe("whether a point of the surface is in sight", () => {
  const ORIGIN = [100, 0, 0] as const;
  /** Far away, at 45 degrees above the slot. */
  const EYE = [1100, 0, 1000] as const;
  const STEP = 0.25;
  const seen = (x: number, z: number, outwards: readonly [number, number, number]) =>
    isInSight("block", [x + ORIGIN[0], 0, z], outwards, EYE, STEP);

  let forget: () => void;
  beforeEach(() => {
    forget = probe({ contentId: "block", surface: block(), origin: ORIGIN });
  });
  afterEach(() => forget());

  it("sees the top, and not what is underneath", () => {
    expect(seen(-5, 0, [0, 0, 1])).toBe(true);
    expect(seen(-5, -30, [0, 0, -1])).toBe(false);
  });

  it("sees a wall of the slot down to the last ray that passes over the edge", () => {
    expect(seen(0, -1, [1, 0, 0])).toBe(true);
    expect(seen(0, -2.9, [1, 0, 0])).toBe(true);
    expect(seen(0, -3.3, [1, 0, 0])).toBe(false);
  });

  it("does not see the wall that looks the other way", () => {
    expect(seen(3, -1, [-1, 0, 0])).toBe(false);
    expect(seen(3, -0.1, [-1, 0, 0])).toBe(true); // it is at the edge, which is in sight
  });

  it("sees a surface that is almost in line with the eye, even a little under the one that is drawn", () => {
    expect(isInSight("block", [95, 0, -0.04], [0, 0, 1], [1100, 0, 60], STEP)).toBe(true);
  });

  it("hides nothing as long as the part is not known", () => {
    expect(isInSight("another", [95, 0, -30], [0, 0, -1], EYE, STEP)).toBe(true);
  });
});
