import type { Material, MaterialLibrary } from "@/lib/api/client";
import { firstFreeName, isSameName } from "@/lib/format/naming";

import { type Field, FIELDS } from "./limits";

export const findMaterial = (name: string, library: MaterialLibrary): Material | undefined =>
  library.materials.find(({ material }) => isSameName(material.name, name))?.material;

/** What a new study starts with: the engine never lets it leave the library. */
export const usualMaterial = (library: MaterialLibrary | undefined) => library && findMaterial("PLA", library);

/** The material of the library that has this name, and which values differ. The note does not count. */
export function compareWithLibrary(
  material: Material,
  library: MaterialLibrary,
): { found: Material | undefined; differences: Field[] } {
  const found = findMaterial(material.name, library);
  return { found, differences: found ? FIELDS.filter((field) => found[field] !== material[field]) : [] };
}

export const freeName = (name: string, library: MaterialLibrary) =>
  firstFreeName(name, (wanted) => findMaterial(wanted, library) !== undefined);
