import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { ChoiceField } from "@/components/ChoiceField";
import { NumberField } from "@/components/NumberField";
import { FieldMessage } from "@/components/TextField";
import type { Language } from "@/i18n";
import type { CylinderObstacle, Part } from "@/lib/api/client";
import { formatLength } from "@/lib/format";
import { usePreferences } from "@/lib/preferences/preferencesStore";
import { given, type NumberInput, textOf, typed } from "@/lib/study/numberInput";
import {
  holeOf,
  holeProblem,
  isLength,
  isPlace,
  type ObstacleInput,
  obstacleOf,
  type ObstacleProblem,
} from "@/lib/study/obstacles";
import { useStudyStore } from "@/lib/study/studyStore";
import { useSelected } from "@/viewer/pickStore";

import { describeProblem } from "./describeProblem";
import { VectorField } from "./VectorField";

interface ObstacleToolProps {
  input: ObstacleInput;
  part: Part;
}

export function ObstacleTool({ input, part }: ObstacleToolProps) {
  const { t } = useTranslation();
  const { change } = useStudyStore.getState();
  const faces = useSelected(part.id);
  const written = obstacleOf(input, part, faces, { id: "written", number: 1 });
  return (
    <>
      <p className="text-xs text-muted">{t("study.obstacle.help")}</p>
      <ChoiceField
        label={t("study.obstacle.shape")}
        value={input.shape}
        choices={(["cylinder", "box"] as const).map((value) => ({
          value,
          label: t(`study.obstacle.shapes.${value}`),
          help: t(`study.obstacle.helps.${value}`),
          blocked: value === "cylinder" && part.holes.length === 0 ? t("study.obstacle.no_hole") : undefined,
        }))}
        onChange={(shape) => change({ shape })}
      />
      {input.shape === "box" ? <BoxFields input={input} /> : <HoleField part={part} />}
      {written?.shape === "cylinder" && <CylinderFields input={input} written={written} />}
      {written && (
        <div className="space-y-1">
          <ChoiceField
            inline
            label={t("study.obstacle.handles")}
            value={input.handles}
            choices={(["move", "resize"] as const).map((value) => ({
              value,
              label: t(`study.obstacle.handle_kinds.${value}`),
            }))}
            onChange={(handles) => change({ handles })}
          />
          <p className="text-xs text-muted">{t("study.obstacle.handles_hint")}</p>
        </div>
      )}
    </>
  );
}

function useDescription() {
  const { t, i18n } = useTranslation();
  const unit = usePreferences((state) => state.preferences.force_unit);
  return (code: ObstacleProblem["code"]) => describeProblem(t, { code }, unit, i18n.language as Language);
}

/** The hole of a cylinder: the selection, made with the usual gestures. */
function HoleField({ part }: { part: Part }) {
  const { t, i18n } = useTranslation();
  const describe = useDescription();
  const faces = useSelected(part.id);
  const hole = holeOf(part, faces);
  const problem = holeProblem(part, faces);
  const name = hole && {
    number: part.holes.indexOf(hole) + 1,
    diameter: formatLength(hole.diameter_mm, i18n.language as Language),
  };
  return (
    <section aria-label={t("study.obstacle.hole")}>
      <h3 className="font-semibold">{t("study.obstacle.hole")}</h3>
      <p aria-live="polite">{name ? t("study.obstacle.hole_name", name) : t("study.obstacle.no_hole_yet")}</p>
      {/* With nothing chosen yet, there is nothing to correct: the hint says what to do. */}
      <FieldMessage
        id="obstacle-hole"
        error={problem?.code === "one_hole" ? describe(problem.code) : undefined}
        hint={t("study.obstacle.hole_hint")}
      />
    </section>
  );
}

/** `written` gives the values that nobody chose. */
function CylinderFields({ input, written }: { input: ObstacleInput; written: CylinderObstacle }) {
  const { t, i18n } = useTranslation();
  const describe = useDescription();
  const { change } = useStudyStore.getState();
  const field = (value: NumberInput) => ({ unit: "mm", value: textOf(value, i18n.language as Language) });
  const diameter = input.diameter ?? given(written.diameter_mm);
  const length = input.length ?? given(written.length_mm);
  return (
    <>
      <Button onClick={() => change({ isOtherSide: !written.is_other_side })}>{t("study.obstacle.flip")}</Button>
      <NumberField
        {...field(diameter)}
        label={t("study.obstacle.diameter")}
        error={isLength(diameter) ? undefined : describe("length")}
        onChange={(text) => change({ diameter: typed(text) })}
      />
      <NumberField
        {...field(length)}
        label={t("study.obstacle.length")}
        error={isLength(length) ? undefined : describe("length")}
        onChange={(text) => change({ length: typed(text) })}
      />
      <NumberField
        {...field(input.offset)}
        label={t("study.obstacle.offset")}
        error={isPlace(input.offset) ? undefined : describe("place")}
        hint={t("study.obstacle.offset_hint")}
        onChange={(text) => change({ offset: typed(text) })}
      />
    </>
  );
}

function BoxFields({ input: { center, size } }: { input: ObstacleInput }) {
  const { t } = useTranslation();
  const describe = useDescription();
  const { change } = useStudyStore.getState();
  return (
    <>
      <VectorField
        label={t("study.obstacle.size")}
        value={size}
        error={size.every(isLength) ? undefined : describe("length")}
        onChange={(changed) => change({ size: changed })}
      />
      <VectorField
        label={t("study.obstacle.center")}
        value={center}
        error={center.every(isPlace) ? undefined : describe("place")}
        onChange={(changed) => change({ center: changed })}
      />
    </>
  );
}
