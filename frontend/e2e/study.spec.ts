import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Locator } from "@playwright/test";

import type { Study } from "../src/lib/api/client";
import { BACKEND, expect, test } from "./fixtures";
import { openStep, properties, viewer } from "./parts";
import {
  browser,
  button,
  checks,
  choose,
  clickAt,
  contentOf,
  END,
  fixWall,
  force,
  hole,
  loadsOf,
  mark,
  openStudy,
  panel,
  PLATE,
  press10kg,
  ready,
  studyOf,
  tree,
  WALL,
} from "./studies";

test("a bracket fixed by two holes carries 10 kg, and everything is there the next day", async ({ app, start, parts }) => {
  test.setTimeout(60_000);
  await openStudy(app, start, parts("bracket.step"));
  await expect(tree(start)).toContainText("Matière PLA");
  await expect(tree(start)).toContainText(/Masse visée 30\s%/);
  await expect(checks(start)).toContainText("2 points à corriger");
  await expect(checks(start)).toContainText("Aucune fixation");
  await expect(checks(start)).toContainText("Cas 1 n'a aucun effort");

  await fixWall(start);
  await expect(mark(start, "Fixation 1 · Fixe")).toHaveCount(2);
  await expect(checks(start)).toContainText("1 point à corriger");
  await press10kg(start);
  await expect(viewer(start)).toContainText("10 kg");
  await ready(start);
  await expect(checks(start)).toContainText("Un seul cas de charge");

  const mass = properties(start).getByRole("textbox", { name: "Part du volume de départ" });
  await mass.fill("45");
  await expect(properties(start)).toContainText("Masse estimée17,9 g");
  await start.keyboard.press("Enter");
  await expect(tree(start)).toContainText(/Masse visée 45\s%/);
  await expect.poll(() => studyOf(app).target_mass_percent).toBe(45);
  const before = contentOf(app);
  expect(before.studies[0]).toMatchObject({
    supports: [{ number: 1, kind: "fixed", preserved_thickness_mm: 3 }],
    load_cases: [{ loads: [{ number: 1, force_n: 98.1, direction: { kind: "face", is_reversed: false } }] }],
  });

  await app.restart();
  await button(start, "Ouvrir bracket").click({ timeout: 10_000 });
  await openStep(start, "Étude");
  await ready(start);
  await expect(button(start, /^Fixation 1 Fixe · 2 perçages/)).toBeVisible();
  await expect(button(start, /^Effort 1 10 kg · 1 face/)).toBeVisible();
  await expect(mass).toHaveValue("45");
  expect(contentOf(app).studies).toEqual(before.studies);
});

