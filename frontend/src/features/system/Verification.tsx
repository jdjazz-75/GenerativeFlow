import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import type { Language } from "@/i18n";
import { api, type ReferenceCheck, type Verification as Result } from "@/lib/api/client";
import { describeUnknownError } from "@/lib/api/errors";
import { isActive, useEngine } from "@/lib/engine/engineStore";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { formatDateTime, formatDeviation, formatPercent, formatResult } from "@/lib/format";

/** Is the computation right, on this PC? It is compared with problems whose answer is known. */
export function Verification() {
  const { t } = useTranslation();
  const engineBlock = useEngineBlock();
  const instanceId = useEngine((state) => state.instanceId);
  const busy = useEngine((state) => isActive(state.job));
  const isRunning = useEngine((state) => isActive(state.job) && state.job?.kind === "verify");
  // The result changes when one of these jobs ends, whatever tab started it.
  const ended = useEngine((state) => (state.job?.kind === "verify" && !isActive(state.job) ? state.job.id : null));
  const known = useQuery({
    queryKey: ["verification", instanceId, ended],
    queryFn: api.readVerification,
    enabled: engineBlock === undefined,
    placeholderData: keepPreviousData,
  });
  const start = useMutation({ mutationFn: api.startVerification });
  const error = start.error ?? known.error;
  return (
    <>
      <p className="mb-2 text-muted">{t("verification.help")}</p>
      {known.data === null && <p className="mb-2">{t("verification.never")}</p>}
      {known.data && <Report result={known.data} />}
      <Button blocked={engineBlock ?? (busy ? t("jobs.busy") : undefined)} onClick={() => start.mutate()}>
        {t("verification.action")}
      </Button>
      {isRunning && <p className="mt-2 text-muted">{t("verification.running")}</p>}
      {error && (
        <p role="alert" className="mt-2">
          {describeUnknownError(t, error)}
        </p>
      )}
    </>
  );
}

const ICONS = { passed: CircleCheck, failed: CircleAlert, outdated: TriangleAlert };

function Report({ result }: { result: Result }) {
  const { t, i18n } = useTranslation();
  const verdict = result.is_outdated ? "outdated" : result.is_passed ? "passed" : "failed";
  const Icon = ICONS[verdict];
  return (
    <div className="mb-3 select-text">
      <div className="flex items-start gap-1.5">
        <Icon size={16} aria-hidden className="mt-px shrink-0" />
        <div>
          <p className="font-semibold">{t(`verification.verdicts.${verdict}`)}</p>
          <p className="text-xs text-muted">
            {t("verification.date", { date: formatDateTime(result.date, i18n.language as Language) })}
          </p>
        </div>
      </div>
      {verdict === "failed" && <p className="mt-2">{t("verification.remedy")}</p>}
      <ul className="mt-2 space-y-2">
        {result.checks.map((check) => (
          <Case key={check.code} check={check} />
        ))}
      </ul>
    </div>
  );
}

function Case({ check }: { check: ReferenceCheck }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const value = (number: number) => `${formatResult(number, language)} ${check.unit}`;
  const expected = value(check.expected);
  const tolerance = formatPercent(check.tolerance_percent / 100, language, 1);
  return (
    <li>
      <div className="flex items-center gap-1.5">
        <span className="min-w-0 grow">{t(`verification.cases.${check.code}`)}</span>
        {!check.is_passed && <CircleAlert size={14} aria-hidden className="shrink-0" />}
        <span className={`shrink-0 tabular-nums ${check.is_passed ? "" : "font-semibold"}`}>
          {check.error_percent !== null && formatDeviation(check.error_percent, language)}
        </span>
      </div>
      {!check.is_passed && (
        <p className="font-semibold">
          {t(check.computed === null ? "verification.no_answer" : "verification.out_of_tolerance")}
        </p>
      )}
      <p className="text-xs text-muted">
        {check.computed === null
          ? t("verification.values_without_answer", { expected, tolerance })
          : t("verification.values", { expected, computed: value(check.computed), tolerance })}
      </p>
    </li>
  );
}
