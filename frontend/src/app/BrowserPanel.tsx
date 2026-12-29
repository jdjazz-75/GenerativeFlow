import { Box } from "lucide-react";
import { useTranslation } from "react-i18next";

import { SidePanel } from "@/components/SidePanel";
import { useModel } from "@/lib/model/useModel";

export function BrowserPanel() {
  const { t } = useTranslation();
  const { part } = useModel();
  return (
    <SidePanel side="left" title={t("layout.browser")}>
      {part ? (
        <p className="flex items-center gap-1.5 font-semibold">
          <Box size={16} aria-hidden className="shrink-0" />
          <span className="min-w-0 wrap-anywhere">{part.file_name}</span>
        </p>
      ) : (
        <>
          <p className="font-semibold">{t("browser.empty_title")}</p>
          <p className="mt-1 text-muted">{t("browser.empty_text")}</p>
        </>
      )}
    </SidePanel>
  );
}
