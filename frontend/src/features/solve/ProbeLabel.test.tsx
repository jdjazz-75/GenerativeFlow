import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLayoutEffect } from "react";
import { Ray, Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import i18next from "@/i18n";
import { useAnalysisStore } from "@/lib/analysis/analysisStore";
import { useShownAnalysis, useSurface } from "@/lib/analysis/useAnalyses";
import { type Analysis, api, type Study } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useStudyStore } from "@/lib/study/studyStore";
import { analysisOf, sharedSurface } from "@/test/analyses";
import { examplePart } from "@/test/parts";
import { openStudy, simpleStudy, twoCases } from "@/test/studies";
import { useSection } from "@/viewer/section";

import { ProbeHint } from "./ProbeHint";
import { ProbeLabel } from "./ProbeLabel";
import { useProbe } from "./scene/useProbe";
import { SolveTools } from "./SolveTools";

/** Not at the origin of the file, as in real life. */
const part = { ...examplePart, origin_mm: [100, 0, 0] as [number, number, number] };

type Aim = ReturnType<typeof useProbe>["onAim"];
let aim: Aim;
const giveAim = (onAim: Aim) => {
  aim = onAim;
};

/** How much the part is bent in the view. */
const bend = { value: 0 };

/** The label as the 3D view shows it, without the view. */
function Probed() {
  const shown = useShownAnalysis();
  const { data: surface } = useSurface(shown ? shown.analysis.id : null);
  const { onAim, reading } = useProbe(part, shown, surface, bend);
  useLayoutEffect(() => giveAim(onAim), [onAim]);
  return (
    <>
      <SolveTools part={part} onToolOpened={() => undefined} />
      <ProbeHint partId={part.id} />
      {shown && reading && <ProbeLabel values={reading.values} result={shown.result} />}
    </>
  );
}

const tool = () => screen.getByRole("button", { name: "Sonde" });
const label = () => screen.queryByRole("region", { name: "Point sondé" });
const hint = () => screen.queryByText(/^Cliquez un point de la pièce/);
/** Look upwards at the bottom of the tetrahedron of the test file, or above it. */
const clickAt = (x: number, y: number) =>
  act(() => aim?.(new Ray(new Vector3(100 + x, y, -50), new Vector3(0, 0, 1))));

async function show(study: Study, stored: Analysis[]) {
  openStudy(study, part);
  vi.spyOn(api, "listAnalyses").mockResolvedValue(stored);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Probed />
    </QueryClientProvider>,
  );
  await vi.waitFor(() => expect(api.listAnalyses).toHaveBeenCalled());
}

/** With the probe on. */
async function start(study: Study = simpleStudy) {
  await show(study, [analysisOf(study)]);
  await vi.waitFor(() => expect(tool()).toHaveAttribute("aria-disabled", "false"));
  await userEvent.click(tool());
  await vi.waitFor(() => expect(aim).toBeDefined());
}

beforeEach(() => {
  vi.spyOn(api, "readModel").mockResolvedValue({ part, choice: null });
  vi.spyOn(api, "loadSurface").mockResolvedValue(sharedSurface());
  useAnalysisStore.setState(useAnalysisStore.getInitialState(), true);
  useSection.setState(useSection.getInitialState());
  bend.value = 0;
});
afterEach(() => i18next.changeLanguage("fr"));

