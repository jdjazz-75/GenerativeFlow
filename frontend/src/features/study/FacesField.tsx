import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { FieldMessage } from "@/components/TextField";
import type { Language } from "@/i18n";
import type { Part, Study } from "@/lib/api/client";
import { usePreferences } from "@/lib/preferences/preferencesStore";
import { type FaceInput, facesProblem } from "@/lib/study/input";
import { describeFaces } from "@/lib/study/names";
import { usePick, useSelected } from "@/viewer/pickStore";
import { useSelectionActions } from "@/viewer/useSelectionActions";

import { describeProblem } from "./describeProblem";

interface FacesFieldProps {
  input: FaceInput;
  part: Part;
  study: Study;
}

/** The faces of the open tool: the selection itself, made with the usual gestures. */
export function FacesField({ input, part, study }: FacesFieldProps) {
  const { t, i18n } = useTranslation();
  const faces = useSelected(part.id);
  const actions = useSelectionActions(part);
  const unit = usePreferences((state) => state.preferences.force_unit);
  const problem = facesProblem(input, faces, study);
  // With no face yet, there is nothing to correct: the hint says what to do.
  const error = faces.length > 0 && problem ? describeProblem(t, problem, unit, i18n.language as Language) : undefined;
  return (
    <section aria-label={t("study.faces.title")}>
      <h3 className="font-semibold">{t("study.faces.title")}</h3>
      <p aria-live="polite">{faces.length === 0 ? t("study.faces.none") : describeFaces(t, part, faces)}</p>
      <FieldMessage id={`faces-${input.kind}`} error={error} hint={t("study.faces.hint")} />
      {faces.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {actions.map(({ label, blocked, onSelect }) => (
            <Button key={label} blocked={blocked} onClick={onSelect}>
              {label}
            </Button>
          ))}
          <Button onClick={() => usePick.getState().clear()}>{t("study.faces.clear")}</Button>
        </div>
      )}
    </section>
  );
}
