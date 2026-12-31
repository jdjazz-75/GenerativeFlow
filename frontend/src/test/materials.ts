import type { Material, MaterialLibrary } from "@/lib/api/client";

export const PLA: Material = {
  name: "PLA",
  young_modulus_mpa: 3000,
  poisson_ratio: 0.35,
  tensile_strength_mpa: 45,
  layer_strength_percent: 55,
  density_g_cm3: 1.24,
  note: "",
};

export const ASA: Material = { ...PLA, name: "ASA", young_modulus_mpa: 2020, density_g_cm3: 1.07 };

/** The PLA is the only supplied one here. */
export const libraryOf = (...materials: Material[]): MaterialLibrary => ({
  materials: materials.map((material) => ({
    material,
    is_builtin: material.name === "PLA",
    is_modified: material.name === "PLA" && material.young_modulus_mpa !== PLA.young_modulus_mpa,
  })),
  was_reset: false,
});
