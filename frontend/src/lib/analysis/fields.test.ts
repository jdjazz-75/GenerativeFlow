import { describe, expect, it } from "vitest";

import { caseResult, sharedSurface } from "@/test/analyses";

import { beyondScale, extremesOf, scaleOf, type Scale, ticksOf, valuesOf } from "./fields";
import { parseSurface, type SurfaceCase } from "./surfaceFile";

const firstCase = (): SurfaceCase => {
  const [one] = parseSurface(sharedSurface()).cases;
  if (!one) throw new Error("no case");
  return one;
};

describe("the values that are shown", () => {
  it("are one for each point, whatever the field", () => {
    expect([...valuesOf("displacement", firstCase())]).toEqual([0, 0.5, 0.25, 0.125]);
    expect([...valuesOf("stress", firstCase())]).toEqual([8, 2, 1, 4]);
    expect([...valuesOf("pull", firstCase())]).toEqual([-9, 2, -1, 4]);
  });
});

describe("the scale of the colours", () => {
  const scale = (low: number, high: number): Scale => ({ low, high });

  it("goes from nothing to the announced maximum", () => {
    expect(scaleOf("displacement", caseResult("case"))).toEqual(scale(0, 0.5));
    expect(scaleOf("stress", caseResult("case"))).toEqual(scale(0, 4));
  });

  it("has zero in its middle for tension and compression, whichever is the strongest", () => {
    expect(scaleOf("pull", caseResult("case"))).toEqual(scale(-4, 4));
    expect(scaleOf("pull", caseResult("case", { max_compression_mpa: -7 }))).toEqual(scale(-7, 7));
  });

  it("is graduated from one end to the other", () => {
    expect(ticksOf(scale(0, 4))).toEqual([0, 1, 2, 3, 4]);
    expect(ticksOf(scale(-4, 4))).toEqual([-4, -2, 0, 2, 4]);
    expect(ticksOf(scale(-0.3, 0.3))[2]).toBe(0);
  });

  it("has a single graduation when nothing moves nor works", () => {
    const nothing = caseResult("case", { max_displacement_mm: 0, max_tension_mpa: 0, max_compression_mpa: -0 });
    expect(ticksOf(scaleOf("displacement", nothing))).toEqual([0]);
    expect(ticksOf(scaleOf("pull", nothing))).toEqual([0]);
  });

  it("says what goes beyond it, on each side", () => {
    expect(beyondScale(valuesOf("stress", firstCase()), scale(0, 4))).toEqual({ low: null, high: 8 });
    expect(beyondScale(valuesOf("pull", firstCase()), scale(-4, 4))).toEqual({ low: -9, high: null });
    expect(beyondScale(valuesOf("displacement", firstCase()), scale(0, 0.5))).toEqual({ low: null, high: null });
  });

  it("does not take a rounding for something beyond", () => {
    const rounded = Math.fround(0.1); // a little more than 0.1
    expect(beyondScale(new Float32Array([rounded, -rounded]), scale(-0.1, 0.1))).toEqual({ low: null, high: null });
  });
});

describe("the places that are marked", () => {
  const places = (field: Parameters<typeof extremesOf>[0], changes = {}) =>
    extremesOf(field, caseResult("case", changes), valuesOf(field, firstCase()));

  it("are those of the announced values, not of a peak that was put aside", () => {
    expect(places("displacement")).toEqual([{ kind: "maximum", value: 0.5, vertex: 1 }]);
    expect(places("stress")).toEqual([{ kind: "maximum", value: 4, vertex: 3 }]);
    expect(places("pull")).toEqual([
      { kind: "tension", value: 4, vertex: 3 },
      { kind: "compression", value: -1, vertex: 2 },
    ]);
  });

  it("are missing where there is nothing", () => {
    expect(places("stress", { max_stress_mpa: 0 })).toEqual([]);
    expect(places("pull", { max_compression_mpa: 0 })).toEqual([{ kind: "tension", value: 4, vertex: 3 }]);
  });
});
