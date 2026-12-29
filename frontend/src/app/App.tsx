import { useTranslation } from "react-i18next";

import { Viewer } from "@/viewer/Viewer";

import { AppBar } from "./AppBar";
import { BrowserPanel } from "./BrowserPanel";
import { PropertiesPanel } from "./PropertiesPanel";
import { Ribbon } from "./Ribbon";
import { StatusBar } from "./StatusBar";
import { StepTabs } from "./StepTabs";

export function App() {
  const { t } = useTranslation();
  return (
    // Below 1280 px, the page scrolls sideways instead of squeezing its zones.
    <div className="flex h-full min-w-[1280px] flex-col">
      <AppBar />
      <StepTabs active="model" />
      <Ribbon />
      <div className="flex min-h-0 flex-1">
        <BrowserPanel />
        <section aria-label={t("layout.viewer")} className="min-w-0 flex-1">
          <Viewer />
        </section>
        <PropertiesPanel />
      </div>
      <StatusBar />
    </div>
  );
}
