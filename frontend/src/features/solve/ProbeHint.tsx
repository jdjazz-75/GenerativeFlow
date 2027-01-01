import { useTranslation } from "react-i18next";

import { usePanelKeys } from "@/components/usePanelKeys";
import { useAnalysisStore, useProbeOf } from "@/lib/analysis/analysisStore";

/** What to do with the probe, as long as it reads nothing. Escape takes one step back. */
export function ProbeHint({ partId }: { partId: string }) {
  const probe = useProbeOf(partId);
  return probe && <ActiveProbe isReading={probe.place !== null} />;
}

function ActiveProbe({ isReading }: { isReading: boolean }) {
  const { t } = useTranslation();
  usePanelKeys({ onCancel: useAnalysisStore.getState().stepBack });
  if (isReading) return null;
  return (
    <p role="status" className="rounded-md border border-line bg-surface px-3 py-1.5 shadow-sm">
      {t("solve.probe.hint")}
    </p>
  );
}
