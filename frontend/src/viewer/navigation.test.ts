import { MOUSE } from "three";
import { describe, expect, it } from "vitest";

import {
  createDoublePressDetector,
  framingDistance,
  graduations,
  gridPlacement,
  gridStep,
  mouseButtonsFor,
  nearestAngle,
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
    const values = (center: number) => graduations(center, 10, "fr").map(({ value }) => value);
    expect([values(100).at(0), values(100).at(-1)]).toEqual([30, 170]);
    expect(values(0)).not.toContain(0);
  });

  it("writes large numbers as the language does", () => {
    const texts = (language: "fr" | "en") => graduations(0, 5000, language).map(({ text }) => text.replace(/\s/g, " "));
    expect(texts("fr")).toContain("5 000");
    expect(texts("en")).toContain("-10,000");
  });
});

describe("view cube", () => {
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
