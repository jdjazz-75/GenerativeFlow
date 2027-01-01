import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import { type Analysis, api, ApiError, type Job, type Study, type StudyReport } from "@/lib/api/client";
import { useAnalysisStore } from "@/lib/analysis/analysisStore";
import { useEngine } from "@/lib/engine/engineStore";
import { useProject } from "@/lib/project/projectStore";
import { changeStudy } from "@/lib/study/edit";
import { useStudyStore } from "@/lib/study/studyStore";
import { analysisOf, answerFineness, caseResult } from "@/test/analyses";
import { examplePart as part } from "@/test/parts";
import { check, load, openStudy, push, shock, simpleStudy, twoCases, withLoads } from "@/test/studies";

import { SolvePanel } from "./SolvePanel";

const running: Job = {
  id: "1",
  kind: "analyse",
  status: "running",
  progress: 0.4,
  stage: "solving",
  result: null,
  error: null,
};
const start = vi.spyOn(api, "startAnalysis");
const button = () => screen.getByRole("button", { name: "Analyser la pièce pleine" });
const results = () => screen.getByRole("region", { name: "Résultats" });
const value = (name: string) => within(results()).getByText(name).nextElementSibling;
const jobIs = (job: Job | null) => act(() => useEngine.setState({ job }));

/** Show the step for this study, with what the engine has stored and thinks of it. */
async function show(study: Study, stored: Analysis[] = [], report: Partial<StudyReport> = {}) {
  openStudy(study);
  vi.spyOn(api, "listAnalyses").mockResolvedValue(stored);
  vi.spyOn(api, "checkStudy").mockResolvedValue({ checks: [], ...report } as StudyReport);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SolvePanel part={part} />
    </QueryClientProvider>,
  );
  await screen.findByText(stored.length > 0 ? /^Analysée le/ : "Cette étude n'a pas encore été analysée.");
}

const ready = () => vi.waitFor(() => expect(button()).toHaveAttribute("aria-disabled", "false"));

beforeEach(() => {
  vi.spyOn(api, "readModel").mockResolvedValue({ part, choice: null });
  vi.spyOn(api, "loadSurface").mockReturnValue(new Promise(() => undefined));
  answerFineness();
  start.mockReset().mockResolvedValue({ ...running, status: "queued" });
  useAnalysisStore.setState(useAnalysisStore.getInitialState(), true);
});

describe("launching an analysis", () => {
  it("sends the study on the screen, saved or not, with the quality of the project", async () => {
    await show(simpleStudy);
    await ready();
    await userEvent.click(button());
    expect(start).toHaveBeenCalledExactlyOnceWith({ part_id: "part", study: simpleStudy, quality: "standard" });
  });

  it("waits until the study is ready, and says what is wrong", async () => {
    await show(simpleStudy, [], { checks: [check("load_case_empty", { elements: ["case"] })] });
    await vi.waitFor(() => expect(button()).toHaveAttribute("aria-disabled", "true"));
    await userEvent.hover(button());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(/effort/);
    await userEvent.click(button());
    expect(start).not.toHaveBeenCalled();
  });

  it("does one computation at a time", async () => {
    await show(simpleStudy);
    await ready();
    jobIs(running);
    expect(button()).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText(/^En cours\. Suivez-la/)).toBeVisible();
    jobIs({ ...running, kind: "verify" });
    expect(button()).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByText(/^En cours\. Suivez-la/)).not.toBeInTheDocument();
  });

  it("waits for a quality that this PC can afford", async () => {
    answerFineness(null, ["standard", "fine", "very_fine"]);
    await show(simpleStudy);
    await userEvent.hover(button());
    await vi.waitFor(() => expect(screen.getByRole("tooltip")).toHaveTextContent(/^Demande environ 0,6 Go/));
    await userEvent.click(screen.getByRole("radio", { name: "Aperçu" }));
    await ready();
    await userEvent.click(button());
    expect(start).toHaveBeenCalledExactlyOnceWith({ part_id: "part", study: simpleStudy, quality: "preview" });
  });

  it("says why it did not start", async () => {
    await show(simpleStudy);
    await ready();
    start.mockRejectedValueOnce(new ApiError("disk_full"));
    await userEvent.click(button());
    expect(await screen.findByText("L'analyse n'a pas démarré")).toBeVisible();
    expect(screen.getByText(/^Le disque est plein/)).toBeVisible();
  });

  it("says why it failed, and gives no value", async () => {
    await show(simpleStudy);
    jobIs({ ...running, status: "failed", error: { code: "no_convergence", params: {} } });
    expect(screen.getByText("La dernière analyse a échoué")).toBeVisible();
    expect(screen.getByText(/Vérifiez que les fixations tiennent bien la pièce/)).toBeVisible();
    expect(screen.queryByRole("region", { name: "Résultats" })).not.toBeInTheDocument();
  });

  it("keeps the previous results when the next analysis fails", async () => {
    await show(simpleStudy, [analysisOf()]);
    jobIs({ ...running, status: "failed", error: { code: "out_of_memory", params: {} } });
    expect(screen.getByText("La dernière analyse a échoué")).toBeVisible();
    expect(value("Contrainte maximale")).toHaveTextContent("4 MPa");
  });
});

