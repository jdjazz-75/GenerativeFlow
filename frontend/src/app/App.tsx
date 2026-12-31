import { useState } from "react";

import { TestEngineButton } from "@/features/jobs/TestEngineButton";
import { MaterialsPanel } from "@/features/materials/MaterialsPanel";
import { SolidChoicePanel } from "@/features/model/SolidChoicePanel";
import { LocationPanel } from "@/features/projects/LocationPanel";
import { AboutPanel } from "@/features/system/AboutPanel";
import { useEngine } from "@/lib/engine/engineStore";
import { useModel } from "@/lib/model/useModel";
import { useProject } from "@/lib/project/projectStore";

import { AppBar } from "./AppBar";
import { EngineBanner } from "./EngineBanner";
import { HomeScreen } from "./HomeScreen";
import { PropertiesPanel } from "./PropertiesPanel";
import { Ribbon } from "./Ribbon";
import { StatusBar } from "./StatusBar";
import { StepTabs } from "./StepTabs";
import { Workspace } from "./Workspace";

export function App() {
  /** Shown in place of the properties, until it is closed. */
  const [panel, setPanel] = useState<"about" | "location" | "materials" | null>(null);
  const close = () => setPanel(null);
  const showLocation = () => setPanel("location");
  const showMaterials = () => setPanel("materials");
  const { choice } = useModel();
  const opened = useProject((state) => state.opened);
  const engineLost = useEngine((state) => state.status === "lost");
  // A solid may have to be chosen before there is any project.
  const working = Boolean(opened) || choice !== null;
  // Until the engine has said what is open, the wrong screen would only flash.
  const isKnown = opened !== undefined || engineLost;
  return (
    // Below 1280 px, the page scrolls sideways instead of squeezing its zones.
    <div className="flex h-full min-w-[1280px] flex-col">
      <AppBar
        aboutOpen={panel === "about"}
        onToggleAbout={() => setPanel(panel === "about" ? null : "about")}
        onLocation={showLocation}
        onMaterials={showMaterials}
      />
      <EngineBanner />
      {working && (
        <>
          <StepTabs active="model" />
          <Ribbon onToolOpened={close} />
        </>
      )}
      <div className="flex min-h-0 flex-1">
        {working ? <Workspace onLocation={showLocation} /> : isKnown && <HomeScreen onLocation={showLocation} />}
        {choice ? (
          <SolidChoicePanel key={choice.id} choice={choice} />
        ) : panel === "about" ? (
          <AboutPanel onClose={close}>
            <TestEngineButton />
          </AboutPanel>
        ) : panel === "location" ? (
          <LocationPanel onClose={close} />
        ) : panel === "materials" ? (
          <MaterialsPanel onClose={close} />
        ) : (
          working && <PropertiesPanel onMaterials={showMaterials} />
        )}
      </div>
      <StatusBar working={working} />
    </div>
  );
}
