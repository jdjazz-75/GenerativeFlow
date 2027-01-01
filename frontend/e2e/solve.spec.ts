import { readdirSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import type { Analysis, ModelState, ProjectContent } from "../src/lib/api/client";
import { countImages, expect, type RunningApp, test, turnAndCountImages } from "./fixtures";
import { chooseFile, message, openStep, properties, settled, viewer } from "./parts";
import {
  button,
  checks,
  choose,
  clickAt,
  colorAround,
  distanceTo,
  END,
  fixWall,
  force,
  openStudy,
  panel,
  type Point,
  press10kg,
  ready,
  tree,
  writeContent,
} from "./studies";

const status = (page: Page) => page.getByRole("region", { name: "État", exact: true });
const progress = (page: Page) => page.getByRole("progressbar", { name: "Analyse" });
const legend = (page: Page) => page.getByRole("region", { name: "Légende" });
const results = (page: Page) => panel(page, "Résultats");
const analyse = (page: Page) => button(page, "Analyser la pièce pleine");
const colored = (page: Page) => expect(viewer(page)).toHaveAttribute("data-colored", "true", { timeout: 40_000 });
const plain = (page: Page) => expect(viewer(page)).toHaveAttribute("data-colored", "false");
const storedAnalyses = (app: RunningApp, project = "bracket") => readdirSync(join(app.projectsDir, project, "analyses"));

/** On top of the plate near its free end, and at the top of the wall. */
const FREE: Point = [57, 0, 8];
const HELD: Point = [8, 0, 46];

/** What is read beside the name of a result. */
const resultOf = async (page: Page, name: string) => {
  const text = await results(page).getByText(name, { exact: true }).locator("xpath=following-sibling::*").innerText();
  return Number.parseFloat(text.replace(",", "."));
};

/** The bracket, held by its wall, with 10 kg on its plate, ready to be analysed. */
async function openReady(app: RunningApp, page: Page, path: string, quality: ProjectContent["quality"] = "standard") {
  await app.createProject(path);
  await writeContent(app, () => ({ quality }));
  await openStep(page, "Étude");
  await settled(page);
  await fixWall(page);
  await press10kg(page);
  await ready(page);
}

/** Without the screen: the open part is held by its end at the lowest X, and pushed down at the other one. */
async function holdAndPush(app: RunningApp, quality: ProjectContent["quality"]) {
  const { part } = await app.call<ModelState>("GET", "model");
  const end = (side: 1 | -1) => [part?.faces.findIndex(({ direction }) => direction?.[0] === side) ?? -1];
  const down = { kind: "z" as const, vector: null, is_reversed: true };
  await writeContent(app, ({ studies }) => ({
    quality,
    studies: studies.map((study) => ({
      ...study,
      supports: [{ id: "held", number: 1, faces: end(-1), kind: "fixed" as const, preserved_thickness_mm: 2 }],
      load_cases: study.load_cases.map((one) => ({
        ...one,
        loads: [{ id: "push", number: 1, faces: end(1), force_n: 20, direction: down, preserved_thickness_mm: 1.2 }],
      })),
    })),
  }));
}

/** Another force for the load of the plate. */
async function changeForce(page: Page, kilograms: string) {
  await button(page, /^Effort 1 /).dblclick();
  await force(page).fill(kilograms);
  await page.keyboard.press("Enter");
  await expect(button(page, new RegExp(`^Effort 1 ${kilograms} kg`))).toBeVisible();
}

test("a bracket is analysed, read case by case and field by field, and found again the next day", async ({ app, start, parts }) => {
  test.setTimeout(90_000);
  await openStudy(app, start, parts("bracket.step"));
  await expect(button(start, "Calcul")).toHaveAttribute("aria-disabled", "true");
  await fixWall(start);
  await press10kg(start);
  await button(start, "Cas de charge").click();
  await start.keyboard.press("Enter");
  await button(start, "Effort").click();
  await clickAt(start, END);
  await start.keyboard.type("50");
  await start.keyboard.press("Enter");
  await button(start, "Cas 1").click();
  await ready(start);

  await openStep(start, "Calcul");
  await expect(properties(start)).toContainText("Cette étude n'a pas encore été analysée.");
  await expect(legend(start)).toHaveCount(0);
  await plain(start);
  await analyse(start).click();
  await colored(start);

  // The stress first, with the place of its maximum, and the peak that was put aside.
  await expect(legend(start)).toContainText("Contrainte (von Mises)");
  await expect(legend(start)).toContainText("Cas 1");
  await expect(legend(start)).toContainText("Peu fiable");
  await expect(results(start)).toContainText(/Pic écarté : \d+(,\d+)? MPa, peu fiable/);
  await expect(results(start)).toContainText("Masse de la pièce pleine39,7 g");
  await expect(viewer(start)).toContainText(/Max\. \d+(,\d+)? MPa/);
  const moved = await resultOf(start, "Déplacement maximal");
  expect(moved).toBeGreaterThan(1.1); // by hand, as two beams held under the holes: 1.39 mm
  expect(moved).toBeLessThan(1.6);
  expect(await resultOf(start, "Traction maximale")).toBeGreaterThan(0);
  expect(await resultOf(start, "Compression maximale")).toBeLessThan(0);

  await choose(start, "Déplacement");
  await expect(legend(start)).toContainText("mm");
  await expect(legend(start)).not.toContainText("Peu fiable");
  await expect(viewer(start)).toContainText(`Max. ${moved.toString().replace(".", ",")} mm`);
  expect(await distanceTo(start, FREE, "--app-level-4")).toBeLessThan(40);
  expect(await distanceTo(start, HELD, "--app-level-4")).toBeGreaterThan(100);

  await choose(start, "Traction et compression");
  await expect(legend(start)).toContainText("Étirée (traction)");
  await expect(legend(start)).toContainText("Comprimée (compression)");
  await expect(viewer(start)).toContainText(/Traction max\. \d/);

  // The other case, without computing again, is also the one of the study step.
  await choose(start, "Cas 2");
  await expect(legend(start)).toContainText("Cas 2");
  expect(await resultOf(start, "Déplacement maximal")).not.toBe(moved);
  expect(storedAnalyses(app)).toHaveLength(1);

  // The cut is hatched: it is not a value.
  await button(start, "Plan de coupe").click();
  await choose(start, "Y");
  await expect.poll(() => distanceTo(start, [30, 0, 4], "--app-hatch-line")).toBeLessThan(12);
  await button(start, "Plan de coupe").click();

  await openStep(start, "Étude");
  await expect(button(start, "Cas 2")).toHaveAttribute("aria-current", "true");
  await plain(start);
  await expect(legend(start)).toHaveCount(0);
  await openStep(start, "Modèle");
  await plain(start);
  await expect(properties(start)).toContainText("Perçages4");

  const written = storedAnalyses(app);
  await app.restart();
  await button(start, "Ouvrir bracket").click({ timeout: 10_000 });
  await openStep(start, "Étude");
  await ready(start);
  await openStep(start, "Calcul");
  await colored(start);
  expect(await resultOf(start, "Déplacement maximal")).toBe(moved);
  await expect(properties(start)).not.toContainText("Analyse périmée");
  expect(storedAnalyses(app)).toEqual(written);

  await button(start, "Passer en anglais").click();
  await expect(start.getByRole("region", { name: "Results" })).toContainText(`Maximum displacement${moved} mm`);
  const text = await start.locator("body").innerText();
  expect(text).not.toMatch(/[éèêàçù]|contrainte|déplacement/i);
});

test("the study can change while it is computed: what comes out is outdated, until the change is undone", async ({
  app,
  start,
  parts,
}) => {
  test.setTimeout(90_000);
  await openReady(app, start, parts("bracket.step"), "fine");
  await openStep(start, "Calcul");
  await analyse(start).click();
  await expect(progress(start)).toBeVisible();
  await expect(analyse(start)).toHaveAttribute("aria-disabled", "true");

  await openStep(start, "Étude");
  await changeForce(start, "20");
  // Another tab finds the computation as it is.
  const other = await start.context().newPage();
  await other.goto(app.url);
  await expect(progress(other)).toBeVisible();
  await other.close();

  await openStep(start, "Calcul");
  await colored(start);
  await expect(properties(start)).toContainText("Analyse périmée");
  await expect(legend(start)).toContainText("Analyse périmée");
  const light = await resultOf(start, "Déplacement maximal");
  await button(start, "Annuler la modification").click();
  await expect(properties(start)).not.toContainText("Analyse périmée");
  await button(start, "Rétablir la modification").click();
  await expect(properties(start)).toContainText("Analyse périmée");

  // Twice the force, twice the displacement.
  await analyse(start).click();
  await expect.poll(() => resultOf(start, "Déplacement maximal"), { timeout: 40_000 }).toBeCloseTo(2 * light, 1);
  await expect(properties(start)).not.toContainText("Analyse périmée");
  expect(storedAnalyses(app)).toHaveLength(1);

  // What does not count for the computation does not outdate it.
  await openStep(start, "Étude");
  const mass = properties(start).getByRole("textbox", { name: "Part du volume de départ" });
  await mass.fill("50");
  await start.keyboard.press("Enter");
  await expect(tree(start)).toContainText(/Masse visée 50\s%/);
  await ready(start);
  await openStep(start, "Calcul");
  await colored(start);
  await expect(properties(start)).not.toContainText("Analyse périmée");
});

test("nothing stops an analysis without asking, and a stopped one leaves nothing", async ({ app, start, parts }) => {
  test.setTimeout(90_000);
  await openReady(app, start, parts("bracket.step"), "very_fine");
  await openStep(start, "Calcul");
  await analyse(start).click();
  await expect(progress(start)).toBeVisible();

  const close = async () => {
    await button(start, "Projet").click();
    await start.getByRole("menuitem", { name: "Revenir à l'accueil" }).click();
  };
  await close();
  await expect(message(start)).toContainText("Arrêter l'analyse en cours ?");
  await button(start, "Continuer l'analyse").click();
  await expect(message(start)).toHaveCount(0);
  await expect(progress(start)).toBeVisible();

  await close();
  const asked = Date.now();
  await button(start, "Arrêter et fermer le projet").click();
  await expect(button(start, "Ouvrir bracket")).toBeVisible({ timeout: 5000 });
  console.log(`analysis stopped and project closed: ${Date.now() - asked} ms`);

  await button(start, "Ouvrir bracket").click();
  await openStep(start, "Étude");
  await ready(start);
  await openStep(start, "Calcul");
  await expect(properties(start)).toContainText("Cette étude n'a pas encore été analysée.");

  // A file that is refused anyway stops nothing.
  await analyse(start).click();
  await expect(progress(start)).toBeVisible();
  await openStep(start, "Modèle");
  await chooseFile(start, join(import.meta.dirname, "studies.ts"));
  await expect(message(start)).toContainText("Ce type de fichier n'est pas accepté");
  await expect(progress(start)).toBeVisible();
  await message(start).getByRole("button", { name: "Fermer" }).click();

  const before = await viewer(start).getAttribute("data-part");
  await chooseFile(start, parts("fillets.step"));
  await button(start, "Arrêter et importer").click();
  await expect(viewer(start)).not.toHaveAttribute("data-part", before ?? "", { timeout: 15_000 });
  await expect(button(start, "Modèle")).toHaveAttribute("aria-current", "step");
});

test("a computation that dies is a failure, and keeps the previous results", async ({ app, start, parts }) => {
  test.setTimeout(90_000);
  await openReady(app, start, parts("bracket.step"));
  await openStep(start, "Calcul");
  await analyse(start).click();
  await colored(start);
  const moved = await resultOf(start, "Déplacement maximal");

  await analyse(start).click();
  await expect(progress(start)).toBeVisible();
  app.killWorker();
  await expect(properties(start)).toContainText("La dernière analyse a échoué");
  await expect(properties(start)).toContainText("Le calcul s'est arrêté brutalement");
  await expect(status(start)).toContainText("Échec");
  expect(await resultOf(start, "Déplacement maximal")).toBe(moved);
  await colored(start);

  await expect(analyse(start)).toHaveAttribute("aria-disabled", "false");
  await analyse(start).click();
  await expect(properties(start)).not.toContainText("La dernière analyse a échoué");
  await expect(status(start)).toContainText("Terminé", { timeout: 40_000 });
  expect(storedAnalyses(app)).toHaveLength(1);
});

test("the probe gives the values at a point, whatever the load case, until Escape", async ({ app, start, parts }) => {
  test.setTimeout(90_000);
  await openReady(app, start, parts("bracket.step"));
  await button(start, "Cas de charge").click();
  await start.keyboard.press("Enter");
  await button(start, "Effort").click();
  await clickAt(start, END);
  await start.keyboard.type("50");
  await start.keyboard.press("Enter");
  await button(start, "Cas 1").click();
  await ready(start);
  await openStep(start, "Calcul");
  await expect(button(start, "Sonde")).toHaveAttribute("aria-disabled", "true");
  await analyse(start).click();
  await colored(start);

  const label = panel(start, "Point sondé");
  const valueOf = async (name: string) => {
    const text = await label.getByText(name, { exact: true }).locator("xpath=following-sibling::*").innerText();
    return Number.parseFloat(text.replace(",", "."));
  };
  const readAt = async (point: Point) => {
    await clickAt(start, point);
    await expect(label).toBeVisible();
    await start.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    return { displacement: await valueOf("Déplacement"), stress: await valueOf("Contrainte") };
  };

  await clickAt(start, [30, 0, 8]);
  await expect(label).toHaveCount(0);
  await button(start, "Sonde").click();
  await expect(start.getByText(/^Cliquez un point de la pièce/)).toBeVisible();

  // Along the top of the plate: the further from the wall, the more it moves and the less it works.
  const near = await readAt([12, 0, 8]);
  await expect(label).toContainText("Étirée (traction)");
  const middle = await readAt([32, 0, 8]);
  const end = await readAt([57, 0, 8]);
  expect(middle.displacement).toBeGreaterThan(near.displacement);
  expect(end.displacement).toBeGreaterThan(middle.displacement);
  expect(middle.stress).toBeLessThan(near.stress);
  expect(end.stress).toBeLessThan(middle.stress);

  // The same point in the other case, where the end of the plate is pushed instead of its top.
  await choose(start, "Cas 2");
  await expect.poll(() => valueOf("Déplacement")).not.toBe(end.displacement);
  await choose(start, "Cas 1");
  await expect.poll(() => valueOf("Déplacement")).toBe(end.displacement);

  await readAt([8, 12, 32]); // at the edge of a hole that is held
  await expect(label).toContainText("Contrainte peu fiable");
  await readAt([8, 0, 22]);
  await expect(label).not.toContainText("peu fiable");

  await start.keyboard.press("Escape");
  await expect(label).toHaveCount(0);

  // The front half is hidden: a click there falls on the matter that was cut. The other half still answers.
  await button(start, "Plan de coupe").click();
  await choose(start, "Y");
  await clickAt(start, [30, -20, 4]);
  await expect(start.getByText(/^Cliquez un point de la pièce/)).toBeVisible();
  await expect(label).toHaveCount(0);
  await readAt([30, 12, 8]);

  await start.keyboard.press("Escape");
  await start.keyboard.press("Escape");
  await expect(button(start, "Sonde")).toHaveAttribute("aria-pressed", "false");
  await clickAt(start, [30, 12, 8]);
  await expect(label).toHaveCount(0);
});

test("the bent shape follows the load, its factor and its animation, in this step only", async ({ app, start, parts }) => {
  test.setTimeout(90_000);
  await openReady(app, start, parts("bracket.step"));
  /** Under the free end of the plate, which is pushed downwards. */
  const UNDER: Point = [60, 0, -12];
  const empty = await colorAround(start, UNDER);
  const isEmpty = async () => {
    const color = await colorAround(start, UNDER);
    return Math.max(...color.map((value, index) => Math.abs(value - (empty[index] ?? 0)))) < 8;
  };
  await openStep(start, "Calcul");
  const tool = start.getByRole("button", { name: "Déformée", exact: true });
  await expect(tool).toHaveAttribute("aria-disabled", "true");
  await analyse(start).click();
  await colored(start);
  await expect(legend(start)).not.toContainText("Déformée");
  expect(await isEmpty()).toBe(true);

  // 1.36 mm at most, on a part of 60 mm
  await tool.click();
  await expect(legend(start)).toContainText("Déformée × 4");
  const factor = start.getByRole("slider", { name: "Amplification" });
  await factor.press("End");
  await expect(legend(start)).toContainText("Déformée × 20");
  await expect.poll(isEmpty).toBe(false);

  // The probe reads the part where it is drawn, and its point moves with it.
  await button(start, "Sonde").click();
  await clickAt(start, [50, 0, -6]);
  const label = panel(start, "Point sondé");
  await expect(label).toBeVisible();
  const heightOf = async () => (await label.boundingBox())?.y ?? 0;
  const bent = await heightOf();
  await factor.press("Home");
  await expect(legend(start)).toContainText("Déformée × 1");
  await expect(panel(start, "Déformée")).toContainText("C'est la déformation réelle.");
  await expect.poll(heightOf).toBeLessThan(bent - 40);
  const real = await heightOf();

  await factor.press("End");
  await expect.poll(heightOf).toBe(bent);
  await button(start, "Animer").click();
  const seen: number[] = [];
  await expect
    .poll(async () => {
      seen.push(await heightOf());
      return Math.max(...seen) - Math.min(...seen);
    }, { intervals: [60] })
    .toBeGreaterThan(0.8 * (bent - real));
  await button(start, "Arrêter").click();
  await expect.poll(heightOf).toBe(bent);

  await button(start, "Animer").click();
  await openStep(start, "Étude");
  expect(await isEmpty()).toBe(true);
  await openStep(start, "Calcul");
  await expect(legend(start)).toContainText("Déformée × 20");
  await expect(button(start, "Animer")).toBeVisible();
  await expect.poll(isEmpty).toBe(false);
  await tool.click();
  await expect.poll(isEmpty).toBe(true);
});

test("a rib too thin for the voxels is told before the computation, with the quality that suits it", async ({
  app,
  start,
  parts,
}) => {
  await app.createProject(parts("ribbed_plate.step"));
  await holdAndPush(app, "standard");
  await openStep(start, "Calcul");
  await settled(start);
  const warning = properties(start).getByText("Trop mince pour cette qualité");
  const wall = viewer(start).getByText("Paroi de 1,5 mm");
  const quality = (name: string) => start.getByRole("radio", { name, exact: true });

  // Two voxels must fit in the 1.5 mm of the rib, and in the 1.2 mm kept under the load.
  await expect(quality("Standard")).toBeChecked();
  await expect(quality("Standard")).toHaveAccessibleDescription("Voxels de 0,535 mm");
  await expect(warning).toHaveCount(0);
  await quality("Aperçu").click();
  await expect(quality("Aperçu")).toHaveAccessibleDescription("Voxels de 0,849 mm");
  await expect(warning).toBeVisible();
  await expect(properties(start)).toContainText("La paroi la plus mince de la pièce mesure 1,5 mm.");
  await expect(properties(start)).toContainText("Épaisseur conservée trop faible : Effort 1 (1,2 mm).");
  await expect(wall).toBeVisible();

  await button(start, "Choisir Standard").click();
  await expect(quality("Standard")).toBeChecked();
  await expect(warning).toHaveCount(0);
  await expect(wall).toHaveCount(0);

  // It prevents nothing, and what was announced is what is computed.
  await quality("Aperçu").click();
  await expect(warning).toBeVisible();
  await analyse(start).click();
  await colored(start);
  await expect(properties(start)).toContainText("Qualité Aperçu : voxels de 0,849 mm");
  await expect(wall).toBeVisible();

  // It is kept with the project, and changing it does not make the analysis outdated.
  await quality("Fin").click();
  await expect(properties(start)).not.toContainText("Analyse périmée");
  await expect(start.getByText("Enregistré")).toBeVisible();
  await start.reload();
  await openStep(start, "Calcul");
  await expect(quality("Fin")).toBeChecked();
  await expect(properties(start)).toContainText("Qualité Aperçu : voxels de 0,849 mm");
});

test("a part of 500 faces with two load cases is analysed in less than 30 s, in a view that stays fluid", { tag: "@alone" }, async ({
  app,
  start,
  parts,
}) => {
  test.setTimeout(120_000);
  await app.createProject(parts("plate_500.step"));
  const { part } = await app.call<ModelState>("GET", "model");
  const top = part?.faces.findIndex(({ kind, direction }) => kind === "plane" && direction?.[2] === 1) ?? -1;
  const pushed = (number: number, force_n: number) => ({
    id: `case-${number}`,
    number,
    name: null,
    weight: 1,
    loads: [
      {
        id: `load-${number}`,
        number,
        faces: [top],
        force_n,
        direction: { kind: "face" as const, vector: null, is_reversed: false },
        preserved_thickness_mm: 1,
      },
    ],
  });
  const held = (part?.holes ?? []).slice(0, 22).flatMap(({ faces }) => faces);
  await writeContent(app, ({ studies }) => ({
    studies: studies.map((study) => ({
      ...study,
      supports: [{ id: "wall", number: 1, faces: held, kind: "fixed" as const, preserved_thickness_mm: 1 }],
      load_cases: [pushed(1, 100), pushed(2, 200)],
    })),
  }));
  await openStep(start, "Étude");
  await expect(checks(start)).toContainText(/prête/, { timeout: 15_000 });
  await openStep(start, "Calcul");
  await settled(start);
  const begin = Date.now();
  await analyse(start).click();
  await expect(progress(start)).toBeVisible();
  const images = await turnAndCountImages(start);
  await colored(start);
  const duration = Date.now() - begin;

  const shownLegend = await legend(start).elementHandle();
  const switched = async (action: () => Promise<void>, seen: string) => {
    const asked = Date.now();
    await action();
    // Looked at on every image: `expect` would only look again after 100, then 250 ms.
    await start.waitForFunction(([node, text]) => node.textContent.includes(text), [shownLegend, seen] as const);
    await start.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    return Date.now() - asked;
  };
  const durations = [
    await switched(() => choose(start, "Cas 2"), "Cas 2"),
    await switched(() => choose(start, "Déplacement"), "Déplacement"),
    await switched(() => choose(start, "Traction et compression"), "Étirée"),
    await switched(() => choose(start, "Cas 1"), "Cas 1"),
  ];
  const onceColored = await turnAndCountImages(start);

  await choose(start, "Déplacement");
  await button(start, "Déformée").click();
  const factor = start.getByRole("slider", { name: "Amplification" });
  const track = await factor.boundingBox();
  if (!track) throw new Error("no slider");
  // The text of the maximum is moved at each image of the bent part.
  const mark = start.getByText(/^Max\. /).locator("xpath=ancestor::*[contains(@style, 'translate3d')][last()]");
  const along = (step: number) => ({
    x: track.x + track.width * (0.55 + 0.4 * Math.sin(step / 25)),
    y: track.y + track.height / 2,
  });
  await start.mouse.move(along(0).x, along(0).y);
  await start.mouse.down();
  const sliding = await countImages(start, { of: mark, attribute: "style" }, along);
  await start.mouse.up();
  await button(start, "Animer").click();
  const animated = await countImages(start, { of: mark, attribute: "style" }, () => ({ x: 5, y: 5 }));
  await button(start, "Arrêter").click();

  const [analysis] = await app.call<Analysis[]>("GET", "analyses");
  console.log(
    `plate_500: analysed in ${duration} ms (${analysis?.cell_count} cells), ${images.toFixed(0)} images/s meanwhile, ` +
      `switched in ${durations.join(", ")} ms, ${onceColored.toFixed(0)} images/s once coloured, ` +
      `${sliding.toFixed(0)} while its factor changes, ${animated.toFixed(0)} while it moves`,
  );
  expect(duration).toBeLessThan(30_000);
  for (const one of [images, sliding, animated]) expect(one).toBeGreaterThan(30);
  for (const one of durations) expect(one).toBeLessThan(500);
});
