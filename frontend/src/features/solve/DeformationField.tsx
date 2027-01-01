import { useTranslation } from "react-i18next";

import { Button, FOCUS } from "@/components/Button";
import { Section } from "@/components/Section";
import type { Language } from "@/i18n";
import { useAnalysisStore } from "@/lib/analysis/analysisStore";
import type { ShownAnalysis } from "@/lib/analysis/useAnalyses";
import { useDeformation } from "@/lib/analysis/useDeformation";
import type { Part } from "@/lib/api/client";
import { formatResult } from "@/lib/format";

interface DeformationFieldProps {
  part: Part;
  shown: ShownAnalysis;
}

/** Settings of the bent shape, while it is shown. */
export function DeformationField({ part, shown }: DeformationFieldProps) {
  const { t, i18n } = useTranslation();
  const deformation = useDeformation(part, shown);
  if (!deformation) return null;
  const { toggleDeformation, amplify, animate } = useAnalysisStore.getState();
  const { factor, factors, isMoving } = deformation;
  const number = formatResult(factor, i18n.language as Language);
  const written = t("solve.deformation.times", { factor: number });
  return (
    <Section title={t("solve.deformation.title")} onClose={() => toggleDeformation(part.id)}>
      {factors ? (
        <>
          <label className="block">
            <span className="flex justify-between">
              <span className="text-xs text-muted">{t("solve.deformation.factor")}</span>
              <span className="tabular-nums">{written}</span>
            </span>
            <input
              type="range"
              aria-label={t("solve.deformation.factor")}
              aria-valuetext={written}
              min={factors.stops.first}
              max={factors.stops.last}
              value={factors.stops.of(factor)}
              className={`mt-1 w-full rounded accent-accent ${FOCUS}`}
              onChange={(event) => amplify(factors.stops.at(event.target.valueAsNumber))}
            />
          </label>
          <p className="mb-2 text-muted">
            {t(`solve.deformation.${factor === 1 ? "real" : factor > 1 ? "larger" : "smaller"}`, { factor: number })}
          </p>
          <Button onClick={() => animate(!isMoving)}>{t(`solve.deformation.${isMoving ? "stop" : "play"}`)}</Button>
        </>
      ) : (
        <p>{t("solve.deformation.still")}</p>
      )}
    </Section>
  );
}
