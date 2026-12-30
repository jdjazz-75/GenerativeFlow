import { useTranslation } from "react-i18next";

import type { MenuAction } from "@/components/ContextMenu";
import type { Part } from "@/lib/api/client";
import { type Extension, withSimilarHoles, withTangentFaces } from "@/lib/model/selection";
import { usePick, useSelected } from "@/viewer/pickStore";

/** What can be added to the selection, from the properties panel and from the 3D view. */
export function useSelectionActions(part: Part): MenuAction[] {
  const { t } = useTranslation();
  const selected = useSelected(part.id);
  const action = (label: string, extension: Extension): MenuAction =>
    "blocked" in extension
      ? { label, blocked: t(`model.selection.blocked.${extension.blocked}`), onSelect: () => undefined }
      : { label, onSelect: () => usePick.getState().select(part.id, extension.selected) };
  return [
    action(t("model.selection.similar"), withSimilarHoles(part, selected)),
    action(t("model.selection.tangent"), withTangentFaces(part, selected)),
  ];
}
