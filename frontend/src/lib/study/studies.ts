/**
 * The studies of the project, one of which is shown. A new one, a copy and a deletion are steps to undo.
 * Showing another one is only saved.
 */
import i18next from "@/i18n";
import type { Material, ProjectContent, Study } from "@/lib/api/client";
import { firstFreeName } from "@/lib/format/naming";
import { useProject } from "@/lib/project/projectStore";

import { WEIGHT } from "./input";
import { TARGET_PERCENT } from "./mass";
import { activeStudy, newId } from "./model";
import { findStudyNamed, freeStudyNumber } from "./names";

function change(edit: (content: ProjectContent) => Partial<ProjectContent> | null) {
  const { opened, change: apply } = useProject.getState();
  const changes = opened && edit(opened.content);
  if (changes) apply(changes);
}

export const showStudy = (id: string) =>
  change((content) => (activeStudy(content).id === id ? null : { active_study_id: id }));

/** After the others, and shown at once. */
const withNew = ({ studies }: ProjectContent, study: Study) => ({
  studies: [...studies, study],
  active_study_id: study.id,
});

/** As the first one was, right after the import. */
export const addStudy = (material: Material) =>
  change((content) =>
    withNew(content, {
      id: newId(),
      number: freeStudyNumber(i18next.t, content.studies),
      name: null,
      material,
      target_mass_percent: TARGET_PERCENT.usual,
      supports: [],
      load_cases: [{ id: newId(), number: 1, name: null, weight: WEIGHT.usual, loads: [] }],
      preserved: [],
      obstacles: [],
    }),
  );

export const duplicateStudy = (id: string) =>
  change((content) => {
    const { t } = i18next;
    const { studies } = content;
    const source = studies.find((study) => study.id === id);
    if (!source) return null;
    const isTaken = (name: string) => findStudyNamed(t, studies, name, null) !== undefined;
    const name = source.name ? firstFreeName(source.name, isTaken) : null;
    return withNew(content, { ...copyOf(source), number: freeStudyNumber(t, studies), name });
  });

/** An identifier says which element is chosen, hidden or written: it must not be the one of two studies. */
function copyOf(study: Study): Study {
  const renewed = <T extends { id: string }>(items: readonly T[]) => items.map((item) => ({ ...item, id: newId() }));
  return {
    ...study,
    id: newId(),
    supports: renewed(study.supports),
    load_cases: renewed(study.load_cases).map((one) => ({ ...one, loads: renewed(one.loads) })),
    preserved: renewed(study.preserved),
    obstacles: renewed(study.obstacles),
  };
}

/** The one that takes its place is shown instead. The last one stays: a project without any makes no sense. */
export const deleteStudy = (id: string) =>
  change((content) => {
    const at = content.studies.findIndex((study) => study.id === id);
    const studies = content.studies.filter((study) => study.id !== id);
    const next = studies[at] ?? studies.at(-1);
    if (at < 0 || !next) return null;
    const active = activeStudy(content);
    return { studies, active_study_id: active.id === id ? next.id : active.id };
  });
