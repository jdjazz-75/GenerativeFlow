import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";

import { IconButton } from "@/components/Button";
import { PreferenceButtons } from "@/features/preferences/PreferenceButtons";

interface AppBarProps {
  aboutOpen: boolean;
  onToggleAbout: () => void;
}

export function AppBar({ aboutOpen, onToggleAbout }: AppBarProps) {
  const { t } = useTranslation();
  return (
    <section
      aria-label={t("layout.app_bar")}
      className="flex h-10 shrink-0 items-center gap-2 border-b border-line bg-surface px-3"
    >
      <img src="/icon.svg" alt="" className="size-5" />
      <h1 className="text-sm font-semibold">GenerativeFlow</h1>
      <div className="ml-auto flex items-center">
        <PreferenceButtons />
        <IconButton icon={Info} label={t("about.title")} pressed={aboutOpen} onClick={onToggleAbout} />
      </div>
    </section>
  );
}
