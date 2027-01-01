import { useTranslation } from "react-i18next";

import type { Language } from "@/i18n";
import type { Study } from "@/lib/api/client";
import { usePreferences } from "@/lib/preferences/preferencesStore";
import { type StudyNameInput, studyNameProblem } from "@/lib/study/input";
import { studyName } from "@/lib/study/names";
import { useStudyStore } from "@/lib/study/studyStore";

import { describeProblem } from "./describeProblem";
import { NameField } from "./NameField";

interface StudyNameToolProps {
  input: StudyNameInput;
  /** Those of the project: two of them cannot have the same name. */
  studies: readonly Study[];
}

export function StudyNameTool({ input, studies }: StudyNameToolProps) {
  const { t, i18n } = useTranslation();
  const unit = usePreferences((state) => state.preferences.force_unit);
  const problem = studyNameProblem(t, input, studies);
  return (
    <NameField
      name={input.name}
      usual={studyName(t, { number: input.number })}
      error={problem ? describeProblem(t, problem, unit, i18n.language as Language) : undefined}
      onChange={(name) => useStudyStore.getState().change({ name })}
    />
  );
}
