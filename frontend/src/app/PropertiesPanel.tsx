import { useTranslation } from "react-i18next";

import { SidePanel } from "@/components/SidePanel";
import { PartInfo } from "@/features/model/PartInfo";
import { useModel } from "@/lib/model/useModel";

export function PropertiesPanel() {
  const { t } = useTranslation();
  const { part } = useModel();
  return (
    <SidePanel side="right" title={t("layout.properties")}>
      {part ? <PartInfo part={part} /> : <p className="text-muted">{t("properties.empty_text")}</p>}
    </SidePanel>
  );
}
