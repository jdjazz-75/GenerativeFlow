import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { ChoiceField } from "@/components/ChoiceField";
import { Section } from "@/components/Section";
import type { Language } from "@/i18n";
import { useAnalysisStore } from "@/lib/analysis/analysisStore";
import { FIELDS } from "@/lib/analysis/fields";
import { type ShownAnalysis, useShownAnalysis, useSurface } from "@/lib/analysis/useAnalyses";
import type { Analysis, Part } from "@/lib/api/client";
import { describeError } from "@/lib/api/errors";
import { isActive, useEngine } from "@/lib/engine/engineStore";
import { formatDateTime, formatResult } from "@/lib/format";
import { useStudy } from "@/lib/study/model";
import { caseName } from "@/lib/study/names";
import { useStudyStore } from "@/lib/study/studyStore";

import { DeformationField } from "./DeformationField";
import { QualityField } from "./QualityField";
import { Remark } from "./Remark";
import { Results } from "./Results";
import { useLaunch } from "./useLaunch";

/** Launch the analysis of the whole part, and read what it says. */
export function SolvePanel({ part }: { part: Part }) {
  const { t } = useTranslation();
  const shown = useShownAnalysis();
  return (
    <>
      <Section title={t("solve.title")}>
        <Launch part={part} shown={shown} />
      </Section>
      {shown && (
        <>
          <Section title={t("solve.field")}>
            <FieldChoice analysisId={shown.analysis.id} />
          </Section>
          <DeformationField part={part} shown={shown} />
          <Section title={t("solve.results.title")}>
            <CaseChoice shown={shown} />
            <Results part={part} shown={shown} />
          </Section>
        </>
      )}
    </>
  );
}

interface LaunchProps {
  part: Part;
  shown: ShownAnalysis | null;
}

/** When it was done, and how finely. */
function Origin({ analysis }: { analysis: Analysis }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  return (
    <div className="mb-2 text-muted">
      <p>{t("solve.date", { date: formatDateTime(analysis.date, language) })}</p>
      <p>
        {t("solve.cells", {
          quality: t(`solve.qualities.${analysis.quality}`),
          size: formatResult(analysis.cell_size_mm, language),
        })}
      </p>
    </div>
  );
}

function Launch({ part, shown }: LaunchProps) {
  const { t } = useTranslation();
  const { blocked, launch } = useLaunch(part);
  const job = useEngine((state) => (state.job?.kind === "analyse" ? state.job : null));
  const refusal = useAnalysisStore((state) => state.refusal);
  return (
    <>
      {shown ? <Origin analysis={shown.analysis} /> : <p className="mb-2 text-muted">{t("solve.never")}</p>}
      <QualityField part={part} />
      <Button primary blocked={blocked} onClick={launch}>
        {t("solve.action")}
      </Button>
      {isActive(job) && <p className="mt-2 text-muted">{t("solve.running")}</p>}
      {refusal && (
        <Remark isFailure title={t("solve.refused")}>
          {describeError(t, refusal.code, refusal.params)}
        </Remark>
      )}
      {job?.status === "failed" && job.error && (
        <Remark isFailure title={t("solve.failed")}>
          {describeError(t, job.error.code, job.error.params)}
        </Remark>
      )}
      {shown?.isOutdated && <Remark title={t("solve.outdated.title")}>{t("solve.outdated.text")}</Remark>}
    </>
  );
}

function FieldChoice({ analysisId }: { analysisId: string }) {
  const { t } = useTranslation();
  const { field, show } = useAnalysisStore();
  const { isError } = useSurface(analysisId);
  return (
    <>
      <ChoiceField
        label={t("solve.field")}
        isLabelHidden
        value={field}
        choices={FIELDS.map((value) => ({
          value,
          label: t(`solve.fields.${value}.name`),
          help: t(`solve.fields.${value}.help`),
        }))}
        onChange={show}
      />
      {isError && <p className="mt-2">{t("solve.unreadable")}</p>}
    </>
  );
}

/** The load cases of the analysis, and those that it does not know yet. */
function CaseChoice({ shown: { analysis, result } }: { shown: ShownAnalysis }) {
  const { t } = useTranslation();
  const study = useStudy();
  const current = new Map(study?.load_cases.map((one) => [one.id, one]));
  const analysed = new Map(analysis.study.load_cases.map((one) => [one.id, one]));
  const cases = [...new Map([...analysed, ...current]).values()]; // with the names of today
  if (cases.length < 2) return null;
  return (
    <div className="mb-3">
      <ChoiceField
        label={t("solve.case")}
        value={result.case_id}
        choices={cases.map((one) => ({
          value: one.id,
          label: caseName(t, one),
          blocked: analysed.has(one.id) ? undefined : t("solve.case_missing"),
        }))}
        onChange={(id) => useStudyStore.getState().show(id)}
      />
    </div>
  );
}
