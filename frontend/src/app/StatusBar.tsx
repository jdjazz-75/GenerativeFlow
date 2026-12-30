import { CircleAlert, CircleCheck, CircleDashed } from "lucide-react";
import { useTranslation } from "react-i18next";

import { JobProgress } from "@/features/jobs/JobProgress";
import { SaveStatus } from "@/features/projects/SaveStatus";
import type { Language } from "@/i18n";
import { useEngine } from "@/lib/engine/engineStore";
import { formatNumber } from "@/lib/format";
import { useViewer } from "@/viewer/viewerStore";

const ENGINE_ICONS = { connecting: CircleDashed, ready: CircleCheck, lost: CircleAlert };

/** The save and the grid only mean something in the workspace. */
export function StatusBar({ working }: { working: boolean }) {
  const { t, i18n } = useTranslation();
  const status = useEngine((state) => state.status);
  const gridSpacing = useViewer((state) => state.gridSpacing);
  const EngineIcon = ENGINE_ICONS[status];
  return (
    <section
      aria-label={t("layout.status")}
      className="flex h-7 shrink-0 items-center gap-5 border-t border-line bg-surface px-3 text-xs"
    >
      <span className={`flex shrink-0 items-center gap-1.5 ${status === "lost" ? "font-semibold" : ""}`}>
        <EngineIcon size={14} aria-hidden />
        {t(`engine.${status}`)}
      </span>
      <SaveStatus />
      {working && (
        <span className="shrink-0 text-muted">
          {t("status.grid", { step: formatNumber(gridSpacing, i18n.language as Language) })}
        </span>
      )}
      <div className="ml-auto shrink-0">
        <JobProgress />
      </div>
    </section>
  );
}
