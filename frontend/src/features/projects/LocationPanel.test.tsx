import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import { api, ApiError, type ProjectList } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useImports } from "@/lib/model/importStore";
import { useProject } from "@/lib/project/projectStore";
import { openedProject, projectList } from "@/test/projects";

import { LocationPanel } from "./LocationPanel";

const moveProjects = vi.spyOn(api, "moveProjects");
const saveContent = vi.spyOn(api, "saveContent");
const listProjects = vi.spyOn(api, "listProjects");
vi.spyOn(api, "readProject").mockResolvedValue(null);

beforeEach(() => {
  moveProjects.mockReset().mockResolvedValue(undefined);
  saveContent.mockReset();
  useProject.setState({ opened: null, unsaved: false, saveError: null });
  useEngine.setState({ ...useEngine.getInitialState(), status: "ready", instanceId: "a", projectRevision: 1 });
});

async function show(changes: Partial<ProjectList> = {}) {
  listProjects.mockReset().mockResolvedValue({ ...projectList(), ...changes });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LocationPanel onClose={vi.fn()} />
    </QueryClientProvider>,
  );
  await screen.findByText(/^D:/);
}

const field = () => screen.getByRole("textbox", { name: "Autre dossier" });
const use = () => screen.getByRole("button", { name: "Utiliser ce dossier" });
const backToDefault = () => screen.queryByRole("button", { name: "Revenir à l'emplacement par défaut" });

describe("the place of the projects", () => {
  it("shows the current one, and says that the projects do not move", async () => {
    await show();
    expect(screen.getByText("D:\\Documents\\GenerativeFlow")).toBeVisible();
    expect(screen.getByText(/emplacement par défaut/)).toBeVisible();
    expect(screen.getByText(/ne sont ni déplacés ni modifiés/)).toBeVisible();
    expect(screen.queryByText(/enregistré puis fermé/)).toBeNull();
    expect(backToDefault()).toBeNull();
  });

  it("uses another folder, with the button or with Enter", async () => {
    useImports.setState({ refusal: new ApiError("projects_folder_protected", { folder: "D:\\" }) });
    await show();
    await userEvent.type(field(), "E:\\Projets 3D");
    await userEvent.click(use());
    expect(moveProjects).toHaveBeenLastCalledWith("E:\\Projets 3D");
    expect(await screen.findByRole("status")).toHaveTextContent("Emplacement changé");
    expect(field()).toHaveValue("");
    expect(useImports.getState().refusal).toBeNull(); // about the former place
    await userEvent.type(field(), "F:\\Pièces{Enter}");
    expect(moveProjects).toHaveBeenLastCalledWith("F:\\Pièces");
    expect(moveProjects).toHaveBeenCalledTimes(2);
  });

  it("goes back to the default one", async () => {
    await show({ folder: "D:\\Pièces", is_default_folder: false });
    const button = backToDefault();
    if (!button) throw new Error("no button");
    await userEvent.click(button);
    expect(moveProjects).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("says why a folder is refused, and keeps what was written", async () => {
    await show();
    moveProjects.mockRejectedValueOnce(new ApiError("projects_folder_protected", { folder: "E:\\a" }));
    await userEvent.type(field(), "E:\\a{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(/Windows empêche.*E:\\a/);
    expect(field()).toHaveValue("E:\\a");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("saves the open project first, and does not leave it when this fails", async () => {
    useProject.setState({ opened: openedProject, unsaved: true });
    await show();
    expect(screen.getByText(/enregistré puis fermé/)).toBeVisible();
    saveContent.mockRejectedValueOnce(new ApiError("disk_full"));
    await userEvent.type(field(), "E:\\a{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("disque est plein");
    expect(moveProjects).not.toHaveBeenCalled();

    saveContent.mockResolvedValueOnce({ ...openedProject, revision: 1 });
    await userEvent.click(use());
    expect(moveProjects).toHaveBeenCalledExactlyOnceWith("E:\\a");
    expect(saveContent.mock.invocationCallOrder.at(-1)).toBeLessThan(moveProjects.mock.invocationCallOrder[0] ?? 0);
  });

  it("waits for a folder, and for the end of a job, and says so", async () => {
    await show();
    expect(use()).toHaveAttribute("aria-disabled", "true");
    await userEvent.type(field(), "   {Enter}");
    await userEvent.hover(use());
    expect(screen.getByRole("tooltip")).toHaveTextContent("Collez d'abord");
    await userEvent.type(field(), "E:\\a");
    expect(use()).toHaveAttribute("aria-disabled", "false");
    act(() =>
      useEngine.setState({
        job: { id: "1", kind: "import_step", status: "running", progress: 0, stage: null, result: null, error: null },
      }),
    );
    expect(use()).toHaveAttribute("aria-disabled", "true");
    await userEvent.type(field(), "{Enter}");
    expect(moveProjects).not.toHaveBeenCalled();
  });
});
