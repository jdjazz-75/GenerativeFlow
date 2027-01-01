import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { Notice } from "@/components/Notice";
import { describeError } from "@/lib/api/errors";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { useInterruption } from "@/lib/engine/interruption";

/** Asked before something stops the analysis that runs. The 3D view stays usable: nothing is urgent. */
export function InterruptNotice() {
  const { t } = useTranslation();
  const blocked = useEngineBlock();
  const { asked, isStopping, error, stop, keep } = useInterruption();
  if (!asked) return null;
  return (
    <Notice kind="warning" title={t("jobs.interrupt.title")}>
      <p>{t(`jobs.interrupt.texts.${asked}`)}</p>
      {isStopping ? (
        <p className="mt-2 text-muted">{t("jobs.interrupt.stopping")}</p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button primary onClick={keep}>
            {t("jobs.interrupt.keep")}
          </Button>
          <Button blocked={blocked} onClick={() => void stop()}>
            {t(`jobs.interrupt.actions.${asked}`)}
          </Button>
        </div>
      )}
      {error && <p className="mt-2">{describeError(t, error.code, error.params)}</p>}
    </Notice>
  );
}
