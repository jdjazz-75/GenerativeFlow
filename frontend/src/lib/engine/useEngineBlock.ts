import { useTranslation } from "react-i18next";

import { useEngine } from "./engineStore";

/** Why an action that needs the engine cannot run now, or undefined when it can. */
export function useEngineBlock(): string | undefined {
  const { t } = useTranslation();
  const status = useEngine((state) => state.status);
  return status === "ready" ? undefined : t(`engine.blocked.${status}`);
}
