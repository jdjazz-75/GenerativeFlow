import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import type { OpenProject } from "../src/lib/api/client";
import { expect, type RunningApp, test } from "./fixtures";
import { openStep, properties, viewer } from "./parts";

const bar = (page: Page) => page.getByRole("region", { name: "Application", exact: true });
const undo = (page: Page) => bar(page).getByRole("button", { name: "Annuler la modification" });
const redo = (page: Page) => bar(page).getByRole("button", { name: "Rétablir la modification" });
const material = (page: Page) => properties(page).getByRole("combobox", { name: "Matière de l'étude" });
const note = (page: Page) => page.getByRole("textbox", { name: "Note du projet" });
const usable = (button: ReturnType<typeof undo>, yes: boolean) =>
  expect(button).toHaveAttribute("aria-disabled", String(!yes));
const written = (app: RunningApp) =>
  (JSON.parse(readFileSync(join(app.projectsDir, "bracket", "project.json"), "utf-8")) as OpenProject["content"])
    .studies[0]?.material.name;

test("the changes of the study are undone and done again, and the result is saved", async ({ app, start, parts }) => {
  test.setTimeout(40_000);
  await expect(undo(start)).toHaveCount(0); // nothing to undo on the home screen
  await app.createProject(parts("bracket.step"));
  await usable(undo(start), false);
  await usable(redo(start), false);
  await undo(start).hover();
  await expect(start.getByRole("tooltip")).toContainText("Aucun changement de l'étude à annuler");

  await openStep(start, "Étude");
  await material(start).selectOption("PETG");
  await undo(start).click();
  await expect(material(start)).toHaveValue("PLA");
  await usable(undo(start), false);
  await redo(start).click();
  await expect(material(start)).toHaveValue("PETG");
  await expect.poll(() => written(app)).toBe("PETG");

  // The focus stays in the list that was just used: it is not a field that one types in.
  await material(start).focus();
  await start.keyboard.press("Control+z");
  await expect(material(start)).toHaveValue("PLA");
  await start.keyboard.press("Control+y");
  await expect(material(start)).toHaveValue("PETG");
  await start.keyboard.press("Control+z");
  await start.keyboard.press("Control+Shift+Z");
  await expect(material(start)).toHaveValue("PETG");
  await start.keyboard.press("Control+z");
  await expect.poll(() => written(app)).toBe("PLA");
  await material(start).selectOption("PETG");
  await usable(redo(start), false); // the new change took its place
  await expect.poll(() => written(app)).toBe("PETG");
  await undo(start).click();
  await expect.poll(() => written(app)).toBe("PLA");

  await app.restart();
  await start.getByRole("button", { name: "Ouvrir bracket", exact: true }).click({ timeout: 10_000 });
  await openStep(start, "Étude");
  await expect(material(start)).toHaveValue("PLA", { timeout: 15_000 });
  await usable(undo(start), false);
  await usable(redo(start), false);
});

test("the note and the study are never undone together", async ({ app, start, parts }) => {
  await app.createProject(parts("bracket.step"));
  await openStep(start, "Étude");
  await material(start).selectOption("PETG");
  await openStep(start, "Modèle");
  await note(start).click();
  await start.keyboard.type("garage");
  await start.keyboard.press("Control+z");
  await expect(note(start)).not.toHaveValue("garage");
  await usable(redo(start), false); // the material did not move
  await start.keyboard.press("Control+y");
  await expect(note(start)).toHaveValue("garage");

  await viewer(start).click({ position: { x: 5, y: 200 } });
  await expect(note(start)).not.toBeFocused();
  await start.keyboard.press("Control+z");
  await expect.poll(() => written(app)).toBe("PLA");
  await expect(note(start)).toHaveValue("garage");
  await start.keyboard.press("Control+z"); // nothing left: the browser must not take over
  await start.waitForTimeout(300);
  await expect(note(start)).toHaveValue("garage");
  await start.keyboard.press("Control+y");
  await expect(note(start)).toHaveValue("garage");
  await openStep(start, "Étude");
  await expect(material(start)).toHaveValue("PETG");
});

test("another tab that changes the study ends the history of this one", async ({ app, start, parts }) => {
  await app.createProject(parts("bracket.step"));
  await openStep(start, "Étude");
  await material(start).selectOption("PETG");
  await expect.poll(() => written(app)).toBe("PETG");
  const other = await start.context().newPage();
  await other.goto(app.url);
  await note(other).fill("depuis l'autre onglet", { timeout: 15_000 });
  await openStep(other, "Étude");
  await expect(material(other)).toHaveValue("PETG");
  await usable(undo(other), false);
  await openStep(start, "Modèle");
  await expect(note(start)).toHaveValue("depuis l'autre onglet");
  await usable(undo(start), true);
  await openStep(start, "Étude");

  await material(other).selectOption("PLA");
  await expect(material(start)).toHaveValue("PLA");
  await usable(undo(start), false);
  await undo(other).click();
  await expect(material(start)).toHaveValue("PETG");
});

test("the arrows and their help are in English too", async ({ app, start, parts }) => {
  await app.createProject(parts("bracket.step"));
  await start.getByRole("button", { name: "Passer en anglais" }).click();
  const tooltip = start.getByRole("tooltip");
  const undoIt = start.getByRole("button", { name: "Undo the change" });
  const redoIt = start.getByRole("button", { name: "Redo the change" });
  await undoIt.hover();
  await expect(tooltip).toContainText("No change of the study to undo.");
  await redoIt.hover();
  await expect(tooltip).toContainText("No change of the study to redo.");
  await openStep(start, "Study");
  await start.getByRole("combobox", { name: "Material of the study" }).selectOption("PETG");
  await undoIt.hover();
  await expect(tooltip).toHaveText("Undo the changeCtrl + Z");
  await undoIt.click();
  await redoIt.hover();
  await expect(tooltip).toHaveText("Redo the changeCtrl + Y");
});
