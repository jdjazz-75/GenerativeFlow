import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";

import { IconButton } from "@/components/Button";
import { PreferenceButtons } from "@/features/preferences/PreferenceButtons";
import { ProjectMenu } from "@/features/projects/ProjectMenu";
import { UndoButtons } from "@/features/projects/UndoButtons";

interface AppBarProps {
  aboutOpen: boolean;
  onToggleAbout: () => void;
  onLocation: () => void;
  onMaterials: () => void;
}

export function AppBar({ aboutOpen, onToggleAbout, onLocation, onMaterials }: AppBarProps) {
  const { t } = useTranslation();
  return (
    <section
      aria-label={t("layout.app_bar")}
      className="flex h-10 shrink-0 items-center gap-2 border-b border-line bg-surface px-3"
    >
      <img src="/icon.png" alt="" className="size-6" />
      <h1 className="text-sm font-semibold">GenerativeFlow</h1>
      <ProjectMenu />
      <UndoButtons />
      <div className="ml-auto flex items-center">
        <PreferenceButtons onLocation={onLocation} onMaterials={onMaterials} />
        <IconButton icon={Info} label={t("about.title")} pressed={aboutOpen} onClick={onToggleAbout} />
      </div>
    </section>
  );
}
