import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import { api, ApiError, type Job } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useImports } from "@/lib/model/importStore";
import { useProjectActions } from "@/lib/project/actionStore";
import { useProject } from "@/lib/project/projectStore";
import { openedProject, summary } from "@/test/projects";

import { ActionNotice } from "./ActionNotice";
import { ProjectCard } from "./ProjectCard";
import { ProjectMenu } from "./ProjectMenu";

const rename = vi.spyOn(api, "renameProject");
const duplicate = vi.spyOn(api, "duplicateProject");
const remove = vi.spyOn(api, "deleteProject");
const openProject = vi.spyOn(api, "openProject");

beforeEach(() => {
  for (const mock of [rename, remove]) mock.mockReset().mockResolvedValue(undefined);
  duplicate.mockReset().mockResolvedValue({ name: "Équerre (2)" });
  openProject.mockReset();
  vi.spyOn(api, "readProject").mockImplementation(() => Promise.resolve(useProject.getState().opened ?? null));
  useImports.setState(useImports.getInitialState(), true);
  useProjectActions.setState(useProjectActions.getInitialState(), true);
  useProject.setState(useProject.getInitialState(), true);
  useEngine.setState({ ...useEngine.getInitialState(), status: "ready", instanceId: "a" });
});

const show = (content: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      {content}
      <ActionNotice />
    </QueryClientProvider>,
  );
const showCard = (changes = {}) => show(<ProjectCard project={summary("Équerre", changes)} />);
const showMenu = () => {
  useProject.setState({ opened: openedProject });
  show(<ProjectMenu />);
};
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const item = (name: string) => screen.getByRole("menuitem", { name: new RegExp(`^${name}`) });
const choose = async (name: string, from = "Actions pour Équerre") => {
  await press(from);
  await userEvent.click(item(name));
};
const field = () => screen.getByRole("textbox", { name: "Nom du projet" });

describe("renaming a project", () => {
  it("starts from the current name, entirely selected, and Enter accepts the new one", async () => {
    showCard();
    await choose("Renommer");
    expect(screen.getByRole("dialog", { name: "Renommer « Équerre »" })).toBeVisible();
    expect(field()).toHaveValue("Équerre");
    await userEvent.keyboard("Support mural{Enter}");
    expect(rename).toHaveBeenCalledExactlyOnceWith("Équerre", "Support mural");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(openProject).not.toHaveBeenCalled();
  });

  it("gives the reason of a refusal beside the name, which stays as it was typed", async () => {
    rename.mockRejectedValueOnce(new ApiError("name_character", { character: "/" }));
    showCard();
    await choose("Renommer");
    await userEvent.keyboard("a/b{Enter}");
    expect(field()).toHaveValue("a/b");
    expect(field()).toBeInvalid();
    expect(field()).toHaveAccessibleDescription("Le caractère « / » est interdit dans un nom de dossier. Retirez-le.");
    await userEvent.type(field(), "c");
    expect(field()).not.toBeInvalid();
    await press("OK");
    expect(rename).toHaveBeenLastCalledWith("Équerre", "a/bc");
  });

  it("asks nothing when the name is the same, or when the user gives up", async () => {
    showCard();
    await choose("Renommer");
    await press("OK");
    expect(screen.queryByRole("dialog")).toBeNull();
    await choose("Renommer");
    await userEvent.keyboard("autre{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await choose("Renommer");
    expect(field()).toHaveValue("Équerre");
    await press("Annuler");
    expect(rename).not.toHaveBeenCalled();
  });
});

describe("deleting a project", () => {
  it("is confirmed by naming it, and says where it goes", async () => {
    showCard();
    await choose("Supprimer");
    const dialog = screen.getByRole("dialog", { name: "Supprimer « Équerre » ?" });
    expect(dialog).toHaveTextContent("corbeille de Windows");
    expect(dialog).not.toHaveTextContent("ouvert");
    await userEvent.keyboard("{Enter}"); // too easy to press by mistake
    expect(remove).not.toHaveBeenCalled();
    await press("Annuler");
    expect(screen.queryByRole("dialog")).toBeNull();
    await choose("Supprimer");
    await press("Supprimer");
    expect(remove).toHaveBeenCalledExactlyOnceWith("Équerre");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("stays there with the reason when it is refused", async () => {
    remove.mockRejectedValueOnce(new ApiError("recycle_bin_unavailable", { name: "Équerre" }));
    showCard();
    await choose("Supprimer");
    await press("Supprimer");
    expect(screen.getByRole("dialog")).toContainElement(screen.getByRole("alert"));
    expect(screen.getByRole("alert")).toHaveTextContent("perdu pour de bon");
  });

  it("says that the open project will be closed", async () => {
    showMenu();
    await choose("Supprimer", "Projet");
    expect(screen.getByRole("dialog")).toHaveTextContent("Il est ouvert : il sera enregistré, puis fermé.");
  });
});

describe("duplicating a project", () => {
  it("says where the copy of the open one is", async () => {
    showMenu();
    await choose("Dupliquer", "Projet");
    expect(duplicate).toHaveBeenCalledExactlyOnceWith("Équerre");
    expect(screen.getByRole("status")).toHaveTextContent("Copie créée : Équerre (2)");
    await press("Fermer");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it.each([null, { ...openedProject, id: "another" }])("says no more about it once the project is left", async (next) => {
    showMenu();
    await choose("Dupliquer", "Projet");
    expect(screen.getByRole("status")).toBeVisible();
    act(() => useProject.setState({ opened: next }));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("is not offered for a damaged project, which can still be renamed and deleted", async () => {
    showCard({ state: "unreadable" });
    await press("Actions pour Équerre");
    expect(item("Dupliquer")).toHaveAttribute("aria-disabled", "true");
    expect(item("Dupliquer")).toHaveTextContent("illisible");
    await userEvent.click(item("Dupliquer"));
    expect(duplicate).not.toHaveBeenCalled();
    expect(item("Renommer")).toHaveAttribute("aria-disabled", "false");
    expect(item("Supprimer")).toHaveAttribute("aria-disabled", "false");
  });

  it("tells a failure", async () => {
    duplicate.mockRejectedValueOnce(new ApiError("disk_full"));
    showCard();
    await choose("Dupliquer");
    expect(screen.getByRole("alert")).toHaveTextContent(/n'a pas été dupliqué.*disque est plein/);
  });
});

describe("the actions of a project", () => {
  const job = { id: "1", kind: "import_step", status: "running" } as Job;

  it("cannot move it during a job, and say why", async () => {
    showCard();
    act(() => useEngine.setState({ job }));
    await press("Actions pour Équerre");
    for (const name of ["Renommer", "Supprimer"]) {
      expect(item(name)).toHaveAttribute("aria-disabled", "true");
      expect(item(name)).toHaveTextContent("déjà en cours");
    }
    expect(item("Dupliquer")).toHaveAttribute("aria-disabled", "false");
  });

  it("need the engine", async () => {
    showMenu();
    act(() => useEngine.setState({ status: "lost" }));
    await press("Projet");
    for (const entry of screen.getAllByRole("menuitem")) expect(entry).toHaveTextContent("start.bat");
  });
});
