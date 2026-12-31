import type { Language } from "@/i18n";
import { formatForInput, parseNumber } from "@/lib/format";

/** The text is only there once something was typed: it then follows neither the language nor the study. */
export interface NumberInput {
  typed: string | null;
  value: number | null;
}

export type VectorInput = [NumberInput, NumberInput, NumberInput];

export const given = (value: number): NumberInput => ({ typed: null, value });

export const typed = (text: string): NumberInput => ({ typed: text, value: parseNumber(text) });

export const textOf = ({ typed: text, value }: NumberInput, language: Language) =>
  text ?? (value === null ? "" : formatForInput(value, language));

export const givenVector = ([x, y, z]: readonly [number, number, number]): VectorInput => [given(x), given(y), given(z)];

/** The same, with another component. */
export const withComponent = (vector: VectorInput, index: number, component: NumberInput) =>
  vector.map((other, i) => (i === index ? component : other)) as VectorInput;
