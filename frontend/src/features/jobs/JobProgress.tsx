import { useMutation } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, CircleSlash, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button, IconButton } from "@/components/Button";
import type { Language } from "@/i18n";
import { api, type Job } from "@/lib/api/client";
import { describeError, describeUnknownError } from "@/lib/api/errors";
import { isActive, useEngine } from "@/lib/engine/engineStore";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { formatPercent } from "@/lib/format";

/** The current job, or how the last one ended. Shown in the status bar, visible from every step. */
export function JobProgress() {
  const { t } = useTranslation();
  const job = useEngine((state) => state.job);
  const jobWasLost = useEngine((state) => state.jobWasLost);
  const forgetLostJob = useEngine((state) => state.forgetLostJob);
  const [closedId, setClosedId] = useState<string | null>(null);

  if (jobWasLost) {
    return (
      <Ending urgent icon={<CircleAlert size={14} aria-hidden />} onClose={forgetLostJob}>
        {t("jobs.lost")}
      </Ending>
    );
  }
  if (!job || job.id === closedId) return null;
  if (isActive(job)) return <ActiveJob key={job.id} job={job} />;
  if (job.kind === "import_step" && job.status === "succeeded") return null; // the part is there to see
  return <FinishedJob job={job} onClose={() => setClosedId(job.id)} />;
}

function ActiveJob({ job }: { job: Job }) {
  const { t, i18n } = useTranslation();
  const engineBlock = useEngineBlock();
  const cancel = useMutation({ mutationFn: () => api.cancelJob(job.id) });
  const name = t(`jobs.kinds.${job.kind}`);
  const cancelling = job.status === "cancelling";
  const percent = Math.round(job.progress * 100);
  const detail = engineBlock
    ? t("jobs.status.unknown")
    : job.stage && !cancelling
      ? t(`jobs.stages.${job.stage}`)
      : t(`jobs.status.${job.status}`);
  return (
    <div className="flex items-center gap-2">
      {cancel.error && <span role="alert">{describeUnknownError(t, cancel.error)}</span>}
      <span>
        {name} · {detail}
      </span>
      {!engineBlock && (
        <>
          <div
            role="progressbar"
            aria-label={name}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="h-1.5 w-40 overflow-hidden rounded-full bg-line"
          >
            <div className="h-full bg-accent" style={{ width: `${percent}%` }} />
          </div>
          <span className="w-9 text-right tabular-nums">
            {formatPercent(job.progress, i18n.language as Language)}
          </span>
        </>
      )}
      <Button
        compact
        blocked={engineBlock ?? (cancelling ? t("jobs.already_cancelling") : undefined)}
        onClick={() => cancel.mutate()}
      >
        {t("jobs.cancel")}
      </Button>
    </div>
  );
}

const ENDING_ICONS = { succeeded: CircleCheck, cancelled: CircleSlash, failed: CircleAlert };

function FinishedJob({ job, onClose }: { job: Job; onClose: () => void }) {
  const { t } = useTranslation();
  const Icon = ENDING_ICONS[job.status as keyof typeof ENDING_ICONS];
  return (
    <Ending urgent={job.status === "failed"} icon={<Icon size={14} aria-hidden />} onClose={onClose}>
      {t(`jobs.kinds.${job.kind}`)} · {t(`jobs.status.${job.status}`)}
      {/* A failed import is explained over the 3D view, where there is room to say what to do. */}
      {job.error && job.kind !== "import_step" && <> · {describeError(t, job.error.code, job.error.params)}</>}
    </Ending>
  );
}

interface EndingProps {
  /** Read out at once by screen readers, for something that went wrong. */
  urgent: boolean;
  icon: ReactNode;
  children: ReactNode;
  onClose: () => void;
}

function Ending({ urgent, icon, children, onClose }: EndingProps) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-1.5">
      {icon}
      <span role={urgent ? "alert" : "status"} className={urgent ? "font-semibold" : undefined}>
        {children}
      </span>
      <IconButton compact icon={X} label={t("common.close")} onClick={onClose} />
    </div>
  );
}
