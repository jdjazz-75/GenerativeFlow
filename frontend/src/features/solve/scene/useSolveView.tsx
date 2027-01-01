import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";

import type { Language } from "@/i18n";
import { useAnalysisStore } from "@/lib/analysis/analysisStore";
import { beyondScale, type Extreme, extremesOf, type Field, scaleOf, valuesOf } from "@/lib/analysis/fields";
import { useShownAnalysis, useSurface } from "@/lib/analysis/useAnalyses";
import type { Part } from "@/lib/api/client";
import { formatResult } from "@/lib/format";
import type { Vector } from "@/lib/study/direction";
import { caseName } from "@/lib/study/names";
import { ValueGeometry } from "@/viewer/valueGeometry";
import type { Overlay } from "@/viewer/Viewer";

import type { LegendContent } from "../Legend";
import { ExtremeMark } from "./ExtremeMark";

interface SolveView {
  /** Null outside the step of the computation. */
  overlay: Overlay | null;
  /** Null as long as there are no colours. */
  legend: LegendContent | null;
}

const NOTHING: SolveView = { overlay: null, legend: null };

/** The part coloured by its analysis, and what the colours mean. */
export function useSolveView(part: Part | null): SolveView {
  const { t } = useTranslation();
  const field = useAnalysisStore((state) => state.field);
  const shown = useShownAnalysis();
  const { data: surface } = useSurface(part && shown ? shown.analysis.id : null);
  const geometry = useMemo(() => (surface ? new ValueGeometry(surface) : null), [surface]);
  useEffect(() => () => geometry?.dispose(), [geometry]);

  // Apart from the study: changing it does not change what was computed.
  const caseIndex = shown?.caseIndex;
  const result = shown?.result;
  const content = useMemo(() => {
    const values = caseIndex === undefined ? undefined : surface?.cases[caseIndex];
    if (!surface || !values || !result) return null;
    const shownValues = valuesOf(field, values);
    const scale = scaleOf(field, result);
    return {
      values: shownValues,
      scale,
      beyond: beyondScale(shownValues, scale),
      places: extremesOf(field, result, shownValues).map((extreme) => ({
        extreme,
        at: pointOf(surface.positions, extreme.vertex),
        outwards: pointOf(surface.normals, extreme.vertex),
      })),
    };
  }, [surface, caseIndex, result, field]);

  const loadCase = shown?.analysis.study.load_cases[shown.caseIndex];
  const name = loadCase && shown.analysis.cases.length > 1 ? caseName(t, loadCase) : null;
  const overlay = useMemo((): Overlay | null => {
    if (!part) return null;
    const plain = { contentId: part.id, isInert: true, scene: null };
    if (!content || !geometry) return plain;
    const radius = Math.hypot(...part.size_mm) / 2;
    return {
      ...plain,
      values: { geometry, values: content.values, scale: field === "pull" ? "signed" : "level", ...content.scale },
      scene: content.places.map(({ extreme, at, outwards }) => (
        <ExtremeMark
          key={extreme.kind}
          partId={part.id}
          radius={radius}
          at={[at[0] + part.origin_mm[0], at[1] + part.origin_mm[1], at[2] + part.origin_mm[2]]}
          outwards={outwards}
          text={<ExtremeText field={field} extreme={extreme} />}
        />
      )),
    };
  }, [part, content, geometry, field]);
  if (!overlay) return NOTHING;
  const { scale, beyond } = content ?? {};
  const isOutdated = shown?.isOutdated ?? false;
  return { overlay, legend: scale && beyond ? { field, scale, beyond, caseName: name, isOutdated } : null };
}

const pointOf = (points: Float32Array, index: number): Vector => [
  points[3 * index] ?? 0,
  points[3 * index + 1] ?? 0,
  points[3 * index + 2] ?? 0,
];

function ExtremeText({ field, extreme: { kind, value } }: { field: Field; extreme: Extreme }) {
  const { t, i18n } = useTranslation();
  const number = formatResult(value, i18n.language as Language);
  return t(`solve.marks.${kind}`, {
    value: t(field === "displacement" ? "solve.values.length" : "solve.values.stress", { value: number }),
  });
}
