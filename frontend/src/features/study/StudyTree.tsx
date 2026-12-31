import {
  ArrowDownToLine,
  Ban,
  Circle,
  CircleDot,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Palette,
  Shield,
  ShieldCheck,
  Trash2,
  Weight,
} from "lucide-react";
import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { ContextMenu } from "@/components/ContextMenu";
import { TreeGroup, TreeNote, TreeRow } from "@/components/Tree";
import type { Language } from "@/i18n";
import type { LoadCase, Obstacle, Part, Study } from "@/lib/api/client";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { formatLength, formatNumber, formatPercent, formatSize } from "@/lib/format";
import { usePreferences } from "@/lib/preferences/preferencesStore";
import { WEIGHT } from "@/lib/study/input";
import { type FaceElement, faceElementsOf, facesOf, shownCase, type StudyElement, useStudy } from "@/lib/study/model";
import { caseName, describeFaces, describeForce, nameOf, studyName } from "@/lib/study/names";
import { thicknessOf } from "@/lib/study/preserved";
import { useStudyStore } from "@/lib/study/studyStore";
import { usePick } from "@/viewer/pickStore";

/** What the study is made of. */
export function StudyTree({ part }: { part: Part }) {
  const { t, i18n } = useTranslation();
  const study = useStudy();
  if (!study) return null;
  const { want } = useStudyStore.getState();
  const percent = formatPercent(study.target_mass_percent / 100, i18n.language as Language, 2);
  return (
    <section aria-label={studyName(t, study)}>
      <h3 className="flex items-center gap-1.5 font-semibold">
        <Layers size={16} aria-hidden className="shrink-0" />
        {studyName(t, study)}
      </h3>
      <ul className="mt-1">
        <TreeRow
          icon={Palette}
          label={t("study.tree.material")}
          detail={study.material.name}
          onSelect={() => want("material")}
        />
        <TreeRow icon={Weight} label={t("study.tree.target_mass")} detail={percent} onSelect={() => want("target_mass")} />
        <TreeGroup {...titled(t, t("study.tree.supports"))}>
          {study.supports.length === 0 && <TreeNote>{t("study.tree.no_support")}</TreeNote>}
          {study.supports.map((element) => (
            <ElementRow key={element.id} part={part} item={{ kind: "support", element }} />
          ))}
        </TreeGroup>
        <TreeGroup {...titled(t, t("study.tree.cases"))}>
          {study.load_cases.map((loadCase) => (
            <CaseGroup key={loadCase.id} part={part} study={study} loadCase={loadCase} />
          ))}
        </TreeGroup>
        <TreeGroup {...titled(t, t("study.tree.preserved"))}>
          {faceElementsOf(study).length === 0 && <TreeNote>{t("study.tree.no_preserved")}</TreeNote>}
          {study.preserved.map((element) => (
            <ElementRow key={element.id} part={part} item={{ kind: "preserved", element }} />
          ))}
          {faceElementsOf(study).map(
            (item) => item.kind !== "preserved" && <AutomaticRow key={item.element.id} part={part} study={study} item={item} />,
          )}
        </TreeGroup>
        <TreeGroup {...titled(t, t("study.tree.obstacles"))}>
          {study.obstacles.length === 0 && <TreeNote>{t("study.tree.no_obstacle")}</TreeNote>}
          {study.obstacles.map((element) => (
            <ElementRow key={element.id} part={part} item={{ kind: "obstacle", element }} />
          ))}
        </TreeGroup>
      </ul>
    </section>
  );
}

const titled = (t: TFunction, name: string) => ({
  label: name,
  expand: t("study.tree.expand", { name }),
  collapse: t("study.tree.collapse", { name }),
});

/** A load case and its loads. One case at a time is shown: the others are faint in the 3D view. */
function CaseGroup({ part, study, loadCase }: { part: Part; study: Study; loadCase: LoadCase }) {
  const { t, i18n } = useTranslation();
  const isShown = useStudyStore((state) => shownCase(study, state.shownCaseId).id === loadCase.id);
  const engineBlock = useEngineBlock();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const { show, edit, duplicateCase, remove } = useStudyStore.getState();
  const { id, weight, loads } = loadCase;
  const name = caseName(t, loadCase);
  const blocked = engineBlock ?? (study.load_cases.length === 1 ? t("study.actions.last_case") : undefined);
  const copy = {
    icon: Copy,
    label: t("study.actions.duplicate", { name }),
    blocked: engineBlock,
    onClick: () => duplicateCase(id),
  };
  const deletion = { icon: Trash2, label: t("study.actions.delete", { name }), blocked, onClick: () => remove(id) };
  const written = { weight: formatNumber(weight, i18n.language as Language, 2) };
  const importance =
    weight === WEIGHT.usual ? {} : { detail: t("study.tree.weight", written), hint: t("study.tree.weight_hint", written) };
  return (
    <>
      <TreeGroup
        {...titled(t, name)}
        row={{
          icon: isShown ? CircleDot : Circle,
          label: name,
          ...importance,
          isCurrent: isShown,
          actions: [copy, deletion],
          onSelect: () => show(id),
          onEdit: () => edit(part, id),
          onDelete: () => blocked === undefined && remove(id),
          onMenu: setMenu,
        }}
      >
        {loads.length === 0 && <TreeNote>{t("study.tree.no_load")}</TreeNote>}
        {loads.map((element) => (
          <ElementRow key={element.id} part={part} item={{ kind: "load", element }} />
        ))}
      </TreeGroup>
      {menu && (
        <ContextMenu
          place={menu}
          label={name}
          onClose={() => setMenu(null)}
          actions={[
            { label: t("study.actions.display", { name }), onSelect: () => show(id) },
            { label: t("study.actions.edit", { name }), onSelect: () => edit(part, id) },
            ...[copy, deletion].map(({ label, blocked: reason, onClick }) => ({
              label,
              ...(reason === undefined ? {} : { blocked: reason }),
              onSelect: onClick,
            })),
          ]}
        />
      )}
    </>
  );
}

