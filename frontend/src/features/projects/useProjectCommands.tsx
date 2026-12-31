import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";

import type { MenuAction } from "@/components/ContextMenu";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { useImportBlock } from "@/lib/model/useImportBlock";
import { useProjectActions } from "@/lib/project/actionStore";

import { DeleteDialog } from "./DeleteDialog";
import { RenameDialog } from "./RenameDialog";

/** What can be done with a project, open or not, and the question being asked about it. */
export function useProjectCommands(name: string, isReadable = true): { actions: MenuAction[]; dialog: ReactNode } {
  const { t } = useTranslation();
  const [asked, setAsked] = useState<"rename" | "delete" | null>(null);
  const engineBlock = useEngineBlock();
  const busy = useImportBlock();
  const { showFolder, duplicate, isCopying } = useProjectActions();
  const copyBlock = engineBlock ?? (isCopying ? t("jobs.busy") : undefined);
  const close = () => setAsked(null);
  return {
    actions: [
      { label: t("projects.rename"), blocked: busy, onSelect: () => setAsked("rename") },
      {
        label: t("projects.duplicate"),
        blocked: isReadable ? copyBlock : t("projects.not_readable"),
        onSelect: () => void duplicate(name),
      },
      { label: t("projects.show_folder"), blocked: engineBlock, onSelect: () => void showFolder(name) },
      { label: t("projects.delete"), blocked: busy, onSelect: () => setAsked("delete") },
    ],
    dialog:
      asked === "rename" ? (
        <RenameDialog name={name} onClose={close} />
      ) : (
        asked === "delete" && <DeleteDialog name={name} onClose={close} />
      ),
  };
}
