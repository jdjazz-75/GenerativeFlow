import { Unplug } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useEngine } from "@/lib/engine/engineStore";

/** Shown while the engine does not answer. The rest of the interface stays usable. */
export function EngineBanner() {
  const { t } = useTranslation();
  const lost = useEngine((state) => state.status === "lost");
  if (!lost) return null;
  return (
    <div role="alert" className="flex shrink-0 items-center gap-2.5 bg-ink px-3 py-2 text-surface">
      <Unplug size={18} aria-hidden className="shrink-0" />
      <p>
        <strong>{t("engine.banner.title")}</strong> {t("engine.banner.text")}
      </p>
    </div>
  );
}
