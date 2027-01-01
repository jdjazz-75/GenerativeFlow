import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { TextField } from "@/components/TextField";
import { NAME_LENGTH } from "@/lib/format/naming";

interface NameFieldProps {
  /** Null for the usual name, which follows the language. */
  name: string | null;
  usual: string;
  error: string | undefined;
  onChange: (name: string | null) => void;
}

/** The name of a study or of a load case, first in its tool: it is ready to be replaced. */
export function NameField({ name, usual, error, onChange }: NameFieldProps) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const field = root.current?.querySelector("input");
    field?.focus();
    field?.select();
  }, []);
  return (
    <div ref={root}>
      <TextField
        label={t("study.name")}
        value={name ?? usual}
        maxLength={NAME_LENGTH}
        error={error}
        onChange={(text) => onChange(text === usual ? null : text)}
      />
    </div>
  );
}
