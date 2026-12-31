import { useTranslation } from "react-i18next";

import type { Part, Study } from "@/lib/api/client";
import type { PreservedInput } from "@/lib/study/input";
import { nameOf } from "@/lib/study/names";
import { keepersOf } from "@/lib/study/preserved";
import { useStudyStore } from "@/lib/study/studyStore";
import { useSelected } from "@/viewer/pickStore";

import { FacesField } from "./FacesField";
import { ThicknessField } from "./ThicknessField";

interface PreservedToolProps {
  input: PreservedInput;
  part: Part;
  study: Study;
}

export function PreservedTool({ input, part, study }: PreservedToolProps) {
  const { t, i18n } = useTranslation();
  const { change } = useStudyStore.getState();
  const keepers = keepersOf(study, useSelected(part.id), input.id).map(({ element }) => nameOf(t, study, element.id));
  const names = new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(keepers);
  return (
    <>
      <p className="text-xs text-muted">{t("study.preserved.help")}</p>
      <FacesField input={input} part={part} study={study} />
      {keepers.length > 0 && <p className="text-xs">{t("study.preserved.already", { names })}</p>}
      <ThicknessField thickness={input.thickness} onChange={(thickness) => change({ thickness })} />
    </>
  );
}
