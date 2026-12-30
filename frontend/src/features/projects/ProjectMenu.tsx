import { useTranslation } from "react-i18next";

import { MenuButton } from "@/components/MenuButton";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { useImportBlock } from "@/lib/model/useImportBlock";
import { useProjectActions } from "@/lib/project/actionStore";
import { useProject } from "@/lib/project/projectStore";

/** Name of the open project, and what can be done with it. Nothing on the home screen. */
export function ProjectMenu() {
  const { t } = useTranslation();
  const name = useProject((state) => state.opened?.name);
  const engineBlock = useEngineBlock();
  const busy = useImportBlock();
  const { close, showFolder } = useProjectActions();
  if (name === undefined) return null;
  return (
    <div className="flex min-w-0 items-center gap-1">
      <MenuButton
        label={t("projects.menu")}
        actions={[
          { label: t("projects.home"), blocked: busy, onSelect: () => void close() },
          { label: t("projects.show_folder"), blocked: engineBlock, onSelect: () => void showFolder(name) },
        ]}
      />
      <span className="truncate font-semibold" title={name}>
        {name}
      </span>
    </div>
  );
}
