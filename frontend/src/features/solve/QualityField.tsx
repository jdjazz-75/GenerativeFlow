import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { ChoiceField } from "@/components/ChoiceField";
import type { Language } from "@/i18n";
import { useFineness } from "@/lib/analysis/useFineness";
import type { Part, ProjectContent, QualityInfo } from "@/lib/api/client";
import { useRefreshOnFocus } from "@/lib/api/useRefreshOnFocus";
import { formatNumber, formatResult } from "@/lib/format";
import { useProject } from "@/lib/project/projectStore";
import { useStudy } from "@/lib/study/model";
import { nameOf } from "@/lib/study/names";
import { thicknessOf } from "@/lib/study/preserved";

import { Remark } from "./Remark";

type Quality = ProjectContent["quality"];

/** From the coarsest to the finest. */
const QUALITIES: readonly Quality[] = ["preview", "standard", "fine", "very_fine"];

const choose = (quality: Quality) => useProject.getState().change({ quality });

/** Why a quality cannot be chosen now. */
export const describeShortage = (t: TFunction, info: QualityInfo | undefined, language: Language) =>
  info && !info.is_affordable
    ? t("solve.quality.no_memory", { needed: formatNumber(info.memory_gb, language) })
    : undefined;

/** How finely the part is cut for the next computation, and what is too thin for that. */
export function QualityField({ part }: { part: Part }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const quality = useProject(({ opened }) => opened?.content.quality);
  const { qualities } = useFineness(part);
  useRefreshOnFocus("qualities"); // the user may have closed something large
  if (!quality) return null;
  return (
    <div className="mb-3">
      <ChoiceField
        label={t("solve.quality.label")}
        value={quality}
        choices={QUALITIES.map((value) => {
          const info = qualities?.find((one) => one.quality === value);
          return {
            value,
            label: t(`solve.qualities.${value}`),
            help: info && t("solve.quality.size", { size: formatResult(info.cell_size_mm, language) }),
            blocked: describeShortage(t, info, language),
          };
        })}
        onChange={choose}
      />
      <ThinnessRemark part={part} />
    </div>
  );
}

/** It never prevents from computing: the rest of the part may be what matters. */
function ThinnessRemark({ part }: { part: Part }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const study = useStudy();
  const { thinness } = useFineness(part);
  if (!thinness || !study) return null;
  const { limit_mm, wall, elements, suited } = thinness;
  const names = elements.map((item) =>
    t("solve.quality.thin.item", {
      name: nameOf(t, study, item.element.id),
      thickness: formatResult(thicknessOf(item), language),
    }),
  );
  const list = new Intl.ListFormat(language, { type: "conjunction" });
  return (
    <Remark
      title={t("solve.quality.thin.title")}
      action={
        suited && (
          <Button blocked={describeShortage(t, suited, language)} onClick={() => choose(suited.quality)}>
            {t("solve.quality.thin.choose", { quality: t(`solve.qualities.${suited.quality}`) })}
          </Button>
        )
      }
    >
      {wall && wall.thinnest_mm !== null && (
        <span className="block">
          {t("solve.quality.thin.wall", { thickness: formatResult(wall.thinnest_mm, language) })}
        </span>
      )}
      {names.length > 0 && (
        <span className="block">{t("solve.quality.thin.kept", { names: list.format(names) })}</span>
      )}
      <span className="block">{t("solve.quality.thin.why", { limit: formatResult(limit_mm, language) })}</span>
      {!suited && <span className="block">{t("solve.quality.thin.none")}</span>}
    </Remark>
  );
}
