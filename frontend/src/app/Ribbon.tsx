import { Box, Circle, Grid3x3, House, Maximize, SquareDashed, SquareSplitHorizontal } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { ToolButton } from "@/components/Button";
import { ImportButton } from "@/features/model/ImportButton";
import { SolveTools } from "@/features/solve/SolveTools";
import { StudyTools } from "@/features/study/StudyTools";
import { useModel } from "@/lib/model/useModel";
import { expandPanel } from "@/lib/preferences/preferencesStore";
import { useSection, useSectionOf } from "@/viewer/section";
import { DISPLAY_MODES, useViewer } from "@/viewer/viewerStore";

import type { Step } from "./steps";

const DISPLAY_ICONS = { shaded_edges: Box, shaded: Circle, transparent: SquareDashed };

interface RibbonProps {
  step: Step;
  /** The settings of a tool are in the properties panel, which must be visible. */
  onToolOpened: () => void;
}

export function Ribbon({ step, onToolOpened }: RibbonProps) {
  const { t } = useTranslation();
  const { controller, showGrid, toggleGrid, displayMode, setDisplayMode } = useViewer();
  const { part, choice } = useModel();
  const section = useSectionOf(part?.id);
  const canCut = part !== null && choice === null;
  const toggleSection = () => {
    const { cut, close } = useSection.getState();
    if (section) close();
    else if (part) {
      cut(part, "x");
      expandPanel("right");
      onToolOpened();
    }
  };
  return (
    <section
      aria-label={t("layout.ribbon")}
      className="flex h-18 shrink-0 items-stretch border-y border-line bg-surface px-2 py-1"
    >
      {step === "study" && part ? (
        <ToolGroup title={t("study.tools.title")}>
          <StudyTools part={part} />
        </ToolGroup>
      ) : step === "solve" && part ? (
        <ToolGroup title={t("solve.tools")}>
          <SolveTools part={part} onToolOpened={onToolOpened} />
        </ToolGroup>
      ) : (
        <ToolGroup title={t("ribbon.model")}>
          <ImportButton />
        </ToolGroup>
      )}
      <ToolGroup title={t("ribbon.view")}>
        <ToolButton
          icon={Maximize}
          label={t("viewer.fit")}
          hint={t("viewer.hints.fit")}
          onClick={() => controller?.fit()}
        />
        <ToolButton icon={House} label={t("viewer.home")} onClick={() => controller?.home()} />
      </ToolGroup>
      <ToolGroup title={t("ribbon.display")}>
        {DISPLAY_MODES.map((mode) => (
          <ToolButton
            key={mode}
            icon={DISPLAY_ICONS[mode]}
            label={t(`viewer.display.${mode}`)}
            hint={t(`viewer.hints.${mode}`)}
            pressed={displayMode === mode}
            onClick={() => setDisplayMode(mode)}
          />
        ))}
        <ToolButton
          icon={Grid3x3}
          label={t("viewer.grid")}
          hint={t("viewer.hints.grid")}
          pressed={showGrid}
          onClick={toggleGrid}
        />
        <ToolButton
          icon={SquareSplitHorizontal}
          label={t("model.section.title")}
          hint={t(canCut ? "model.section.hint" : "model.section.blocked")}
          pressed={canCut && section !== null}
          blocked={!canCut}
          onClick={toggleSection}
        />
      </ToolGroup>
    </section>
  );
}

function ToolGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center border-line px-2 not-last:border-r">
      <div className="flex gap-0.5">{children}</div>
      <span className="text-[11px] text-muted">{title}</span>
    </div>
  );
}
