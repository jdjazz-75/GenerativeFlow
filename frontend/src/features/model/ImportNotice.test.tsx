import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import { api, ApiError, type Job } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useImports } from "@/lib/model/importStore";

import { ImportNotice } from "./ImportNotice";

const running: Job = {
  id: "1",
  kind: "import_step",
  status: "running",
  progress: 0.1,
  stage: "reading",
  result: null,
  error: null,
};
const failed: Job = { ...running, status: "failed", error: { code: "step_unreadable", params: {} } };

const onLocation = vi.fn();
const receive = (job: Job) => act(() => useEngine.setState({ job }));
const sendAnother = () => act(() => useImports.getState().importFiles([new File(["content"], "other.step")]));
const close = () => userEvent.click(screen.getByRole("button", { name: "Fermer" }));

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(api, "importFile").mockRejectedValue(new ApiError("job_busy"));
  useImports.setState(useImports.getInitialState());
  useEngine.setState({ ...useEngine.getInitialState(), job: running });
  render(<ImportNotice onLocation={onLocation} />);
});

describe("the message about an import", () => {
  it("says why it failed, until it is closed", async () => {
    expect(screen.queryByRole("alert")).toBeNull();
    receive(failed);
    expect(screen.getByRole("alert")).toHaveTextContent("illisible");
    await close();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("gives this reason even when another file was refused in the meantime", async () => {
    await sendAnother();
    expect(screen.getByRole("alert")).toHaveTextContent("déjà en cours");
    receive(failed); // the refusal is not true any more
    expect(screen.getByRole("alert")).toHaveTextContent("illisible");
    await close();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("gives it too when the refusal was closed before", async () => {
    await sendAnother();
    await close();
    expect(screen.queryByRole("alert")).toBeNull();
    receive(failed);
    expect(screen.getByRole("alert")).toHaveTextContent("illisible");
  });

  it("does not come back to a failure that is already known", async () => {
    receive(failed);
    await sendAnother();
    expect(screen.getByRole("alert")).toHaveTextContent("déjà en cours");
  });

  it("offers another place when the project cannot be kept in this one", async () => {
    receive(failed);
    expect(screen.queryByRole("button", { name: "Emplacement des projets…" })).toBeNull();
    const error = { code: "projects_folder_protected", params: { folder: "D:\\Documents" } } as const;
    receive({ ...failed, id: "2", error });
    expect(screen.getByRole("alert")).toHaveTextContent(/Windows empêche.*D:\\Documents/);
    await userEvent.click(screen.getByRole("button", { name: "Emplacement des projets…" }));
    expect(onLocation).toHaveBeenCalledOnce();
  });

  it("explains a project whose part cannot be read any more", () => {
    receive({ ...failed, id: "2", kind: "open_project" });
    expect(screen.getByRole("alert")).toHaveTextContent("Le projet n'a pas été ouvert");
    expect(screen.getByRole("alert")).toHaveTextContent("model.step");
    expect(screen.getByRole("alert")).not.toHaveTextContent("Exportez");
  });

  it("does not mistake the refusal of an opening for the one of an import", async () => {
    vi.spyOn(api, "openProject").mockRejectedValue(new ApiError("project_not_found", { name: "Équerre" }));
    await act(() => useImports.getState().openProject("Équerre"));
    expect(screen.getByRole("alert")).toHaveTextContent("Le projet n'a pas été ouvert");
    expect(screen.getByRole("alert")).toHaveTextContent("« Équerre » n'est plus dans le dossier");
    await sendAnother();
    expect(screen.getByRole("alert")).toHaveTextContent("Le fichier n'a pas été importé");
  });
});
