import { Crosshair, Gauge, Spline } from "lucide-react";
import { useTranslation } from "react-i18next";

import { ToolButton } from "@/components/Button";
import { useAnalysisStore, useProbeOf } from "@/lib/analysis/analysisStore";
import { useShownAnalysis } from "@/lib/analysis/useAnalyses";
import { useDeformation } from "@/lib/analysis/useDeformation";
import type { Part } from "@/lib/api/client";
import { expandPanel } from "@/lib/preferences/preferencesStore";
import { useViewer } from "@/viewer/viewerStore";

import { useLaunch } from "./useLaunch";

interface SolveToolsProps {
  part: Part;
  /** The settings of a tool are in the properties panel, which must be visible. */
  onToolOpened: () => void;
}

/** For the ribbon. */
export function SolveTools({ part, onToolOpened }: SolveToolsProps) {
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
      <DeformationButton part={part} onToolOpened={onToolOpened} />
    </>
  );
}

function DeformationButton({ part, onToolOpened }: SolveToolsProps) {
  const { t } = useTranslation();
  const shown = useShownAnalysis();
  const isOn = useDeformation(part, shown) !== null;
  const toggle = () => {
    useAnalysisStore.getState().toggleDeformation(part.id);
    if (isOn) return;
    expandPanel("right");
    onToolOpened();
  };
  return (
    <ToolButton
      icon={Spline}
      label={t("solve.deformation.title")}
      hint={t(shown ? "solve.deformation.hint" : "solve.needs_analysis")}
      pressed={isOn}
      blocked={!shown}
      onClick={toggle}
    />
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
      hint={t(canRead ? "solve.probe.tool_hint" : "solve.needs_analysis")}
      pressed={isOn && canRead}
      blocked={!canRead}
      onClick={toggle}
    />
  );
}
