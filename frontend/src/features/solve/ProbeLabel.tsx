import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Facts } from "@/components/Facts";
import type { Language } from "@/i18n";
import type { ProbedValues } from "@/lib/analysis/probe";
import type { CaseResult } from "@/lib/api/client";
import { formatResult } from "@/lib/format";

/** Compared with the maximum. Below, there is nothing but rounding. */
const NOTHING = 1e-4;

interface ProbeLabelProps {
  values: ProbedValues;
  /** Of the same load case. */
  result: CaseResult;
}

/** The three values at the point that the probe reads. */
export function ProbeLabel({ values, result }: ProbeLabelProps) {
  const { t, i18n } = useTranslation();
  const among = (value: number, strongest: number) => (Math.abs(value) <= NOTHING * strongest ? 0 : value);
  const written = (value: number) => ({ value: formatResult(value, i18n.language as Language) });
  const pull = among(values.pull, result.max_stress_mpa);
  const way = pull === 0 ? t("solve.probe.neither") : t(`solve.legend.${pull > 0 ? "tension" : "compression"}`);
  return (
    <section aria-label={t("solve.probe.title")} className="max-w-60 py-1">
      <Facts
        inline
        facts={{
          [t("solve.fields.displacement.name")]: t(
            "solve.values.length",
            written(among(values.displacement, result.max_displacement_mm)),
          ),
          [t("solve.probe.stress")]: t("solve.values.stress", written(among(values.stress, result.max_stress_mpa))),
          [way]: t("solve.values.stress", written(pull)),
        }}
      />
      {values.isUnreliable && (
        <p className="mt-1.5 flex gap-1 border-t border-line pt-1.5">
          <TriangleAlert size={14} aria-hidden className="mt-px shrink-0" />
          {t("solve.probe.unreliable")}
        </p>
      )}
    </section>
  );
}
