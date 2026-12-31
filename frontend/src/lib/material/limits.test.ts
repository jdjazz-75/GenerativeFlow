import { describe, expect, it } from "vitest";

import { type Field, FIELDS, judge } from "./limits";

describe("the values of a material", () => {
  it.each<[Field, string, string]>([
    ["young_modulus_mpa", "3", "a modulus in GPa"],
    ["density_g_cm3", "1240", "a density in kg/m³"],
    ["layer_strength_percent", "0,55", "a fraction instead of a percentage"],
    ["tensile_strength_mpa", "45000000", "a strength in Pa"],
    ["poisson_ratio", "0,1", "a ratio that no plastic has"],
  ])("%s: %s is unlikely, as %s", (field, text) => {
    expect(judge(field, text)).toBe("unlikely");
  });

  it.each<[Field, string[]]>([
    ["young_modulus_mpa", ["0", "-3000"]],
    ["poisson_ratio", ["-0,1", "0,5", "35"]],
    ["tensile_strength_mpa", ["0", "-45"]],
    ["layer_strength_percent", ["0", "-5", "100,1"]],
    ["density_g_cm3", ["0", "-1"]],
  ])("%s: %j are impossible", (field, texts) => {
    for (const text of texts) expect(judge(field, text)).toBe("impossible");
  });

  it("accepts every usual filament, from a soft TPU to a composite, limits included", () => {
    const usual: Record<Field, string[]> = {
      young_modulus_mpa: ["20", "3000", "30 000"],
      poisson_ratio: ["0,20", "0.35", "0,48"],
      tensile_strength_mpa: ["5", "45", "300"],
      layer_strength_percent: ["10", "55", "100"],
      density_g_cm3: ["0,4", "1.24", "5"],
    };
    for (const field of FIELDS) for (const text of usual[field]) expect(judge(field, text), text).toBe("fine");
  });

  it("tells an empty field from one that is not a number", () => {
    expect(judge("poisson_ratio", "  ")).toBe("empty");
    expect(judge("poisson_ratio", "environ 0,3")).toBe("unreadable");
  });
});
