import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import { api, ApiError, type Check, type Study, type StudyReport } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { changeStudy, withoutElement } from "@/lib/study/edit";
import { addStudy, showStudy } from "@/lib/study/studies";
import { useStudyStore } from "@/lib/study/studyStore";
import { examplePart as part } from "@/test/parts";
import { check, currentStudy, openStudy, simpleStudy } from "@/test/studies";

import { CheckBadge, CheckList } from "./CheckList";

const checkStudy = vi.spyOn(api, "checkStudy");
const reportOf = (...checks: Check[]): StudyReport => ({ checks, preserved_volume_mm3: 1, available_volume_mm3: 1 });
const answer = (...checks: Check[]) => checkStudy.mockImplementation(() => Promise.resolve(reportOf(...checks)));
const LONELY = check("single_load_case", { is_blocking: false });
const summary = () => screen.getByRole("status");
const line = (name: string) => screen.getByText(name, { selector: "span" }).closest("li");
const readyLines = () => screen.queryByText(/^Prêt : /)?.textContent;

function show(study: Partial<Study> = simpleStudy) {
  openStudy(study);
  vi.spyOn(api, "readModel").mockResolvedValue({ part, choice: null });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CheckList part={part} />
      <CheckBadge />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  checkStudy.mockReset();
});

describe("the check list", () => {
  it("says that the study is ready, with its warnings", async () => {
    answer(LONELY);
    show();
    expect(await screen.findByText("L'étude est prête.")).toBeVisible();
    expect(line("Efforts")).toHaveTextContent(/à vérifier.*efforts accidentels/);
    expect(readyLines()).toBe("Prêt : Fixations, Masse visée, Zones"); // a single line, for all that is ready
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByRole("img", { name: "L'étude est prête." })).toBeVisible();
  });

  it("leads to what must be corrected", async () => {
    answer(check("no_support"), check("load_case_empty", { elements: ["case"] }), LONELY);
    show({});
    expect(await screen.findByText("2 points à corriger")).toBeVisible();
    expect(line("Fixations")).toHaveTextContent("à corriger");
    expect(readyLines()).toBe("Prêt : Masse visée, Zones");
    await userEvent.click(screen.getByRole("button", { name: /Aucune fixation/ }));
    expect(useStudyStore.getState().tool).toMatchObject({ kind: "support", id: null });
    await userEvent.click(screen.getByRole("button", { name: /Cas 1 n'a aucun effort/ }));
    expect(useStudyStore.getState()).toMatchObject({ tool: { kind: "load", id: null }, shownCaseId: "case" });
    await userEvent.click(screen.getByRole("button", { name: /Un seul cas de charge/ }));
    expect(useStudyStore.getState().tool).toMatchObject({ kind: "load_case", id: null });
  });

  it("opens the element at fault, or its field", async () => {
    answer(
      check("face_missing", { elements: ["wall"] }),
      check("preserved_too_heavy", { params: { preserved_mm3: 2000, target_mm3: 1000 } }),
    );
    show();
    await userEvent.click(await screen.findByRole("button", { name: /Fixation 1 désigne une face/ }));
    expect(useStudyStore.getState().tool).toMatchObject({ id: "wall" });
    await userEvent.click(screen.getByRole("button", { name: /pèsent 2,48 g.*de 1,24 g/ }));
    expect(useStudyStore.getState()).toMatchObject({ tool: null, wanted: "target_mass" });
  });

  it("follows each change, and keeps the previous list meanwhile", async () => {
    answer();
    show();
    await screen.findByText("L'étude est prête.");
    answer(check("no_support"));
    act(() => changeStudy((study) => withoutElement(study, "wall")));
    expect(summary()).toHaveTextContent("Contrôle en cours…");
    expect(readyLines()).toBe("Prêt : Fixations, Efforts, Masse visée, Zones");
    expect(await screen.findByText("1 point à corriger")).toBeVisible();
    expect(readyLines()).toBe("Prêt : Efforts, Masse visée, Zones");
    expect(checkStudy).toHaveBeenCalledTimes(2); // for two places that show it
    expect(checkStudy.mock.lastCall?.[1]).toEqual(currentStudy());
  });

  it("says nothing more about an element as soon as it is deleted", async () => {
    answer(check("load_on_support", { elements: ["weight", "wall"], is_blocking: false }), check("part_free", { elements: ["wall"] }));
    show();
    expect(await screen.findByText(/Effort 1 agit sur une face de Fixation 1/)).toBeVisible();
    answer(check("no_support"));
    act(() => changeStudy((study) => withoutElement(study, "wall")));
    expect(summary()).toHaveTextContent("Contrôle en cours…");
    expect(screen.queryByText(/agit sur une face|n'est pas tenue/)).toBeNull();
    expect(await screen.findByText(/Aucune fixation/)).toBeVisible();
  });

  it("never says of a study what is wrong with another", async () => {
    answer(check("face_missing", { elements: ["wall"] }));
    show();
    await screen.findByText("1 point à corriger");
    answer(LONELY);
    act(() => addStudy(currentStudy().material));
    expect(summary()).toHaveTextContent("Contrôle en cours…");
    expect(screen.queryByText(/désigne une face/)).toBeNull();
    expect(await screen.findByText("L'étude est prête.")).toBeVisible();
    act(() => showStudy(simpleStudy.id));
    expect(await screen.findByText("1 point à corriger")).toBeVisible(); // its answer is still known
    expect(checkStudy).toHaveBeenCalledTimes(2);
  });

  it("only sends the last of several changes", async () => {
    answer();
    show();
    await screen.findByText("L'étude est prête.");
    for (const percent of [40, 50, 60]) act(() => changeStudy((study) => ({ ...study, target_mass_percent: percent })));
    await waitFor(() => expect(checkStudy).toHaveBeenCalledTimes(2));
    expect(checkStudy.mock.lastCall?.[1].target_mass_percent).toBe(60);
  });

  it("offers to try again after a failure", async () => {
    checkStudy.mockRejectedValue(new ApiError("worker_crashed"));
    show();
    expect(await screen.findByRole("alert")).toHaveTextContent("L'étude n'a pas pu être contrôlée.");
    answer();
    await userEvent.click(screen.getByRole("button", { name: "Contrôler de nouveau" }));
    expect(await screen.findByText("L'étude est prête.")).toBeVisible();
  });

  it("stays there when the engine stops, and says that it is old", async () => {
    answer(LONELY);
    show();
    await screen.findByText("L'étude est prête.");
    act(() => useEngine.setState({ status: "lost" }));
    expect(screen.getByText(/date d'avant son arrêt/)).toBeVisible();
    expect(readyLines()).toContain("Fixations");
  });
});
