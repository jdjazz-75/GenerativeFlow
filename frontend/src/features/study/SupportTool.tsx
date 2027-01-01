import { useTranslation } from "react-i18next";

import { ChoiceField } from "@/components/ChoiceField";
import type { Part, Study } from "@/lib/api/client";
import { surfacesOf } from "@/lib/study/direction";
import type { SupportInput } from "@/lib/study/input";
import { useStudyStore } from "@/lib/study/studyStore";
import { useSelected } from "@/viewer/pickStore";

import { FacesField } from "./FacesField";
import { ThicknessField } from "./ThicknessField";

interface SupportToolProps {
  input: SupportInput;
  part: Part;
  study: Study;
}

export function SupportTool({ input, part, study }: SupportToolProps) {
  const { t } = useTranslation();
  const { change } = useStudyStore.getState();
  const faces = useSelected(part.id);
  const kinds = new Set(surfacesOf(part, faces).map(({ kind }) => kind));
  return (
    <>
      <FacesField input={input} part={part} study={study} />
      <div>
        <ChoiceField
          label={t("study.support.kind")}
          value={input.type}
          choices={(["fixed", "sliding"] as const).map((value) => ({
            value,
            label: t(`study.support.kinds.${value}`),
            help: t(`study.support.helps.${value}`),
          }))}
          onChange={(type) => change({ type })}
        />
        {input.type === "sliding" && (
          <ul aria-live="polite" className="mt-1 ml-5 text-xs">
            {(["plane", "hole", "other"] as const).map(
              (kind) => kinds.has(kind) && <li key={kind}>{t(`study.support.free.${kind}`)}</li>,
            )}
          </ul>
        )}
      </div>
      <ThicknessField thickness={input.thickness} onChange={(thickness) => change({ thickness })} />
    </>
  );
}
