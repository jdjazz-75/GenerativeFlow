import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "@/i18n";
import { api, ApiError } from "@/lib/api/client";
import openapi from "@/lib/api/openapi.json";
import { useEngine } from "@/lib/engine/engineStore";
import { useProjectActions } from "@/lib/project/actionStore";
import { useProject } from "@/lib/project/projectStore";
import { openedProject } from "@/test/projects";

import { ActionNotice } from "./ActionNotice";
import { NOTE_LENGTH, NoteField } from "./NoteField";
import { ProjectMenu } from "./ProjectMenu";
import { SaveStatus } from "./SaveStatus";

beforeEach(() => {
  vi.restoreAllMocks();
  useProject.setState({ ...useProject.getInitialState(), opened: openedProject }, true);
  useProjectActions.setState(useProjectActions.getInitialState(), true);
  useEngine.setState({ ...useEngine.getInitialState(), status: "ready" }, true);
});

const failSaving = () =>
  act(() =>
    useProject.setState({ unsaved: true, saveError: new ApiError("project_folder_missing", { name: "Équerre" }) }),
  );

describe("the save status", () => {
  it("follows each change to the disk", () => {
    render(<SaveStatus />);
    expect(screen.getByText("Enregistré")).toBeVisible();
    act(() => useProject.getState().change({ note: "garage" }));
    expect(screen.getByText("Enregistrement…")).toBeVisible();
    act(() => useProject.setState({ unsaved: false }));
    expect(screen.getByText("Enregistré")).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("gives the reason of a failure", () => {
    render(<SaveStatus />);
    failSaving();
    expect(screen.getByRole("alert")).toHaveTextContent(/^Non enregistré : Le dossier du projet « Équerre » a disparu/);
  });

  it("is not there without a project", () => {
    useProject.setState({ opened: null });
    const { container } = render(<SaveStatus />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("the note of the project", () => {
  const field = () => screen.getByRole("textbox", { name: "Note du projet" });

  it("is written in the open project", async () => {
    render(<NoteField />);
    await userEvent.type(field(), "Support du garage");
    expect(useProject.getState()).toMatchObject({
      opened: { content: { note: "Support du garage", studies: openedProject.content.studies } },
      unsaved: true,
    });
  });

  it("cannot be written while the engine is stopped, and says why", async () => {
    useEngine.setState({ status: "lost" });
    render(<NoteField />);
    await userEvent.type(field(), "lost words");
    expect(field()).toHaveValue("");
    expect(field()).toHaveAccessibleDescription(/start\.bat/);
  });

  it("has the same limit as in the engine", () => {
    expect(openapi.components.schemas.ProjectContent.properties.note.maxLength).toBe(NOTE_LENGTH);
  });
});

describe("the project menu", () => {
  const button = () => screen.getByRole("button", { name: "Projet" });
  const open = () => userEvent.click(button());

  it("names the open project, and goes back to the home screen", async () => {
    const close = vi.spyOn(api, "closeProject").mockResolvedValue(undefined);
    vi.spyOn(api, "readProject").mockResolvedValue(null);
    render(<ProjectMenu />);
    expect(screen.getByText("Équerre")).toBeVisible();
    await open();
    await userEvent.click(screen.getByRole("menuitem", { name: "Revenir à l'accueil" }));
    expect(close).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("closes with a second click, or with Escape", async () => {
    render(<ProjectMenu />);
    await open();
    expect(screen.getByRole("menu")).toBeVisible();
    await open();
    expect(screen.queryByRole("menu")).toBeNull();
    await open();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(button()).toHaveFocus();
  });

  it("does not leave the project during a job", async () => {
    const close = vi.spyOn(api, "closeProject");
    useEngine.setState({
      job: { id: "1", kind: "import_step", status: "running", progress: 0, stage: null, result: null, error: null },
    });
    render(<ProjectMenu />);
    await open();
    const item = screen.getByRole("menuitem", { name: /Revenir à l'accueil/ });
    expect(item).toHaveTextContent("déjà en cours");
    await userEvent.click(item);
    expect(close).not.toHaveBeenCalled();
  });

  it("offers a way out of a project that can no longer be saved", async () => {
    const close = vi.spyOn(api, "closeProject").mockResolvedValue(undefined);
    vi.spyOn(api, "readProject").mockResolvedValue(null);
    vi.spyOn(api, "saveContent").mockRejectedValue(new ApiError("project_folder_missing", { name: "Équerre" }));
    render(
      <>
        <ProjectMenu />
        <ActionNotice />
      </>,
    );
    failSaving();
    await open();
    await userEvent.click(screen.getByRole("menuitem", { name: "Revenir à l'accueil" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Le projet est resté ouvert");
    expect(close).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Fermer sans enregistrer" }));
    expect(close).toHaveBeenCalledOnce();
    expect(useProject.getState().opened).toBeNull();
  });
});
