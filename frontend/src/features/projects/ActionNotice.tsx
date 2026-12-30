import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { Notice } from "@/components/Notice";
import { describeError } from "@/lib/api/errors";
import { useImportBlock } from "@/lib/model/useImportBlock";
import { useProjectActions } from "@/lib/project/actionStore";
import { useProject } from "@/lib/project/projectStore";

/** Why an action on a project did not succeed. A project that cannot be saved must not be a trap. */
export function ActionNotice() {
  const { t } = useTranslation();
  const { failure, closeUnsaved, dismiss } = useProjectActions();
  const unsaved = useProject((state) => state.unsaved);
  const blocked = useImportBlock();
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
