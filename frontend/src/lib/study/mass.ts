import type { TFunction } from "i18next";

import type { Language } from "@/i18n";
import type { Material } from "@/lib/api/client";
import { formatNumber } from "@/lib/format";

/** Limits of the engine, which refuses other values, and what it gives to a new study. */
export const TARGET_PERCENT = { min: 5, max: 90, usual: 30 };

/** The mass of a volume of this material, solid, as a text in grams. */
export function describeMass(t: TFunction, volume_mm3: number, { density_g_cm3 }: Material, language: Language) {
  const grams = (volume_mm3 / 1000) * density_g_cm3;
  return t("study.target.grams", { mass: formatNumber(grams, language, grams < 10 ? 2 : grams < 1000 ? 1 : 0) });
}
