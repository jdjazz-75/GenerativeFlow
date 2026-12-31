import type { Load, LoadCase, ProjectContent, Study, Support } from "@/lib/api/client";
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

/** Something that can be shown, chosen, changed and deleted. */
export type StudyElement = { kind: "support"; element: Support } | { kind: "load"; element: Load };

export const elementsOf = (study: Study): StudyElement[] => [
  ...study.supports.map((element) => ({ kind: "support" as const, element })),
  ...allLoads(study).map((element) => ({ kind: "load" as const, element })),
];

export const allLoads = (study: Study): Load[] => study.load_cases.flatMap(({ loads }) => loads);

export const findElement = (study: Study, id: string) => elementsOf(study).find(({ element }) => element.id === id);

/** The case that receives a new load. */
export function firstCase({ load_cases: [first] }: Study): LoadCase {
  if (!first) throw new Error("a study without any load case"); // refused by the engine
  return first;
}

/** What the right button is on: the elements that hold every one of these faces. */
export const elementsOn = (study: Study, faces: Faces) =>
  faces.length === 0 ? [] : elementsOf(study).filter(({ element }) => faces.every((face) => element.faces.includes(face)));
