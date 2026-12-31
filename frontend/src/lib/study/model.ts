import type { Load, LoadCase, PreservedRegion, ProjectContent, Study, Support } from "@/lib/api/client";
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
export type StudyElement =
  | { kind: "support"; element: Support }
  | { kind: "load"; element: Load }
  | { kind: "preserved"; element: PreservedRegion };

export const elementsOf = (study: Study): StudyElement[] => [
  ...study.supports.map((element) => ({ kind: "support" as const, element })),
  ...allLoads(study).map((element) => ({ kind: "load" as const, element })),
  ...study.preserved.map((element) => ({ kind: "preserved" as const, element })),
];

export const allLoads = (study: Study): Load[] => study.load_cases.flatMap(({ loads }) => loads);

export const findElement = (study: Study, id: string) => elementsOf(study).find(({ element }) => element.id === id);

export const findCase = (study: Study, id: string) => study.load_cases.find((one) => one.id === id);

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
  faces.length === 0 ? [] : elementsOf(study).filter(({ element }) => faces.every((face) => element.faces.includes(face)));
