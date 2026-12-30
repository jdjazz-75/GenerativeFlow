import type { Face, Hole, Part } from "@/lib/api/client";

/** Numbers of faces: their ranks in the part. A hole is always selected with all its faces. */
export type Faces = readonly number[];

/** What a click on a face designates: the face, or the whole hole it belongs to. */
export const wholeItem = (holes: readonly Hole[], face: number): Faces =>
  holes.find((hole) => hole.faces.includes(face))?.faces ?? [face];

/** The selection after a click. With Ctrl, the item is added, or removed when it was already there. */
export function afterClick(selected: Faces, item: Faces, withCtrl: boolean): Faces {
  if (!withCtrl) return item;
  const before = new Set(selected);
  if (item.every((face) => before.has(face))) {
    const removed = new Set(item);
    return selected.filter((face) => !removed.has(face));
  }
  return [...selected, ...item.filter((face) => !before.has(face))];
}

export type Item = { hole: Hole } | { face: Face };

/** A larger selection, or why there is nothing to add. */
export type Extension =
  | { selected: Faces }
  | { blocked: "no_hole" | "no_other_hole" | "no_selection" | "no_tangent_face" };

/** Add the holes that have the diameter of a selected one. */
export function withSimilarHoles(part: Part, selected: Faces): Extension {
  const before = new Set(selected);
  const groups = holeGroups(part.holes).filter((group) =>
    group.holes.some((hole) => hole.faces.every((face) => before.has(face))),
  );
  if (groups.length === 0) return { blocked: "no_hole" };
  const added = groups.flatMap((group) => group.faces).filter((face) => !before.has(face));
  return added.length > 0 ? { selected: [...selected, ...added] } : { blocked: "no_other_hole" };
}

/** Add the faces that continue the selection without any sharp edge, from one to the next. */
export function withTangentFaces(part: Part, selected: Faces): Extension {
  if (selected.length === 0) return { blocked: "no_selection" };
  const holeAround = new Map(part.holes.flatMap(({ faces }) => faces.map((face) => [face, faces])));
  const reached = new Set(selected);
  // The loop also goes through what it adds.
  for (const face of reached) {
    for (const next of part.faces[face]?.smooth_neighbours ?? []) {
      for (const added of holeAround.get(next) ?? [next]) reached.add(added);
    }
  }
  return reached.size > selected.length ? { selected: [...reached] } : { blocked: "no_tangent_face" };
}

export function itemsOf(part: Part, selected: Faces): Item[] {
  const left = new Set(selected);
  const holes = part.holes.filter((hole) => hole.faces.every((face) => left.has(face)));
  for (const face of holes.flatMap((hole) => hole.faces)) left.delete(face);
  const faces = [...left].flatMap((number) => part.faces[number] ?? []);
  return [...holes.map((hole) => ({ hole })), ...faces.map((face) => ({ face }))];
}

/** In mm². */
export const totalArea = (part: Part, selected: Faces) =>
  selected.reduce((sum, face) => sum + (part.faces[face]?.area_mm2 ?? 0), 0);

export interface NumberedHole extends Hole {
  /** Rank in the part, from 1. The same file always gives the same numbers. */
  number: number;
}

export interface HoleGroup {
  diameter_mm: number;
  holes: NumberedHole[];
  faces: Faces;
}

/** Just under 0.01 mm: 5 and 5.01 are written differently, so they are two groups. */
const SAME_DIAMETER_MM = 0.01 - 1e-6;

/** Holes of the same diameter, from the smallest: the engine gives them in this order. */
export function holeGroups(holes: readonly Hole[]): HoleGroup[] {
  const groups: { diameter_mm: number; holes: NumberedHole[] }[] = [];
  holes.forEach((hole, index) => {
    const numbered = { ...hole, number: index + 1 };
    const last = groups.at(-1);
    if (last && hole.diameter_mm - last.diameter_mm < SAME_DIAMETER_MM) last.holes.push(numbered);
    else groups.push({ diameter_mm: hole.diameter_mm, holes: [numbered] });
  });
  return groups.map((group) => ({ ...group, faces: group.holes.flatMap((hole) => hole.faces) }));
}
