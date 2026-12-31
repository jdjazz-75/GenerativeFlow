import { ArrowDownToLine, Ban, ListPlus, Lock, Shield, ShieldPlus } from "lucide-react";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";

import { ToolButton } from "@/components/Button";
import type { Part } from "@/lib/api/client";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { useStudy } from "@/lib/study/model";
import { facesOfHolesToKeep } from "@/lib/study/preserved";
import { useStudyStore } from "@/lib/study/studyStore";

const TOOLS = [
  { kind: "support", icon: Lock },
  { kind: "load", icon: ArrowDownToLine },
  { kind: "load_case", icon: ListPlus },
  { kind: "preserved", icon: Shield },
  { kind: "obstacle", icon: Ban },
] as const;

/** The tools of the study, in the ribbon. A second click gives up what was started. */
export function StudyTools({ part }: { part: Part }) {
  const { t } = useTranslation();
  const open = useStudyStore((state) => state.tool?.kind);
  const { openTool, cancel } = useStudyStore.getState();
  return (
    <>
      {TOOLS.map(({ kind, icon }) => (
        <Fragment key={kind}>
          <ToolButton
            icon={icon}
            label={t(`study.tools.${kind}`)}
            hint={t(`study.tools.${kind}_hint`)}
            pressed={open === kind}
            onClick={() => (open === kind ? cancel() : openTool(part, kind))}
          />
          {kind === "preserved" && <AllHoles part={part} />}
        </Fragment>
      ))}
    </>
  );
}

/** Not a tool: the study changes at once. */
function AllHoles({ part }: { part: Part }) {
  const { t } = useTranslation();
  const study = useStudy();
  const engineBlock = useEngineBlock();
  if (!study) return null;
  const reason =
    part.holes.length === 0
      ? t("study.tools.all_holes_blocked.no_hole")
      : facesOfHolesToKeep(part, study).length === 0
        ? t("study.tools.all_holes_blocked.done")
        : engineBlock;
  return (
    <ToolButton
      icon={ShieldPlus}
      label={t("study.tools.all_holes")}
      hint={reason ?? t("study.tools.all_holes_hint")}
      blocked={reason !== undefined}
      onClick={() => useStudyStore.getState().preserveHoles(part)}
    />
  );
}
