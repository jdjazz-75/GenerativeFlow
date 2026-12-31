import { useId } from "react";
import { useTranslation } from "react-i18next";

import { parseNumber } from "@/lib/format";

import { FieldMessage, INPUT } from "./TextField";

interface NumberFieldProps {
  label: string;
  unit: string;
  /** For a form that looks for its first faulty field. */
  name?: string;
  /** As typed. `parseNumber` gives the number. */
  value: string;
  onChange: (value: string) => void;
  /** Why the value cannot be accepted. */
  error?: string | undefined;
  /** Why the value looks wrong, although it can be accepted. */
  warning?: string | undefined;
}

/** A number written with a comma or a point. A text that is not a number is refused here. */
export function NumberField({ label, unit, name, value, onChange, error, warning }: NumberFieldProps) {
  const { t } = useTranslation();
  const id = useId();
  const isNumber = value.trim() === "" || parseNumber(value) !== null;
  const shownError = isNumber ? error : t("common.not_a_number");
  return (
    <div>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <div className="mt-1 flex items-center gap-2">
        <input
          id={id}
          name={name}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          aria-invalid={shownError !== undefined}
          aria-describedby={`${id}-unit ${id}-message`}
          className={`w-24 shrink-0 ${INPUT}`}
          onChange={(event) => onChange(event.target.value)}
        />
        <span id={`${id}-unit`} className="text-xs text-muted">
          {unit}
        </span>
      </div>
      <FieldMessage id={`${id}-message`} error={shownError} warning={warning} />
    </div>
  );
}
