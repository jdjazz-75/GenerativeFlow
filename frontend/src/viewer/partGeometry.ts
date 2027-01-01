import { Box3, BufferAttribute, BufferGeometry, type Color, Sphere } from "three";
import { MeshBVH } from "three-mesh-bvh";

import type { MeshRange } from "@/lib/api/client";

declare module "three-mesh-bvh" {
  interface MeshBVHOptions {
    /** Exists since version 0.6, but was left out of the types. */
    indirect?: boolean;
  }
}

const HEADER_BYTES = 16;

/** Read the format of specs/002-import-step-visualisation/contracts/mesh.md, without any copy. */
export function parseMesh(buffer: ArrayBuffer) {
  const signature = String.fromCharCode(...new Uint8Array(buffer, 0, 4));
  if (signature !== "GFM1") throw new Error(`unknown mesh format: ${signature}`);
  const [vertices = 0, triangles = 0, edgePoints = 0] = new Uint32Array(buffer, 4, 3);
  const normalsAt = HEADER_BYTES + 12 * vertices;
  const trianglesAt = normalsAt + 12 * vertices;
  const edgesAt = trianglesAt + 12 * triangles;
  return {
    positions: new Float32Array(buffer, HEADER_BYTES, 3 * vertices),
    normals: new Float32Array(buffer, normalsAt, 3 * vertices),
    triangles: new Uint32Array(buffer, trianglesAt, 3 * triangles),
    edges: new Float32Array(buffer, edgesAt, 3 * edgePoints),
  };
}

/** The surface alone, for something that is only drawn. */
export function surfaceOf(buffer: ArrayBuffer): BufferGeometry {
  const { positions, normals, triangles } = parseMesh(buffer);
  const surface = new BufferGeometry();
  surface.setAttribute("position", new BufferAttribute(positions, 3));
  surface.setAttribute("normal", new BufferAttribute(normals, 3));
  surface.setIndex(new BufferAttribute(triangles, 1));
  return surface;
}

/** One surface for the whole content, whose ranges are painted one by one, and its edges. */
export class PartGeometry {
  readonly surface: BufferGeometry;
  readonly edges = new BufferGeometry();
  readonly sphere: Sphere;
  private readonly colors: BufferAttribute;
  private readonly painted: (Color | undefined)[] = [];

  constructor(
    buffer: ArrayBuffer,
    readonly ranges: readonly MeshRange[],
  ) {
    const { positions, edges } = parseMesh(buffer);
    this.surface = surfaceOf(buffer);
    this.colors = new BufferAttribute(new Float32Array(positions.length), 3);
    this.surface.setAttribute("color", this.colors);
    // Without `indirect`, the triangles would be put in another order, and the ranges be wrong.
    this.surface.boundsTree = new MeshBVH(this.surface, { indirect: true });
    this.surface.computeBoundingSphere();
    this.sphere = this.surface.boundingSphere ?? new Sphere();
    this.edges.setAttribute("position", new BufferAttribute(edges, 3));
  }

  box(): Box3 {
    return this.surface.boundsTree?.getBoundingBox(new Box3()) ?? new Box3();
  }

  /** Give each range its colour. Only those that change are sent to the graphics card. */
  paint(colorOf: (range: number) => Color) {
    this.ranges.forEach(({ first_vertex: first, vertex_count: count }, index) => {
      const color = colorOf(index);
      if (this.painted[index]?.equals(color)) return;
      this.painted[index] = color;
      for (let vertex = first; vertex < first + count; vertex++) this.colors.setXYZ(vertex, color.r, color.g, color.b);
      this.colors.addUpdateRange(3 * first, 3 * count);
      this.colors.needsUpdate = true;
    });
  }

  /** A copy of these ranges alone, in these colours. */
  copyOf(numbers: readonly number[], colorOf: (range: number) => Color): BufferGeometry {
    const wanted = numbers.flatMap((number) => {
      const range = this.ranges[number];
      return range ? [{ ...range, color: colorOf(number) }] : [];
    });
    const vertices = wanted.reduce((sum, range) => sum + range.vertex_count, 0);
    const triangles = wanted.reduce((sum, range) => sum + range.triangle_count, 0);
    const [positions, normals, colors] = [0, 1, 2].map(() => new Float32Array(3 * vertices)) as [
      Float32Array,
      Float32Array,
      Float32Array,
    ];
    const index = new Uint32Array(3 * triangles);
    const source = {
      positions: this.surface.getAttribute("position").array,
      normals: this.surface.getAttribute("normal").array,
      index: this.surface.index?.array ?? [],
    };
    let vertex = 0;
    let corner = 0;
    for (const { first_vertex: first, vertex_count: count, first_triangle, triangle_count, color } of wanted) {
      positions.set(source.positions.subarray(3 * first, 3 * (first + count)), 3 * vertex);
      normals.set(source.normals.subarray(3 * first, 3 * (first + count)), 3 * vertex);
      for (let at = vertex; at < vertex + count; at++) colors.set([color.r, color.g, color.b], 3 * at);
      for (let at = 3 * first_triangle; at < 3 * (first_triangle + triangle_count); at++) {
        index[corner++] = (source.index[at] ?? first) - first + vertex;
      }
      vertex += count;
    }
    const copy = new BufferGeometry();
    copy.setAttribute("position", new BufferAttribute(positions, 3));
    copy.setAttribute("normal", new BufferAttribute(normals, 3));
    copy.setAttribute("color", new BufferAttribute(colors, 3));
    copy.setIndex(new BufferAttribute(index, 1));
    return copy;
  }

  dispose() {
    this.surface.dispose();
    this.edges.dispose();
  }
}
