import { useTranslation } from "react-i18next";

import { ContextMenu, type MenuAction } from "@/components/ContextMenu";
import type { Part } from "@/lib/api/client";
import { usePick } from "@/viewer/pickStore";
import { useSelectionActions } from "@/viewer/useSelectionActions";

interface SelectionMenuProps {
  part: Part;
  /** What the current step can do with the selection. */
  stepActions?: readonly MenuAction[];
}

/** What the right button offers in the 3D view. */
export function SelectionMenu({ part, stepActions = [] }: SelectionMenuProps) {
  const { t } = useTranslation();
  const place = usePick((state) => (state.contentId === part.id ? state.menu : null));
  const actions = useSelectionActions(part);
  const { closeMenu } = usePick.getState();
  return (
    place && (
      <ContextMenu
        place={place}
        label={t("model.selection.actions")}
        actions={[...stepActions, ...actions]}
        onClose={closeMenu}
      />
    )
  );
}
