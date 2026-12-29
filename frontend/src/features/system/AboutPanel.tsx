import { useMutation, useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Button, IconButton } from "@/components/Button";
import { SidePanel } from "@/components/SidePanel";
import type { Language } from "@/i18n";
import { api, type SystemInfo } from "@/lib/api/client";
import { describeUnknownError } from "@/lib/api/errors";
import { useEngine } from "@/lib/engine/engineStore";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { formatNumber } from "@/lib/format";

interface AboutPanelProps {
  onClose: () => void;
  /** The engine test, which belongs to another feature. */
  children: ReactNode;
}

export function AboutPanel({ onClose, children }: AboutPanelProps) {
  const { t } = useTranslation();
  const engineBlock = useEngineBlock();
  const instanceId = useEngine((state) => state.instanceId);
  const system = useQuery({
    queryKey: ["system", instanceId], // the version may change when the engine restarts
    queryFn: api.systemInfo,
    enabled: engineBlock === undefined,
    staleTime: Infinity,
  });
  const openLogs = useMutation({ mutationFn: api.openLogs });
  const error = system.error ?? openLogs.error;
  return (
    <SidePanel
      side="right"
      title={t("about.title")}
      width={300}
      actions={<IconButton compact icon={X} label={t("common.close")} onClick={onClose} />}
    >
      <p className="text-base font-semibold">GenerativeFlow</p>
      {system.data ? <SystemDetails info={system.data} /> : engineBlock && <p className="mt-2">{engineBlock}</p>}
      <Section title={t("about.log")}>
        <p className="mb-2 text-muted">{t("about.log_help")}</p>
        <Button blocked={engineBlock} onClick={() => openLogs.mutate()}>
          {t("about.open_log")}
        </Button>
        {error && (
          <p role="alert" className="mt-2">
            {describeUnknownError(t, error)}
          </p>
        )}
      </Section>
      <Section title={t("about.check")}>{children}</Section>
    </SidePanel>
  );
}

function SystemDetails({ info }: { info: SystemInfo }) {
  const { t, i18n } = useTranslation();
  const rows = {
    version: info.version,
    cpu: info.cpu_name,
    memory: t("about.memory_value", { size: formatNumber(info.memory_gb, i18n.language as Language) }),
    threads: t("about.threads_value", { used: info.cpu_threads_used, total: info.cpu_threads }),
  };
  return (
    <dl className="mt-2 space-y-2 select-text">
      {(Object.keys(rows) as (keyof typeof rows)[]).map((row) => (
        <div key={row}>
          <dt className="text-xs text-muted">{t(`about.${row}`)}</dt>
          <dd>{rows[row]}</dd>
        </div>
      ))}
    </dl>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-4 border-t border-line pt-3">
      <h3 className="mb-1 font-semibold">{title}</h3>
      {children}
    </section>
  );
}
