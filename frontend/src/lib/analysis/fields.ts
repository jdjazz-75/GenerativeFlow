/** What the part can be coloured with, and the scale of these colours. */
import type { CaseResult } from "@/lib/api/client";

import type { SurfaceCase } from "./surfaceFile";

export const FIELDS = ["displacement", "stress", "pull"] as const;

/** `pull` is the strongest tension (more than zero) or compression (less than zero). */
export type Field = (typeof FIELDS)[number];

/** The values at both ends of the colours. */
export interface Scale {
  low: number;
  high: number;
}

/** One value for each point of the surface. */
export function valuesOf(field: Field, one: SurfaceCase): Float32Array {
  if (field !== "displacement") return one[field];
  const moves = one.displacement;
  const lengths = new Float32Array(moves.length / 3);
  for (let point = 0; point < lengths.length; point++) {
    const [x = 0, y = 0, z = 0] = [moves[3 * point], moves[3 * point + 1], moves[3 * point + 2]];
    lengths[point] = Math.sqrt(x * x + y * y + z * z);
  }
  return lengths;
}

/** Up to what is announced: a peak that cannot be trusted would make all the rest look idle. */
export function scaleOf(field: Field, result: CaseResult): Scale {
  if (field === "displacement") return { low: 0, high: result.max_displacement_mm };
  if (field === "stress") return { low: 0, high: result.max_stress_mpa };
  const strongest = Math.max(result.max_tension_mpa, -result.max_compression_mpa);
  return { low: 0 - strongest, high: strongest };
}

const INTERVALS = 4;

/** From the lowest to the highest. */
export const ticksOf = ({ low, high }: Scale): number[] =>
  high > low ? Array.from({ length: INTERVALS + 1 }, (_, index) => low + ((high - low) * index) / INTERVALS) : [high];

/** The file holds single precision: the last digits of a value may differ from the announced one. */
const ROUNDING = 1e-5;

/** The strongest values that the scale does not reach, on each side. Null where there is none. */
export function beyondScale(values: Float32Array, { low, high }: Scale) {
  let [least, most] = [Infinity, -Infinity];
  for (const value of values) {
    if (value < least) least = value;
    if (value > most) most = value;
  }
  const margin = ROUNDING * Math.max(high, -low);
  return { low: least < low - margin ? least : null, high: most > high + margin ? most : null };
}

export interface Extreme {
  kind: "maximum" | "tension" | "compression";
  value: number;
  /** The point of the surface where it is. */
  vertex: number;
}

/** Where the announced values are. What the engine has put aside is not looked for again here. */
export function extremesOf(field: Field, result: CaseResult, values: Float32Array): Extreme[] {
  const announced: Omit<Extreme, "vertex">[] =
    field === "pull"
      ? [
          { kind: "tension", value: result.max_tension_mpa },
          { kind: "compression", value: result.max_compression_mpa },
        ]
      : [{ kind: "maximum", value: scaleOf(field, result).high }];
  return announced
    .filter(({ value }) => value !== 0)
    .map((extreme) => ({ ...extreme, vertex: closest(values, extreme.value) }));
}

function closest(values: Float32Array, wanted: number): number {
  let [found, distance] = [0, Infinity];
  values.forEach((value, index) => {
    const away = Math.abs(value - wanted);
    if (away < distance) [found, distance] = [index, away];
  });
  return found;
}
