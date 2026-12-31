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

/** One surface for the whole content, whose ranges are painted one by one, and its edges. */
export class PartGeometry {
  readonly surface = new BufferGeometry();
  readonly edges = new BufferGeometry();
  readonly sphere: Sphere;
  private readonly colors: BufferAttribute;
  private readonly painted: (Color | undefined)[] = [];

  constructor(
    buffer: ArrayBuffer,
    readonly ranges: readonly MeshRange[],
  ) {
    const { positions, normals, triangles, edges } = parseMesh(buffer);
    this.colors = new BufferAttribute(new Float32Array(positions.length), 3);
    this.surface.setAttribute("position", new BufferAttribute(positions, 3));
    this.surface.setAttribute("normal", new BufferAttribute(normals, 3));
    this.surface.setAttribute("color", this.colors);
    this.surface.setIndex(new BufferAttribute(triangles, 1));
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

  dispose() {
    this.surface.dispose();
    this.edges.dispose();
  }
}
