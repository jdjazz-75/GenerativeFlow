import { Check, CircleAlert, LoaderCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Tooltip } from "@/components/Tooltip";
import { describeError } from "@/lib/api/errors";
import { useProject } from "@/lib/project/projectStore";

/** Whether the open project is on the disk. For the status bar. */
export function SaveStatus() {
  const { t } = useTranslation();
  const { opened, unsaved, saveError } = useProject();
  if (!opened) return null;
  if (saveError) {
    const text = t("projects.not_saved", { reason: describeError(t, saveError.code, saveError.params) });
    return (
      <Tooltip text={text}>
        {(help) => (
          <span role="alert" className="flex max-w-xl min-w-0 items-center gap-1.5 font-semibold" {...help}>
            <CircleAlert size={14} aria-hidden className="shrink-0" />
            <span className="truncate">{text}</span>
          </span>
        )}
      </Tooltip>
    );
  }
  const Icon = unsaved ? LoaderCircle : Check;
  return (
    <span className="flex items-center gap-1.5">
      <Icon size={14} aria-hidden />
      {t(unsaved ? "projects.saving" : "projects.saved")}
    </span>
  );
}