const LOOKS = {
  support: { icon: Lock, iconColor: "text-support" },
  load: { icon: ArrowDownToLine, iconColor: "text-load" },
  preserved: { icon: Shield, iconColor: "text-preserved" },
  obstacle: { icon: Ban, iconColor: "text-obstacle" },
};

const describeSpace = (t: TFunction, obstacle: Obstacle, language: Language) =>
  obstacle.shape === "box"
    ? t("study.tree.box", { size: formatSize(obstacle.size_mm, language) })
    : t("study.tree.cylinder", {
        diameter: formatLength(obstacle.diameter_mm, language),
        length: formatLength(obstacle.length_mm, language),
      });

const describeThickness = (t: TFunction, item: FaceElement, language: Language) =>
  t("study.tree.thickness", { thickness: formatNumber(thicknessOf(item), language, 2) });

/** What a support or a load keeps by itself. It is changed and deleted with it. */
function AutomaticRow({ part, study, item }: { part: Part; study: Study; item: FaceElement }) {
  const { t, i18n } = useTranslation();
  const { id, faces } = item.element;
  const isHidden = useStudyStore((state) => state.hidden.has(id));
  const { select, edit } = useStudyStore.getState();
  return (
    <TreeRow
      icon={ShieldCheck}
      iconColor="text-preserved"
      label={t("study.tree.automatic", { name: nameOf(t, study, id) })}
      detail={describeThickness(t, item, i18n.language as Language)}
      faded={isHidden}
      onSelect={() => select(part, id)}
      onEdit={() => edit(part, id)}
      onHover={(isOver) => usePick.getState().hover(part.id, isOver ? faces : [])}
    />
  );
}

function ElementRow({ part, item }: { part: Part; item: StudyElement }) {
  const { t, i18n } = useTranslation();
  const study = useStudy();
  const { id } = item.element;
  const faces = facesOf(item);
  const isSelected = useStudyStore((state) => state.selectedId === id);
  const isHidden = useStudyStore((state) => state.hidden.has(id));
  const unit = usePreferences((state) => state.preferences.force_unit);
  const blocked = useEngineBlock();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  if (!study) return null;
  const { select, edit, toggle, remove } = useStudyStore.getState();
  const name = nameOf(t, study, id);
  const language = i18n.language as Language;
  /** What it is, then where. The row has little room: what the name or the 3D view says is left to the tooltip. */
  const describe = (): { detail: string; hint: string } => {
    if (item.kind === "obstacle") {
      const detail = describeSpace(t, item.element, language);
      return { detail, hint: `${t(`study.obstacle.shapes.${item.element.shape}`)} · ${detail}` };
    }
    const where = describeFaces(t, part, faces);
    if (item.kind === "preserved") {
      const detail = describeThickness(t, item, language);
      return { detail, hint: `${detail} · ${where}` };
    }
    const what =
      item.kind === "load"
        ? describeForce(t, item.element.force_n, unit, language)
        : t(`study.support.kinds.${item.element.kind}`);
    return { detail: `${what} · ${where}`, hint: `${what} · ${where}` };
  };
  const visibility = {
    icon: isHidden ? EyeOff : Eye,
    label: t(isHidden ? "study.actions.show" : "study.actions.hide", { name }),
    onClick: () => toggle(id),
  };
  const deletion = {
    icon: Trash2,
    label: t("study.actions.delete", { name }),
    blocked,
    onClick: () => remove(id),
  };
  return (
    <>
      <TreeRow
        {...LOOKS[item.kind]}
        label={name}
        {...describe()}
        selected={isSelected}
        faded={isHidden}
        actions={[visibility, deletion]}
        onSelect={() => select(part, id)}
        onEdit={() => edit(part, id)}
        onDelete={() => blocked === undefined && remove(id)}
        onHover={(isOver) => usePick.getState().hover(part.id, isOver ? faces : [])}
        onMenu={setMenu}
      />
      {menu && (
        <ContextMenu
          place={menu}
          label={name}
          onClose={() => setMenu(null)}
          actions={[
            { label: t("study.actions.edit", { name }), onSelect: () => edit(part, id) },
            { label: visibility.label, onSelect: visibility.onClick },
            { label: deletion.label, ...(blocked === undefined ? {} : { blocked }), onSelect: deletion.onClick },
          ]}
        />
      )}
    </>
  );
}
