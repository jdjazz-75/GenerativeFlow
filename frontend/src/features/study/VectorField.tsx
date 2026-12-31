import { useId } from "react";
import { useTranslation } from "react-i18next";

import { NumberField } from "@/components/NumberField";
import { FieldMessage } from "@/components/TextField";
import type { Language } from "@/i18n";
import { textOf, typed, type VectorInput, withComponent } from "@/lib/study/numberInput";
import { AXES } from "@/viewer/section";

interface VectorFieldProps {
  label: string;
  /** Left out where the label is already written above. Screen readers still say it. */
  isTitled?: boolean;
  value: VectorInput;
  error?: string | undefined;
  onChange: (value: VectorInput) => void;
}

/** Three numbers along X, Y and Z. */
export function VectorField({ label, isTitled = true, value, error, onChange }: VectorFieldProps) {
  const { i18n } = useTranslation();
  const id = useId();
  return (
    <div role="group" aria-label={label} aria-describedby={id}>
      {isTitled && (
        <p aria-hidden className="mb-1 font-semibold">
          {label}
        </p>
      )}
      <div className="grid grid-cols-3 gap-2">
        {value.map((component, index) => (
          <NumberField
            key={AXES[index]}
            label={AXES[index]?.toUpperCase() ?? ""}
            value={textOf(component, i18n.language as Language)}
            onChange={(text) => onChange(withComponent(value, index, typed(text)))}
          />
        ))}
      </div>
      <FieldMessage id={id} error={error} />
    </div>
  );
}
