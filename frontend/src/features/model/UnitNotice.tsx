import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { Notice } from "@/components/Notice";
import type { Language } from "@/i18n";
import { api, type Part } from "@/lib/api/client";
import { mayInterrupt } from "@/lib/engine/interruption";
import { formatSize } from "@/lib/format";
import { useImports } from "@/lib/model/importStore";
import { useImportBlock } from "@/lib/model/useImportBlock";
import { useModel } from "@/lib/model/useModel";

const UNITS = ["mm", "cm", "m", "inch"] as const;

/** The part is very small or very large: its drawing was probably made in another unit. */
export function UnitNotice() {
  const { part, choice } = useModel();
  const [keptId, setKeptId] = useState<string | null>(null);
  if (!part?.is_size_doubtful || choice || part.id === keptId) return null;
  return <UnitQuestion part={part} onKeep={() => setKeptId(part.id)} />;
}

function UnitQuestion({ part, onKeep }: { part: Part; onKeep: () => void }) {
  const { t, i18n } = useTranslation();
  const blocked = useImportBlock({ canInterrupt: true });
  const correct = async (unit: (typeof UNITS)[number]) => {
    if (await mayInterrupt("unit")) await useImports.getState().run(() => api.correctUnit(part.id, unit));
  };
  const size = t("model.size_value", { size: formatSize(part.size_mm, i18n.language as Language) });
  return (
    <Notice kind="warning" title={t("model.unit.title")}>
      <p>{t(part.unit ? "model.unit.text" : "model.unit.unknown", { size })}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button primary onClick={onKeep}>
          {t("model.unit.keep")}
        </Button>
        {part.unit && (
          <>
            <span className="ml-2">{t("model.unit.correct")}</span>
            {UNITS.filter((unit) => unit !== part.unit).map((unit) => (
              <Button key={unit} blocked={blocked} onClick={() => void correct(unit)}>
                {t(`model.unit.names.${unit}`)}
              </Button>
            ))}
          </>
        )}
      </div>
    </Notice>
  );
}
