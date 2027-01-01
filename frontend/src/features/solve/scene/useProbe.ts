import { useCallback, useMemo } from "react";
import type { Ray } from "three";

import { useAnalysisStore, useProbeOf } from "@/lib/analysis/analysisStore";
import { bent } from "@/lib/analysis/deformation";
import { type Place, placeOf, type ProbedValues, spotAt, spotSeen, valuesAt } from "@/lib/analysis/probe";
import type { Surface } from "@/lib/analysis/surfaceFile";
import type { ShownAnalysis } from "@/lib/analysis/useAnalyses";
import type { Part } from "@/lib/api/client";
import { keptStretch, useClippingPlane } from "@/viewer/section";
import type { Bend } from "@/viewer/valueGeometry";

interface Reading {
  /** Relative to the origin of the mesh, as in the file of values. */
  place: Place;
  values: ProbedValues;
}

interface ProbeTool {
  /** What a click does, while the probe is on. */
  onAim: ((sight: Ray) => void) | undefined;
  /** At the chosen point, for the load case that is shown. */
  reading: Reading | null;
}

/** Read the values where the user clicks, on the part as it is drawn. Everything is already in the page. */
export function useProbe(
  part: Part | null,
  shown: ShownAnalysis | null,
  surface: Surface | null | undefined,
  bend: Bend | undefined,
): ProbeTool {
  const probe = useProbeOf(part?.id);
  const radius = part ? Math.hypot(...part.size_mm) / 2 : 0;
  const plane = useClippingPlane(part?.id ?? "", radius);
  const origin = part?.origin_mm;
  const values = shown ? surface?.cases[shown.caseIndex] : undefined;

  const aim = useCallback(
    (sight: Ray) => {
      if (!surface || !values || !origin) return;
      const stretch = plane ? keptStretch(sight, plane, 0, Infinity) : ([0, Infinity] as const);
      const { x, y, z } = sight.origin;
      const from = [x - origin[0], y - origin[1], z - origin[2]] as const;
      const drawn = bent(surface, values, bend?.value ?? 0);
      const spot = stretch && spotSeen(drawn, from, sight.direction.toArray(), stretch);
      useAnalysisStore.getState().read(spot && placeOf(surface, spot));
    },
    [surface, values, origin, plane, bend],
  );

  const place = probe?.place;
  const reach = shown?.analysis.cell_size_mm;
  const spot = useMemo(
    () => (surface && place && reach ? spotAt(surface, place, reach) : null),
    [surface, place, reach],
  );
  const reading = useMemo(
    () => (surface && spot && values ? { place: placeOf(surface, spot), values: valuesAt(surface, values, spot) } : null),
    [surface, spot, values],
  );
  return { onAim: probe && surface ? aim : undefined, reading };
}
