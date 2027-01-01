import { Gauge } from "lucide-react";
import { useTranslation } from "react-i18next";

import { ToolButton } from "@/components/Button";
import type { Part } from "@/lib/api/client";

import { useLaunch } from "./useLaunch";

/** For the ribbon. */
export function SolveTools({ part }: { part: Part }) {
  const { t } = useTranslation();
  const { blocked, launch } = useLaunch(part);
  return (
    <ToolButton
      icon={Gauge}
      label={t("solve.tool")}
      hint={blocked ?? t("solve.tool_hint")}
      blocked={blocked !== undefined}
      onClick={launch}
    />
  );
}
