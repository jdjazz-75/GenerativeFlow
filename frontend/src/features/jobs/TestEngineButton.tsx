import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { api } from "@/lib/api/client";
import { describeUnknownError } from "@/lib/api/errors";
import { isActive, useEngine } from "@/lib/engine/engineStore";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";

/** Runs the demonstration job: it goes through the same path as a real computation. */
export function TestEngineButton() {
  const { t } = useTranslation();
  const engineBlock = useEngineBlock();
  const busy = useEngine((state) => isActive(state.job));
  const start = useMutation({ mutationFn: () => api.startJob("demo") });
  return (
    <>
      <p className="mb-2 text-muted">{t("jobs.test.help")}</p>
      <Button blocked={engineBlock ?? (busy ? t("jobs.test.busy") : undefined)} onClick={() => start.mutate()}>
        {t("jobs.test.action")}
      </Button>
      {start.error && (
        <p role="alert" className="mt-2">
          {describeUnknownError(t, start.error)}
        </p>
      )}
    </>
  );
}
