import { useTranslation } from "react-i18next";

import type { MenuAction } from "@/components/ContextMenu";
import type { Part } from "@/lib/api/client";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { elementsOn, useStudy } from "@/lib/study/model";
import { nameOf } from "@/lib/study/names";
import { holeProblem } from "@/lib/study/obstacles";
import { useStudyStore } from "@/lib/study/studyStore";
import { useSelected } from "@/viewer/pickStore";

/** What the study can do with the selection, and with the elements that are on it. */
export function useStudyActions(part: Part): MenuAction[] {
  const { t } = useTranslation();
  const study = useStudy();
  const selected = useSelected(part.id);
  const isToolOpen = useStudyStore((state) => state.tool !== null);
  const engineBlock = useEngineBlock();
  if (!study || isToolOpen) return []; // the selection is then the faces of the tool
  const { openTool, edit, remove } = useStudyStore.getState();
  const blocked = selected.length === 0 ? { blocked: t("model.selection.blocked.no_selection") } : {};
  const isOneHole = holeProblem(part, selected) === null;
  const aside = selected.length > 0 && !isOneHole ? { blocked: t("study.problems.one_hole") } : blocked;
  const lost = engineBlock === undefined ? {} : { blocked: engineBlock };
  return [
    { label: t("study.actions.support"), ...blocked, onSelect: () => openTool(part, "support") },
    { label: t("study.actions.load"), ...blocked, onSelect: () => openTool(part, "load") },
    { label: t("study.actions.preserved"), ...blocked, onSelect: () => openTool(part, "preserved") },
    { label: t("study.actions.obstacle"), ...aside, onSelect: () => openTool(part, "obstacle") },
    ...elementsOn(study, selected).flatMap(({ element: { id } }) => {
      const name = nameOf(t, study, id);
      return [
        { label: t("study.actions.edit", { name }), onSelect: () => edit(part, id) },
        { label: t("study.actions.delete", { name }), ...lost, onSelect: () => remove(id) },
      ];
    }),
  ];
}
