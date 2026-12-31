import { CircleAlert, TriangleAlert } from "lucide-react";
import { useId } from "react";

import { FOCUS } from "./Button";

/** Look of every one-line field, faulty or not. */
export const INPUT = `rounded border border-line bg-surface px-2 py-1.5 placeholder:text-muted read-only:opacity-60 aria-invalid:border-ink ${FOCUS}`;

interface FieldMessageProps {
  id: string;
  error?: string | undefined;
  warning?: string | undefined;
  /** When there is nothing to correct. */
  hint?: string | undefined;
}

/** What is wrong with a field, just below it. Red and orange are kept for the zones of the part. */
export function FieldMessage({ id, error, warning, hint }: FieldMessageProps) {
  const text = error ?? warning;
  const Icon = error === undefined ? TriangleAlert : CircleAlert;
  return (
    <div id={id} aria-live="polite" className="text-xs">
      {text !== undefined ? (
        <p className="mt-1 flex items-start gap-1.5">
          <Icon size={14} aria-hidden className="mt-px shrink-0" />
          <span className="min-w-0">{text}</span>
        </p>
      ) : (
        hint !== undefined && <p className="mt-1 text-muted">{hint}</p>
      )}
    </div>
  );
}

interface TextFieldProps {
  label: string;
  name?: string;
  value: string;
  /** Left out when a text that is too long must be explained rather than cut. */
  maxLength?: number;
  readOnly?: boolean;
  error?: string | undefined;
  hint?: string | undefined;
  onChange: (value: string) => void;
}

export function TextField({ label, name, value, maxLength, readOnly = false, error, hint, onChange }: TextFieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type="text"
        autoComplete="off"
        spellCheck={false}
        value={value}
        maxLength={maxLength}
        readOnly={readOnly}
        aria-invalid={error !== undefined}
        aria-describedby={`${id}-message`}
        className={`mt-1 block w-full ${INPUT}`}
        onChange={(event) => onChange(event.target.value)}
      />
      <FieldMessage id={`${id}-message`} error={error} hint={hint} />
    </div>
  );
}
