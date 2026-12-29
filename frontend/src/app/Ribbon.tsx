import { Grid3x3, House, Maximize } from "lucide-react";
import { useTranslation } from "react-i18next";

import { ToolButton } from "@/components/Button";
import { useViewer } from "@/viewer/viewerStore";

export function Ribbon() {
  const { t } = useTranslation();
  const { controller, showGrid, toggleGrid } = useViewer();
  return (
    <section
      aria-label={t("layout.ribbon")}
      className="flex h-18 shrink-0 items-stretch border-y border-line bg-surface px-2 py-1"
    >
      <div className="flex flex-col items-center">
        <div className="flex gap-0.5">
          <ToolButton
            icon={Maximize}
            label={t("viewer.fit")}
            hint={t("viewer.hints.fit")}
            onClick={() => controller?.fit()}
          />
          <ToolButton icon={House} label={t("viewer.home")} onClick={() => controller?.home()} />
          <ToolButton
            icon={Grid3x3}
            label={t("viewer.grid")}
            hint={t("viewer.hints.grid")}
            pressed={showGrid}
            onClick={toggleGrid}
          />
        </div>
        <span className="text-[11px] text-muted">{t("ribbon.display")}</span>
      </div>
    </section>
  );
}
