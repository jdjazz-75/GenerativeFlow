import { useState } from "react";
import { useTranslation } from "react-i18next";

import { TestEngineButton } from "@/features/jobs/TestEngineButton";
import { AboutPanel } from "@/features/system/AboutPanel";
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
  return (
    // Below 1280 px, the page scrolls sideways instead of squeezing its zones.
    <div className="flex h-full min-w-[1280px] flex-col">
      <AppBar aboutOpen={aboutOpen} onToggleAbout={() => setAboutOpen(!aboutOpen)} />
      <EngineBanner />
      <StepTabs active="model" />
      <Ribbon />
      <div className="flex min-h-0 flex-1">
        <BrowserPanel />
        <section aria-label={t("layout.viewer")} className="min-w-0 flex-1">
          <Viewer />
        </section>
        {aboutOpen ? (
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
