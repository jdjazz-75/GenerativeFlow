import type { Language } from "@/i18n";

/** `0.426` gives `43 %` in French and `43%` in English. */
export const formatPercent = (ratio: number, language: Language, maximumFractionDigits = 0) =>
  new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits }).format(ratio);

export const formatNumber = (value: number, language: Language, maximumFractionDigits = 1) =>
  new Intl.NumberFormat(language, { maximumFractionDigits }).format(value);

/** For a value whose size is not known beforehand: four digits tell 3.36 from 3.323, and 30.14 from 29.83. */
export const formatSignificant = (value: number, language: Language) =>
  new Intl.NumberFormat(language, { maximumSignificantDigits: 4 }).format(value);

/** A difference, always with its sign: `-1,1 %`, `+0,35 %`. */
export const formatDeviation = (percent: number, language: Language) =>
  new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 2, signDisplay: "exceptZero" }).format(
    percent / 100,
  );

/** `2026-12-30T16:05:00Z` gives `30 déc. 2026, 17:05` in French, in the time zone of the PC. */
export const formatDateTime = (date: string, language: Language) =>
  new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(new Date(date));

/** A length in mm, to the micrometre as in Fusion. */
export const formatLength = (mm: number, language: Language) => formatNumber(mm, language, 3);

/** Length, width and height in mm: `50 × 25.4 × 0.5`. */
export const formatSize = (size: readonly number[], language: Language) =>
  size.map((length) => formatLength(length, language)).join(" × ");

/** A volume in mm³, written in cm³ with five significant digits: enough to compare with Fusion. */
export function formatVolume(mm3: number, language: Language) {
  const cm3 = mm3 / 1000;
  const digits = 4 - Math.floor(Math.log10(cm3));
  return formatNumber(cm3, language, Math.min(20, Math.max(0, digits)));
}

/** With all its digits, for a value typed by the user. */
export const formatExact = (value: number, language: Language) => formatNumber(value, language, 20);

/** For a text field: every digit, and nothing that would have to be typed around, such as spaces. */
export const formatForInput = (value: number, language: Language) =>
  language === "fr" ? String(value).replace(".", ",") : String(value);

/** What the user typed, with a comma or a point whatever the language. Null when it is not a number. */
export function parseNumber(text: string): number | null {
  const plain = text.replace(/\s/g, "");
  if (!/^[+-]?(\d+[.,]?\d*|[.,]\d+)(e[+-]?\d+)?$/i.test(plain)) return null;
  const value = Number(plain.replace(",", "."));
  return Number.isFinite(value) ? value : null;
}
