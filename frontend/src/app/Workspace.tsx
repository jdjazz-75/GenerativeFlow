import { useTranslation } from "react-i18next";

import { DropZone } from "@/features/model/DropZone";
import { ImportNotice } from "@/features/model/ImportNotice";
import { SelectionMenu } from "@/features/model/SelectionMenu";
import { UnitNotice } from "@/features/model/UnitNotice";
import { ActionNotice } from "@/features/projects/ActionNotice";
import { useModel } from "@/lib/model/useModel";
import { Viewer } from "@/viewer/Viewer";

import { BrowserPanel } from "./BrowserPanel";

/** The open project: its content on the left, its part in 3D. */
export function Workspace({ onLocation }: { onLocation: () => void }) {
  const { t } = useTranslation();
  const { part } = useModel();
  return (
    <>
      <BrowserPanel />
      <section aria-label={t("layout.viewer")} className="relative min-w-0 flex-1">
        <DropZone>
          <Viewer />
        </DropZone>
        {/* Leaves the view cube visible, and the mouse free between the messages. */}
        <div className="pointer-events-none absolute top-3 right-40 left-3 flex flex-col items-center gap-2">
          <ActionNotice />
          <ImportNotice onLocation={onLocation} />
          <UnitNotice />
        </div>
        {part && <SelectionMenu part={part} />}
      </section>
    </>
  );
}
