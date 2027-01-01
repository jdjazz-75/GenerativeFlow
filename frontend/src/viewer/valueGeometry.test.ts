import { ShaderLib, type WebGLProgramParametersWithUniforms } from "three";
import { describe, expect, it } from "vitest";

import { bentBy, ValueGeometry } from "./valueGeometry";

const geometry = new ValueGeometry({
  positions: new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0]),
  normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
  triangles: new Uint32Array([0, 1, 2]),
  edges: new Float32Array([0, 0, 0, 10, 0, 0]),
});

describe("a geometry that can be bent", () => {
  it("has its original shape at first", () => {
    expect(geometry.bend.value).toBe(0);
  });

  it("sends the movements once, then only one number", () => {
    geometry.moveBy(new Float32Array(9).fill(0.5), new Float32Array(6).fill(0.25));
    const [moves, edgeMoves] = [geometry.surface.getAttribute("move"), geometry.edges.getAttribute("move")];
    expect([moves.getX(2), edgeMoves.getZ(1)]).toEqual([0.5, 0.25]);
    const sent = "version" in moves && moves.version;
    geometry.bendBy(4);
    expect(geometry.bend.value).toBe(4);
    expect("version" in moves && moves.version).toBe(sent);
    expect([...geometry.surface.getAttribute("position").array]).toEqual([0, 0, 0, 10, 0, 0, 0, 10, 0]);
  });
});

describe("a material of three.js that draws it", () => {
  // The one of the edges, and of the cut. Another version of three.js could be written otherwise.
  const shader = {
    uniforms: {},
    vertexShader: ShaderLib.basic.vertexShader,
  } as WebGLProgramParametersWithUniforms;
  const material = bentBy(geometry.bend);
  material.onBeforeCompile(shader);

  it("moves each point before anything else is made of it", () => {
    const [, main = ""] = shader.vertexShader.split("void main()");
    expect(shader.vertexShader).toContain("attribute vec3 move;");
    expect(main).toContain("vec3 transformed = position + bend * move;");
    expect(main).not.toContain("#include <begin_vertex>");
    expect(main.indexOf("bend * move")).toBeLessThan(main.indexOf("#include <project_vertex>"));
  });

  it("reads the number of the geometry itself", () => {
    expect(shader.uniforms.bend).toBe(geometry.bend);
  });

  it("is not mixed up with the one that draws an ordinary part", () => {
    expect(material.customProgramCacheKey()).not.toBe("");
  });
});
