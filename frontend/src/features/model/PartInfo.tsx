import { useTranslation } from "react-i18next";

import { Facts } from "@/components/Facts";
import type { Language } from "@/i18n";
import type { Part } from "@/lib/api/client";
import { formatNumber, formatSize, formatVolume } from "@/lib/format";

/** What was read in the file, to compare with Fusion. */
export function PartInfo({ part }: { part: Part }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  return (
    <>
      <Facts
        facts={{
          [t("model.info.file")]: part.file_name,
          [t("model.info.size")]: t("model.size_value", { size: formatSize(part.size_mm, language) }),
          [t("model.info.volume")]: t("model.volume_value", { volume: formatVolume(part.volume_mm3, language) }),
          [t("model.info.faces")]: formatNumber(part.faces.length, language),
          [t("model.info.holes")]: formatNumber(part.holes.length, language),
        }}
      />
      {part.has_ignored_shapes && <p className="mt-3 text-muted">{t("model.info.ignored")}</p>}
    </>
  );
}
