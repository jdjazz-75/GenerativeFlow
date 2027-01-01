import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";

import type { Language } from "@/i18n";
import { useAnalysisStore } from "@/lib/analysis/analysisStore";
import { beyondScale, type Extreme, extremesOf, type Field, scaleOf, valuesOf } from "@/lib/analysis/fields";
import { useShownAnalysis, useSurface } from "@/lib/analysis/useAnalyses";
import { useDeformation } from "@/lib/analysis/useDeformation";
import { useFineness } from "@/lib/analysis/useFineness";
import type { Part } from "@/lib/api/client";
import { formatResult } from "@/lib/format";
import type { Vector } from "@/lib/study/direction";
import { caseName } from "@/lib/study/names";
import type { ColorScale } from "@/viewer/colorScale";
import { ValueGeometry } from "@/viewer/valueGeometry";
import type { Overlay } from "@/viewer/Viewer";

import type { LegendContent } from "../Legend";
import { ProbeLabel } from "../ProbeLabel";
import { Motion } from "./Motion";
import { SurfaceMark } from "./SurfaceMark";
import { useProbe } from "./useProbe";
import { WallMark } from "./WallMark";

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
      result,
      moves: values.displacement,
      edgeMoves: values.edgeDisplacement,
      values: shownValues,
      scale,
      beyond: beyondScale(shownValues, scale),
      places: extremesOf(field, result, shownValues).map((extreme) => ({
        extreme,
        at: pointOf(surface.positions, extreme.vertex),
        outwards: pointOf(surface.normals, extreme.vertex),
        moves: pointOf(values.displacement, extreme.vertex),
      })),
    };
  }, [surface, caseIndex, result, field]);

  const { onAim, reading } = useProbe(part, shown, surface, geometry?.bend);
  const deformation = useDeformation(part, shown);
  const { factor = 0, isMoving = false } = deformation ?? {};
  const reach = result && deformation?.factors ? deformation.factors.most * result.max_displacement_mm : 0;
  const partId = part?.id;
  useEffect(() => {
    if (partId) return () => useAnalysisStore.getState().animate(false); // nobody would see it, on another step
  }, [partId]);

  const loadCase = shown?.analysis.study.load_cases[shown.caseIndex];
  const name = loadCase && shown.analysis.cases.length > 1 ? caseName(t, loadCase) : null;
  // Apart from the factor: while the user changes it, nothing of this is made again.
  const drawing = useMemo(() => {
    if (!part || !content || !geometry) return null;
    const { values, moves, edgeMoves } = content;
    const radius = Math.hypot(...part.size_mm) / 2;
    const inFile = ([x, y, z]: Vector): Vector => [x + part.origin_mm[0], y + part.origin_mm[1], z + part.origin_mm[2]];
    const common = { partId: part.id, radius, bend: geometry.bend };
    const scale: ColorScale = field === "pull" ? "signed" : "level";
    return {
      values: { geometry, values, moves, edgeMoves, reach, scale, ...content.scale },
      marks: (
        <>
          {content.places.map(({ extreme, at, outwards, moves }) => (
            <SurfaceMark key={extreme.kind} {...common} at={inFile(at)} outwards={outwards} moves={moves}>
              <ExtremeText field={field} extreme={extreme} />
            </SurfaceMark>
          ))}
          {reading && (
            <SurfaceMark
              {...common}
              at={inFile(reading.place.at)}
              outwards={reading.place.outwards}
              moves={reading.values.moved}
              isChosen
            >
              <ProbeLabel values={reading.values} result={content.result} />
            </SurfaceMark>
          )}
        </>
      ),
    };
  }, [part, content, geometry, field, reach, reading]);
  // Nobody knows where a wall goes when the part is bent.
  const thinWall = useFineness(part).thinness?.wall;
  const wall = deformation ? null : thinWall;
  const overlay = useMemo((): Overlay | null => {
    if (!part) return null;
    const plain = { contentId: part.id, isInert: true };
    const wallMark = wall && <WallMark part={part} wall={wall} />;
    if (!drawing) return { ...plain, scene: wallMark };
    const { values, marks } = drawing;
    const scene = (
      <>
        <Motion geometry={values.geometry} factor={factor} isMoving={isMoving} />
        {marks}
        {wallMark}
      </>
    );
    return { ...plain, onAim, values, scene };
  }, [part, drawing, onAim, factor, isMoving, wall]);
  if (!overlay) return NOTHING;
  const { scale, beyond } = content ?? {};
  const isOutdated = shown?.isOutdated ?? false;
  const legend = { field, caseName: name, factor: deformation?.factor ?? null, isOutdated };
  return { overlay, legend: scale && beyond ? { ...legend, scale, beyond } : null };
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
