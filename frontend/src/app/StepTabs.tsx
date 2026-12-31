import { useTranslation } from "react-i18next";

import { Tooltip } from "@/components/Tooltip";
import type { Language } from "@/i18n";
import { useModel } from "@/lib/model/useModel";
import { describeCheck } from "@/lib/study/checks";
import { useStudy } from "@/lib/study/model";
import { useStudyReport } from "@/lib/study/useStudyReport";

import { blockedStepReason, type Step, STEPS, type StudyReadiness } from "./steps";

interface StepTabsProps {
  active: Step;
  onChange: (step: Step) => void;
}

export function StepTabs({ active, onChange }: StepTabsProps) {
  const { t, i18n } = useTranslation();
  const { part } = useModel();
  const study = useStudy();
  const { report, state } = useStudyReport();
  // While a change is being checked, what was wrong before is still the best answer.
  const problem = report?.checks.find((check) => check.is_blocking);
  const readiness = ((): StudyReadiness => {
    if (problem) return "blocked";
    if (state === "failed") return "unchecked";
    return state === "current" ? "ready" : "checking";
  })();
  const hintOf = (step: Step) => {
    const reason = blockedStepReason(step, part !== null, readiness);
    if (reason !== "blocked") return reason && t(`steps.blocked.${reason}`);
    return problem && study ? describeCheck(t, problem, study, i18n.language as Language) : null;
  };
  return (
    <nav className="shrink-0 bg-panel">
      <section aria-label={t("layout.steps")} className="flex h-8 items-stretch gap-1 px-2">
        {STEPS.map((step) => (
          <StepTab
            key={step}
            label={t(`steps.${step}`)}
            active={step === active}
            blocked={hintOf(step)}
            onOpen={() => onChange(step)}
          />
        ))}
      </section>
    </nav>
  );
}

interface StepTabProps {
  label: string;
  active: boolean;
  /** Why the step cannot open now. */
  blocked: string | null;
  onOpen: () => void;
}

function StepTab({ label, active, blocked, onOpen }: StepTabProps) {
  const colors = active
    ? "border-accent font-semibold text-ink"
    : blocked
      ? "cursor-not-allowed border-transparent text-muted opacity-60"
      : "border-transparent text-ink hover:bg-hover";
  return (
    <Tooltip text={label} hint={blocked ?? undefined}>
      {(help) => (
        <button
          type="button"
          aria-current={active ? "step" : undefined}
          aria-disabled={blocked !== null}
          className={`border-b-2 px-4 outline-none focus-visible:ring-2 focus-visible:ring-accent ${colors}`}
          onClick={blocked === null ? onOpen : undefined}
          {...help}
        >
          {label}
        </button>
      )}
    </Tooltip>
  );
}
