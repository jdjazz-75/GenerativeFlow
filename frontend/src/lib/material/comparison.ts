import type { Material, MaterialLibrary } from "@/lib/api/client";

import { type Field, FIELDS } from "./limits";

/** Limit of the engine, which refuses a longer name. */
export const NAME_LENGTH = 60;

/** Two names that only differ by their case are the same material. */
const identity = (name: string) => name.trim().normalize("NFC").toLowerCase();

export const isSameName = (one: string, other: string) => identity(one) === identity(other);

export const findMaterial = (name: string, library: MaterialLibrary): Material | undefined =>
  library.materials.find(({ material }) => isSameName(material.name, name))?.material;

/** The material of the library that has this name, and which values differ. The note does not count. */
export function compareWithLibrary(
  material: Material,
  library: MaterialLibrary,
): { found: Material | undefined; differences: Field[] } {
  const found = findMaterial(material.name, library);
  return { found, differences: found ? FIELDS.filter((field) => found[field] !== material[field]) : [] };
}

/** `PLA` gives `PLA (2)`, or the next free number. */
export function freeName(name: string, library: MaterialLibrary): string {
  const root = name.replace(/ \(\d+\)$/, "");
  for (let number = 2; ; number++) {
    const suffix = ` (${number})`;
    const wanted = root.slice(0, NAME_LENGTH - suffix.length) + suffix;
    if (!findMaterial(wanted, library)) return wanted;
  }
}
