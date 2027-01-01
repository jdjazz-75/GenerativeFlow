import { useEffect, useState } from "react";

import { TestEngineButton } from "@/features/jobs/TestEngineButton";
import { MaterialsPanel } from "@/features/materials/MaterialsPanel";
import { SolidChoicePanel } from "@/features/model/SolidChoicePanel";
import { LocationPanel } from "@/features/projects/LocationPanel";
import { AboutPanel } from "@/features/system/AboutPanel";
import { useEngine } from "@/lib/engine/engineStore";
import { useModel } from "@/lib/model/useModel";
import { expandPanel } from "@/lib/preferences/preferencesStore";
import { useProject } from "@/lib/project/projectStore";
import { useStudyStore } from "@/lib/study/studyStore";

import { AppBar } from "./AppBar";
import { EngineBanner } from "./EngineBanner";
import { HomeScreen } from "./HomeScreen";
import { PropertiesPanel } from "./PropertiesPanel";
import { Ribbon } from "./Ribbon";
import { StatusBar } from "./StatusBar";
import type { Step } from "./steps";
import { StepTabs } from "./StepTabs";
import { Workspace } from "./Workspace";

export function App() {
  /** Shown in place of the properties, until it is closed. */
  const [panel, setPanel] = useState<"about" | "location" | "materials" | null>(null);
  const close = () => setPanel(null);
  const showLocation = () => setPanel("location");
  const showMaterials = () => setPanel("materials");
  const { part, choice } = useModel();
  const opened = useProject((state) => state.opened);
  /** Another project starts from its model. */
  const [visited, setVisited] = useState<{ projectId: string; step: Step } | null>(null);
  const step = part && !choice && visited && visited.projectId === opened?.id ? visited.step : "model";
  const goTo = (next: Step) => {
    if (next === step || !opened) return;
    useStudyStore.getState().cancel();
    setVisited({ projectId: opened.id, step: next });
  };
  const engineLost = useEngine((state) => state.status === "lost");
  // A solid may have to be chosen before there is any project.
  const working = Boolean(opened) || choice !== null;
  // Until the engine has said what is open, the wrong screen would only flash.
  const isKnown = opened !== undefined || engineLost;

  // A tool, or a field that the check list leads to, takes the place of the panel that is open.
  useEffect(
    () =>
      useStudyStore.subscribe(({ tool, wanted }, before) => {
        const isOpened = tool !== null && tool.opening !== before.tool?.opening;
        if (!isOpened && (wanted === null || wanted === before.wanted)) return;
        if (wanted !== null) expandPanel("right"); // a tool is never collapsed
        setPanel(null);
      }),
    [],
  );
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
          <StepTabs active={step} onChange={goTo} />
          <Ribbon step={step} onToolOpened={close} />
        </>
      )}
      <div className="flex min-h-0 flex-1">
        {working ? <Workspace step={step} onLocation={showLocation} /> : isKnown && <HomeScreen onLocation={showLocation} />}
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
          working && <PropertiesPanel step={step} onMaterials={showMaterials} />
        )}
      </div>
      <StatusBar working={working} />
    </div>
  );
}
