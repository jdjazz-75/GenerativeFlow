import { useId } from "react";
import { useTranslation } from "react-i18next";

import { FOCUS } from "@/components/Button";
import { Section } from "@/components/Section";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { useProject } from "@/lib/project/projectStore";

/** Limit of the engine, which refuses a longer note. */
export const NOTE_LENGTH = 2000;

/** Free text about the open project, also shown on the home screen. */
export function NoteField() {
  const { t } = useTranslation();
  const note = useProject((state) => state.opened?.content.note);
  const change = useProject((state) => state.change);
  const blocked = useEngineBlock();
  const reasonId = useId();
  if (note === undefined) return null;
  return (
    <Section title={t("projects.note")}>
      <textarea
        aria-label={t("projects.note")}
        aria-describedby={blocked ? reasonId : undefined}
        rows={3}
        maxLength={NOTE_LENGTH}
        value={note}
        readOnly={blocked !== undefined}
        placeholder={t("projects.note_hint")}
        className={`block w-full resize-y rounded border border-line bg-surface px-2 py-1.5 placeholder:text-muted read-only:opacity-60 ${FOCUS}`}
        onChange={(event) => change({ note: event.target.value })}
      />
      {blocked && (
        <p id={reasonId} className="mt-1 text-xs text-muted">
          {blocked}
        </p>
      )}
    </Section>
  );
}
