import { BufferAttribute, BufferGeometry, DynamicDrawUsage, type WebGLProgramParametersWithUniforms } from "three";

interface Content {
  positions: Float32Array;
  normals: Float32Array;
  triangles: Uint32Array;
  edges: Float32Array;
}

/** How much everything that is drawn from a geometry is bent: 0 for its original shape. Read by the graphics card. */
export interface Bend {
  value: number;
}

/** A surface with one value at each of its points, and its edges. Both can be bent. */
export class ValueGeometry {
  readonly surface = new BufferGeometry();
  readonly edges = new BufferGeometry();
  readonly bend: Bend = { value: 0 };
  private readonly values: BufferAttribute;
  private readonly moves: BufferAttribute;
  private readonly edgeMoves: BufferAttribute;

  constructor({ positions, normals, triangles, edges }: Content) {
    this.values = new BufferAttribute(new Float32Array(positions.length / 3), 1).setUsage(DynamicDrawUsage);
    this.surface.setAttribute("position", new BufferAttribute(positions, 3));
    this.surface.setAttribute("normal", new BufferAttribute(normals, 3));
    this.surface.setAttribute("value", this.values);
    this.surface.setIndex(new BufferAttribute(triangles, 1));
    this.edges.setAttribute("position", new BufferAttribute(edges, 3));
    this.moves = new BufferAttribute(new Float32Array(positions.length), 3).setUsage(DynamicDrawUsage);
    this.edgeMoves = new BufferAttribute(new Float32Array(edges.length), 3).setUsage(DynamicDrawUsage);
    this.surface.setAttribute("move", this.moves);
    this.edges.setAttribute("move", this.edgeMoves);
  }

  /** The shape stays on the graphics card: only the values are sent again. */
  show(values: Float32Array) {
    send(values, this.values);
  }

  /** Where each point goes, and each end of an edge. */
  moveBy(moves: Float32Array, edgeMoves: Float32Array) {
    send(moves, this.moves);
    send(edgeMoves, this.edgeMoves);
  }

  /** Nothing is sent again but this number: it can change at each image. */
  bendBy(amount: number) {
    this.bend.value = amount;
  }

  dispose() {
    this.surface.dispose();
    this.edges.dispose();
  }
}

function send(numbers: Float32Array, to: BufferAttribute) {
  (to.array as Float32Array).set(numbers);
  to.needsUpdate = true;
}

/** For a material of three.js that draws something of this geometry. */
export function bentBy(bend: Bend) {
  return {
    onBeforeCompile: (shader: WebGLProgramParametersWithUniforms) => {
      shader.uniforms.bend = bend;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "attribute vec3 move;\nuniform float bend;\n#include <common>")
        .replace("#include <begin_vertex>", "vec3 transformed = position + bend * move;");
    },
    customProgramCacheKey: () => "bent",
  };
}
