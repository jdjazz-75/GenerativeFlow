import { MOUSE } from "three";
import { describe, expect, it } from "vitest";

import {
  CUBE_SIZE,
  cubeTurn,
  createDoublePressDetector,
  framingDistance,
  graduations,
  gridPlacement,
  gridStep,
  mouseButtonsFor,
  nearestAngle,
  VIEW_DIRECTIONS,
  viewAngles,
} from "./navigation";

describe("mouse buttons", () => {
  it("follow Fusion: the middle button pans, and Shift turns this into an orbit", () => {
    // OrbitControls itself replaces PAN by ROTATE while Shift is held.
    expect(mouseButtonsFor("select")).toEqual({ LEFT: null, MIDDLE: MOUSE.PAN, RIGHT: null });
  });

  it("give the left button the action chosen in the navigation bar", () => {
    expect(mouseButtonsFor("orbit").LEFT).toBe(MOUSE.ROTATE);
    expect(mouseButtonsFor("pan").LEFT).toBe(MOUSE.PAN);
    expect(mouseButtonsFor("zoom").LEFT).toBe(MOUSE.DOLLY);
  });

  it("always keep the middle button", () => {
    for (const mode of ["select", "orbit", "pan", "zoom"] as const) {
      expect(mouseButtonsFor(mode).MIDDLE).toBe(MOUSE.PAN);
    }
  });
});

describe("double press of the middle button", () => {
  it("needs two close presses", () => {
    const presses = createDoublePressDetector();
    expect(presses.press(1000, 50, 50)).toBe(false);
    presses.release(50, 50);
    expect(presses.press(1200, 51, 50)).toBe(true);
  });

  it("ignores slow or distant presses", () => {
    const presses = createDoublePressDetector();
    expect(presses.press(1000, 50, 50)).toBe(false);
    expect(presses.press(1600, 50, 50)).toBe(false);
    expect(presses.press(1700, 90, 50)).toBe(false);
  });

  it("does not count a triple press twice", () => {
    const presses = createDoublePressDetector();
    expect([1000, 1100, 1200].map((time) => presses.press(time, 0, 0))).toEqual([false, true, false]);
  });

  it("does not take a drag for a first press", () => {
    const presses = createDoublePressDetector();
    presses.press(1000, 50, 50);
    presses.release(140, 50);
    expect(presses.press(1100, 50, 50)).toBe(false);
  });
});

describe("ground grid", () => {
  it("uses round steps that grow with the distance", () => {
    const steps = [10, 100, 450, 2000, 20000].map((distance) => gridStep(distance).minor);
    expect(steps).toEqual([1, 2, 10, 50, 500]);
  });

  it("numbers one line out of five", () => {
    expect(gridStep(450)).toEqual({ minor: 10, major: 50 });
  });

  it("numbers the lines around what the user looks at, without repeating zero", () => {
    expect(gridPlacement(100, 97, -3)).toEqual({ minor: 2, major: 10, x: 100, y: 0 });
    const numbers = graduations(100, 10);
    expect([numbers.at(0), numbers.at(-1)]).toEqual([30, 170]);
    expect(graduations(0, 10)).not.toContain(0);
  });
});

describe("view cube", () => {
  it("offers 6 faces, 12 edges and 8 corners", () => {
    const count = (axes: number) => VIEW_DIRECTIONS.filter((d) => d.filter((v) => v !== 0).length === axes).length;
    expect([count(1), count(2), count(3)]).toEqual([6, 12, 8]);
  });

  it("looks from the clicked side, Z up", () => {
    const degrees = (direction: [number, number, number]) => {
      const { azimuth, polar } = viewAngles(direction);
      return [Math.round((azimuth * 180) / Math.PI), Math.round((polar * 180) / Math.PI)];
    };
    expect(degrees([0, -1, 0])).toEqual([-90, 90]); // front
    expect(degrees([1, 0, 0])).toEqual([0, 90]); // right
    expect(degrees([0, 0, 1])).toEqual([-90, 0]); // top, X to the right
    expect(degrees([1, -1, 1])).toEqual([-45, 55]); // corner
  });

  it("follows the mouse: right turns it to the right, down shows its top", () => {
    expect(cubeTurn(10, 0).azimuth).toBeLessThan(0); // the camera goes the other way
    expect(cubeTurn(10, 0).polar).toBeCloseTo(0);
    expect(cubeTurn(0, 10).polar).toBeLessThan(0); // the camera goes up
    expect(cubeTurn(0, 10).azimuth).toBeCloseTo(0);
  });

  it("makes a quarter turn when the mouse goes from one vertical edge to the next", () => {
    // Seen from a corner, the edge in the middle is at half a diagonal from the axis.
    const halfDiagonal = CUBE_SIZE / Math.SQRT2;
    expect(cubeTurn(halfDiagonal * (Math.PI / 2), 0).azimuth).toBeCloseTo(-Math.PI / 2);
  });

  it("turns by the shortest way", () => {
    expect(nearestAngle(3, -3)).toBeCloseTo(2 * Math.PI - 3);
    expect(nearestAngle(0.5, 1)).toBeCloseTo(1);
  });
});

describe("framing", () => {
  it("steps back when the view is narrower than high", () => {
    expect(framingDistance(100, 35, 0.5)).toBeGreaterThan(framingDistance(100, 35, 1.5));
    expect(framingDistance(100, 35, 1)).toBeCloseTo(framingDistance(100, 35, 2));
  });
});
