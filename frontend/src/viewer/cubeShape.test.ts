import { Triangle, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { CUBE_EDGE_DISTANCE, CUBE_SIZE, cubeGeometry, cubeTurn, cubeZone, toSurface } from "./cubeShape";

const surfaceAt = (x: number, y: number, z: number) => toSurface(new Vector3(x, y, z));

describe("shape of the view cube", () => {
  it("has flat faces, wide enough for a name", () => {
    for (const along of [0, 0.3, 0.6, 0.8]) {
      expect(surfaceAt(along, 0, 1).z).toBeGreaterThan(CUBE_SIZE / 2 - 0.05);
    }
  });

  it("has edges that are rounded, but finely", () => {
    const removed = (CUBE_SIZE / 2) * Math.SQRT2 - CUBE_EDGE_DISTANCE;
    expect(removed).toBeGreaterThan(1);
    expect(removed).toBeLessThan(3);
  });

  it("has corners cut by a flat bevel", () => {
    const towards = new Vector3(1, -1, 1).normalize();
    const depth = (x: number, y: number, z: number) => surfaceAt(x, y, z).dot(towards);
    const corner = depth(1, -1, 1);
    expect(corner).toBeLessThan((CUBE_SIZE / 2) * Math.sqrt(3) * 0.9);
    // Around the corner, the surface stays in the same plane. A rounding would leave it by 1.3 px.
    for (const near of [depth(1, -0.9, 0.9), depth(0.9, -1, 0.9), depth(0.9, -0.9, 1)]) {
      expect(Math.abs(near - corner)).toBeLessThan(0.2);
    }
  });

  it("shows its outside", () => {
    const geometry = cubeGeometry();
    const position = geometry.getAttribute("position");
    const index = [...(geometry.getIndex()?.array ?? [])];
    const outwards = Array.from({ length: index.length / 3 }, (_, i) => {
      const [a, b, c] = index.slice(3 * i, 3 * i + 3).map((v) => new Vector3().fromBufferAttribute(position, v));
      const triangle = new Triangle(a, b, c);
      return triangle.getNormal(new Vector3()).dot(triangle.getMidpoint(new Vector3()));
    });
    expect(outwards.length).toBeGreaterThan(0);
    expect(Math.min(...outwards)).toBeGreaterThan(0);
  });
});

describe("mouse on the view cube", () => {
  it("finds the 6 faces, 12 edges and 8 corners", () => {
    const steps = [-1, -0.5, 0, 0.5, 1];
    const zones = new Map<string, number>();
    for (const x of steps) {
      for (const y of steps) {
        for (const z of steps.filter((value) => Math.max(Math.abs(x), Math.abs(y), Math.abs(value)) === 1)) {
          const zone = cubeZone(surfaceAt(x, y, z));
          zones.set(zone.join(), zone.filter((value) => value !== 0).length);
        }
      }
    }
    const count = (axes: number) => [...zones.values()].filter((value) => value === axes).length;
    expect([count(1), count(2), count(3)]).toEqual([6, 12, 8]);
  });

  it("gives the side under the mouse", () => {
    expect(cubeZone(surfaceAt(0.4, -1, 0.2))).toEqual([0, -1, 0]);
    expect(cubeZone(surfaceAt(0, -1, 0.9))).toEqual([0, -1, 1]);
    expect(cubeZone(surfaceAt(1, -0.8, 0.9))).toEqual([1, -1, 1]);
  });

  it("follows the mouse: right turns it to the right, down shows its top", () => {
    expect(cubeTurn(10, 0).azimuth).toBeLessThan(0); // the camera goes the other way
    expect(cubeTurn(10, 0).polar).toBeCloseTo(0);
    expect(cubeTurn(0, 10).polar).toBeLessThan(0); // the camera goes up
    expect(cubeTurn(0, 10).azimuth).toBeCloseTo(0);
  });

  it("makes a quarter turn when the mouse goes from one vertical edge to the next", () => {
    expect(cubeTurn(CUBE_EDGE_DISTANCE * (Math.PI / 2), 0).azimuth).toBeCloseTo(-Math.PI / 2);
  });
});
