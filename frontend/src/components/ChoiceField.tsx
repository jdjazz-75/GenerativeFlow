import { useId } from "react";

import { FOCUS } from "./Button";

export interface Choice<T extends string> {
  value: T;
  label: string;
  /** What the choice means, when its name is not enough. */
  help?: string | undefined;
  /** Why it cannot be chosen now. It stays visible, greyed, and says so. */
  blocked?: string | undefined;
}

interface ChoiceFieldProps<T extends string> {
  label: string;
  /** For a field alone under a title that says the same. Screen readers still hear it. */
  isLabelHidden?: boolean;
  value: T;
  choices: readonly Choice<T>[];
  /** Side by side, for a few short names. */
  inline?: boolean;
  onChange: (value: T) => void;
}

/** One choice among a few, all visible at once. */
export function ChoiceField<T extends string>(props: ChoiceFieldProps<T>) {
  const { label, isLabelHidden = false, value, choices, inline = false, onChange } = props;
  const id = useId();
  return (
    <div role="radiogroup" aria-labelledby={`${id}-label`} className={inline ? "flex items-center gap-4" : undefined}>
      <span
        id={`${id}-label`}
        className={isLabelHidden ? "sr-only" : inline ? "text-xs text-muted" : "font-semibold"}
      >
        {label}
      </span>
      <div className={inline ? "flex gap-4" : "mt-1 space-y-1"}>
        {choices.map(({ value: choice, label: name, help, blocked }) => {
          const note = blocked ?? help;
          const noteId = `${id}-${choice}`;
          return (
            <div key={choice}>
              <label
                className={`flex items-center gap-1.5 ${blocked === undefined ? "" : "cursor-not-allowed text-muted opacity-60"}`}
              >
                <input
                  type="radio"
                  name={id}
                  checked={choice === value}
                  disabled={blocked !== undefined}
                  aria-describedby={note === undefined ? undefined : noteId}
                  className={`rounded-full accent-accent ${FOCUS}`}
                  onChange={() => onChange(choice)}
                />
                {name}
              </label>
              {note !== undefined && (
                <p id={noteId} className="ml-5 text-xs text-muted">
                  {note}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