test("a study that lost its supports cannot be solved, and the list leads to the right tool", async ({ app, start, parts }) => {
  await openStudy(app, start, parts("bracket.step"));
  await fixWall(start);
  await press10kg(start);
  await ready(start);

  await button(start, "Supprimer Fixation 1").click();
  await expect(checks(start)).toContainText("1 point à corriger");
  const solve = button(start, "Calcul");
  await expect(solve).toHaveAttribute("aria-disabled", "true");
  await solve.hover();
  await expect(start.getByRole("tooltip")).toContainText("Aucune fixation");
  await checks(start).getByRole("button", { name: /Aucune fixation/ }).click();
  await expect(panel(start, "Nouvelle fixation")).toBeVisible();

  // On a plane, a sliding support lets the part move: the list says how.
  await clickAt(start, END);
  await choose(start, "Appui glissant");
  await expect(panel(start, "Nouvelle fixation")).toContainText("glisser le long de la face plane");
  await start.keyboard.press("Enter");
  await expect(checks(start)).toContainText("La pièce n'est pas tenue : elle peut encore glisser selon Y et Z et tourner autour de X");
  await expect(mark(start, "Fixation 1 · Appui glissant")).toBeVisible();
  await checks(start).getByRole("button", { name: /n'est pas tenue/ }).click();
  await expect(panel(start, "Fixation 1")).toBeVisible();
  await choose(start, "Fixe");
  await start.keyboard.press("Enter");
  await ready(start);
});

test("the study keeps most of its panel, even in a small window", async ({ app, start, parts }) => {
  await start.setViewportSize({ width: 1280, height: 600 });
  await openStudy(app, start, parts("bracket.step"));
  await expect(checks(start)).toContainText("Un seul cas de charge");
  const heightOf = async (place: Locator) => (await place.boundingBox())?.height ?? 0;
  const whole = await heightOf(browser(start));
  expect(await heightOf(checks(start))).toBeLessThan(0.4 * whole);

  // The verdict stays in place, and the rest of the list comes with the wheel.
  const verdict = checks(start).getByRole("status");
  const rest = checks(start).getByText("Prêt : Masse visée, Zones");
  await expect(verdict).toBeInViewport({ ratio: 1 });
  await expect(rest).not.toBeInViewport();
  await rest.scrollIntoViewIfNeeded();
  await expect(rest).toBeInViewport({ ratio: 1 });
  await expect(verdict).toBeInViewport({ ratio: 1 });
});

test("the unit only changes what is written, and the direction follows each choice", async ({ app, start, parts }) => {
  test.setTimeout(40_000);
  await openStudy(app, start, parts("bracket.step"));
  await press10kg(start);
  await expect.poll(() => loadsOf(app)).toMatchObject([{ force_n: 98.1 }]);

  await button(start, /^Effort 1/).dblclick();
  const tool = panel(start, "Effort 1");
  await expect(force(start)).toHaveValue("10");
  await choose(start, "N");
  await expect(force(start)).toHaveValue("98,1");
  await force(start).fill("98.1");
  await start.keyboard.press("Enter");
  await expect(button(start, /^Effort 1 98,1 N · 1 face/)).toBeVisible();
  await expect(viewer(start)).toContainText("98,1 N");

  await button(start, /^Effort 1/).dblclick();
  await expect(tool).toContainText("L'effort appuie sur la face.");
  await button(start, "Inverser").click();
  await expect(tool).toContainText("L'effort tire sur la face.");
  for (const axis of ["X", "Y", "Z"]) {
    await choose(start, `Selon ${axis}`);
    await expect(tool).toContainText(`L'effort va vers −${axis}.`);
  }
  await choose(start, "Vecteur libre");
  for (const axis of ["X", "Y", "Z"]) await start.getByRole("textbox", { name: axis, exact: true }).fill("0");
  await expect(tool).toContainText("Ce vecteur est nul");
  await start.getByRole("textbox", { name: "X", exact: true }).fill("0,5");
  await expect(tool).not.toContainText("Ce vecteur est nul");
  await hole(start, 3).click();
  await choose(start, "Dans l'axe du perçage");
  await expect(tool).toContainText("L'effort va vers −Z.");
  await hole(start, 1).click({ modifiers: ["Control"] });
  await expect(tool).toContainText("Ces faces n'ont pas la même orientation.");
  await expect(button(start, "OK")).toHaveAttribute("aria-disabled", "true");
  await hole(start, 1).click({ modifiers: ["Control"] });
  await start.keyboard.press("Enter");
  await expect(button(start, /^Effort 1 98,1 N · 1 perçage/)).toBeVisible();

  // One change of the study only: the load that was moved to the hole.
  await start.keyboard.press("Control+z");
  await expect(button(start, /^Effort 1 98,1 N · 1 face/)).toBeVisible();
  await start.keyboard.press("Control+z");
  await expect(tree(start)).toContainText("Aucun effort");
});

test("what is not accepted never reaches the study", async ({ app, start, parts }) => {
  await openStudy(app, start, parts("bracket.step"));
  await fixWall(start);
  await expect.poll(() => studyOf(app).supports.length).toBe(1);
  const given = JSON.stringify(studyOf(app));

  await button(start, /^Fixation 1/).dblclick();
  await choose(start, "Appui glissant");
  await start.keyboard.press("Escape");
  await expect(panel(start, "Fixation 1")).toHaveCount(0);

  await button(start, "Fixation").click();
  await clickAt(start, WALL);
  await expect(mark(start, "Fixation 2 · Fixe")).toBeVisible(); // drawn before it exists
  await openStep(start, "Modèle");
  await openStep(start, "Étude");
  await expect(mark(start, "Fixation 2 · Fixe")).toHaveCount(0);

  await button(start, "Fixation").click();
  await hole(start, 1).click();
  await expect(panel(start, "Nouvelle fixation")).toContainText("déjà dans Fixation 1");
  await start.keyboard.press("Enter");
  await expect(panel(start, "Nouvelle fixation")).toBeVisible();
  await button(start, "Annuler").click();
  expect(JSON.stringify(studyOf(app))).toBe(given);

  // The tool gives up first, then the last change is undone.
  await button(start, "Effort").click();
  await clickAt(start, PLATE);
  await start.keyboard.press("Escape");
  await button(start, "Effort").click();
  await start.getByRole("radio", { name: "Selon X" }).focus();
  await start.keyboard.press("Control+z");
  await expect(panel(start, "Nouvel effort")).toHaveCount(0);
  await expect(tree(start)).toContainText("Aucune fixation");
  await start.keyboard.press("Control+y");
  await expect(button(start, /^Fixation 1 Fixe/)).toBeVisible();
});

test("a face is fixed or loaded with the right button, and an element is hidden", async ({ app, start, parts }) => {
  await openStudy(app, start, parts("bracket.step"));
  await clickAt(start, END, "right");
  await start.getByRole("menuitem", { name: "Fixer" }).click();
  await expect(panel(start, "Nouvelle fixation")).toContainText("1 face");
  await button(start, "OK").click();
  await clickAt(start, PLATE, "right");
  await start.getByRole("menuitem", { name: "Appliquer un effort" }).click();
  await expect(force(start)).toBeFocused();
  await start.keyboard.type("2,5");
  await start.keyboard.press("Enter");
  await ready(start);

  await expect(viewer(start)).toContainText("2,5 kg");
  await button(start, "Masquer Effort 1").click();
  await expect(viewer(start)).not.toContainText("2,5 kg");
  await button(start, "Montrer Effort 1").click();
  await expect(viewer(start)).toContainText("2,5 kg");
  await button(start, /^Effort 1/).click();
  await expect(properties(start)).toContainText("TypePlan");
  await start.keyboard.press("Delete");
  await expect(tree(start)).toContainText("Aucun effort");
});

test("a project of the previous version keeps its material and receives a study", async ({ app, start, parts }) => {
  await app.createProject(parts("bracket.step"));
  await app.call("DELETE", "project");
  const folder = join(app.projectsDir, "bracket");
  const old = JSON.parse(readFileSync(join(BACKEND, "tests", "fixtures", "project_v1.json"), "utf-8")) as {
    model: object;
    study: { material: Study["material"] };
  };
  old.model = { file_name: "bracket.step", solid_index: null, unit: null };
  old.study.material = { ...old.study.material, name: "Mon PLA", young_modulus_mpa: 2750 };
  writeFileSync(join(folder, "project.json"), JSON.stringify(old));

  await button(start, "Ouvrir bracket").click();
  await openStep(start, "Étude");
  await expect(tree(start)).toContainText("Matière Mon PLA");
  await expect(tree(start)).toContainText(/Masse visée 30\s%/);
  await expect(properties(start)).toContainText("2 750 MPa");
  await expect(checks(start)).toContainText("2 points à corriger");
  await fixWall(start);
  await expect.poll(() => readdirSync(folder)).toContain("project.v1.json");
  await expect.poll(() => studyOf(app).supports.length).toBe(1);
});

test("nothing stays in French in the study once in English", async ({ app, start, parts }) => {
  test.setTimeout(40_000);
  const french = /[éèêàçù]|\b(fixation|effort|matière|masse|perçage|faces? choisie|aucun|selon|cas|étude)\b/i;
  const isEnglish = async () => expect(await start.locator("body").innerText()).not.toMatch(french);
  await openStudy(app, start, parts("bracket.step"));
  await start.getByRole("button", { name: "Passer en anglais" }).click();
  await expect(start.getByRole("region", { name: "Check before solving" })).toContainText("2 points to correct");
  await isEnglish();
  await button(start, "Support").click();
  await clickAt(start, END);
  await start.getByRole("radio", { name: "Sliding support" }).click();
  await isEnglish();
  await start.keyboard.press("Enter");
  await expect(start.getByRole("region", { name: "Check before solving" })).toContainText("The part is not held");
  await isEnglish();
  await button(start, "Load").click();
  await clickAt(start, PLATE);
  await start.keyboard.type("-2.5");
  await isEnglish();
  await start.getByRole("textbox", { name: "Total force" }).fill("2.5");
  await start.getByRole("radio", { name: "Free vector" }).click();
  await isEnglish();
  await start.keyboard.press("Enter");
  await expect(button(start, /^Load 1 2\.5 kg/)).toBeVisible();
  await isEnglish();
});
