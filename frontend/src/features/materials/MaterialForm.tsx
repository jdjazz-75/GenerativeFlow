import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { NumberField } from "@/components/NumberField";
import { INPUT, TextField } from "@/components/TextField";
import { usePanelKeys } from "@/components/usePanelKeys";
import type { Language } from "@/i18n";
import { api, type Material, type MaterialLibrary } from "@/lib/api/client";
import { describeUnknownError } from "@/lib/api/errors";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { formatExact, formatForInput, parseNumber } from "@/lib/format";
import { isSameName, NAME_LENGTH } from "@/lib/format/naming";
import { findMaterial } from "@/lib/material/comparison";
import { type Field, FIELDS, judge, LIKELY } from "@/lib/material/limits";
import { useLibraryChange } from "@/lib/material/useMaterials";

/** Limit of the engine, which refuses a longer note. */
const NOTE_LENGTH = 500;

interface MaterialFormProps {
  /** What the form starts from. Null for a new material: no value is suggested, it could be taken for a measure. */
  material: Material | null;
  /** The material of the library to change. Null to add one. */
  previousName: string | null;
  library: MaterialLibrary;
  onDone: () => void;
}

export function MaterialForm({ material, previousName, library, onDone }: MaterialFormProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const [name, setName] = useState(material?.name ?? "");
  const [note, setNote] = useState(material?.note ?? "");
  const [texts, setTexts] = useState(
    () =>
      Object.fromEntries(
        FIELDS.map((field) => [field, material ? formatForInput(material[field], language) : ""]),
      ) as Record<Field, string>,
  );
  /** An empty field is only a mistake once the user thinks the form is complete. */
  const [isSubmitted, setSubmitted] = useState(false);
  const engineBlock = useEngineBlock();
  const save = useLibraryChange((changed: Material) => api.saveMaterial(previousName, changed), onDone);
  const blocked = engineBlock ?? (save.isPending ? t("jobs.busy") : undefined);
  const form = useRef<HTMLDivElement>(null);
  const noteId = useId();

  const isBuiltin = library.materials.some((known) => known.is_builtin && known.material.name === previousName);
  const taken = findMaterial(name, library);
  const isTaken = taken !== undefined && (previousName === null || !isSameName(taken.name, previousName));
  const judgements = FIELDS.map((field) => [field, judge(field, texts[field])] as const);
  const faulty =
    name.trim() === "" || isTaken
      ? "name"
      : judgements.find(([, judgement]) => judgement !== "fine" && judgement !== "unlikely")?.[0];

  const nameError = () => {
    if (isTaken) return t("errors.material_name_taken", { name: taken.name });
    return isSubmitted && name.trim() === "" ? t("materials.name_missing") : undefined;
  };

  const focusField = (field: string) => form.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
  useEffect(() => form.current?.querySelector<HTMLElement>("input:not([readonly])")?.focus(), []);

  const submit = () => {
    if (blocked !== undefined) return;
    setSubmitted(true);
    if (faulty !== undefined) {
      focusField(faulty);
      return;
    }
    const values = Object.fromEntries(FIELDS.map((field) => [field, parseNumber(texts[field])])) as Record<Field, number>;
    save.mutate({ name: name.trim(), note, ...values });
  };
  usePanelKeys({ onConfirm: submit, onCancel: onDone });

  return (
    <div ref={form} className="space-y-3">
      <TextField
        label={t("materials.name")}
        name="name"
        value={name}
        maxLength={NAME_LENGTH}
        readOnly={isBuiltin}
        error={nameError()}
        hint={isBuiltin ? t("materials.name_fixed") : undefined}
        onChange={setName}
      />
      {judgements.map(([field, judgement]) => (
        <NumberField
          key={field}
          label={t(`materials.fields.${field}.label`)}
          unit={t(`materials.fields.${field}.unit`)}
          name={field}
          value={texts[field]}
          error={
            judgement === "impossible"
              ? t(`materials.fields.${field}.impossible`)
              : isSubmitted && judgement === "empty"
                ? t("materials.value_missing")
                : undefined
          }
          warning={
            judgement === "unlikely"
              ? t(`materials.fields.${field}.unlikely`, {
                  min: formatExact(LIKELY[field][0], language),
                  max: formatExact(LIKELY[field][1], language),
                })
              : undefined
          }
          onChange={(text) => setTexts({ ...texts, [field]: text })}
        />
      ))}
      <div>
        <label htmlFor={noteId} className="font-semibold">
          {t("materials.note")}
        </label>
        <textarea
          id={noteId}
          rows={3}
          maxLength={NOTE_LENGTH}
          value={note}
          placeholder={t("materials.note_hint")}
          className={`mt-1 block w-full resize-y ${INPUT}`}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <div className="flex gap-2">
        <Button primary blocked={blocked} onClick={submit}>
          {t("common.ok")}
        </Button>
        <Button onClick={onDone}>{t("common.cancel")}</Button>
      </div>
      {save.error && (
        <p role="alert" className="break-words">
          {describeUnknownError(t, save.error)}
        </p>
      )}
    </div>
  );
}
