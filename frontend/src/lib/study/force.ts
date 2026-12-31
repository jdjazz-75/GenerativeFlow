import type { ForceUnit } from "@/lib/api/client";
import type { Language } from "@/i18n";
import { formatForInput, parseNumber } from "@/lib/format";

import type { NumberInput } from "./numberInput";

/** The weight, in N, of a mass of 1 kg. */
export const NEWTONS_PER_KG = 9.81;

/** Otherwise, 10 kg would give 98.10000000000001 N. */
const rounded = (value: number) => Math.round(value * 1e6) / 1e6;

/** A study only knows newtons. */
export const toNewtons = (value: number, unit: ForceUnit) => rounded(unit === "kg" ? value * NEWTONS_PER_KG : value);

export const fromNewtons = (force_n: number, unit: ForceUnit) => rounded(unit === "kg" ? force_n / NEWTONS_PER_KG : force_n);

/** The value is in N. What was typed only makes sense with its unit. */
export interface ForceInput extends NumberInput {
  unit: ForceUnit | null;
}

export const typedForce = (text: string, unit: ForceUnit): ForceInput => {
  const value = parseNumber(text);
  return { typed: text, unit, value: value === null ? null : toNewtons(value, unit) };
};

/**
 * What the field shows. After a change of unit, the same force is written in the other one. The value
 * is only read from the text that was typed: 32.7 N, shown as 3.333333 kg, must stay 32.7 N.
 */
export function forceText({ typed, unit: typedIn, value }: ForceInput, unit: ForceUnit, language: Language) {
  if (typed !== null && (typedIn === unit || value === null)) return typed;
  return value === null ? "" : formatForInput(fromNewtons(value, unit), language);
}
