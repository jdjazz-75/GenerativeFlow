import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import type { MenuAction } from "@/components/ContextMenu";
import { Facts } from "@/components/Facts";
import type { Language } from "@/i18n";
import type { Part } from "@/lib/api/client";
import { formatLength, formatNumber } from "@/lib/format";
import { type Faces, itemsOf, totalArea } from "@/lib/model/selection";
import { useSelected } from "@/viewer/pickStore";
import { useSelectionActions } from "@/viewer/useSelectionActions";

interface SelectionInfoProps {
  part: Part;
  /** What the current step can do with the selection. */
  stepActions?: readonly MenuAction[];
}

/** What is selected in the part: the measures of one item or the total of several, and what can be done with it. */
export function SelectionInfo({ part, stepActions = [] }: SelectionInfoProps) {
  const { t, i18n } = useTranslation();
  const selected = useSelected(part.id);
  const actions = useSelectionActions(part);
  return (
    <>
      {selected.length === 0 ? (
        <p className="text-muted">{t("model.selection.empty")}</p>
      ) : (
        <Facts facts={describe(part, selected, t, i18n.language as Language)} />
      )}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {[...stepActions, ...actions].map(({ label, blocked, onSelect }) => (
          <Button key={label} blocked={blocked} onClick={onSelect}>
            {label}
          </Button>
        ))}
      </div>
    </>
  );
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
