import { useTranslation } from "react-i18next";

import { MenuButton } from "@/components/MenuButton";
import { useImportBlock } from "@/lib/model/useImportBlock";
import { useProjectActions } from "@/lib/project/actionStore";
import { useProject } from "@/lib/project/projectStore";

import { useProjectCommands } from "./useProjectCommands";

/** Name of the open project, and what can be done with it. Nothing on the home screen. */
export function ProjectMenu() {
  const name = useProject((state) => state.opened?.name);
  return name === undefined ? null : <OpenProjectMenu name={name} />;
}

function OpenProjectMenu({ name }: { name: string }) {
  const { t } = useTranslation();
  const blocked = useImportBlock({ canInterrupt: true });
  const close = useProjectActions((state) => state.close);
  const { actions, dialog } = useProjectCommands(name);
  return (
    <div className="flex min-w-0 items-center gap-1">
      <MenuButton
        label={t("projects.menu")}
        actions={[{ label: t("projects.home"), blocked, onSelect: () => void close() }, ...actions]}
      />
      <span className="truncate font-semibold" title={name}>
        {name}
      </span>
      {dialog}
    </div>
  );
}
