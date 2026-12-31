import { readFileSync } from "node:fs";
import { join } from "node:path";

import { BoxGeometry } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { afterEach, describe, expect, it } from "vitest";

import type { CylinderObstacle, Hole, Part } from "@/lib/api/client";
import { examplePart as part } from "@/test/parts";
import { box, cylinder } from "@/test/studies";
import { probe } from "@/viewer/probe";

import type { Vector } from "./direction";
import { typed } from "./numberInput";
import {
  cylinderEnds,
  type Grabbed,
  movedBy,
  newObstacleInput,
  obstacleInputOf,
  obstacleOf,
  obstacleProblem,
  resizedBy,
  spaceOf,
  stepOf,
} from "./obstacles";

interface Case {
  name: string;
  hole: Pick<Hole, "axis" | "center" | "length_mm">;
  obstacle: Pick<CylinderObstacle, "is_other_side" | "offset_mm" | "diameter_mm" | "length_mm">;
  start: Vector;
  end: Vector;
}

/** The engine is checked with the same file. */
const CASES = JSON.parse(
  readFileSync(join(import.meta.dirname, "../../../../backend/tests/fixtures/obstacles.json"), "utf-8"),
) as Case[];

const isNear = (a: Vector, b: Vector) => a.every((value, axis) => Math.abs(value - (b[axis] ?? NaN)) < 1e-9);
const NEW = { id: "new", number: 1 };
const start = newObstacleInput(part);
/** The second hole of the example part, in two halves, along Z. */
const HOLE = [4, 5];

describe("a cylinder", () => {
  it.each(CASES)("stands where the engine sees it: $name", ({ hole, obstacle, start, end }) => {
    const found = cylinderEnds(obstacle, hole);
    expect(isNear(found.start, start)).toBe(true);
    expect(isNear(found.end, end)).toBe(true);
  });

  it("starts at the edge of its hole, twice as wide, and goes out of the part", () => {
    expect(obstacleOf(start, part, HOLE, NEW)).toEqual({
      ...cylinder,
      ...NEW,
      offset_mm: 0,
      diameter_mm: 10,
      length_mm: 10,
    });
    // 6 mm of the part are above this hole, which is not as deep as the part.
    expect(obstacleOf(start, part, [3], NEW)).toMatchObject({ diameter_mm: 6, length_mm: 12 });
  });

  it("goes out of the part whatever the way of the hole and the place of the part", () => {
    const [first] = part.holes;
    if (!first) throw new Error("no hole");
    const hole: Hole = { ...first, axis: [0.6, 0, -0.8], center: [100, 0, 30] };
    const slanted: Part = { ...part, origin_mm: [100, 0, 30], holes: [hole] };
    const found = obstacleOf(start, slanted, hole.faces, NEW);
    const space = found && spaceOf(slanted, found);
    if (space?.shape !== "cylinder") throw new Error("no cylinder");
    const end = cylinderEnds(found as CylinderObstacle, hole).end;
    // Beyond the corner of the box of the part that is the furthest on this side.
    const along = (point: Vector) => 0.6 * point[0] - 0.8 * point[2];
    expect(along(end)).toBeGreaterThanOrEqual(along([140, 0, 20]) + first.diameter_mm);
  });

  it("does not exist without a hole, or with something else", () => {
    expect(obstacleOf(start, part, [], NEW)).toBeNull();
    expect(obstacleProblem(start, part, [])).toEqual({ code: "no_hole" });
    for (const faces of [[0], [4, 5, 6], [0, 4, 5]]) {
      expect(obstacleOf(start, part, faces, NEW)).toBeNull();
      expect(obstacleProblem(start, part, faces)).toEqual({ code: "one_hole" });
    }
    expect(obstacleProblem(start, part, HOLE)).toBeNull();
    expect(spaceOf({ ...part, holes: [] }, cylinder)).toBeNull();
  });
});

describe("the side of a new cylinder", () => {
  let forget = () => {};
  afterEach(() => forget());

  /** A wall across the axis of the hole, at this height. */
  const wallAt = (z: number) => {
    const surface = new BoxGeometry(200, 200, 1).translate(0, 0, z);
    surface.boundsTree = new MeshBVH(surface);
    forget = probe({ contentId: part.id, surface, origin: part.origin_mm });
  };
  const isOther = (input = start) => (obstacleOf(input, part, HOLE, NEW) as CylinderObstacle).is_other_side;

  it("is the one that nothing closes", () => {
    wallAt(15);
    expect(isOther()).toBe(true);
    wallAt(-15);
    expect(isOther()).toBe(false);
  });

  it("follows the axis when both are free, or as long as the part is not there", () => {
    expect(isOther()).toBe(false);
  });

  it("is the one of the user as soon as there is one", () => {
    wallAt(15);
    expect(isOther({ ...start, isOtherSide: false })).toBe(false);
  });
});

