import { describe, expect, it } from "vitest";

import { arrowAt, arrowLength, beyond, outOfHole } from "./arrow";

const UP = [0, 0, 1] as const;
const DOWN = [0, 0, -1] as const;

describe("the length of an arrow", () => {
  it("follows the force, between two lengths that can both be read", () => {
    expect(arrowLength(1000, 1000, 50)).toBe(20);
    expect(arrowLength(500, 1000, 50)).toBe(10);
    expect(arrowLength(0.001, 1000, 50)).toBe(5);
    expect(arrowLength(300, 1000, 50)).toBeCloseTo(6);
  });

  it("shows the direction as soon as the faces are chosen, before the force is typed", () => {
    expect(arrowLength(0, 0, 50)).toBe(20);
    expect(arrowLength(-5, 1000, 50)).toBe(20);
  });
});

describe("the place of an arrow", () => {
  it("its point touches the face when it pushes", () => {
    expect(arrowAt([1, 2, 8], UP, DOWN, 10)).toEqual({ start: [1, 2, 18], end: [1, 2, 8] });
  });

  it("it starts from the face when it pulls, or goes along it", () => {
    expect(arrowAt([1, 2, 8], UP, UP, 10)).toEqual({ start: [1, 2, 8], end: [1, 2, 18] });
    expect(arrowAt([1, 2, 8], UP, [1, 0, 0], 10)).toEqual({ start: [1, 2, 8], end: [11, 2, 8] });
  });

  it("its value is written further than its free end, without hiding it", () => {
    expect(beyond({ start: [1, 2, 18], end: [1, 2, 8] }, true, 4)).toEqual([1, 2, 22]);
    expect(beyond({ start: [1, 2, 8], end: [1, 2, 18] }, false, 4)).toEqual([1, 2, 22]);
  });

  it("it comes out of a hole by its end, or else starts from its middle", () => {
    const hole = { center: [0, 0, 4] as const, axis: UP, length_mm: 8, diameter_mm: 5 };
    expect(outOfHole(hole, DOWN)).toEqual([0, 0, 0]);
    expect(outOfHole(hole, UP)).toEqual([0, 0, 8]);
    expect(outOfHole(hole, [1, 0, 0])).toEqual([0, 0, 4]);
    const [x, , z] = outOfHole(hole, [Math.sin(0.3), 0, Math.cos(0.3)]);
    expect(z).toBeCloseTo(8);
    expect(x).toBeCloseTo(4 * Math.tan(0.3));
    expect(arrowAt([0, 0, 8], null, UP, 10)).toEqual({ start: [0, 0, 8], end: [0, 0, 18] });
  });
});
