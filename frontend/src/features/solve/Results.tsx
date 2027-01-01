import { useTranslation } from "react-i18next";

import { Facts } from "@/components/Facts";
import type { Language } from "@/i18n";
import type { ShownAnalysis } from "@/lib/analysis/useAnalyses";
import type { Part } from "@/lib/api/client";
import { formatResult } from "@/lib/format";
import { describeMass } from "@/lib/study/mass";
import { useStudy } from "@/lib/study/model";

import { Remark } from "./Remark";

/** Of the largest dimension of the part. The computation assumes that the shape hardly changes. */
const LARGE_DISPLACEMENT = 0.1;

interface ResultsProps {
  part: Part;
  shown: ShownAnalysis;
}

/** What the analysis says of the load case that is shown. */
export function Results({ part, shown }: ResultsProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const study = useStudy();
  const { analysis, result } = shown;
  const stress = (mpa: number) => t("solve.values.stress", { value: formatResult(mpa, language) });
  // The mass is not computed: it follows the material of the study as it is now.
  const material = (study ?? analysis.study).material;
  return (
    <>
      <Facts
        inline
        facts={{
          [t("solve.results.displacement")]: t("solve.values.length", {
            value: formatResult(result.max_displacement_mm, language),
          }),
          [t("solve.results.stress")]: stress(result.max_stress_mpa),
          [t("solve.results.tension")]: stress(result.max_tension_mpa),
          [t("solve.results.compression")]: stress(result.max_compression_mpa),
          [t("solve.results.mass")]: describeMass(t, part.volume_mm3, material, language),
        }}
      />
      {!result.is_stress_reliable && (
        <Remark title={t("solve.results.unreliable.title")}>{t("solve.results.unreliable.text")}</Remark>
      )}
      {result.discarded_peak_mpa !== null && (
        <Remark title={t("solve.results.peak.title", { value: stress(result.discarded_peak_mpa) })}>
          {t("solve.results.peak.text")}
        </Remark>
      )}
      {result.max_displacement_mm > LARGE_DISPLACEMENT * Math.max(...part.size_mm) && (
        <Remark title={t("solve.results.large.title")}>{t("solve.results.large.text")}</Remark>
      )}
    </>
  );
}
