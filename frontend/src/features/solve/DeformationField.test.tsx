import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import i18next from "@/i18n";
import { useAnalysisStore } from "@/lib/analysis/analysisStore";
import { type Analysis, api, type Study } from "@/lib/api/client";
import { useStudyStore } from "@/lib/study/studyStore";
import { analysisOf, answerFineness, caseResult, sharedSurface } from "@/test/analyses";
import { examplePart as part } from "@/test/parts";
import { openStudy, simpleStudy, twoCases } from "@/test/studies";

import { Legend } from "./Legend";
import { useSolveView } from "./scene/useSolveView";
import { SolvePanel } from "./SolvePanel";
import { SolveTools } from "./SolveTools";

const onToolOpened = vi.fn();

/** The step, without the 3D view. */
function Step({ isOpen }: { isOpen: boolean }) {
  const { legend } = useSolveView(isOpen ? part : null);
  if (!isOpen) return null;
  return (
    <>
      <SolveTools part={part} onToolOpened={onToolOpened} />
      <SolvePanel part={part} />
      {legend && <Legend {...legend} />}
    </>
  );
}

const tool = () => screen.getByRole("button", { name: "Déformée" });
const settings = () => screen.queryByRole("region", { name: "Déformée" });
const legend = () => screen.getByRole("region", { name: "Légende" });
const slider = () => screen.getByRole("slider", { name: "Amplification" });
const slideTo = (value: string) => fireEvent.change(slider(), { target: { value } });
const play = () => screen.queryByRole("button", { name: "Animer" });
const stop = () => screen.queryByRole("button", { name: "Arrêter" });

async function show(study: Study = simpleStudy, stored: Analysis[] = [analysisOf(study)]) {
  openStudy(study);
  vi.spyOn(api, "listAnalyses").mockResolvedValue(stored);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const step = (isOpen: boolean) => (
    <QueryClientProvider client={client}>
      <Step isOpen={isOpen} />
    </QueryClientProvider>
  );
  const { rerender } = render(step(true));
  if (stored.length > 0) await screen.findByRole("region", { name: "Légende" });
  return { leave: () => rerender(step(false)), comeBack: () => rerender(step(true)) };
}

beforeEach(() => {
  vi.spyOn(api, "readModel").mockResolvedValue({ part, choice: null });
  vi.spyOn(api, "loadSurface").mockResolvedValue(sharedSurface());
  answerFineness();
  useAnalysisStore.setState(useAnalysisStore.getInitialState(), true);
  onToolOpened.mockReset();
});
afterEach(() => i18next.changeLanguage("fr"));

describe("the bent shape", () => {
  it("waits for an analysis", async () => {
    await show(simpleStudy, []);
    expect(tool()).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(tool());
    expect(settings()).not.toBeInTheDocument();
  });

  it("is off at first, then shown with a factor that is written beside the colours", async () => {
    await show();
    expect(settings()).not.toBeInTheDocument();
    expect(legend()).not.toHaveTextContent("Déformée");
    await userEvent.click(tool());
    expect(tool()).toHaveAttribute("aria-pressed", "true");
    expect(onToolOpened).toHaveBeenCalledOnce(); // its settings must be visible
    // 0.5 mm at most, on a part of 80 mm
    expect(legend()).toHaveTextContent("Déformée × 20");
    expect(slider()).toHaveAttribute("aria-valuetext", "× 20");
    expect(settings()).toHaveTextContent("Les mouvements sont dessinés 20 fois plus grands qu'en réalité.");
    await userEvent.click(tool());
    expect(settings()).not.toBeInTheDocument();
    expect(legend()).not.toHaveTextContent("Déformée");
  });

  it("follows its factor, down to the real shape", async () => {
    await show();
    await userEvent.click(tool());
    slideTo("35");
    expect(legend()).toHaveTextContent("Déformée × 35");
    slideTo("0");
    expect(legend()).toHaveTextContent("Déformée × 1");
    expect(settings()).toHaveTextContent("C'est la déformation réelle.");
  });

  it("has a factor for each load case, until the user chooses one", async () => {
    await show(twoCases);
    await userEvent.click(tool());
    expect(legend()).toHaveTextContent("× 20");
    act(() => useStudyStore.getState().show("shock")); // 3 mm at most
    expect(legend()).toHaveTextContent("× 3");
    slideTo("50");
    expect(legend()).toHaveTextContent("× 5");
    act(() => useStudyStore.getState().show("case"));
    expect(legend()).toHaveTextContent("× 5");
  });

  it("says that a movement is reduced, and that nothing moves", async () => {
    const moving = (max_displacement_mm: number) =>
      analysisOf(simpleStudy, { cases: [caseResult("case", { max_displacement_mm })] });
    const { leave } = await show(simpleStudy, [moving(800)]);
    await userEvent.click(tool());
    expect(settings()).toHaveTextContent("Les mouvements sont dessinés plus petits qu'en réalité, pour rester dans la vue.");
    leave();
    useAnalysisStore.setState(useAnalysisStore.getInitialState(), true);
    await show(simpleStudy, [moving(0)]);
    await userEvent.click(tool());
    expect(settings()).toHaveTextContent("La pièce ne bouge pas dans ce cas de charge.");
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    expect(play()).not.toBeInTheDocument();
  });

  it("is closed with its settings", async () => {
    await show();
    await userEvent.click(tool());
    await userEvent.click(within(settings() as HTMLElement).getByRole("button", { name: "Fermer" }));
    expect(tool()).toHaveAttribute("aria-pressed", "false");
    expect(legend()).not.toHaveTextContent("Déformée");
  });

  it("is written in the language of the interface", async () => {
    await show();
    await userEvent.click(tool());
    await act(() => i18next.changeLanguage("en"));
    expect(screen.getByRole("region", { name: "Deformed shape" })).toHaveTextContent(
      "Movements are drawn 20 times larger than they really are.",
    );
  });
});

describe("its animation", () => {
  it("only starts when the user asks for it, and until they stop it", async () => {
    await show();
    await userEvent.click(tool());
    expect(stop()).not.toBeInTheDocument();
    await userEvent.click(play() as HTMLElement);
    expect(play()).not.toBeInTheDocument();
    slideTo("35"); // goes on
    await userEvent.click(stop() as HTMLElement);
    expect(play()).toBeVisible();
  });

  it("stops with the step. The bent shape is still there on the way back", async () => {
    const { leave, comeBack } = await show();
    await userEvent.click(tool());
    slideTo("35");
    await userEvent.click(play() as HTMLElement);
    leave();
    comeBack();
    expect(await screen.findByRole("region", { name: "Légende" })).toHaveTextContent("Déformée × 35");
    expect(play()).toBeVisible();
  });

  it("stops with the bent shape", async () => {
    await show();
    await userEvent.click(tool());
    await userEvent.click(play() as HTMLElement);
    await userEvent.click(tool());
    await userEvent.click(tool());
    expect(play()).toBeVisible();
  });
});