describe("the results", () => {
  it("are given with three useful digits, next to the mass and the size of the voxels", async () => {
    const result = caseResult("case", { max_displacement_mm: 0.041237, max_stress_mpa: 12.3456 });
    await show(simpleStudy, [analysisOf(simpleStudy, { cases: [result] })]);
    expect(value("Déplacement maximal")).toHaveTextContent("0,0412 mm");
    expect(value("Contrainte maximale")).toHaveTextContent("12,3 MPa");
    expect(value("Traction maximale")).toHaveTextContent("4 MPa");
    expect(value("Compression maximale")).toHaveTextContent("-1 MPa");
    expect(value("Masse de la pièce pleine")).toHaveTextContent("74,4 g");
    expect(screen.getByText("Qualité Standard : voxels de 0,843 mm")).toBeVisible();
  });

  it("put a peak aside where the computation cannot be trusted, and say so", async () => {
    await show(simpleStudy, [analysisOf()]);
    expect(within(results()).getByText("Pic écarté : 8 MPa, peu fiable")).toBeVisible();
    expect(within(results()).getByText(/^Il est à moins de 2 voxels/)).toBeVisible();
  });

  it("say that the maximum itself cannot be trusted when there is nothing else", async () => {
    const result = caseResult("case", { is_stress_reliable: false, discarded_peak_mpa: null });
    await show(simpleStudy, [analysisOf(simpleStudy, { cases: [result] })]);
    expect(within(results()).getByText("Contrainte maximale peu fiable")).toBeVisible();
    expect(within(results()).queryByText(/^Pic écarté/)).not.toBeInTheDocument();
  });

  it.each([
    [7.9, false],
    [8.1, true],
  ])("warn about a large displacement: %d mm on a part of 80 mm", async (max_displacement_mm, isLarge) => {
    const result = caseResult("case", { max_displacement_mm });
    await show(simpleStudy, [analysisOf(simpleStudy, { cases: [result] })]);
    expect(within(results()).queryAllByText("Déplacement très grand")).toHaveLength(isLarge ? 1 : 0);
  });

  it("are those of the chosen load case, the same as in the step of the study", async () => {
    await show(twoCases, [analysisOf(twoCases)]);
    expect(value("Déplacement maximal")).toHaveTextContent("0,5 mm");
    await userEvent.click(screen.getByRole("radio", { name: "Choc latéral" }));
    expect(value("Déplacement maximal")).toHaveTextContent("3 mm");
    expect(useStudyStore.getState().shownCaseId).toBe("shock");
    act(() => useStudyStore.getState().show("case"));
    expect(screen.getByRole("radio", { name: "Cas 1" })).toBeChecked();
    expect(value("Déplacement maximal")).toHaveTextContent("0,5 mm");
  });

  it("do not offer to choose a single case", async () => {
    await show(simpleStudy, [analysisOf()]);
    expect(screen.queryByRole("radiogroup", { name: "Cas de charge" })).not.toBeInTheDocument();
  });

  it("say in one sentence what each colour map shows", async () => {
    await show(simpleStudy, [analysisOf()]);
    expect(screen.getByRole("radio", { name: "Contrainte (von Mises)" })).toBeChecked();
    for (const name of ["Déplacement", "Contrainte (von Mises)", "Traction et compression"]) {
      expect(screen.getByRole("radio", { name })).toHaveAccessibleDescription(/\.$/);
    }
    await userEvent.click(screen.getByRole("radio", { name: "Traction et compression" }));
    expect(useAnalysisStore.getState().field).toBe("pull");
  });

  it("are those of the study on the screen only", async () => {
    await show(simpleStudy, []);
    expect(screen.queryByRole("region", { name: "Résultats" })).not.toBeInTheDocument();
  });
});

describe("an analysis that the study has left behind", () => {
  const outdated = () => screen.queryByText("Analyse périmée");

  it("says so, stays readable, and is up to date again once the change is undone", async () => {
    await show(simpleStudy, [analysisOf()]);
    expect(outdated()).not.toBeInTheDocument();
    act(() => changeStudy((study) => ({ ...study, ...withLoads({ ...load, force_n: 200 }) })));
    expect(outdated()).toBeVisible();
    expect(value("Contrainte maximale")).toHaveTextContent("4 MPa");
    act(() => useProject.getState().undo());
    expect(outdated()).not.toBeInTheDocument();
  });

  it("still gives a case that was deleted, and greys one that was added", async () => {
    await show(twoCases, [analysisOf(twoCases)]);
    const added = { ...shock, id: "added", number: 3, name: "Nouveau", loads: [{ ...push, id: "added-push" }] };
    act(() => changeStudy((study) => ({ ...study, load_cases: [...study.load_cases.slice(0, 1), added] })));
    expect(outdated()).toBeVisible();
    expect(screen.getByRole("radio", { name: "Nouveau" })).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: "Choc latéral" }));
    expect(value("Déplacement maximal")).toHaveTextContent("3 mm");
  });
});
