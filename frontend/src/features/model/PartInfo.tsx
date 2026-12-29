import { useTranslation } from "react-i18next";

import type { Language } from "@/i18n";
import type { Part } from "@/lib/api/client";
import { formatNumber, formatSize, formatVolume } from "@/lib/format";

/** What was read in the file, to compare with Fusion. */
export function PartInfo({ part }: { part: Part }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const rows = {
    file: part.file_name,
    size: t("model.size_value", { size: formatSize(part.size_mm, language) }),
    volume: t("model.volume_value", { volume: formatVolume(part.volume_mm3, language) }),
    faces: formatNumber(part.faces.length, language),
    holes: formatNumber(part.holes.length, language),
  };
  return (
    <>
      <dl className="space-y-2 select-text">
        {(Object.keys(rows) as (keyof typeof rows)[]).map((row) => (
          <div key={row}>
            <dt className="text-xs text-muted">{t(`model.info.${row}`)}</dt>
            <dd className="wrap-anywhere">{rows[row]}</dd>
          </div>
        ))}
      </dl>
      {part.has_ignored_shapes && <p className="mt-3 text-muted">{t("model.info.ignored")}</p>}
    </>
  );
}
