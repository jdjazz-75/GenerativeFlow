import { EllipsisVertical, Plus } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button, FOCUS } from "@/components/Button";
import { Confirm } from "@/components/Confirm";
import { MenuButton } from "@/components/MenuButton";
import { SidePanel } from "@/components/SidePanel";
import type { Language } from "@/i18n";
import { api, type LibraryMaterial, type Material, type MaterialLibrary } from "@/lib/api/client";
import { describeUnknownError } from "@/lib/api/errors";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { freeName } from "@/lib/material/comparison";
import { describeValue } from "@/lib/material/describe";
import { useLibraryChange, useMaterials } from "@/lib/material/useMaterials";

import { MaterialForm } from "./MaterialForm";

/** What the form is about: the material it starts from, and the one it replaces. */
interface Editing {
  material: Material | null;
  previousName: string | null;
}

/** The materials shared by all the projects. Changing them never changes a project. */
export function MaterialsPanel({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { library, error } = useMaterials();
  const [editing, setEditing] = useState<Editing | null>(null);
  const title =
    editing === null
      ? t("materials.title")
      : editing.previousName === null
        ? t("materials.new")
        : t("materials.edit", { name: editing.previousName });
  return (
    <SidePanel side="right" title={title} onClose={onClose}>
      {library && editing ? (
        <MaterialForm {...editing} library={library} onDone={() => setEditing(null)} />
      ) : (
        <>
          <p className="text-muted">{t("materials.indicative")}</p>
          {library?.was_reset && <p className="mt-2 break-words select-text">{t("materials.was_reset")}</p>}
          {library ? (
            <MaterialList library={library} onEdit={setEditing} />
          ) : (
            error && (
              <p role="alert" className="mt-3">
                {describeUnknownError(t, error)}
              </p>
            )
          )}
        </>
      )}
    </SidePanel>
  );
}

function MaterialList({ library, onEdit }: { library: MaterialLibrary; onEdit: (editing: Editing) => void }) {
  const { t } = useTranslation();
  const [asked, setAsked] = useState<{ name: string; action: "delete" | "reset" } | null>(null);
  return (
    <>
      <ul className="my-3 space-y-1">
        {library.materials.map((known) => {
          const { material } = known;
          return (
            <li key={material.name} className="rounded border border-line bg-surface">
              <MaterialRow
                known={known}
                onEdit={() => onEdit({ material, previousName: material.name })}
                onDuplicate={() =>
                  onEdit({ material: { ...material, name: freeName(material.name, library) }, previousName: null })
                }
                onAsk={(action) => setAsked({ name: material.name, action })}
              />
              {asked?.name === material.name && (
                <Question key={asked.action} {...asked} onClose={() => setAsked(null)} />
              )}
            </li>
          );
        })}
      </ul>
      <Button onClick={() => onEdit({ material: null, previousName: null })}>
        <span className="flex items-center gap-1.5">
          <Plus size={14} aria-hidden />
          {t("materials.new")}
        </span>
      </Button>
    </>
  );
}

interface MaterialRowProps {
  known: LibraryMaterial;
  onEdit: () => void;
  onDuplicate: () => void;
  onAsk: (action: "delete" | "reset") => void;
}

/** The name and the values that tell a filament from another. A click opens the rest. */
function MaterialRow({ known, onEdit, onDuplicate, onAsk }: MaterialRowProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const engineBlock = useEngineBlock();
  const valuesId = useId();
  const { material, is_builtin: isBuiltin, is_modified: isModified } = known;
  const { name } = material;
  const values = (["young_modulus_mpa", "tensile_strength_mpa", "density_g_cm3"] as const).map((field) =>
    describeValue(t, material, field, language),
  );
  const resetBlock = isModified ? engineBlock : t(isBuiltin ? "materials.not_modified" : "materials.not_supplied");
  const deleteBlock = isBuiltin ? t("materials.supplied") : engineBlock;
  return (
    <div className="flex items-start">
      <button
        type="button"
        aria-label={t("materials.edit", { name })}
        aria-describedby={valuesId}
        className={`min-w-0 flex-1 rounded p-2 text-left hover:bg-hover ${FOCUS}`}
        onClick={onEdit}
      >
        <span className="font-semibold wrap-anywhere">{name}</span>
        {isModified && <span className="ml-1.5 text-xs text-muted">{t("materials.modified")}</span>}
        <span id={valuesId} className="block text-xs text-muted">
          {values.join(" · ")}
        </span>
      </button>
      <div className="p-1">
        <MenuButton
          icon={EllipsisVertical}
          label={t("materials.actions", { name })}
          actions={[
            { label: t("materials.duplicate"), onSelect: onDuplicate },
            { label: t("materials.reset"), blocked: resetBlock, onSelect: () => onAsk("reset") },
            { label: t("materials.delete"), blocked: deleteBlock, onSelect: () => onAsk("delete") },
          ]}
        />
      </div>
    </div>
  );
}

function Question({ name, action, onClose }: { name: string; action: "delete" | "reset"; onClose: () => void }) {
  const { t } = useTranslation();
  const engineBlock = useEngineBlock();
  const request = useLibraryChange(
    () => (action === "delete" ? api.deleteMaterial(name) : api.resetMaterial(name)),
    onClose,
  );
  return (
    <Confirm
      text={t(`materials.${action}_text`, { name })}
      action={t(`materials.${action}`)}
      blocked={engineBlock ?? (request.isPending ? t("jobs.busy") : undefined)}
      error={request.error ? describeUnknownError(t, request.error) : undefined}
      onConfirm={() => request.mutate(undefined)}
      onCancel={onClose}
    />
  );
}
