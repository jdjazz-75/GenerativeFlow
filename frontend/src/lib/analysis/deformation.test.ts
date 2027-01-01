import { describe, expect, it } from "vitest";

import { sharedSurface } from "@/test/analyses";

import { amountAt, bent, factorsOf, TURN_MS } from "./deformation";
import { parseSurface } from "./surfaceFile";

/** Largest dimension of the part, in mm. */
const SIZE = 60;
const factors = (maxMm: number, size = SIZE) => {
  const found = factorsOf(maxMm, size);
  if (!found) throw new Error("nothing moves");
  return found;
};

describe("the factor chosen for the user", () => {
  it("makes the movement of any part visible, without leaving the view", () => {
    for (const size of [0.5, 60, 2000]) {
      for (let share = 1e-6; share < 1e4; share *= 1.37) {
        const { first } = factors(share * size, size);
        expect(first * share, `${share} of ${size} mm`).toBeGreaterThan(0.06);
        expect(first * share, `${share} of ${size} mm`).toBeLessThanOrEqual(0.5);
        expect(first).toBe(Number(first.toPrecision(1))); // easy to read
      }
    }
  });

  it("amplifies a stiff part", () => {
    expect(factors(1.36).first).toBe(4);
    expect(factors(0.0021).first).toBe(3000);
  });

  it("shows the real movement of a part that is soft enough to see it", () => {
    expect(factors(7).first).toBe(1);
    expect(factors(25).first).toBe(1);
  });

  it("reduces a movement so large that the part would leave the view", () => {
    expect(factors(600).first).toBe(0.01);
  });

  it("does not exist for a part that does not move, and never amplifies rounding", () => {
    expect(factorsOf(0, SIZE)).toBeNull();
    expect(factorsOf(1e-9, SIZE)).toBeNull();
  });
});

describe("the factors that can be chosen", () => {
  it("always include the one of the real shape", () => {
    for (let maxMm = 1e-5; maxMm < 1e5; maxMm *= 1.9) {
      const { first, least, most } = factors(maxMm);
      expect(least).toBeLessThanOrEqual(1);
      expect(most).toBeGreaterThanOrEqual(1);
      expect(least).toBeLessThanOrEqual(first);
      expect(most).toBeGreaterThan(least);
      expect(most).toBeGreaterThanOrEqual(first);
    }
  });

  it("follow each other by steps that are fine, and round", () => {
    for (let maxMm = 1e-5; maxMm < 1e5; maxMm *= 1.9) {
      const { first, least, most, stops } = factors(maxMm);
      expect(stops.last - stops.first).toBeGreaterThan(30);
      expect(stops.last - stops.first).toBeLessThanOrEqual(1000);
      expect(stops.at(stops.first)).toBe(least);
      expect(stops.at(stops.last)).toBe(most);
      expect(stops.at(stops.of(first))).toBeCloseTo(first, 9);
    }
    const { stops } = factors(1.36);
    expect([stops.at(stops.first), stops.at(stops.first + 1), stops.at(stops.last)]).toEqual([1, 1.1, 20]);
  });

  it("keep what the user chose, as far as this load case allows it", () => {
    const { nearest } = factors(1.36);
    expect(nearest(7)).toBe(7);
    expect(nearest(3000)).toBe(20);
    expect(nearest(0.01)).toBe(1);
  });
});

describe("the animation", () => {
  it("goes from the bent shape to the original one, and back", () => {
    expect(amountAt(4, 0)).toBe(4);
    expect(amountAt(4, TURN_MS / 4)).toBeCloseTo(2, 9);
    expect(amountAt(4, TURN_MS / 2)).toBe(0);
    expect(amountAt(4, TURN_MS)).toBe(4);
    for (let ms = 0; ms < 3 * TURN_MS; ms += 17) {
      expect(amountAt(4, ms)).toBeGreaterThanOrEqual(0);
      expect(amountAt(4, ms)).toBeLessThanOrEqual(4);
    }
  });
});

describe("the bent surface", () => {
  const surface = parseSurface(sharedSurface());
  const [weight] = surface.cases;
  if (!weight) throw new Error("no case");

  it("has each point moved by this many times its displacement", () => {
    const { positions, triangles } = bent(surface, weight, 4);
    expect([...positions]).toEqual([0, 0, 0, 10, 0, -2, 1, 10, 0, 0, 0.5, 10]);
    expect(triangles).toBe(surface.triangles);
    expect([...surface.positions]).toEqual([0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10]);
  });

  it("is the original one when there is nothing to add", () => {
    expect(bent(surface, weight, 0)).toBe(surface);
  });
});
