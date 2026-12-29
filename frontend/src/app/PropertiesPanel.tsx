import { useTranslation } from "react-i18next";

import { SidePanel } from "@/components/SidePanel";

export function PropertiesPanel() {
  const { t } = useTranslation();
  return (
    <SidePanel side="right" title={t("layout.properties")} width={300}>
      <p className="text-muted">{t("properties.empty_text")}</p>
    </SidePanel>
  );
}
