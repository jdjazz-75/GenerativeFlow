import { useMutation } from "@tanstack/react-query";
import { type SyntheticEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button, FOCUS } from "@/components/Button";
import { Section } from "@/components/Section";
import { SidePanel } from "@/components/SidePanel";
import { describeUnknownError } from "@/lib/api/errors";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { useImports } from "@/lib/model/importStore";
import { useImportBlock } from "@/lib/model/useImportBlock";
import { changeLocation, useProjectActions } from "@/lib/project/actionStore";
import { useProject } from "@/lib/project/projectStore";
import { useProjects } from "@/lib/project/useProjects";

/** Where the projects are kept. A web page cannot browse the disk: the path is pasted from the explorer. */
export function LocationPanel({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [folder, setFolder] = useState("");
  const fieldId = useId();
  const helpId = useId();
  const list = useProjects();
  const isOpen = useProject((state) => Boolean(state.opened));
  const showFolder = useProjectActions((state) => state.showFolder);
  const engineBlock = useEngineBlock();
  const busy = useImportBlock();
  const move = useMutation({
    mutationFn: changeLocation,
    onSuccess: () => {
      setFolder("");
      useImports.getState().close(); // a failure may have been about the former place
    },
  });
  const blocked = busy ?? (move.isPending ? t("jobs.busy") : undefined);
  const fieldBlocked = blocked ?? (folder.trim() === "" ? t("projects.location.empty") : undefined);

  const submit = (event?: SyntheticEvent) => {
    event?.preventDefault();
    if (fieldBlocked === undefined) move.mutate(folder);
  };
  return (
    <SidePanel side="right" title={t("projects.location.title")} onClose={onClose}>
      {list && (
        <>
          <p className="font-semibold break-words select-text">{list.folder}</p>
          {list.is_default_folder && <p className="text-muted">{t("projects.location.is_default")}</p>}
        </>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button blocked={engineBlock} onClick={() => void showFolder(null)}>
          {t("projects.show_all")}
        </Button>
        {list && !list.is_default_folder && (
          <Button blocked={blocked} onClick={() => move.mutate(null)}>
            {t("projects.location.default")}
          </Button>
        )}
      </div>
      <Section title={t("projects.location.change")}>
        <p>{t("projects.location.stay")}</p>
        {isOpen && <p className="mt-2">{t("projects.location.closes")}</p>}
        <form onSubmit={submit} className="mt-3">
          <label htmlFor={fieldId} className="font-semibold">
            {t("projects.location.field")}
          </label>
          <input
            id={fieldId}
            type="text"
            value={folder}
            spellCheck={false}
            autoComplete="off"
            aria-describedby={helpId}
            aria-invalid={move.isError}
            placeholder={t("projects.location.example")}
            className={`mt-1 block w-full rounded border border-line bg-surface px-2 py-1.5 placeholder:text-muted ${FOCUS}`}
            onChange={(event) => setFolder(event.target.value)}
          />
          <p id={helpId} className="mt-1 mb-2 text-xs text-muted">
            {t("projects.location.help")}
          </p>
          <Button primary blocked={fieldBlocked} onClick={submit}>
            {t("projects.location.use")}
          </Button>
        </form>
        {move.isError && (
          <p role="alert" className="mt-3 break-words select-text">
            {describeUnknownError(t, move.error)}
          </p>
        )}
        {move.isSuccess && (
          <p role="status" className="mt-3">
            {t("projects.location.changed")}
          </p>
        )}
      </Section>
    </SidePanel>
  );
}
