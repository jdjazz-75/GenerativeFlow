import { useMutation, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/Button";
import { Facts } from "@/components/Facts";
import { Section } from "@/components/Section";
import { SidePanel } from "@/components/SidePanel";
import type { Language } from "@/i18n";
import { api, type SystemInfo } from "@/lib/api/client";
import { describeUnknownError } from "@/lib/api/errors";
import { useEngine } from "@/lib/engine/engineStore";
import { useEngineBlock } from "@/lib/engine/useEngineBlock";
import { formatNumber } from "@/lib/format";

import { Verification } from "./Verification";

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
    <SidePanel side="right" title={t("about.title")} onClose={onClose}>
      <img src="/splash.webp" alt={t("common.picture")} width={1671} height={941} className="h-auto w-full rounded" />
      {system.data ? <SystemDetails info={system.data} /> : engineBlock && <p className="mt-2">{engineBlock}</p>}
      <Section title={t("verification.title")}>
        <Verification />
      </Section>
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
      <Section title={t("about.engine_test")}>{children}</Section>
    </SidePanel>
  );
}

function SystemDetails({ info }: { info: SystemInfo }) {
  const { t, i18n } = useTranslation();
  const facts = {
    [t("about.version")]: info.version,
    [t("about.cpu")]: info.cpu_name,
    [t("about.memory")]: t("about.memory_value", { size: formatNumber(info.memory_gb, i18n.language as Language) }),
    [t("about.threads")]: t("about.threads_value", { used: info.cpu_threads_used, total: info.cpu_threads }),
  };
  return (
    <div className="mt-2">
      <Facts facts={facts} />
    </div>
  );
}
