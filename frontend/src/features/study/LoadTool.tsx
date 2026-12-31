import { Lightbulb } from "lucide-react";
import { useEffect, useEffectEvent, useRef } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { ChoiceField } from "@/components/ChoiceField";
import { NumberField } from "@/components/NumberField";
import { FieldMessage } from "@/components/TextField";
import type { Language } from "@/i18n";
import type { DirectionKind, Part, Study } from "@/lib/api/client";
import { formatNumber } from "@/lib/format";
import { usePreferences } from "@/lib/preferences/preferencesStore";
import { describeAxis } from "@/lib/study/checks";
import { forceDirection, surfacesOf } from "@/lib/study/direction";
import { forceText, NEWTONS_PER_KG, typedForce } from "@/lib/study/force";
import { directionOf, forceProblem, given, type LoadInput, textOf, typed, vectorProblem } from "@/lib/study/input";
import { caseOfLoad, shownCase } from "@/lib/study/model";
import { caseName } from "@/lib/study/names";
import { useStudyStore } from "@/lib/study/studyStore";
import { AXES } from "@/viewer/section";
import { useSelected } from "@/viewer/pickStore";

import { describeProblem } from "./describeProblem";
import { FacesField } from "./FacesField";
import { ThicknessField } from "./ThicknessField";

interface LoadToolProps {
  input: LoadInput;
  part: Part;
  study: Study;
}

export function LoadTool({ input, part, study }: LoadToolProps) {
  const { t } = useTranslation();
  const { change } = useStudyStore.getState();
  const shownCaseId = useStudyStore((state) => state.shownCaseId);
  const own = input.id === null ? undefined : caseOfLoad(study, input.id);
  const name = caseName(t, own ?? shownCase(study, shownCaseId));
  return (
    <>
      {study.load_cases.length > 1 && <p>{t("study.load.case", { name })}</p>}
      <FacesField input={input} part={part} study={study} />
      <ForceField input={input} part={part} />
      <DirectionField input={input} part={part} />
      <ThicknessField thickness={input.thickness} onChange={(thickness) => change({ thickness })} />
      <p className="flex items-start gap-1.5 border-t border-line pt-3 text-xs text-muted">
        <Lightbulb size={14} aria-hidden className="mt-px shrink-0" />
        {t("study.load.advice")}
      </p>
    </>
  );
}

function ForceField({ input: { force }, part }: { input: LoadInput; part: Part }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const { change } = useStudyStore.getState();
  const unit = usePreferences((state) => state.preferences.force_unit);
  const root = useRef<HTMLDivElement>(null);
  const write = () => {
    const field = root.current?.querySelector("input");
    field?.focus(); // `select` alone is not enough in every browser
    field?.select();
  };
  // The faces are often chosen before the tool is opened: the force is what remains to be typed.
  useEffect(write, []);
  // A click on a face or on a hole of the list takes the keyboard away: the force can still be typed
  // right after it. Whoever moves with the keyboard, or writes in another field, stays there.
  const faces = useSelected(part.id);
  const onFaces = useEffectEvent(() => {
    const isMissing = force.typed === null && force.value === null;
    const focused = document.activeElement;
    if (isMissing && (focused === document.body || !focused?.matches(":focus-visible"))) write();
  });
  useEffect(() => onFaces(), [faces]);
  const problem = forceProblem(force);
  const isFaulty = problem !== null && problem.code !== "no_force";
  return (
    <div ref={root} className="space-y-1.5">
      <NumberField
        label={t("study.load.force")}
        unit={unit}
        value={forceText(force, unit, language)}
        error={isFaulty ? describeProblem(t, problem, unit, language) : undefined}
        hint={t("study.load.total")}
        onChange={(text) => change({ force: typedForce(text, unit) })}
      />
      <ChoiceField
        inline
        label={t("study.load.unit")}
        value={unit}
        choices={[
          { value: "kg", label: "kg" },
          { value: "N", label: "N" },
        ]}
        onChange={(force_unit) => usePreferences.getState().change({ force_unit })}
      />
      <p className="text-xs text-muted">
        {t("study.load.kg_help", { newtons: formatNumber(NEWTONS_PER_KG, language, 2) })}
      </p>
    </div>
  );
}

function DirectionField({ input, part }: { input: LoadInput; part: Part }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const { change } = useStudyStore.getState();
  const unit = usePreferences((state) => state.preferences.force_unit);
  const surfaces = surfacesOf(part, useSelected(part.id));
  const found = forceDirection(directionOf(input), surfaces);
  const isOnPlane = surfaces[0]?.kind === "plane";

  /** Why the first choice makes no sense on these faces. */
  const faceBlock = () => {
    if (surfaces.length === 0 || forceDirection({ kind: "face", vector: null, is_reversed: false }, surfaces)) return undefined;
    return t(`study.load.no_direction.${surfaces.every(({ kind }) => kind === "other") ? "curved" : "mixed"}`);
  };
  const choose = (direction: DirectionKind) => {
    const isEmpty = input.components.every(({ value }) => value === 0);
    const start = direction === "vector" && isEmpty && forceDirection({ ...directionOf(input), is_reversed: false }, surfaces);
    // The vector starts from the current direction: the arrow does not jump.
    const [x, y, z] = start ? start.map((value) => given(Math.round(value * 1e6) / 1e6 + 0)) : input.components;
    change({ direction, ...(x && y && z ? { components: [x, y, z] } : {}) });
  };
  const way = () => {
    if (!found) return undefined;
    if (input.direction === "face" && isOnPlane) return t(`study.load.way.${input.isReversed ? "away" : "onto"}`);
    return t("study.load.way.along", { axis: describeAxis(t, found, language, true) });
  };
  const problem = vectorProblem(input);
  return (
    <div>
      <ChoiceField
        label={t("study.load.direction")}
        value={input.direction}
        choices={(["face", "x", "y", "z", "vector"] as const).map((value) => ({
          value,
          label: t(`study.load.directions.${value === "face" && surfaces[0]?.kind === "hole" ? "hole" : value}`),
          blocked: value === "face" ? faceBlock() : undefined,
        }))}
        onChange={choose}
      />
      {input.direction === "vector" && (
        <div className="mt-1.5 ml-5">
          <div className="grid grid-cols-3 gap-2">
            {AXES.map((axis, index) => (
              <Component key={axis} input={input} index={index} label={axis.toUpperCase()} />
            ))}
          </div>
          <FieldMessage id="vector" error={problem ? describeProblem(t, problem, unit, language) : undefined} />
        </div>
      )}
      <div className="mt-2 flex items-center gap-3">
        <Button onClick={() => change({ isReversed: !input.isReversed })}>{t("study.load.reverse")}</Button>
        <span role="status" className="text-xs text-muted">
          {way()}
        </span>
      </div>
    </div>
  );
}

function Component({ input, index, label }: { input: LoadInput; index: number; label: string }) {
  const { i18n } = useTranslation();
  const component = input.components[index];
  if (!component) return null;
  const onChange = (text: string) => {
    const [x, y, z] = input.components.map((other, i) => (i === index ? typed(text) : other));
    if (x && y && z) useStudyStore.getState().change({ components: [x, y, z] });
  };
  return <NumberField label={label} value={textOf(component, i18n.language as Language)} onChange={onChange} />;
}
