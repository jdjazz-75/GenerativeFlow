import { BufferAttribute, BufferGeometry, DynamicDrawUsage } from "three";

interface Content {
  positions: Float32Array;
  normals: Float32Array;
  triangles: Uint32Array;
  edges: Float32Array;
}

/** A surface with one value at each of its points, and its edges. */
export class ValueGeometry {
  readonly surface = new BufferGeometry();
  readonly edges = new BufferGeometry();
  private readonly values: BufferAttribute;

  constructor({ positions, normals, triangles, edges }: Content) {
    this.values = new BufferAttribute(new Float32Array(positions.length / 3), 1).setUsage(DynamicDrawUsage);
    this.surface.setAttribute("position", new BufferAttribute(positions, 3));
    this.surface.setAttribute("normal", new BufferAttribute(normals, 3));
    this.surface.setAttribute("value", this.values);
    this.surface.setIndex(new BufferAttribute(triangles, 1));
    this.edges.setAttribute("position", new BufferAttribute(edges, 3));
  }

  /** The shape stays on the graphics card: only the values are sent again. */
  show(values: Float32Array) {
    (this.values.array as Float32Array).set(values);
    this.values.needsUpdate = true;
  }

  dispose() {
    this.surface.dispose();
    this.edges.dispose();
  }
}
