import { useTranslation } from "react-i18next";

import { NumberField } from "@/components/NumberField";
import type { Language } from "@/i18n";
import type { Study } from "@/lib/api/client";
import { usePreferences } from "@/lib/preferences/preferencesStore";
import { type LoadCaseInput, nameProblem, type Problem, weightProblem } from "@/lib/study/input";
import { caseName } from "@/lib/study/names";
import { textOf, typed } from "@/lib/study/numberInput";
import { useStudyStore } from "@/lib/study/studyStore";

import { describeProblem } from "./describeProblem";
import { NameField } from "./NameField";

interface LoadCaseToolProps {
  input: LoadCaseInput;
  study: Study;
}

export function LoadCaseTool({ input, study }: LoadCaseToolProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const { change } = useStudyStore.getState();
  const unit = usePreferences((state) => state.preferences.force_unit);
  const describe = (problem: Problem | null) => (problem ? describeProblem(t, problem, unit, language) : undefined);
  return (
    <>
      <p className="text-xs text-muted">{t("study.case.help")}</p>
      <NameField
        name={input.name}
        usual={caseName(t, { number: input.number })}
        error={describe(nameProblem(t, input, study))}
        onChange={(name) => change({ name })}
      />
      <div>
        <NumberField
          label={t("study.case.weight")}
          value={textOf(input.weight, language)}
          error={describe(weightProblem(input.weight))}
          hint={t("study.case.weight_hint")}
          onChange={(text) => change({ weight: typed(text) })}
        />
        <p className="mt-1 text-xs text-muted">{t("study.case.weight_only")}</p>
      </div>
    </>
  );
}
