import { useTranslation } from "react-i18next";

import type { Language } from "@/i18n";

import { describeCheck } from "./checks";
import { useStudy } from "./model";
import { useStudyReport } from "./useStudyReport";

interface Readiness {
  isReady: boolean;
  /** Why the study cannot be computed now: what to correct first, or that nobody knows yet. */
  reason: string | undefined;
}

/** May the study on the screen be computed? */
export function useReadiness(): Readiness {
  const { t, i18n } = useTranslation();
  const study = useStudy();
  const { report, state } = useStudyReport();
  // While a change is being checked, what was wrong before is still the best answer.
  const problem = report?.checks.find((check) => check.is_blocking);
  if (problem && study) {
    return { isReady: false, reason: describeCheck(t, problem, study, i18n.language as Language) };
  }
  if (state === "current") return { isReady: true, reason: undefined };
  return { isReady: false, reason: t(state === "failed" ? "steps.blocked.unchecked" : "steps.blocked.checking") };
}
