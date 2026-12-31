import { describe, expect, it } from "vitest";

import { libraryOf, PLA } from "@/test/materials";

import { compareWithLibrary, findMaterial, freeName } from "./comparison";

describe("the material of a project, compared with the library", () => {
  it("is the same when its five values are, whatever the note and the case of the name", () => {
    const material = { ...PLA, name: "pla", note: "fiche du fabricant" };
    expect(compareWithLibrary(material, libraryOf(PLA))).toEqual({ found: PLA, differences: [] });
  });

  it("is different as soon as one value is", () => {
    const changed = { ...PLA, young_modulus_mpa: 3100, density_g_cm3: 1.25 };
    expect(compareWithLibrary(PLA, libraryOf(changed))).toEqual({
      found: changed,
      differences: ["young_modulus_mpa", "density_g_cm3"],
    });
  });

  it("has nothing to be compared with once it is gone from the library", () => {
    const material = { ...PLA, name: "ASA" };
    expect(compareWithLibrary(material, libraryOf(PLA))).toEqual({ found: undefined, differences: [] });
  });
});

describe("the name of a copy", () => {
  it("is the next free one", () => {
    const library = libraryOf(PLA, { ...PLA, name: "pla (2)" });
    expect(freeName("PLA", library)).toBe("PLA (3)");
    expect(freeName("PLA (2)", library)).toBe("PLA (3)");
    expect(freeName("ASA", library)).toBe("ASA (2)");
  });

  it("is never too long", () => {
    const long = "x".repeat(60);
    const name = freeName(long, libraryOf({ ...PLA, name: long }));
    expect(name).toHaveLength(60);
    expect(name).toMatch(/x \(2\)$/);
  });

  it("finds an accent typed in two ways", () => {
    const library = libraryOf({ ...PLA, name: "\u00e9lastique" });
    expect(findMaterial("E\u0301lastique", library)).toBeDefined();
  });
});
