import { Fragment, useId, useRef } from "react";
import { useTranslation } from "react-i18next";

import { Button, FOCUS } from "@/components/Button";
import { Section } from "@/components/Section";
import type { Language } from "@/i18n";
import type { Material } from "@/lib/api/client";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { compareWithLibrary, findMaterial } from "@/lib/material/comparison";
import { describeValue } from "@/lib/material/describe";
import { FIELDS } from "@/lib/material/limits";
import { useMaterials } from "@/lib/material/useMaterials";
import { changeStudy } from "@/lib/study/edit";
import { useStudy } from "@/lib/study/model";
import { useWantedField } from "@/lib/study/useWantedField";

/** The material of the study: a copy, that the library never changes by itself. */
export function StudyMaterial({ onLibrary }: { onLibrary: () => void }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const study = useStudy();
  const { library } = useMaterials();
  const blocked = useEngineBlock();
  const id = useId();
  const field = useRef<HTMLDivElement>(null);
  useWantedField("material", field);
  if (!study) return null;

  const { material } = study;
  const { found, differences } = library
    ? compareWithLibrary(material, library)
    : { found: undefined, differences: [] };
  const take = (chosen: Material) => changeStudy((current) => ({ ...current, material: chosen }));
  const choose = (name: string) => {
    const chosen = library && findMaterial(name, library);
    if (chosen) take(chosen);
  };
  return (
    <Section title={t("materials.study.title")}>
      <div ref={field}>
        <select
          aria-label={t("materials.study.choice")}
          aria-describedby={blocked ? `${id}-reason` : undefined}
          // No name is empty: this one stands for the material of the project alone.
          value={found?.name ?? ""}
          disabled={blocked !== undefined || !library}
          className={`block w-full rounded border border-line bg-surface px-1.5 py-1.5 disabled:opacity-60 ${FOCUS}`}
          onChange={(event) => choose(event.target.value)}
        >
          {!found && (
            <option value="">
              {library ? t("materials.study.absent", { name: material.name }) : material.name}
            </option>
          )}
          {library?.materials.map(({ material: { name } }) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {blocked && (
        <p id={`${id}-reason`} className="mt-1 text-xs text-muted">
          {blocked}
        </p>
      )}
      {found && differences.length > 0 && (
        <div role="note" className="my-2 rounded border border-line bg-surface p-2">
          <p>{t("materials.study.differs", { name: found.name })}</p>
          <ul className="my-2 list-disc pl-4">
            {differences.map((field) => (
              <li key={field}>
                {t("materials.study.difference", {
                  field: t(`materials.fields.${field}.label`),
                  value: describeValue(t, found, field, language),
                })}
              </li>
            ))}
          </ul>
          <Button blocked={blocked} onClick={() => take(found)}>
            {t("materials.study.take")}
          </Button>
        </div>
      )}
      <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 select-text">
        {FIELDS.map((field) => (
          <Fragment key={field}>
            <dt className="text-muted">{t(`materials.fields.${field}.label`)}</dt>
            <dd className="text-right">{describeValue(t, material, field, language)}</dd>
          </Fragment>
        ))}
      </dl>
      {material.note && <p className="mt-1 text-muted wrap-anywhere whitespace-pre-wrap select-text">{material.note}</p>}
      <div className="mt-3">
        <Button onClick={onLibrary}>{t("materials.open")}</Button>
      </div>
    </Section>
  );
}
