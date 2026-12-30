import { useTranslation } from "react-i18next";

import { Button, FOCUS } from "@/components/Button";
import { Section } from "@/components/Section";
import type { Language } from "@/i18n";
import type { Part } from "@/lib/api/client";
import { formatLength } from "@/lib/format";
import { AXES, stopsAlong, useSection, useSectionOf } from "@/viewer/section";

/** Settings of the section plane, while it cuts the view. */
export function SectionPanel({ part }: { part: Part }) {
  const { t, i18n } = useTranslation();
  const section = useSectionOf(part.id);
  if (!section) return null;
  const { cut, moveTo, flip, close } = useSection.getState();
  const stops = stopsAlong(part, section.axis);
  const position = t("model.size_value", { size: formatLength(section.position, i18n.language as Language) });
  return (
    <Section title={t("model.section.title")} onClose={close}>
      <div role="radiogroup" aria-label={t("model.section.axis")} className="flex items-center gap-4">
        <span className="text-xs text-muted">{t("model.section.axis")}</span>
        {AXES.map((axis) => (
          <label key={axis} className="flex items-center gap-1">
            <input
              type="radio"
              name="section-axis"
              checked={axis === section.axis}
              className={`rounded-full accent-accent ${FOCUS}`}
              onChange={() => cut(part, axis)}
            />
            {axis.toUpperCase()}
          </label>
        ))}
      </div>
      <label className="mt-3 block">
        <span className="flex justify-between">
          <span className="text-xs text-muted">{t("model.section.position")}</span>
          <span className="tabular-nums">{position}</span>
        </span>
        <input
          type="range"
          aria-label={t("model.section.position")}
          aria-valuetext={position}
          min={stops.first}
          max={stops.last}
          value={stops.of(section.position)}
          className={`mt-1 w-full rounded accent-accent ${FOCUS}`}
          onChange={(event) => moveTo(stops.at(event.target.valueAsNumber))}
        />
      </label>
      <div className="mt-2">
        <Button onClick={flip}>{t("model.section.flip")}</Button>
      </div>
    </Section>
  );
}
