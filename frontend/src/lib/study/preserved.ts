/** The matter that stays, whatever the shape: under the chosen faces, and under those of supports and loads. */
import type { Part, ShownRegion, Study } from "@/lib/api/client";
import type { Faces } from "@/lib/model/selection";

import { type FaceElement, faceElementsOf } from "./model";

export const thicknessOf = (item: FaceElement) =>
  item.kind === "preserved" ? item.element.thickness_mm : item.element.preserved_thickness_mm;

/**
 * One region for each thickness, the thickest one winning on a face that is kept several times. The same
 * matter is always written in the same way: it is only asked once.
 */
export function keptRegions(study: Study): ShownRegion[] {
  const thickness = new Map<number, number>();
  for (const item of faceElementsOf(study)) {
    for (const face of item.element.faces) thickness.set(face, Math.max(thicknessOf(item), thickness.get(face) ?? 0));
  }
  const values = [...new Set(thickness.values())].sort((a, b) => a - b);
  return values.map((thickness_mm) => ({
    faces: [...thickness].filter(([, value]) => value === thickness_mm).map(([face]) => face).sort((a, b) => a - b),
    thickness_mm,
  }));
}

/** The other elements that already keep one of these faces. */
export const keepersOf = (study: Study, faces: Faces, ownId: string | null) =>
  faceElementsOf(study).filter(({ element }) => element.id !== ownId && element.faces.some((face) => faces.includes(face)));

/** A hole kept by a support alone is still to be kept: the support may leave. */
export function facesOfHolesToKeep(part: Part, study: Study): number[] {
  const chosen = new Set(study.preserved.flatMap(({ faces }) => faces));
  return part.holes
    .filter(({ faces }) => !faces.every((face) => chosen.has(face)))
    .flatMap(({ faces }) => faces.filter((face) => !chosen.has(face)))
    .sort((a, b) => a - b);
}
