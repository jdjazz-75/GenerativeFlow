import type { Load, LoadCase, Obstacle, PreservedRegion, ProjectContent, Study, Support } from "@/lib/api/client";
import type { Faces } from "@/lib/model/selection";
import { useProject } from "@/lib/project/projectStore";

/** The study shown and changed. The first one if a project changed by hand names another. */
export function activeStudy({ studies, active_study_id }: ProjectContent): Study {
  const study = studies.find(({ id }) => id === active_study_id) ?? studies[0];
  if (!study) throw new Error("a project without any study"); // refused by the engine
  return study;
}

/** The active study of the open project. */
export const useStudy = (): Study | undefined => useProject(({ opened }) => opened && activeStudy(opened.content)) ?? undefined;

/** Never the number of something that is still there. */
export const nextNumber = (numbered: readonly { number: number }[]) =>
  1 + Math.max(0, ...numbered.map(({ number }) => number));

export const newId = () => crypto.randomUUID();

/** On faces of the part, whose matter it keeps. */
export type FaceElement =
  | { kind: "support"; element: Support }
  | { kind: "load"; element: Load }
  | { kind: "preserved"; element: PreservedRegion };

/** Something that can be shown, chosen, changed and deleted. */
export type StudyElement = FaceElement | { kind: "obstacle"; element: Obstacle };

export const faceElementsOf = (study: Study): FaceElement[] => [
  ...study.supports.map((element) => ({ kind: "support" as const, element })),
  ...allLoads(study).map((element) => ({ kind: "load" as const, element })),
  ...study.preserved.map((element) => ({ kind: "preserved" as const, element })),
];

export const elementsOf = (study: Study): StudyElement[] => [
  ...faceElementsOf(study),
  ...study.obstacles.map((element) => ({ kind: "obstacle" as const, element })),
];

/** The faces it is about: those of its hole for a cylinder to keep empty, and none for a box. */
export function facesOf(item: StudyElement): Faces {
  if (item.kind !== "obstacle") return item.element.faces;
  return item.element.shape === "cylinder" ? item.element.hole_faces : [];
}

export const allLoads = (study: Study): Load[] => study.load_cases.flatMap(({ loads }) => loads);

export const findElement = (study: Study, id: string) => elementsOf(study).find(({ element }) => element.id === id);

export const findCase = (study: Study, id: string) => study.load_cases.find((one) => one.id === id);

/** An element or a load case that is still there. */
export const isInStudy = (study: Study, id: string) =>
  findElement(study, id) !== undefined || findCase(study, id) !== undefined;

export const caseOfLoad = (study: Study, loadId: string) =>
  study.load_cases.find(({ loads }) => loads.some(({ id }) => id === loadId));

/** The case that is drawn clearly and receives the new loads. The first one if the wanted one is gone. */
export function shownCase(study: Study, wantedId: string | null): LoadCase {
  const found = study.load_cases.find(({ id }) => id === wantedId) ?? study.load_cases[0];
  if (!found) throw new Error("a study without any load case"); // refused by the engine
  return found;
}

/** What the right button is on: the elements that hold every one of these faces. */
export const elementsOn = (study: Study, faces: Faces) =>
  faces.length === 0 ? [] : elementsOf(study).filter((item) => faces.every((face) => facesOf(item).includes(face)));
