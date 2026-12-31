import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import type { Material } from "../src/lib/api/client";
import { expect, type RunningApp, test as base } from "./fixtures";
import { properties } from "./parts";

/** The home screen of an application that has no project, with the materials it comes with. */
const test = base.extend<{ start: Page }>({
  start: async ({ app, page }, use) => {
    app.forgetPreferences();
    app.forgetMaterials();
    await app.forgetProjects();
    await page.goto(app.url);
    await expect(page.getByRole("region", { name: "Accueil" })).toBeVisible();
    await use(page);
  },
});

const panel = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const library = (page: Page) => panel(page, "Matériaux");
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const choice = (page: Page) => properties(page).getByRole("combobox", { name: "Matière du projet" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const saved = (page: Page) => expect(panel(page, "État")).toContainText("Enregistré");
const openLibrary = async (page: Page) => {
  await button(page, "Réglages").click();
  await page.getByRole("menuitem", { name: "Matériaux…" }).click();
  await expect(library(page).getByRole("listitem").first()).toBeVisible();
};
const act = async (page: Page, name: string, action: string) => {
  await button(page, `Actions pour ${name}`).click();
  await page.getByRole("menuitem", { name: action }).click();
};
const usedMaterial = (app: RunningApp, project: string) => {
  const content = readFileSync(join(app.projectsDir, project, "project.json"), "utf-8");
  return (JSON.parse(content) as { study: { material: Material } }).study.material;
};

test("the PLA takes the values of a data sheet, and a project keeps its own until asked", async ({ app, start, parts }) => {
  test.setTimeout(40_000);
  await app.createProject(parts("bracket.step"));
  await expect(choice(start)).toHaveValue("PLA");
  await expect(properties(start)).toContainText("3 000 MPa");

  await openLibrary(start);
  await expect(library(start)).toContainText("indicatives");
  await expect(library(start).getByRole("listitem")).toHaveCount(2);
  await button(start, "Modifier PLA").click();
  const form = panel(start, "Modifier PLA");
  await field(start, "Module d'élasticité").fill("3");
  await expect(form).toContainText("S'il est donné en GPa");
  await field(start, "Coefficient de Poisson").fill("0,5");
  await start.keyboard.press("Enter");
  await expect(form).toContainText("moins de 0,5");
  await field(start, "Coefficient de Poisson").fill("0.36");
  await field(start, "Module d'élasticité").fill("3 100,5");
  await expect(form).not.toContainText("GPa");
  await start.keyboard.press("Enter");
  await expect(library(start).getByRole("listitem").first()).toContainText("modifiée");
  await expect(library(start).getByRole("listitem").first()).toContainText("3 100,5 MPa");
  await library(start).getByRole("button", { name: "Fermer" }).click();

  const difference = properties(start).getByRole("note");
  await expect(difference).toContainText("Module d'élasticité : 3 100,5 MPa");
  await expect(difference).toContainText("Coefficient de Poisson : 0,36");
  await expect(properties(start)).toContainText("3 000 MPa");
  expect(usedMaterial(app, "bracket").young_modulus_mpa).toBe(3000);
  await app.restart();

  await button(start, "Ouvrir bracket").click({ timeout: 10_000 });
  await expect(difference).toContainText("3 100,5 MPa", { timeout: 15_000 });
  await button(start, "Reprendre les valeurs de la bibliothèque").click();
  await expect(difference).toHaveCount(0);
  await expect(properties(start)).toContainText("3 100,5 MPa");
  await saved(start);
  expect(usedMaterial(app, "bracket")).toMatchObject({ young_modulus_mpa: 3100.5, poisson_ratio: 0.36 });

  await openLibrary(start);
  await act(start, "PLA", "Revenir aux valeurs de départ");
  await button(start, "Revenir aux valeurs de départ").click();
  await expect(library(start).getByRole("listitem").first()).toContainText("3 000 MPa");
  await expect(library(start)).not.toContainText("modifiée");
});

test("own materials are created, copied, renamed and deleted, and a project keeps a deleted one", async ({
  app,
  start,
  parts,
}) => {
  await openLibrary(start);
  await button(start, "Nouvelle matière").click();
  await expect(field(start, "Nom")).toBeFocused();
  await field(start, "Nom").fill("pla");
  await expect(panel(start, "Nouvelle matière")).toContainText("Une matière s'appelle déjà « PLA »");
  await field(start, "Nom").fill("ASA");
  await field(start, "Module d'élasticité").fill("2020");
  await field(start, "Coefficient de Poisson").fill("0,35");
  await field(start, "Résistance à la traction").fill("44.5");
  await field(start, "Résistance entre couches").fill("60");
  await button(start, "OK").click();
  await expect(field(start, "Masse volumique")).toBeFocused(); // forgotten
  await expect(panel(start, "Nouvelle matière")).toContainText("Indiquez une valeur.");
  await field(start, "Masse volumique").fill("1,07");
  await button(start, "OK").click();
  await expect(library(start).getByRole("listitem").nth(2)).toContainText("ASA2 020 MPa · 44,5 MPa · 1,07 g/cm³");

  await act(start, "ASA", "Dupliquer");
  await expect(field(start, "Nom")).toHaveValue("ASA (2)");
  await field(start, "Nom").fill("Ébène");
  await button(start, "OK").click();
  await button(start, "Modifier Ébène").click();
  await field(start, "Nom").fill("Ébonite");
  await start.keyboard.press("Enter");
  await expect(library(start).getByRole("listitem").nth(3)).toContainText("Ébonite");
  await button(start, "Modifier Ébonite").click();
  await field(start, "Nom").fill("abandonné");
  await start.keyboard.press("Escape");
  await expect(library(start).getByRole("listitem").nth(3)).toContainText("Ébonite");
  await library(start).getByRole("button", { name: "Fermer" }).click();

  await app.createProject(parts("bracket.step"));
  await choice(start).selectOption("ASA");
  await expect(properties(start)).toContainText("1,07 g/cm³");
  await saved(start);
  await expect.poll(() => usedMaterial(app, "bracket").name).toBe("ASA");
  await properties(start).getByRole("button", { name: "Matériaux…" }).click();
  await button(start, "Actions pour PLA").click();
  await expect(start.getByRole("menuitem", { name: "Supprimer" })).toHaveAttribute("aria-disabled", "true");
  await start.keyboard.press("Escape");
  await act(start, "ASA", "Supprimer");
  await expect(library(start)).toContainText("Les projets qui l'utilisent la gardent");
  await start.keyboard.press("Escape");
  await expect(library(start)).not.toContainText("Les projets qui l'utilisent la gardent");
  await act(start, "ASA", "Supprimer");
  await button(start, "Supprimer").click();
  await expect(library(start).getByRole("listitem")).toHaveCount(3);
  await library(start).getByRole("button", { name: "Fermer" }).click();

  await app.call("DELETE", "project");
  await button(start, "Ouvrir bracket").click();
  await expect(choice(start)).toContainText("ASA (absente de la bibliothèque)", { timeout: 15_000 });
  await expect(choice(start)).toHaveValue("");
  await expect(properties(start)).toContainText("1,07 g/cm³");
  await expect(properties(start).getByRole("note")).toHaveCount(0);
  expect(usedMaterial(app, "bracket").young_modulus_mpa).toBe(2020);
});

test("nothing stays in French about the materials in English", async ({ app, start, parts }) => {
  const french = /[éèêàçù]|\b(matière|matériaux|valeurs?|unité|nom|supprimer|entre|projet|bibliothèque)\b/i;
  const isEnglish = async () => expect(await start.locator("body").innerText()).not.toMatch(french);
  writeFileSync(join(app.dataDir, "materials.json"), "{"); // damaged
  await start.getByRole("button", { name: "Passer en anglais" }).click();
  await button(start, "Settings").click();
  await start.getByRole("menuitem", { name: "Materials…" }).click();
  await expect(panel(start, "Materials")).toContainText("materials.damaged.json");
  await button(start, "Actions for PLA").click();
  await isEnglish();
  await start.getByRole("menuitem", { name: "Duplicate" }).click();
  const names = ["Elastic modulus", "Poisson's ratio", "Tensile strength", "Strength between layers", "Density"];
  for (const wrong of ["0.01", "-1", "x", ""]) {
    for (const name of names) await field(start, name).fill(wrong);
    if (wrong === "") await button(start, "OK").click();
    await isEnglish();
  }
  await field(start, "Elastic modulus").fill("3100.5");
  for (const name of names.slice(1)) await field(start, name).fill("0.45");
  await button(start, "OK").click();
  await expect(panel(start, "Materials").getByRole("listitem").nth(2)).toContainText("PLA (2)3,100.5 MPa");
  await expect(panel(start, "Materials")).not.toContainText("materials.damaged.json"); // seen, and saved since
  await button(start, "Actions for PLA (2)").click();
  await start.getByRole("menuitem", { name: "Delete" }).click();
  await isEnglish();
  await app.createProject(parts("bracket.step"));
  await panel(start, "Materials").getByRole("button", { name: "Close" }).click();
  const chosen = start.getByRole("combobox", { name: "Material of the project" });
  await chosen.selectOption("PLA (2)");
  await expect(panel(start, "Status")).toContainText("Saved");
  app.forgetMaterials();
  await start.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(chosen).toContainText("PLA (2) (not in the library)");
  await isEnglish();
});
