import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Analysis, CaseResult, Study } from "@/lib/api/client";

import { simpleStudy } from "./studies";

/** The file that the engine writes for its own tests: a tetrahedron, and two cases with simple values. */
export function sharedSurface(): ArrayBuffer {
  const file = readFileSync(join(import.meta.dirname, "../../../backend/tests/fixtures/surface.bin"));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
}

/** What the engine says of the first case of this file. */
export const caseResult = (case_id: string, changes: Partial<CaseResult> = {}): CaseResult => ({
  case_id,
  max_displacement_mm: 0.5,
  max_stress_mpa: 4,
  max_stress_at: [0, 0, 10],
  is_stress_reliable: true,
  discarded_peak_mpa: 8,
  max_tension_mpa: 4,
  max_compression_mpa: -1,
  imbalance_percent: 0.01,
  ...changes,
});

/** Its cases are those of the study, in the same order. */
export const analysisOf = (study: Study = simpleStudy, changes: Partial<Analysis> = {}): Analysis => ({
  id: "analysis",
  date: "2027-01-01T12:00:00Z",
  study,
  quality: "standard",
  cell_size_mm: 0.8434,
  cell_count: 101_000,
  cases: study.load_cases.map(({ id }, index) =>
    index === 0
      ? caseResult(id)
      : caseResult(id, {
          max_displacement_mm: 3,
          max_stress_mpa: 0.75,
          discarded_peak_mpa: null,
          max_tension_mpa: 0.75,
          max_compression_mpa: -0.25,
        }),
  ),
  ...changes,
});
