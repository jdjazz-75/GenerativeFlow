import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { Notice } from "@/components/Notice";
import { describeError } from "@/lib/api/errors";
import { useImportBlock } from "@/lib/model/useImportBlock";
import { useProjectActions } from "@/lib/project/actionStore";
import { useProject } from "@/lib/project/projectStore";

/** What became of an action on a project. One that cannot be saved must not be a trap. */
export function ActionNotice() {
  const { t } = useTranslation();
  const { failure, copied, closeUnsaved, dismiss } = useProjectActions();
  const unsaved = useProject((state) => state.unsaved);
  const openedId = useProject((state) => state.opened?.id);
  const blocked = useImportBlock({ canInterrupt: true });
  if (copied !== null && copied.originalId === openedId) {
    return (
      <Notice kind="done" title={t("projects.copied", { name: copied.name })} onClose={dismiss}>
        <p>{t("projects.copied_text")}</p>
      </Notice>
    );
  }
  if (!failure) return null;
  const { action, error } = failure;
  return (
    <Notice kind="error" title={t(`projects.failed.${action}`)} onClose={dismiss}>
      <p>{describeError(t, error.code, error.params)}</p>
      {action === "close" && unsaved && (
        <div className="mt-2 flex items-center gap-2">
          <Button primary onClick={dismiss}>
            {t("projects.stay")}
          </Button>
          <Button blocked={blocked} onClick={() => void closeUnsaved()}>
            {t("projects.close_unsaved")}
          </Button>
        </div>
      )}
    </Notice>
  );
}
