import { useTranslation } from "react-i18next";

import { DropZone } from "@/features/model/DropZone";
import { ImportNotice } from "@/features/model/ImportNotice";
import { SelectionMenu } from "@/features/model/SelectionMenu";
import { UnitNotice } from "@/features/model/UnitNotice";
import { ActionNotice } from "@/features/projects/ActionNotice";
import { useStudyDrawing } from "@/features/study/scene/useStudyDrawing";
import { useStudyActions } from "@/features/study/useStudyActions";
import type { Part } from "@/lib/api/client";
import { useModel } from "@/lib/model/useModel";
import { Viewer } from "@/viewer/Viewer";

import { BrowserPanel } from "./BrowserPanel";
import type { Step } from "./steps";

interface WorkspaceProps {
  step: Step;
  onLocation: () => void;
}

/** The open project: its content on the left, its part in 3D. */
export function Workspace({ step, onLocation }: WorkspaceProps) {
  const { t } = useTranslation();
  const { part } = useModel();
  const drawing = useStudyDrawing(step === "study" ? part : null);
  return (
    <>
      <BrowserPanel step={step} />
      <section aria-label={t("layout.viewer")} className="relative min-w-0 flex-1">
        <DropZone>
          <Viewer overlay={drawing} />
        </DropZone>
        {/* Leaves the view cube visible, and the mouse free between the messages. */}
        <div className="pointer-events-none absolute top-3 right-40 left-3 flex flex-col items-center gap-2">
          <ActionNotice />
          <ImportNotice onLocation={onLocation} />
          <UnitNotice />
        </div>
        {part && (step === "study" ? <StudyMenu part={part} /> : <SelectionMenu part={part} />)}
      </section>
    </>
  );
}

const StudyMenu = ({ part }: { part: Part }) => <SelectionMenu part={part} stepActions={useStudyActions(part)} />;
