import { useState } from "react";
import { useTranslation } from "react-i18next";

import { TestEngineButton } from "@/features/jobs/TestEngineButton";
import { DropZone } from "@/features/model/DropZone";
import { ImportNotice } from "@/features/model/ImportNotice";
import { SelectionMenu } from "@/features/model/SelectionMenu";
import { SolidChoicePanel } from "@/features/model/SolidChoicePanel";
import { UnitNotice } from "@/features/model/UnitNotice";
import { AboutPanel } from "@/features/system/AboutPanel";
import { useModel } from "@/lib/model/useModel";
import { Viewer } from "@/viewer/Viewer";

import { AppBar } from "./AppBar";
import { BrowserPanel } from "./BrowserPanel";
import { EngineBanner } from "./EngineBanner";
import { PropertiesPanel } from "./PropertiesPanel";
import { Ribbon } from "./Ribbon";
import { StatusBar } from "./StatusBar";
import { StepTabs } from "./StepTabs";

export function App() {
  const { t } = useTranslation();
  const [aboutOpen, setAboutOpen] = useState(false);
  const { part, choice } = useModel();
  return (
    // Below 1280 px, the page scrolls sideways instead of squeezing its zones.
    <div className="flex h-full min-w-[1280px] flex-col">
      <AppBar aboutOpen={aboutOpen} onToggleAbout={() => setAboutOpen(!aboutOpen)} />
      <EngineBanner />
      <StepTabs active="model" />
      <Ribbon onToolOpened={() => setAboutOpen(false)} />
      <div className="flex min-h-0 flex-1">
        <BrowserPanel />
        <section aria-label={t("layout.viewer")} className="relative min-w-0 flex-1">
          <DropZone>
            <Viewer />
          </DropZone>
          {/* Leaves the view cube visible, and the mouse free between the messages. */}
          <div className="pointer-events-none absolute top-3 right-40 left-3 flex flex-col items-center gap-2">
            <ImportNotice />
            <UnitNotice />
          </div>
          {part && <SelectionMenu part={part} />}
        </section>
        {choice ? (
          <SolidChoicePanel key={choice.id} choice={choice} />
        ) : aboutOpen ? (
          <AboutPanel onClose={() => setAboutOpen(false)}>
            <TestEngineButton />
          </AboutPanel>
        ) : (
          <PropertiesPanel />
        )}
      </div>
      <StatusBar />
    </div>
  );
}
