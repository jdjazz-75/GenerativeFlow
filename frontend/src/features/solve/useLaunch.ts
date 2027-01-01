import { useTranslation } from "react-i18next";

import type { Language } from "@/i18n";
import { useAnalysisStore } from "@/lib/analysis/analysisStore";
import { useFineness } from "@/lib/analysis/useFineness";
import type { Part } from "@/lib/api/client";
import { isActive, useEngine } from "@/lib/engine/engineStore";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { useProject } from "@/lib/project/projectStore";
import { useStudy } from "@/lib/study/model";
import { useReadiness } from "@/lib/study/useReadiness";

import { describeShortage } from "./QualityField";

/** Analyse the study on the screen, or say why it cannot be done now. */
export function useLaunch(part: Part): { blocked: string | undefined; launch: () => void } {
  const { t, i18n } = useTranslation();
  const study = useStudy();
  const quality = useProject(({ opened }) => opened?.content.quality);
  const engineBlock = useEngineBlock();
  const isBusy = useEngine(({ job }) => isActive(job));
  const isStarting = useAnalysisStore((state) => state.isStarting);
  const { reason } = useReadiness();
  const { chosen } = useFineness(part);
  const shortage = describeShortage(t, chosen, i18n.language as Language);
  return {
    blocked: engineBlock ?? (isBusy || isStarting ? t("jobs.busy") : (reason ?? shortage)),
    launch: () => {
      if (study && quality) void useAnalysisStore.getState().start({ part_id: part.id, study, quality });
    },
  };
}
