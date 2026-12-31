import type { Material } from "@/lib/api/client";
import { parseNumber } from "@/lib/format";

/** The values the computation uses, in the order of the form. */
export const FIELDS = [
  "young_modulus_mpa",
  "poisson_ratio",
  "tensile_strength_mpa",
  "layer_strength_percent",
  "density_g_cm3",
] as const satisfies (keyof Material)[];

export type Field = (typeof FIELDS)[number];

/**
 * From a soft TPU to a filament loaded with fibres. Narrow enough for a value in GPa, in kg/m³ or
 * written as a fraction to always fall outside.
 */
export const LIKELY: Record<Field, readonly [min: number, max: number]> = {
  young_modulus_mpa: [20, 30_000],
  poisson_ratio: [0.2, 0.48],
  tensile_strength_mpa: [5, 300],
  layer_strength_percent: [10, 100],
  density_g_cm3: [0.4, 5],
};

/** The same limits as the engine, which refuses these values. */
const isPossible: Record<Field, (value: number) => boolean> = {
  young_modulus_mpa: (value) => value > 0,
  poisson_ratio: (value) => value >= 0 && value < 0.5,
  tensile_strength_mpa: (value) => value > 0,
  layer_strength_percent: (value) => value > 0 && value <= 100,
  density_g_cm3: (value) => value > 0,
};

export type Judgement = "empty" | "unreadable" | "impossible" | "unlikely" | "fine";

/** What to think of the text of a field. Only an unlikely or a fine value can be saved. */
export function judge(field: Field, text: string): Judgement {
  if (text.trim() === "") return "empty";
  const value = parseNumber(text);
  if (value === null) return "unreadable";
  if (!isPossible[field](value)) return "impossible";
  const [min, max] = LIKELY[field];
  return value < min || value > max ? "unlikely" : "fine";
}
