import type { Language } from "@/i18n";

/** `0.426` gives `43 %` in French and `43%` in English. */
export const formatPercent = (ratio: number, language: Language) =>
  new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 0 }).format(ratio);

export const formatNumber = (value: number, language: Language, maximumFractionDigits = 1) =>
  new Intl.NumberFormat(language, { maximumFractionDigits }).format(value);
