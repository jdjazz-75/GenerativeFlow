import { useTranslation } from "react-i18next";

import { DropZone } from "@/features/model/DropZone";
import { ImportButton } from "@/features/model/ImportButton";
import { ImportNotice } from "@/features/model/ImportNotice";
import { ActionNotice } from "@/features/projects/ActionNotice";
import { Home } from "@/features/projects/Home";

/** What is shown while no project is open. */
export function HomeScreen({ onLocation }: { onLocation: () => void }) {
  const { t } = useTranslation();
  return (
    <section aria-label={t("layout.home")} className="min-w-0 flex-1">
      <DropZone>
        <div className="h-full overflow-y-auto">
          {/* Above the projects, not over them, and still there further down a long list. */}
          <div className="pointer-events-none sticky top-0 z-10 flex flex-col items-center gap-2 pt-3 empty:hidden">
            <ActionNotice />
            <ImportNotice onLocation={onLocation} />
          </div>
          <Home importButton={<ImportButton look="button" />} onLocation={onLocation} />
        </div>
      </DropZone>
    </section>
  );
}
