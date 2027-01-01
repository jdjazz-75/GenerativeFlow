import { CircleAlert, CircleCheck, CircleDashed, type LucideIcon, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button, FOCUS } from "@/components/Button";
import { Tooltip } from "@/components/Tooltip";
import type { Language } from "@/i18n";
import type { Check, Part, Study } from "@/lib/api/client";
import { describeUnknownError } from "@/lib/api/errors";
import { useEngine } from "@/lib/engine/engineStore";
import { type Destination, describeCheck, destinationOf, LINES, lineOf } from "@/lib/study/checks";
import { useStudy } from "@/lib/study/model";
import { useStudyStore } from "@/lib/study/studyStore";
import { useStudyReport } from "@/lib/study/useStudyReport";

type State = "ready" | "warning" | "blocked";

/** Never a colour alone, nor those of the zones. */
const ICONS: Record<State, LucideIcon> = { ready: CircleCheck, warning: TriangleAlert, blocked: CircleAlert };

const stateOf = (checks: readonly Check[]): State =>
  checks.some((check) => check.is_blocking) ? "blocked" : checks.length > 0 ? "warning" : "ready";

function goTo(destination: Destination, part: Part) {
  const { openTool, edit, show, want } = useStudyStore.getState();
  if ("open" in destination) openTool(part, destination.open);
  else if ("load" in destination) {
    show(destination.load);
    openTool(part, "load");
  }
  else if ("edit" in destination) edit(part, destination.edit);
  else want(destination.show);
}

/** What is ready and what is missing. Always visible in the step of the study. */
export function CheckList({ part }: { part: Part }) {
  const { t } = useTranslation();
  const study = useStudy();
  const { report, state } = useStudyReport();
  const isStale = state === "pending" && report !== null;
  if (!study) return null;
  const lines = LINES.map((line) => ({
    name: t(`study.checks.lines.${line}`),
    checks: report?.checks.filter((check) => lineOf(check, study) === line) ?? [],
  }));
  const ready = lines.filter(({ checks }) => checks.length === 0);
  return (
    <section
      aria-label={t("study.checks.title")}
      aria-busy={state === "pending"}
      className="flex min-h-0 flex-col"
    >
      <h3 className="mb-1 font-semibold">{t("study.checks.title")}</h3>
      <Summary />
      {report && (
        <ul className={`mt-1 min-h-0 space-y-1 overflow-y-auto ${isStale ? "opacity-70" : ""}`}>
          {lines.map(
            ({ name, checks }) =>
              checks.length > 0 && (
                <li key={name}>
                  <LineTitle name={name} isBlocked={checks.some((check) => check.is_blocking)} />
                  <ul>
                    {checks.map((check) => (
                      <CheckRow key={`${check.code} ${check.elements.join(" ")}`} check={check} part={part} study={study} />
                    ))}
                  </ul>
                </li>
              ),
          )}
          {ready.length > 0 && (
            <li className="flex gap-1.5 text-muted">
              <ICONS.ready size={14} aria-hidden className="mt-[3px] shrink-0" />
              <span>{t("study.checks.ready_lines", { names: ready.map(({ name }) => name).join(", ") })}</span>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

/** The whole list in one line, which screen readers follow. */
function Summary() {
  const { t } = useTranslation();
  const { report, state, error, retry } = useStudyReport();
  const isLost = useEngine((engine) => engine.status !== "ready");
  if (isLost) return <p className="text-xs text-muted">{t(report ? "study.checks.stale" : "study.checks.unknown")}</p>;
  if (state === "failed") {
    return (
      <div role="alert" className="space-y-1.5">
        <p>
          {t("study.checks.failed")} {describeUnknownError(t, error)}
        </p>
        <Button onClick={retry}>{t("study.checks.retry")}</Button>
      </div>
    );
  }
  const count = report?.checks.filter((check) => check.is_blocking).length ?? 0;
  const text =
    state === "pending" ? t("study.checks.pending") : count > 0 ? t("study.checks.blocked", { count }) : t("study.checks.ready");
  return <p role="status">{text}</p>;
}

function LineTitle({ name, isBlocked }: { name: string; isBlocked: boolean }) {
  const { t } = useTranslation();
  const state = isBlocked ? "blocked" : "warning";
  const Icon = ICONS[state];
  return (
    <p className="flex items-center gap-1.5">
      <Icon size={14} aria-hidden className="shrink-0" />
      <span className={isBlocked ? "font-semibold" : undefined}>{name}</span>
      <span className="text-xs text-muted">{t(`study.checks.states.${state}`)}</span>
    </p>
  );
}

function CheckRow({ check, part, study }: { check: Check; part: Part; study: Study }) {
  const { t, i18n } = useTranslation();
  const text = describeCheck(t, check, study, i18n.language as Language);
  const destination = destinationOf(check, study);
  if (!destination) return <li className="py-0.5 pl-5 text-xs">{text}</li>;
  return (
    <li>
      <button
        type="button"
        className={`w-full rounded py-0.5 pr-1 pl-5 text-left text-xs underline decoration-line underline-offset-2 hover:bg-hover hover:decoration-current ${FOCUS}`}
        onClick={() => goTo(destination, part)}
      >
        {text}
      </button>
    </li>
  );
}

/** What remains of the list when its panel is collapsed. */
export function CheckBadge() {
  const { t } = useTranslation();
  const { report, state } = useStudyReport();
  const isKnown = report !== null && state === "current";
  const Icon = isKnown ? ICONS[stateOf(report.checks)] : CircleDashed;
  const count = report?.checks.filter((check) => check.is_blocking).length ?? 0;
  const text = !isKnown
    ? t("study.checks.pending")
    : count > 0
      ? t("study.checks.blocked", { count })
      : t("study.checks.ready");
  return (
    <Tooltip text={t("study.checks.title")} hint={text}>
      {(help) => (
        <span role="img" aria-label={text} {...help}>
          <Icon size={18} aria-hidden />
        </span>
      )}
    </Tooltip>
  );
}
