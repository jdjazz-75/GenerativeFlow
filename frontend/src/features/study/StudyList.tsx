import { Circle, CircleDot, Copy, Layers, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconButton } from "@/components/Button";
import { ContextMenu } from "@/components/ContextMenu";
import { TreeRow } from "@/components/Tree";
import type { Part, Study } from "@/lib/api/client";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { usualMaterial } from "@/lib/material/comparison";
import { useMaterials } from "@/lib/material/useMaterials";
import { useProject } from "@/lib/project/projectStore";
import { activeStudy } from "@/lib/study/model";
import { studyName } from "@/lib/study/names";
import { addStudy, deleteStudy, duplicateStudy, showStudy } from "@/lib/study/studies";
import { useStudyStore } from "@/lib/study/studyStore";

/** The studies of the project. The 3D view, the panels and the check list are about the one that is shown. */
export function StudyList({ part }: { part: Part }) {
  const { t } = useTranslation();
  const content = useProject(({ opened }) => opened?.content);
  const { library } = useMaterials();
  const blocked = useEngineBlock();
  if (!content) return null;
  const { studies } = content;
  const active = activeStudy(content);
  return (
    <section aria-label={t("study.studies.title")}>
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 font-semibold">
          <Layers size={16} aria-hidden className="shrink-0" />
          {t("study.studies.title")}
        </h3>
        <IconButton
          compact
          icon={Plus}
          label={t("study.studies.new")}
          hint={t("study.studies.new_hint")}
          blocked={blocked}
          onClick={() => addStudy(usualMaterial(library) ?? active.material)}
        />
      </div>
      <ul className="mt-1">
        {studies.map((study) => (
          <StudyRow key={study.id} part={part} study={study} isShown={study === active} isAlone={studies.length === 1} />
        ))}
      </ul>
    </section>
  );
}

interface StudyRowProps {
  part: Part;
  study: Study;
  isShown: boolean;
  isAlone: boolean;
}

function StudyRow({ part, study, isShown, isAlone }: StudyRowProps) {
  const { t } = useTranslation();
  const engineBlock = useEngineBlock();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const { id } = study;
  const name = studyName(t, study);
  const rename = () => useStudyStore.getState().edit(part, id);
  const copy = {
    icon: Copy,
    label: t("study.actions.duplicate", { name }),
    blocked: engineBlock,
    onClick: () => duplicateStudy(id),
  };
  const deletion = {
    icon: Trash2,
    label: t("study.actions.delete", { name }),
    blocked: engineBlock ?? (isAlone ? t("study.actions.last_study") : undefined),
    onClick: () => deleteStudy(id),
  };
  return (
    <>
      <TreeRow
        icon={isShown ? CircleDot : Circle}
        label={name}
        isCurrent={isShown}
        actions={[copy, deletion]}
        onSelect={() => showStudy(id)}
        onEdit={rename}
        onDelete={() => deletion.blocked === undefined && deletion.onClick()}
        onMenu={setMenu}
      />
      {menu && (
        <ContextMenu
          place={menu}
          label={name}
          onClose={() => setMenu(null)}
          actions={[
            { label: t("study.actions.display", { name }), onSelect: () => showStudy(id) },
            { label: t("study.actions.rename", { name }), onSelect: rename },
            ...[copy, deletion].map(({ label, blocked, onClick }) => ({
              label,
              ...(blocked === undefined ? {} : { blocked }),
              onSelect: onClick,
            })),
          ]}
        />
      )}
    </>
  );
}
