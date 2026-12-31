import { Box3, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { HOME_DIRECTION } from "./navigation";
import { frameBox, uprightPixels } from "./thumbnail";

const corners = ({ min, max }: Box3) =>
  [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => new Vector3(x, y, z))));

describe("the camera of a picture", () => {
  it.each([
    ["a cube", [-10, -10, -10], [10, 10, 10]],
    ["a long bar", [0, 0, 0], [300, 5, 5]],
    ["a tower", [0, 0, 0], [5, 5, 300]],
    ["a thin plate, far away", [100_000, -50_000, 0], [100_200, -49_900, 0.4]],
    ["a tiny part", [0, 0, 0], [0.1, 0.2, 0.1]],
  ] as const)("sees the whole of %s, as close as it can", (_, min, max) => {
    const box = new Box3(new Vector3(...min), new Vector3(...max));
    const camera = new PerspectiveCamera(35, 1.6);
    frameBox(camera, box, HOME_DIRECTION);
    const seen = corners(box).map((corner) => corner.project(camera));
    const reach = Math.max(...seen.flatMap(({ x, y }) => [Math.abs(x), Math.abs(y)]));
    expect(reach).toBeGreaterThan(0.93);
    expect(reach).toBeLessThan(0.95);
    for (const { z } of seen) expect(Math.abs(z)).toBeLessThanOrEqual(1);
  });
});

describe("the pixels of a picture", () => {
  it("are put the right way up", () => {
    const [low, high] = [
      [10, 20, 30, 255],
      [40, 50, 60, 255],
    ] as const;
    expect([...(uprightPixels(new Uint8ClampedArray([...low, ...high]), 1) ?? [])]).toEqual([...high, ...low]);
  });

  it("keep their colour on the border of the part, where they are half transparent", () => {
    // Half of the light of a pixel of value 200, as the graphics card writes it.
    const half = Math.round(200 * 0.5 ** (1 / 2.2));
    const [red = 0, , , alpha] = uprightPixels(new Uint8ClampedArray([half, half, half, 128]), 1) ?? [];
    expect(Math.abs(red - 200)).toBeLessThanOrEqual(1);
    expect(alpha).toBe(128);
  });

  it("are not a picture when nothing was drawn", () => {
    expect(uprightPixels(new Uint8ClampedArray(16), 2)).toBeNull();
  });
});
