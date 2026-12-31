import { type KeyboardEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Facts } from "@/components/Facts";
import { NumberField } from "@/components/NumberField";
import { Section } from "@/components/Section";
import type { Language } from "@/i18n";
import type { Part } from "@/lib/api/client";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { formatForInput, parseNumber } from "@/lib/format";
import { changeStudy } from "@/lib/study/edit";
import { describeMass, TARGET_PERCENT } from "@/lib/study/mass";
import { useStudy } from "@/lib/study/model";
import { useWantedField } from "@/lib/study/useWantedField";

/** How much of the part to keep. The masses follow each key, the study only changes at the end. */
export function TargetMass({ part }: { part: Part }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const study = useStudy();
  const blocked = useEngineBlock();
  /** Null when nothing is being written: the field follows the study. */
  const [text, setText] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useWantedField("target_mass", root);
  if (!study) return null;

  const { min, max } = TARGET_PERCENT;
  const written = text === null ? study.target_mass_percent : parseNumber(text);
  const isPossible = written !== null && written >= min && written <= max;
  const mass = (percent: number) => describeMass(t, (percent / 100) * part.volume_mm3, study.material, language);

  const finish = () => {
    if (text === null || !isPossible) return; // a wrong value stays there to be corrected
    changeStudy((current) => ({ ...current, target_mass_percent: written }));
    setText(null);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter") finish();
    else if (event.key === "Escape") setText(null);
  };
  return (
    <Section title={t("study.target.title")}>
      <div ref={root} className="mb-2" onBlur={finish} onKeyDown={onKeyDown}>
        <NumberField
          label={t("study.target.label")}
          unit={t("study.target.unit")}
          value={text ?? formatForInput(study.target_mass_percent, language)}
          error={isPossible ? undefined : t("study.target.limits", { min, max })}
          hint={t("study.target.included")}
          blocked={blocked}
          onChange={setText}
        />
      </div>
      <Facts
        facts={{
          [t("study.target.estimated")]: isPossible ? mass(written) : "–",
          [t("study.target.full")]: mass(100),
        }}
      />
    </Section>
  );
}
