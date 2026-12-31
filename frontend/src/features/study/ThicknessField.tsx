import { useTranslation } from "react-i18next";

import { NumberField } from "@/components/NumberField";
import type { Language } from "@/i18n";
import { usePreferences } from "@/lib/preferences/preferencesStore";
import { thicknessProblem } from "@/lib/study/input";
import { type NumberInput, textOf, typed } from "@/lib/study/numberInput";

import { describeProblem } from "./describeProblem";

interface ThicknessFieldProps {
  thickness: NumberInput;
  onChange: (thickness: NumberInput) => void;
}

/** How much matter is always kept under the faces of an element. */
export function ThicknessField({ thickness, onChange }: ThicknessFieldProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const unit = usePreferences((state) => state.preferences.force_unit);
  const problem = thicknessProblem(thickness);
  return (
    <NumberField
      label={t("study.thickness.label")}
      unit="mm"
      value={textOf(thickness, language)}
      error={problem ? describeProblem(t, problem, unit, language) : undefined}
      hint={t("study.thickness.hint")}
      onChange={(text) => onChange(typed(text))}
    />
  );
}