describe("a box", () => {
  const input = { ...start, shape: "box" as const };

  it("starts beside the part, on the same ground, without touching it", () => {
    const found = obstacleOf(input, part, [], NEW);
    expect(found).toEqual({ ...box, ...NEW, center_mm: [60, 0, 0], size_mm: [20, 20, 20] });
  });

  it("does not depend on what is selected", () => {
    expect(obstacleProblem(input, part, [0, 6])).toBeNull();
    expect(obstacleOf(input, part, [0, 6], NEW)).not.toBeNull();
  });

  it("is the only shape at first on a part without any hole", () => {
    expect(newObstacleInput({ ...part, holes: [] }).shape).toBe("box");
  });
});

describe("a number that is not right", () => {
  it("is refused, and drawn as if it was not there", () => {
    const faulty = [
      { input: { ...start, diameter: typed("0") }, code: "length" },
      { input: { ...start, length: typed("") }, code: "length" },
      { input: { ...start, offset: typed("x") }, code: "place" },
      { input: { ...start, offset: typed("1e9") }, code: "place" },
    ];
    for (const { input, code } of faulty) {
      expect(obstacleProblem(input, part, HOLE)).toEqual({ code });
      expect(obstacleOf(input, part, HOLE, NEW)).toEqual(obstacleOf(start, part, HOLE, NEW));
    }
    const wide = { ...obstacleInputOf(part, box), size: [typed("1"), typed("-2"), typed("3")] as typeof start.size };
    expect(obstacleProblem(wide, part, [])).toEqual({ code: "length" });
    expect(obstacleOf(wide, part, [], NEW)).toMatchObject({ size_mm: [1, 20, 3] });
  });

  it("of the other shape does not matter", () => {
    expect(obstacleProblem({ ...start, center: [typed("x"), typed(""), typed("")] }, part, HOLE)).toBeNull();
    expect(obstacleProblem({ ...start, shape: "box", offset: typed("x") }, part, [])).toBeNull();
  });
});

describe("a handle", () => {
  const step = stepOf(part);
  const hold = (obstacle: typeof box | typeof cylinder): Grabbed => ({ input: obstacleInputOf(part, obstacle), obstacle });
  const result = (held: Grabbed, changes: object) =>
    obstacleOf({ ...held.input, ...changes }, part, HOLE, { id: held.obstacle.id, number: 1 });

  it("stops at round values, for the size of the part", () => {
    expect(step).toBe(0.1);
    expect(stepOf({ size_mm: [2000, 100, 100] })).toBe(1);
    expect(stepOf({ size_mm: [0.5, 0.3, 0.2] })).toBeCloseTo(0.001);
  });

  it("moves a box, and leaves the other fields as they were typed", () => {
    const held = hold(box);
    held.input.center[1] = typed("abc");
    const changes = movedBy(held, [-12.3456, 0, 0.02], step);
    expect(changes).toEqual({ center: [{ typed: null, value: 37.7 }, held.input.center[1], held.input.center[2]] });
  });

  it("slides a cylinder along its axis", () => {
    expect(result(hold(cylinder), movedBy(hold(cylinder), [0, 0, -3.14159], step))).toEqual({ ...cylinder, offset_mm: -3.1 });
  });

  it("changes the size it is on, and never turns a shape inside out", () => {
    expect(result(hold(box), resizedBy(hold(box), [1, 1.5, 1], step))).toEqual({ ...box, size_mm: [20, 15, 10] });
    expect(result(hold(box), resizedBy(hold(box), [2, 2, 2], step))).toEqual({ ...box, size_mm: [40, 20, 20] });
    expect(result(hold(box), resizedBy(hold(box), [-3, 1, 1], step))).toEqual({ ...box, size_mm: [0.1, 10, 10] });
    expect(resizedBy(hold(cylinder), [1.5, 1, 1], step)).toEqual({ diameter: { typed: null, value: 18 } });
    expect(resizedBy(hold(cylinder), [1, 1, 0.5], step)).toEqual({ length: { typed: null, value: 15 } });
  });

  it("gives the same obstacle as the keyboard", () => {
    const dragged = result(hold(cylinder), { ...movedBy(hold(cylinder), [0, 0, 2.52], step) });
    const written = result(hold(cylinder), { offset: typed("2,5") });
    expect(dragged).toEqual(written);
  });
});
