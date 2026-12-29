import { useTranslation } from "react-i18next";

import { isActive, useEngine } from "@/lib/engine/engineStore";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";

import { useImports } from "./importStore";

/** Why no import can start now, or undefined when one can. */
export function useImportBlock(): string | undefined {
  const { t } = useTranslation();
  const engineBlock = useEngineBlock();
  const busy = useEngine((state) => isActive(state.job));
  const sending = useImports((state) => state.sending);
  return engineBlock ?? (busy || sending ? t("jobs.busy") : undefined);
}
