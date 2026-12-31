import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { Dialog } from "@/components/Dialog";
import { TextField } from "@/components/TextField";
import { describeUnknownError } from "@/lib/api/errors";
import { useImportBlock } from "@/lib/model/useImportBlock";
import { renameProject } from "@/lib/project/actionStore";

/** The engine knows the rules of Windows: it accepts the name, or says what to change. */
export function RenameDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState(name);
  const content = useRef<HTMLDivElement>(null);
  const busy = useImportBlock();
  const rename = useMutation({ mutationFn: () => renameProject(name, text), onSuccess: onClose });
  const blocked = busy ?? (rename.isPending ? t("jobs.busy") : undefined);

  useEffect(() => {
    const input = content.current?.querySelector("input");
    input?.focus();
    input?.select();
  }, []);
  const submit = () => {
    if (blocked !== undefined) return;
    if (text === name) onClose();
    else rename.mutate();
  };
  return (
    <Dialog title={t("projects.rename_title", { name })} onConfirm={submit} onClose={onClose}>
      <div ref={content}>
        <TextField
          label={t("projects.name")}
          value={text}
          error={rename.error ? describeUnknownError(t, rename.error) : undefined}
          hint={t("projects.name_hint")}
          onChange={(value) => {
            setText(value);
            rename.reset();
          }}
        />
        <div className="mt-4 flex justify-end gap-2">
          <Button primary blocked={blocked} onClick={submit}>
            {t("common.ok")}
          </Button>
          <Button onClick={onClose}>{t("common.cancel")}</Button>
        </div>
      </div>
    </Dialog>
  );
}
