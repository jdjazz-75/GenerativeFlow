import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import { api, ApiError, type Job, type ProjectList } from "@/lib/api/client";
import { useEngine } from "@/lib/engine/engineStore";
import { useImports } from "@/lib/model/importStore";
import { useProjectActions } from "@/lib/project/actionStore";
import { projectList, summary } from "@/test/projects";

import { ActionNotice } from "./ActionNotice";
import { Home } from "./Home";

const job: Job = {
  id: "1",
  kind: "open_project",
  status: "queued",
  progress: 0,
  stage: null,
  result: null,
  error: null,
};

const openProject = vi.spyOn(api, "openProject");
const showProjectFolder = vi.spyOn(api, "showProjectFolder");
const listProjects = vi.spyOn(api, "listProjects");

beforeEach(() => {
  openProject.mockReset().mockResolvedValue(job);
  showProjectFolder.mockReset().mockResolvedValue(undefined);
  useImports.setState(useImports.getInitialState(), true);
  useProjectActions.setState(useProjectActions.getInitialState(), true);
  useEngine.setState({ ...useEngine.getInitialState(), status: "ready", instanceId: "a", projectRevision: 1 });
});

const onLocation = vi.fn();

async function show(list: ProjectList) {
  listProjects.mockReset().mockResolvedValue(list);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Home importButton={<button>Importer un STEP</button>} onLocation={onLocation} />
      <ActionNotice />
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "Projets" });
}

const cards = () => screen.getAllByRole("listitem");
const card = (name: string) => screen.getByRole("button", { name: `Ouvrir ${name}` });

describe("the home screen", () => {
  it("explains how to begin when there is no project", async () => {
    await show(projectList());
    expect(screen.getByText("Aucun projet pour l'instant")).toBeVisible();
    expect(screen.getByText(/Exportez une pièce de Fusion/)).toBeVisible();
    expect(screen.getAllByRole("button", { name: "Importer un STEP" })).toHaveLength(1);
    expect(screen.queryByRole("listitem")).toBeNull();
  });

  it("shows the picture of each part, and an icon when there is none that can be read", async () => {
    await show(projectList(summary("Équerre & co", { thumbnail: "12" }), summary("Bride")));
    const picture = card("Équerre & co").querySelector("img");
    expect(picture).toHaveAttribute("src", "/api/projects/thumbnail?name=%C3%89querre+%26+co&version=12");
    expect(card("Bride").querySelector("img")).toBeNull();
    expect(card("Bride").querySelector("svg")).toBeVisible();
    if (picture) fireEvent.error(picture);
    expect(card("Équerre & co").querySelector("img")).toBeNull();
    expect(card("Équerre & co").querySelector("svg")).toBeVisible();
  });

  it("lists the projects as the engine sorts them, and opens one with a click", async () => {
    await show(projectList(summary("Équerre", { note: "Pour le garage" }), summary("Bride")));
    expect(cards()).toHaveLength(2);
    expect(cards()[0]).toHaveTextContent(/Équerre30 déc\. 2026, \d\d:00Pour le garage/);
    expect(cards()[1]).toHaveTextContent("Bride");
    expect(screen.getAllByRole("button", { name: "Importer un STEP" })).toHaveLength(1);
    await userEvent.click(card("Équerre"));
    expect(openProject).toHaveBeenCalledExactlyOnceWith("Équerre");
  });

  it.each([
    ["unreadable", false, /endommagé.*project\.json/, /project\.previous\.json/],
    ["part_missing", true, /endommagé.*model\.step/, /project\.previous\.json/],
    ["too_recent", true, /Mettez l'application à jour/, /endommagé/],
  ] as const)("explains a project that is %s, which cannot be opened", async (state, has_previous, reason, other) => {
    await show(projectList(summary("Bride", { state, has_previous }), summary("Équerre")));
    const [damaged] = cards();
    if (!damaged) throw new Error("no card");
    expect(damaged).toHaveTextContent(reason);
    expect(damaged).not.toHaveTextContent(other);
    expect(screen.queryByRole("button", { name: "Ouvrir Bride" })).toBeNull();
    await userEvent.click(within(damaged).getByRole("button", { name: "Ouvrir le dossier du projet" }));
    expect(showProjectFolder).toHaveBeenCalledExactlyOnceWith("Bride");
    await userEvent.click(card("Équerre"));
    expect(openProject).toHaveBeenCalledOnce();
  });

  it("says when the previous save can be used", async () => {
    await show(projectList(summary("Bride", { state: "unreadable", has_previous: true })));
    expect(cards()[0]).toHaveTextContent("remplacez-le par project.previous.json");
    expect(cards()[0]).not.toHaveTextContent("model.step");
  });

  it("says how to start again from the part when there is no previous save", async () => {
    await show(projectList(summary("Bride", { state: "unreadable", has_previous: false })));
    expect(cards()[0]).toHaveTextContent(/importez le fichier model\.step de son dossier/);
  });

  it("explains a projects folder that cannot be reached", async () => {
    await show({ ...projectList(), problem: "projects_folder_unavailable" });
    expect(screen.getByRole("alert")).toHaveTextContent(/GenerativeFlow, est inaccessible/);
    await userEvent.click(screen.getByRole("button", { name: "Emplacement des projets…" }));
    expect(onLocation).toHaveBeenCalledOnce();
    expect(screen.queryByText("Aucun projet pour l'instant")).toBeNull();
  });

  it.each([
    ["a job runs", { job: { ...job, status: "running" } }, "déjà en cours"],
    ["the engine is lost", { status: "lost" }, "start.bat"],
  ] as const)("does not open anything while %s, and says why", async (_, state, reason) => {
    await show(projectList(summary("Équerre")));
    act(() => useEngine.setState(state as Partial<ReturnType<typeof useEngine.getState>>));
    expect(card("Équerre")).toHaveAttribute("aria-disabled", "true");
    await userEvent.hover(card("Équerre"));
    expect(screen.getByRole("tooltip")).toHaveTextContent(reason);
    await userEvent.click(card("Équerre"));
    expect(openProject).not.toHaveBeenCalled();
  });

  it("opens the folder of the projects, and says when Windows cannot", async () => {
    await show(projectList(summary("Équerre")));
    showProjectFolder.mockRejectedValueOnce(new ApiError("projects_folder_unavailable", { folder: "D:\\" }));
    await userEvent.click(screen.getByRole("button", { name: "Ouvrir le dossier des projets" }));
    expect(showProjectFolder).toHaveBeenCalledExactlyOnceWith(null);
    expect(screen.getByRole("alert")).toHaveTextContent("D:\\, est inaccessible");
  });

  it("looks at the folder again when the user comes back from the explorer", async () => {
    await show(projectList(summary("Équerre")));
    listProjects.mockResolvedValue(projectList(summary("Équerre - Copie"), summary("Équerre")));
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(await screen.findByRole("button", { name: "Ouvrir Équerre - Copie" })).toBeVisible();
  });
});
