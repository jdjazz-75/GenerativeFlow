import { useTranslation } from "react-i18next";

import { SidePanel } from "@/components/SidePanel";

export function BrowserPanel() {
  const { t } = useTranslation();
  return (
    <SidePanel side="left" title={t("layout.browser")} width={260}>
      <p className="font-semibold">{t("browser.empty_title")}</p>
      <p className="mt-1 text-muted">{t("browser.empty_text")}</p>
    </SidePanel>
  );
}