describe("the probe", () => {
  it("waits for an analysis", async () => {
    await show(simpleStudy, []);
    expect(tool()).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(tool());
    expect(hint()).not.toBeInTheDocument();
  });

  it("reads nothing before it is chosen, then says what to do", async () => {
    await show(simpleStudy, [analysisOf()]);
    await vi.waitFor(() => expect(tool()).toHaveAttribute("aria-disabled", "false"));
    expect(aim).toBeUndefined();
    expect(hint()).not.toBeInTheDocument();
    await userEvent.click(tool());
    expect(tool()).toHaveAttribute("aria-pressed", "true");
    expect(hint()).toBeVisible();
    expect(label()).not.toBeInTheDocument();
  });

  it("reads the part where it is drawn when it is bent", async () => {
    await start();
    clickAt(-20, 5);
    expect(label()).not.toBeInTheDocument();
    bend.value = -100; // the corner along Y comes to -25 mm along X, and the three others stay on the other side
    clickAt(-20, 8);
    expect(label()).toHaveTextContent("Déplacement0,2 mm");
  });

  it("gives the three values where the user clicks, and the way the matter works in full", async () => {
    await start();
    clickAt(2, 4);
    expect(label()).toHaveTextContent("Déplacement0,141 mm");
    expect(label()).toHaveTextContent("Contrainte4 MPa");
    expect(label()).toHaveTextContent("Comprimée (compression)-3,6 MPa");
    expect(hint()).not.toBeInTheDocument();
    clickAt(9, 0.5);
    expect(label()).toHaveTextContent("Étirée (traction)1,3 MPa");
  });

  it("says when the stress cannot be trusted", async () => {
    await start();
    clickAt(2, 4);
    expect(label()).toHaveTextContent("Contrainte peu fiable : à moins de 2 voxels d'une face fixée ou chargée.");
    clickAt(5, 5); // on the edge that is opposite to the support
    expect(label()).not.toHaveTextContent("peu fiable");
  });

  it("does not take a rounding for a value", async () => {
    await start(twoCases);
    act(() => useStudyStore.getState().show("shock"));
    clickAt(2, 4); // where the tension of a corner makes up for the compression of another
    expect(label()).toHaveTextContent("Ni étirée ni comprimée0 MPa");
  });

  it("stays at the same point for another load case", async () => {
    await start(twoCases);
    clickAt(2, 4);
    act(() => useStudyStore.getState().show("shock"));
    expect(label()).toHaveTextContent("Déplacement1 mm");
    expect(label()).toHaveTextContent("Contrainte0,2 MPa");
    act(() => useStudyStore.getState().show("case"));
    expect(label()).toHaveTextContent("Contrainte4 MPa");
  });

  it("stays at the same point for another analysis, and gives its values", async () => {
    await start();
    clickAt(2, 4);
    const other = sharedSurface();
    const stressOfFirstCase = new Float32Array(other, 20 + 4 * (6 * 4 + 3 * 4 + 3 * 4 + 4 * 4), 4);
    stressOfFirstCase.set(stressOfFirstCase.map((value) => 2 * value));
    vi.spyOn(api, "loadSurface").mockResolvedValue(other);
    vi.spyOn(api, "listAnalyses").mockResolvedValue([analysisOf(simpleStudy, { id: "next" })]);
    act(() => useEngine.setState({ analysisRevision: 99 }));
    await vi.waitFor(() => expect(label()).toHaveTextContent("Contrainte8 MPa"));
    expect(label()).toHaveTextContent("Déplacement0,141 mm");
  });

  it("forgets the point with Escape, and stops with the next one", async () => {
    await start();
    clickAt(2, 4);
    await userEvent.keyboard("{Escape}");
    expect(label()).not.toBeInTheDocument();
    expect(hint()).toBeVisible();
    await userEvent.keyboard("{Escape}");
    expect(hint()).not.toBeInTheDocument();
    expect(tool()).toHaveAttribute("aria-pressed", "false");
  });

  it("forgets the point with a click beside the part, and with the tool itself", async () => {
    await start();
    clickAt(2, 4);
    clickAt(9, 9);
    expect(label()).not.toBeInTheDocument();
    clickAt(2, 4);
    await userEvent.click(tool());
    expect(label()).not.toBeInTheDocument();
    expect(aim).toBeUndefined();
  });

  it("reads nothing in the matter that the section plane has opened", async () => {
    await start();
    act(() => useSection.setState({ section: { contentId: part.id, axis: "z", position: 1, hiddenSide: -1 } }));
    clickAt(2, 4); // the bottom is hidden: what is seen is the inside
    expect(label()).not.toBeInTheDocument();
    act(() => useSection.setState({ section: { contentId: part.id, axis: "z", position: 1, hiddenSide: 1 } }));
    clickAt(2, 4);
    expect(label()).toBeVisible();
  });

  it("speaks English too", async () => {
    await start();
    clickAt(2, 4);
    await act(() => i18next.changeLanguage("en"));
    expect(screen.getByRole("region", { name: "Probed point" })).toHaveTextContent(
      "Displacement0.141 mmStress4 MPaSqueezed (compression)-3.6 MPaUnreliable stress: less than 2 voxels from a fixed or loaded face.",
    );
  });
});
