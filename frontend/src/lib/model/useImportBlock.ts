import { useTranslation } from "react-i18next";

import { isActive, useEngine } from "@/lib/engine/engineStore";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";

import { useImports } from "./importStore";

interface BlockOptions {
  /** For an action that asks before it stops an analysis: see `mayInterrupt`. */
  canInterrupt?: boolean;
}

/** Why nothing can replace or move the open project now, or undefined when something can. */
export function useImportBlock({ canInterrupt = false }: BlockOptions = {}): string | undefined {
  const { t } = useTranslation();
  const engineBlock = useEngineBlock();
  const busy = useEngine(({ job }) => isActive(job) && !(canInterrupt && job?.kind === "analyse"));
  const sending = useImports((state) => state.sending);
  return engineBlock ?? (busy || sending ? t("jobs.busy") : undefined);
}
