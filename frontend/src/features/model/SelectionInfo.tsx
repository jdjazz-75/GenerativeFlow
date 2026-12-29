import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

import { Facts } from "@/components/Facts";
import type { Language } from "@/i18n";
import type { Part } from "@/lib/api/client";
import { formatLength, formatNumber } from "@/lib/format";
import { type Faces, itemsOf, totalArea } from "@/lib/model/selection";
import { useSelected } from "@/viewer/pickStore";

/** What is selected in the part: the measures of one item, or the total of several. */
export function SelectionInfo({ part }: { part: Part }) {
  const { t, i18n } = useTranslation();
  const selected = useSelected(part.id);
  if (selected.length === 0) return <p className="text-muted">{t("model.selection.empty")}</p>;
  return <Facts facts={describe(part, selected, t, i18n.language as Language)} />;
}

function describe(part: Part, selected: Faces, t: TFunction, language: Language): Record<string, string> {
  const items = itemsOf(part, selected);
  const [first] = items;
  const length = (mm: number) => t("model.size_value", { size: formatLength(mm, language) });
  const area = t("model.area_value", { area: formatNumber(totalArea(part, selected), language, 2) });
  if (!first || items.length > 1) {
    return {
      [t("model.selection.count")]: formatNumber(items.length, language),
      [t("model.selection.total_area")]: area,
    };
  }
  return "hole" in first
    ? {
        [t("model.selection.kind")]: t("model.selection.kinds.hole"),
        [t("model.selection.diameter")]: length(first.hole.diameter_mm),
        [t("model.selection.length")]: length(first.hole.length_mm),
        [t("model.selection.area")]: area,
      }
    : {
        [t("model.selection.kind")]: t(`model.selection.kinds.${first.face.kind}`),
        [t("model.selection.area")]: area,
      };
}
