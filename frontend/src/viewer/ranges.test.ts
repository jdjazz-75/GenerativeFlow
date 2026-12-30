import { describe, expect, it } from "vitest";

import type { MeshRange } from "@/lib/api/client";

import { rangeOfTriangle } from "./ranges";

const ranges: MeshRange[] = [2, 1, 12, 5].map((count, index, counts) => ({
  first_triangle: counts.slice(0, index).reduce((sum, value) => sum + value, 0),
  triangle_count: count,
  first_vertex: 0,
  vertex_count: 0,
}));

describe("rangeOfTriangle", () => {
  it("finds the range of each triangle", () => {
    const found = Array.from({ length: 20 }, (_, triangle) => rangeOfTriangle(ranges, triangle));
    expect(found).toEqual([0, 0, 1, ...Array<number>(12).fill(2), 3, 3, 3, 3, 3]);
  });

  it("finds nothing outside", () => {
    expect(rangeOfTriangle(ranges, 20)).toBeNull();
    expect(rangeOfTriangle(ranges, -1)).toBeNull();
    expect(rangeOfTriangle([], 0)).toBeNull();
  });
});
