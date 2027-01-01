import { describe, expect, it } from "vitest";

import type { Vector } from "@/lib/study/direction";
import { sharedSurface } from "@/test/analyses";

import { placeOf, spotAt, spotSeen, type Stretch, valuesAt } from "./probe";
import { parseSurface, type Surface } from "./surfaceFile";

/** A tetrahedron: a corner at the origin, and the others at 10 mm along X, Y and Z. */
const tetrahedron = parseSurface(sharedSurface());
const [weight, shock] = tetrahedron.cases;
if (!weight || !shock) throw new Error("no case");

const UP = [0, 0, 1] as const;
const DOWN = [0, 0, -1] as const;
const EVERYWHERE = [0, Infinity] as const;
/** On its flat bottom, where two corners count for 0.4 and the one along X for 0.2. */
const BELOW = [2, 4, -50] as const;

/** The same one above itself, 20 mm higher. */
const twice: Surface = {
  ...tetrahedron,
  positions: new Float32Array([
    ...tetrahedron.positions,
    ...tetrahedron.positions.map((place, index) => place + (index % 3 === 2 ? 20 : 0)),
  ]),
  triangles: new Uint32Array([...tetrahedron.triangles, ...tetrahedron.triangles.map((point) => point + 4)]),
};

const seen = (surface: Surface, from: Vector, along: Vector, stretch: Stretch) => {
  const spot = spotSeen(surface, from, along, stretch);
  if (!spot) throw new Error("nothing there");
  return spot;
};

describe("the values at a point", () => {
  it("are mixed between the corners of its triangle", () => {
    const values = valuesAt(tetrahedron, weight, seen(tetrahedron, BELOW, UP, EVERYWHERE));
    expect(values.moved.map((mm) => Number(mm.toFixed(9)))).toEqual([0.1, 0, -0.1]);
    expect(values.displacement).toBeCloseTo(Math.hypot(0.1, 0.1), 9);
    expect(values.stress).toBeCloseTo(0.4 * 8 + 0.4 * 1 + 0.2 * 2, 9);
    expect(values.pull).toBeCloseTo(0.4 * -9 + 0.4 * -1 + 0.2 * 2, 9);
  });

  it("are those of the load case, at the same place", () => {
    const values = valuesAt(tetrahedron, shock, seen(tetrahedron, BELOW, UP, EVERYWHERE));
    expect(values.displacement).toBeCloseTo(0.4 * 2 + 0.2 * 1, 9);
    expect(values.stress).toBeCloseTo(0.4 * 0.25 + 0.2 * 0.5, 9);
  });

  it("cannot be trusted as soon as one of these corners is too close to a support or a load", () => {
    const bottom = seen(tetrahedron, BELOW, UP, EVERYWHERE); // touches the corner at the origin
    const slope = seen(tetrahedron, [50, 50, 50], [-1, -1, -1], EVERYWHERE);
    expect(valuesAt(tetrahedron, weight, bottom).isUnreliable).toBe(true);
    expect(valuesAt(tetrahedron, weight, slope).isUnreliable).toBe(false);
    expect(valuesAt(tetrahedron, shock, slope).isUnreliable).toBe(true);
  });
});

describe("the point that is aimed at", () => {
  it("is on the side of the eye", () => {
    expect(placeOf(tetrahedron, seen(tetrahedron, BELOW, UP, EVERYWHERE)).at[2]).toBeCloseTo(0, 9);
    const above = placeOf(tetrahedron, seen(tetrahedron, [2, 4, 50], DOWN, EVERYWHERE));
    expect(above.at[2]).toBeCloseTo(4, 9);
    for (const part of above.outwards) expect(part).toBeCloseTo(1 / Math.sqrt(3), 9);
  });

  it("does not fall between two triangles", () => {
    expect(spotSeen(tetrahedron, [5, 0, -50], UP, EVERYWHERE)).not.toBeNull();
    expect(spotSeen(tetrahedron, [-50, 0, 5], [1, 0, 0], EVERYWHERE)).not.toBeNull();
  });

  it("is nowhere beside the part", () => {
    expect(spotSeen(tetrahedron, [8, 8, -50], UP, EVERYWHERE)).toBeNull();
    expect(spotSeen(tetrahedron, BELOW, DOWN, EVERYWHERE)).toBeNull();
  });

  it("is never on the side that the section plane hides", () => {
    // The plane is at 2 mm: behind it, the inside of the matter, where nothing is known.
    expect(spotSeen(twice, BELOW, UP, [52, Infinity])).toBeNull();
    // At 10 mm, the first one is hidden as a whole: the second one is seen through it.
    expect(placeOf(twice, seen(twice, BELOW, UP, [60, Infinity])).at[2]).toBeCloseTo(20, 9);
    // And what is hidden behind the plane is not reached either.
    expect(spotSeen(twice, BELOW, UP, [0, 40])).toBeNull();
  });
});

describe("a point found again in another analysis", () => {
  /** The bottom is cut in three around one more point. */
  const finer: Surface = {
    ...tetrahedron,
    positions: new Float32Array([...tetrahedron.positions, 1, 1, 0]),
    triangles: new Uint32Array([0, 2, 4, 2, 1, 4, 1, 0, 4, ...tetrahedron.triangles.subarray(3)]),
  };
  const place = placeOf(tetrahedron, seen(tetrahedron, BELOW, UP, EVERYWHERE));

  it("is at the same place, whatever the triangles", () => {
    const again = spotAt(finer, place, 1);
    expect(again?.triangle).toBe(1);
    expect(again && placeOf(finer, again).at.map((mm) => Number(mm.toFixed(9)))).toEqual([2, 4, 0]);
  });

  it("is on the same side of a thin wall", () => {
    const edge = { at: [9.8, 0.05, 0], outwards: [0, 0, -1] } as const; // 0.15 mm of matter above
    const spot = spotAt(tetrahedron, edge, 1);
    expect(spot && placeOf(tetrahedron, spot).outwards).toEqual([0, 0, -1]);
  });

  it("may be off the new surface by less than a voxel, but not more", () => {
    expect(spotAt(tetrahedron, { at: [2, 4, -0.5], outwards: [0, 0, -1] }, 1)).not.toBeNull();
    expect(spotAt(tetrahedron, { at: [2, 4, -1.5], outwards: [0, 0, -1] }, 1)).toBeNull();
  });
});
