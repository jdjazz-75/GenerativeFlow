import { describe, expect, it } from "vitest";

import { sharedSurface } from "@/test/analyses";

import { parseSurface } from "./surfaceFile";

describe("the file of results", () => {
  it("is read as the engine wrote it", () => {
    const surface = parseSurface(sharedSurface());
    expect([...surface.positions]).toEqual([0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10]);
    expect([...surface.normals.slice(0, 6)]).toEqual([0, 0, -1, 1, 0, 0]);
    expect([...surface.triangles]).toEqual([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]);
    expect([...surface.edges]).toEqual([0, 0, 0, 10, 0, 0, 0, 0, 0, 0, 0, 10]);
    expect(surface.cases).toHaveLength(2);
    const [first, second] = surface.cases;
    expect([...(first?.unreliable ?? [])]).toEqual([1, 0, 0, 0]);
    expect([...(first?.displacement ?? [])]).toEqual([0, 0, 0, 0, 0, -0.5, 0.25, 0, 0, 0, 0.125, 0]);
    expect([...(first?.stress ?? [])]).toEqual([8, 2, 1, 4]);
    expect([...(first?.pull ?? [])]).toEqual([-9, 2, -1, 4]);
    expect([...(first?.edgeDisplacement ?? [])]).toEqual([0, 0, 0, 0, 0, -0.5, 0, 0, 0, 0, 0.125, 0]);
    expect([...(second?.unreliable ?? [])]).toEqual([1, 1, 0, 0]);
    expect([...(second?.pull ?? [])]).toEqual([0, 0.5, -0.25, 0.75]);
    expect([...(second?.edgeDisplacement ?? [])]).toEqual([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 3, 0]);
  });

  it("is refused when something is missing or added", () => {
    const whole = sharedSurface();
    const longer = new Uint8Array(whole.byteLength + 4);
    longer.set(new Uint8Array(whole));
    for (const broken of [whole.slice(0, -4), longer.buffer, whole.slice(0, 12), new ArrayBuffer(0)]) {
      expect(() => parseSurface(broken)).toThrow("damaged");
    }
  });

  it("is refused when it is something else", () => {
    const other = new Uint8Array(sharedSurface());
    other[3] = "9".charCodeAt(0);
    expect(() => parseSurface(other.buffer)).toThrow("damaged");
  });
});
