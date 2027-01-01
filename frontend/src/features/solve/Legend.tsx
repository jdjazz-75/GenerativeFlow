import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { Language } from "@/i18n";
import { type Field, type Scale, ticksOf } from "@/lib/analysis/fields";
import { formatGraduation, formatResult } from "@/lib/format";
import { gradientOf } from "@/viewer/colorScale";

export interface LegendContent {
  field: Field;
  scale: Scale;
  /** The strongest values that the scale does not reach. */
  beyond: { low: number | null; high: number | null };
  /** Null when there is only one. */
  caseName: string | null;
  /** How many times larger the movements are drawn. Null for the original shape. */
  factor: number | null;
  /** The study has changed since these values were computed. */
  isOutdated: boolean;
}

/** What the colours of the part mean. Laid on the 3D view, it lets the mouse through. */
export function Legend({ field, scale, beyond, caseName, factor, isOutdated }: LegendContent) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const isSigned = field === "pull";
  const peaks = [beyond.high, beyond.low]
    .filter((value) => value !== null)
    .map((value) => t("solve.values.stress", { value: formatResult(value, language) }));
  return (
    <section
      aria-label={t("solve.legend.title")}
      className="pointer-events-none absolute top-1/2 left-3 w-44 -translate-y-1/2 rounded-md border border-line bg-surface p-2.5 text-xs shadow-sm"
    >
      {isOutdated && (
        <p className="mb-1.5 flex items-center gap-1 border-b border-line pb-1.5 font-semibold">
          <TriangleAlert size={14} aria-hidden className="shrink-0" />
          {t("solve.outdated.title")}
        </p>
      )}
      <h3 className="font-semibold">{t(`solve.fields.${field}.name`)}</h3>
      {caseName !== null && <p className="text-muted">{caseName}</p>}
      {factor !== null && (
        <p className="text-muted">{t("solve.deformation.legend", { factor: formatResult(factor, language) })}</p>
      )}
      <p className="text-muted">{field === "displacement" ? "mm" : "MPa"}</p>
      {isSigned && <p className="mt-1.5">{t("solve.legend.tension")}</p>}
      <div className="mt-1 flex">
        {/* The middle of the first and of the last graduation are at its ends. */}
        <div aria-hidden className="my-2 w-4 rounded-sm" style={{ background: gradientOf(isSigned ? "signed" : "level") }} />
        <ol className="flex h-44 flex-col justify-between tabular-nums">
          {ticksOf(scale)
            .reverse()
            .map((value) => (
              <li key={value} className="flex h-4 items-center gap-1.5 leading-4">
                <span aria-hidden className="h-px w-1.5 bg-muted" />
                {formatGraduation(value, scale.high, language)}
              </li>
            ))}
        </ol>
      </div>
      {isSigned && <p>{t("solve.legend.compression")}</p>}
      {peaks.length > 0 && (
        <p className="mt-2 border-t border-line pt-2">
          {t("solve.legend.beyond", { value: new Intl.ListFormat(language).format(peaks) })}
        </p>
      )}
    </section>
  );
}
