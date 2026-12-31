import { Color, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { acceleratedRaycast } from "three-mesh-bvh";
import { describe, expect, it } from "vitest";

import type { MeshRange } from "@/lib/api/client";

import { parseMesh, PartGeometry } from "./partGeometry";
import { rangeOfTriangle } from "./ranges";

const COUNT = 40;

/** Forty squares side by side along X, facing up. Each one is a face with its own vertices. */
function squares() {
  const positions: number[] = [];
  const triangles: number[] = [];
  const ranges: MeshRange[] = [];
  for (let index = 0; index < COUNT; index++) {
    const first = 4 * index;
    positions.push(index, 0, 0, index + 1, 0, 0, index + 1, 1, 0, index, 1, 0);
    triangles.push(first, first + 1, first + 2, first, first + 2, first + 3);
    ranges.push({ first_triangle: 2 * index, triangle_count: 2, first_vertex: first, vertex_count: 4 });
  }
  const normals = Array.from({ length: 4 * COUNT }, () => [0, 0, 1]).flat();
  const edges = [0, 0, 0, COUNT, 0, 0];
  const buffer = new Uint8Array(16 + 4 * (positions.length + normals.length + triangles.length + edges.length));
  buffer.set(new TextEncoder().encode("GFM1"));
  buffer.set(new Uint8Array(new Uint32Array([4 * COUNT, 2 * COUNT, 2]).buffer), 4);
  buffer.set(new Uint8Array(new Float32Array([...positions, ...normals]).buffer), 16);
  buffer.set(new Uint8Array(new Uint32Array(triangles).buffer), 16 + 4 * 2 * positions.length);
  buffer.set(new Uint8Array(new Float32Array(edges).buffer), buffer.length - 24);
  return { buffer: buffer.buffer, ranges, triangles };
}

describe("PartGeometry", () => {
  it("reads the binary format", () => {
    const { buffer, triangles } = squares();
    const mesh = parseMesh(buffer);
    expect([...mesh.positions.slice(0, 6)]).toEqual([0, 0, 0, 1, 0, 0]);
    expect([...mesh.normals.slice(-3)]).toEqual([0, 0, 1]);
    expect([...mesh.triangles]).toEqual(triangles);
    expect([...mesh.edges]).toEqual([0, 0, 0, COUNT, 0, 0]);
  });

  it("refuses another format", () => {
    expect(() => parseMesh(new ArrayBuffer(16))).toThrow("unknown mesh format");
  });

  it("copies some ranges, in their colours", () => {
    const { buffer, ranges } = squares();
    const copy = new PartGeometry(buffer, ranges).copyOf([7, 3, 99], (range) => new Color(range, 0, 1));
    const values = (name: string) => [...copy.getAttribute(name).array];
    expect(values("position").slice(0, 6)).toEqual([7, 0, 0, 8, 0, 0]);
    expect(values("position").slice(12, 18)).toEqual([3, 0, 0, 4, 0, 0]);
    expect(values("normal")).toHaveLength(24);
    expect(values("color").slice(9, 15)).toEqual([7, 0, 1, 3, 0, 1]);
    expect([...(copy.index?.array ?? [])]).toEqual([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  });

  it("gives the range under the mouse", () => {
    const { buffer, ranges } = squares();
    const geometry = new PartGeometry(buffer, ranges);
    const mesh = new Mesh(geometry.surface, new MeshBasicMaterial());
    mesh.raycast = acceleratedRaycast;
    for (let index = 0; index < COUNT; index++) {
      const ray = new Raycaster(new Vector3(index + 0.3, 0.6, 5), new Vector3(0, 0, -1));
      const triangle = ray.intersectObject(mesh)[0]?.faceIndex ?? -1;
      expect(rangeOfTriangle(ranges, triangle)).toBe(index);
    }
  });

  it("paints only the ranges that change", () => {
    const { buffer, ranges } = squares();
    const geometry = new PartGeometry(buffer, ranges);
    const colors = geometry.surface.getAttribute("color") as unknown as {
      getX: (vertex: number) => number;
      updateRanges: { start: number; count: number }[];
      clearUpdateRanges: () => void;
    };
    const [grey, blue] = [new Color(0.5, 0.5, 0.5), new Color(0, 0, 1)];
    geometry.paint(() => grey);
    colors.clearUpdateRanges();
    geometry.paint((range) => (range === 3 ? blue : grey));
    expect(colors.updateRanges).toEqual([{ start: 36, count: 12 }]);
    expect([11, 12, 15, 16].map((vertex) => colors.getX(vertex))).toEqual([0.5, 0, 0, 0.5]);
  });
});
