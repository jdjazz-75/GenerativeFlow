import { useTranslation } from "react-i18next";

import { Tooltip } from "@/components/Tooltip";
import { useModel } from "@/lib/model/useModel";

import { blockedStepReason, type Step, STEPS } from "./steps";

export function StepTabs({ active }: { active: Step }) {
  const { t } = useTranslation();
  return (
    <nav className="shrink-0 bg-panel">
      <section aria-label={t("layout.steps")} className="flex h-8 items-stretch gap-1 px-2">
        {STEPS.map((step) => (
          <StepTab key={step} step={step} active={step === active} />
        ))}
      </section>
    </nav>
  );
}

function StepTab({ step, active }: { step: Step; active: boolean }) {
  const { t } = useTranslation();
  const { part } = useModel();
  const blocked = blockedStepReason(step, part !== null);
  const label = t(`steps.${step}`);
  const colors = active
    ? "border-accent font-semibold text-ink"
    : blocked
      ? "cursor-not-allowed border-transparent text-muted opacity-60"
      : "border-transparent text-ink hover:bg-hover";
  return (
    <Tooltip text={label} hint={blocked ? t(`steps.blocked.${blocked}`) : undefined}>
      {(help) => (
        <button
          type="button"
          aria-current={active ? "step" : undefined}
          aria-disabled={blocked !== null}
          className={`border-b-2 px-4 outline-none focus-visible:ring-2 focus-visible:ring-accent ${colors}`}
          {...help}
        >
          {label}
        </button>
      )}
    </Tooltip>
  );
}
