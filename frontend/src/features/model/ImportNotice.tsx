import { useTranslation } from "react-i18next";

import { Notice } from "@/components/Notice";
import { describeError } from "@/lib/api/errors";
import { useEngine } from "@/lib/engine/engineStore";
import { useImports } from "@/lib/model/importStore";

/** Why the last import did not succeed, and what to do. */
export function ImportNotice() {
  const { t } = useTranslation();
  const job = useEngine((state) => state.job);
  const { refusal, closedJobId, close } = useImports();
  const failure = job?.kind === "import_step" && job.id !== closedJobId ? job.error : null;
  // An earlier failure was closed when the request left: this one came after its refusal.
  const problem = failure ?? refusal;
  if (!problem) return null;
  return (
    <Notice kind="error" title={t("model.import_failed")} onClose={close}>
      {/* A crash comes from the file: trying again, as after a computation, would not help. */}
      {problem.code === "worker_crashed"
        ? t("model.import_crashed")
        : describeError(t, problem.code, problem.params)}
    </Notice>
  );
}
