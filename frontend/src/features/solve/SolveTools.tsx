import { Crosshair, Gauge } from "lucide-react";
import { useTranslation } from "react-i18next";

import { ToolButton } from "@/components/Button";
import { useAnalysisStore, useProbeOf } from "@/lib/analysis/analysisStore";
import { useShownAnalysis } from "@/lib/analysis/useAnalyses";
import type { Part } from "@/lib/api/client";
import { useViewer } from "@/viewer/viewerStore";

import { useLaunch } from "./useLaunch";

/** For the ribbon. */
export function SolveTools({ part }: { part: Part }) {
  const { t } = useTranslation();
  const { blocked, launch } = useLaunch(part);
  return (
    <>
      <ToolButton
        icon={Gauge}
        label={t("solve.tool")}
        hint={blocked ?? t("solve.tool_hint")}
        blocked={blocked !== undefined}
        onClick={launch}
      />
      <ProbeButton partId={part.id} />
    </>
  );
}

function ProbeButton({ partId }: { partId: string }) {
  const { t } = useTranslation();
  const isOn = useProbeOf(partId) !== null;
  const canRead = useShownAnalysis() !== null;
  const toggle = () => {
    useViewer.getState().setMode("select"); // otherwise a click would still turn the view
    useAnalysisStore.getState().toggleProbe(partId);
  };
  return (
    <ToolButton
      icon={Crosshair}
      label={t("solve.probe.tool")}
      hint={t(canRead ? "solve.probe.tool_hint" : "solve.probe.blocked")}
      pressed={isOn && canRead}
      blocked={!canRead}
      onClick={toggle}
    />
  );
}
