import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import { api, ApiError, type Job } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { mayInterrupt, useInterruption } from "@/lib/engine/interruption";

import { InterruptNotice } from "./InterruptNotice";

const running: Job = {
  id: "1",
  kind: "analyse",
  status: "running",
  progress: 0.4,
  stage: "solving",
  result: null,
  error: null,
};
const cancel = vi.spyOn(api, "cancelJob");
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
let goesOn: boolean | undefined;

const ask = (action: Parameters<typeof mayInterrupt>[0]) =>
  act(() => {
    void mayInterrupt(action).then((answer) => (goesOn = answer));
  });

beforeEach(() => {
  goesOn = undefined;
  cancel.mockReset().mockResolvedValue({ ...running, status: "cancelling" });
  useEngine.setState({ ...useEngine.getInitialState(), status: "ready", instanceId: "a", job: running });
  useInterruption.setState(useInterruption.getInitialState(), true);
  render(<InterruptNotice />);
});

describe("the question asked before an analysis is stopped", () => {
  it("is only there when something would stop it", () => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says what is lost, and keeps the analysis when the user prefers it", async () => {
    ask("close");
    expect(screen.getByRole("alert")).toHaveTextContent("Arrêter l'analyse en cours ?");
    expect(screen.getByRole("alert")).toHaveTextContent("Fermer le projet l'arrête avant la fin");
    await press("Continuer l'analyse");
    expect(goesOn).toBe(false);
    expect(cancel).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("names the action itself, then waits until the analysis has stopped", async () => {
    ask("import");
    await press("Arrêter et importer");
    expect(screen.getByRole("alert")).toHaveTextContent("L'analyse s'arrête.");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(goesOn).toBeUndefined();
    act(() => useEngine.setState({ job: { ...running, status: "cancelled" } }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await vi.waitFor(() => expect(goesOn).toBe(true));
  });

  it("explains a failure, and can be tried again", async () => {
    cancel.mockRejectedValueOnce(new ApiError("engine_unreachable"));
    ask("unit");
    await press("Arrêter et corriger l'unité");
    expect(screen.getByRole("alert")).toHaveTextContent("Le moteur ne répond pas");
    await press("Arrêter et corriger l'unité");
    expect(cancel).toHaveBeenCalledTimes(2);
  });
});
