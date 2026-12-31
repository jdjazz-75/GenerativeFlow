/** Every change of a study. None of them touches the study it receives. */
import type { Load, Study, Support } from "@/lib/api/client";
import { useProject } from "@/lib/project/projectStore";

import { activeStudy } from "./model";

/** Change the active study. One call for each gesture of the user: each one is a step to undo. */
export function changeStudy(edit: (study: Study) => Study) {
  const { opened, change } = useProject.getState();
  if (!opened) return;
  const { content } = opened;
  const active = activeStudy(content);
  change({ studies: content.studies.map((study) => (study === active ? edit(study) : study)) });
}

/** Put an item in the place of the one that has its identifier, or after the others. */
function put<T extends { id: string }>(items: readonly T[], item: T): T[] {
  const isKnown = items.some(({ id }) => id === item.id);
  return isKnown ? items.map((other) => (other.id === item.id ? item : other)) : [...items, item];
}

export const withSupport = (study: Study, support: Support): Study => ({
  ...study,
  supports: put(study.supports, support),
});

/** A new load joins this case. One that already exists stays in its own. */
export function withLoad(study: Study, load: Load, caseId: string): Study {
  const own = study.load_cases.find(({ loads }) => loads.some(({ id }) => id === load.id));
  const target = own?.id ?? caseId;
  return {
    ...study,
    load_cases: study.load_cases.map((one) => (one.id === target ? { ...one, loads: put(one.loads, load) } : one)),
  };
}

export function withoutElement(study: Study, id: string): Study {
  const others = <T extends { id: string }>(items: readonly T[]) => items.filter((item) => item.id !== id);
  return {
    ...study,
    supports: others(study.supports),
    load_cases: study.load_cases.map((one) => ({ ...one, loads: others(one.loads) })),
  };
}
