import { describe, expect, it } from "vitest";

import { fileNameProblem } from "./files";

describe("fileNameProblem", () => {
  it.each(["part.step", "part.stp", "PART.STEP", "a.b.Stp", "pièce n°2.step"])("accepts %s", (name) => {
    expect(fileNameProblem(name)).toBeNull();
  });

  it.each(["part.stl", "part.OBJ", "part.3mf"])("recognises the mesh %s", (name) => {
    expect(fileNameProblem(name)).toBe("mesh_format");
  });

  it.each(["part.f3d", "part", "step", "part.step.zip", ""])("refuses %j", (name) => {
    expect(fileNameProblem(name)).toBe("unsupported_format");
  });
});
