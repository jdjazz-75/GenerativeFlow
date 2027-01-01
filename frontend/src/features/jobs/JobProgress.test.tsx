import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import { api, type Job } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";

import { JobProgress } from "./JobProgress";
import { TestEngineButton } from "./TestEngineButton";

const running: Job = {
  id: "1",
  kind: "demo",
  status: "running",
  progress: 0.426,
  stage: "counting",
  result: null,
  error: null,
};

function show(state: Partial<ReturnType<typeof useEngine.getState>>) {
  act(() => useEngine.setState({ status: "ready", instanceId: "a", ...state }));
}

beforeEach(() => {
  vi.restoreAllMocks();
  useEngine.setState(useEngine.getInitialState());
  render(
    <QueryClientProvider client={new QueryClient()}>
      <JobProgress />
      <TestEngineButton />
    </QueryClientProvider>,
  );
});

const cancelButton = () => screen.getByRole("button", { name: "Annuler" });
const testButton = () => screen.getByRole("button", { name: "Tester le moteur" });

describe("job progress", () => {
  it("leaves the reason of a failed import to the message over the 3D view", () => {
    const job: Job = { ...running, kind: "import_step", stage: null };
    show({ job: { ...job, status: "failed", error: { code: "step_unreadable", params: {} } } });
    expect(screen.getByRole("alert")).toHaveTextContent(/^Import · Échec$/);
    show({ job: { ...job, status: "succeeded" } });
    expect(screen.queryByText(/Import/)).toBeNull();
  });

  it("shows nothing without a job", () => {
    show({});
    expect(screen.queryByText(/Test du moteur/)).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows how far a running job is, and cancels it", async () => {
    const cancelJob = vi.spyOn(api, "cancelJob").mockResolvedValue({ ...running, status: "cancelling" });
    show({ job: running });
    expect(screen.getByRole("progressbar", { name: "Test du moteur" })).toHaveAttribute("aria-valuenow", "43");
    expect(screen.getByText(/Compte à rebours/)).toBeVisible();
    await userEvent.click(cancelButton());
    expect(cancelJob).toHaveBeenCalledExactlyOnceWith("1");
  });

  it("does not cancel twice", async () => {
    const cancelJob = vi.spyOn(api, "cancelJob");
    show({ job: { ...running, status: "cancelling" } });
    expect(screen.getByText(/Annulation en cours/)).toBeVisible();
    await userEvent.click(cancelButton());
    expect(cancelJob).not.toHaveBeenCalled();
  });

  it.each([
    ["succeeded", "Terminé"],
    ["cancelled", "Annulé"],
  ] as const)("announces a %s job without any error, until it is closed", async (status, text) => {
    show({ job: { ...running, status, stage: null } });
    expect(screen.getByRole("status")).toHaveTextContent(text);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByText(new RegExp(text))).toBeNull();
    show({ job: { ...running, id: "2" } });
    expect(screen.getByRole("progressbar")).toBeVisible();
  });

  it("explains a failure", () => {
    show({ job: { ...running, status: "failed", stage: null, error: { code: "worker_crashed", params: {} } } });
    expect(screen.getByRole("alert")).toHaveTextContent("Le calcul s'est arrêté brutalement");
  });

  it("names the reference case that went wrong, not its code, and says what to do", () => {
    const error = { code: "verification_failed", params: { case: "hole_stress" } } as const;
    show({ job: { ...running, kind: "verify", status: "failed", stage: null, error } });
    expect(screen.getByRole("alert")).toHaveTextContent("a échoué sur le cas « Contrainte au bord d'un trou »");
    expect(screen.getByRole("alert")).toHaveTextContent("effacez le dossier backend\\.venv, puis lancez install.bat");
  });

  it("does not pretend to follow a job when the engine is lost", async () => {
    const cancelJob = vi.spyOn(api, "cancelJob");
    show({ job: running, status: "lost" });
    expect(screen.getByText(/Suivi interrompu/)).toBeVisible();
    expect(screen.queryByRole("progressbar")).toBeNull();
    await userEvent.hover(cancelButton());
    expect(screen.getByRole("tooltip")).toHaveTextContent("start.bat");
    await userEvent.click(cancelButton());
    expect(cancelJob).not.toHaveBeenCalled();
  });

  it("says that a job was lost, until it is closed", async () => {
    show({ job: null, jobWasLost: true });
    expect(screen.getByRole("alert")).toHaveTextContent("Relancez-le");
    await userEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("engine test button", () => {
  it("starts the demonstration", async () => {
    const startJob = vi.spyOn(api, "startJob").mockResolvedValue({ ...running, status: "queued" });
    show({});
    await userEvent.click(testButton());
    expect(startJob).toHaveBeenCalledExactlyOnceWith("demo");
  });

  it.each([
    ["a job runs", { job: running }, "déjà en cours"],
    ["the engine is lost", { status: "lost" }, "start.bat"],
  ] as const)("is blocked with its reason when %s", async (_, state, reason) => {
    const startJob = vi.spyOn(api, "startJob");
    show(state);
    expect(testButton()).toHaveAttribute("aria-disabled", "true");
    await userEvent.hover(testButton());
    expect(screen.getByRole("tooltip")).toHaveTextContent(reason);
    await userEvent.click(testButton());
    expect(startJob).not.toHaveBeenCalled();
  });
});
