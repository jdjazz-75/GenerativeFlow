import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { SidePanel } from "@/components/SidePanel";
import { usePanelKeys } from "@/components/usePanelKeys";
import type { Language } from "@/i18n";
import type { Part } from "@/lib/api/client";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { usePreferences } from "@/lib/preferences/preferencesStore";
import { useProject } from "@/lib/project/projectStore";
import { problemOf } from "@/lib/study/input";
import { useStudy } from "@/lib/study/model";
import { nameOf } from "@/lib/study/names";
import { useStudyStore } from "@/lib/study/studyStore";
import { useSelected } from "@/viewer/pickStore";

import { describeProblem } from "./describeProblem";
import { LoadCaseTool } from "./LoadCaseTool";
import { LoadTool } from "./LoadTool";
import { ObstacleTool } from "./ObstacleTool";
import { PreservedTool } from "./PreservedTool";
import { StudyNameTool } from "./StudyNameTool";
import { SupportTool } from "./SupportTool";

/** The open tool, in place of the properties. The study only changes with OK. */
export function ToolPanel({ part }: { part: Part }) {
  const { t, i18n } = useTranslation();
  const study = useStudy();
  const studies = useProject(({ opened }) => opened?.content.studies);
  const tool = useStudyStore((state) => state.tool);
  const { confirm, cancel } = useStudyStore.getState();
  const faces = useSelected(part.id);
  const unit = usePreferences((state) => state.preferences.force_unit);
  const engineBlock = useEngineBlock();
  const problem = study && studies && tool ? problemOf(t, tool, faces, part, study, studies) : null;
  const blocked = engineBlock ?? (problem ? describeProblem(t, problem, unit, i18n.language as Language) : undefined);
  const accept = () => {
    if (blocked === undefined) confirm();
  };
  usePanelKeys({ onConfirm: accept, onCancel: cancel });
  if (!study || !studies || !tool) return null;
  const title = () => {
    if (tool.kind === "study") return t("study.actions.rename", { name: nameOf(t, study, tool.id) });
    return tool.id === null ? t(`study.tools.new_${tool.kind}`) : nameOf(t, study, tool.id);
  };
  return (
    <SidePanel
      side="right"
      title={title()}
      onClose={cancel}
      footer={
        <>
          <div className="flex gap-2">
            <Button primary blocked={blocked} onClick={accept}>
              {t("common.ok")}
            </Button>
            <Button onClick={cancel}>{t("common.cancel")}</Button>
          </div>
          <p role="status" className="mt-2 text-xs text-muted empty:hidden">
            {blocked}
          </p>
        </>
      }
    >
      <div key={tool.opening} className="space-y-4">
        {tool.kind === "support" && <SupportTool input={tool} part={part} study={study} />}
        {tool.kind === "load" && <LoadTool input={tool} part={part} study={study} />}
        {tool.kind === "preserved" && <PreservedTool input={tool} part={part} study={study} />}
        {tool.kind === "obstacle" && <ObstacleTool input={tool} part={part} />}
        {tool.kind === "load_case" && <LoadCaseTool input={tool} study={study} />}
        {tool.kind === "study" && <StudyNameTool input={tool} studies={studies} />}
      </div>
    </SidePanel>
  );
}
