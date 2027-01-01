import { ChevronDown, ChevronRight } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { FOCUS } from "@/components/Button";
import { Section } from "@/components/Section";
import type { Language } from "@/i18n";
import type { Part } from "@/lib/api/client";
import { formatLength, formatNumber } from "@/lib/format";
import { afterClick, type Faces, type HoleGroup, holeGroups } from "@/lib/model/selection";
import { usePick, useSelected } from "@/viewer/pickStore";

/** Above this, a group starts closed: a grid of 400 holes would hide the other diameters. */
const LONG_GROUP = 12;

/** The holes of the part by diameter. The list and the 3D view show the same selection. */
export function HoleList({ part }: { part: Part }) {
  const { t, i18n } = useTranslation();
  const groups = useMemo(() => holeGroups(part.holes), [part]);
  return (
    <Section title={t("model.holes.title", { total: formatNumber(part.holes.length, i18n.language as Language) })}>
      {groups.length === 0 ? (
        <p className="text-muted">{t("model.holes.none")}</p>
      ) : (
        <ul className="space-y-0.5">
          {groups.map((group) => (
            <Group key={`${part.id} ${group.diameter_mm}`} partId={part.id} group={group} />
          ))}
        </ul>
      )}
    </Section>
  );
}

function Group({ partId, group }: { partId: string; group: HoleGroup }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const selected = useSelected(partId);
  const [toggled, setToggled] = useState<boolean | null>(null);
  const only = group.holes.find((hole) => hole.faces.length === selected.length && isIn(hole.faces, selected));
  const open = toggled ?? (group.holes.length <= LONG_GROUP || only !== undefined);
  const diameter = formatNumber(group.diameter_mm, language, 2);
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <li>
      <div className="flex items-center">
        <button
          type="button"
          aria-expanded={open}
          aria-label={t(open ? "model.holes.collapse" : "model.holes.expand", { diameter })}
          className={`shrink-0 rounded p-0.5 hover:bg-hover ${FOCUS}`}
          onClick={() => setToggled(!open)}
        >
          <Chevron size={14} aria-hidden />
        </button>
        <Row partId={partId} faces={group.faces}>
          <span className="font-semibold">{t("model.holes.group", { diameter })}</span>{" "}
          <span className="text-muted">
            {t("model.holes.times", { number: formatNumber(group.holes.length, language) })}
          </span>
        </Row>
      </div>
      {open && (
        <ul className="ml-[18px]">
          {group.holes.map((hole) => (
            <li key={hole.number}>
              <Row partId={partId} faces={hole.faces} reveal={hole === only}>
                <span>{t("model.holes.hole", { number: hole.number })}</span>{" "}
                <span className="text-muted">
                  {t("model.size_value", { size: formatLength(hole.length_mm, language) })}
                </span>
              </Row>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

interface RowProps {
  partId: string;
  faces: Faces;
  /** The only hole selected, perhaps in the 3D view: scroll to it. */
  reveal?: boolean;
  children: ReactNode;
}

/** A hole or a group, designated in the same way as in the 3D view. */
function Row({ partId, faces, reveal = false, children }: RowProps) {
  const button = useRef<HTMLButtonElement>(null);
  const hovered = usePick((state) => state.contentId === partId && isIn(faces, state.hovered));
  const pressed = usePick((state) => {
    if (state.contentId !== partId) return false;
    if (isIn(faces, state.selected)) return true;
    return faces.some((face) => state.selected.includes(face)) && "mixed";
  });
  const { hover, select } = usePick.getState();

  useEffect(() => {
    // Under the mouse, the panel stays still: the second click of a double click would fall on another row.
    const isInUse = button.current?.closest("[data-panel-body]")?.matches(":hover");
    if (reveal && !isInUse) button.current?.scrollIntoView({ block: "nearest" });
  }, [reveal]);
  const colors = pressed === true ? "bg-accent-soft" : hovered ? "bg-hover" : "";
  return (
    <button
      ref={button}
      type="button"
      aria-pressed={pressed}
      data-hovered={hovered}
      className={`flex w-full min-w-0 justify-between gap-2 rounded px-1.5 py-1 text-left ${colors} ${FOCUS}`}
      onPointerEnter={() => hover(partId, faces)}
      onPointerLeave={() => hover(partId, [])}
      onClick={(event) => select(partId, afterClick(usePick.getState().selected, faces, event.ctrlKey))}
    >
      {children}
    </button>
  );
}

const isIn = (faces: Faces, others: Faces) =>
  faces.length <= others.length && faces.every((face) => others.includes(face));
