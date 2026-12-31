import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { Dialog } from "@/components/Dialog";
import { describeUnknownError } from "@/lib/api/errors";
import { useImportBlock } from "@/lib/model/useImportBlock";
import { deleteProject } from "@/lib/project/actionStore";
import { useProject } from "@/lib/project/projectStore";

export function DeleteDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const { t } = useTranslation();
  const isOpen = useProject((state) => state.opened?.name === name);
  const busy = useImportBlock();
  const remove = useMutation({ mutationFn: () => deleteProject(name), onSuccess: onClose });
  const blocked = busy ?? (remove.isPending ? t("jobs.busy") : undefined);
  return (
    <Dialog title={t("projects.delete_title", { name })} onClose={onClose}>
      <p>{t("projects.delete_text")}</p>
      {isOpen && <p className="mt-2">{t("projects.delete_open")}</p>}
      {remove.error && (
        <p role="alert" className="mt-3 font-semibold break-words select-text">
          {describeUnknownError(t, remove.error)}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button primary blocked={blocked} onClick={() => remove.mutate()}>
          {t("projects.delete_action")}
        </Button>
        <Button onClick={onClose}>{t("common.cancel")}</Button>
      </div>
    </Dialog>
  );
}
