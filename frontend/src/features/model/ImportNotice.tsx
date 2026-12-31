import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { Notice } from "@/components/Notice";
import type { ErrorCode } from "@/lib/api/client";
import { describeError } from "@/lib/api/errors";
import { isReading, useEngine } from "@/lib/engine/engineStore";
import { useImports } from "@/lib/model/importStore";

/** About the file sent by the user. In a project, this file is the one that the application keeps. */
const BAD_FILE: ErrorCode[] = ["step_unreadable", "no_closed_solid"];
/** The part is good, but its project has no place. */
const BAD_PLACE: ErrorCode[] = ["projects_folder_unavailable", "projects_folder_protected"];

/** Why the last import, or the last opening of a project, did not succeed, and what to do. */
export function ImportNotice({ onLocation }: { onLocation: () => void }) {
  const { t } = useTranslation();
  const job = useEngine((state) => state.job);
  const { refusal, refused, closedJobId, close } = useImports();
  const failure = job && isReading(job) && job.id !== closedJobId ? job.error : null;
  // An earlier failure was closed when the request left: this one came after its refusal.
  const problem = failure ?? refusal;
  if (!problem) return null;
  const isOpening = (failure ? job?.kind : refused) === "open_project";
  const explain = () => {
    // A crash comes from the file: trying again, as after a computation, would not help.
    if (problem.code === "worker_crashed") return t(isOpening ? "projects.open_crashed" : "model.import_crashed");
    if (isOpening && BAD_FILE.includes(problem.code)) return t("projects.part_damaged");
    return describeError(t, problem.code, problem.params);
  };
  return (
    <Notice kind="error" title={t(isOpening ? "projects.open_failed" : "model.import_failed")} onClose={close}>
      <p className="break-words">{explain()}</p>
      {BAD_PLACE.includes(problem.code) && (
        <div className="mt-2">
          <Button primary onClick={onLocation}>
            {t("projects.location.open")}
          </Button>
        </div>
      )}
    </Notice>
  );
}
