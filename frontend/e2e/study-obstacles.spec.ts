import type { Locator, Page } from "@playwright/test";

import type { ModelState, OpenProject } from "../src/lib/api/client";
import { countImages, expect, readCamera, test, turnAndCountImages } from "./fixtures";
import { message, onScreen, openStep, settled, viewer } from "./parts";
import {
  button,
  checks,
  choose,
  clickAt,
  distanceTo,
  fixWall,
  handleAt,
  hole,
  mark,
  openStudy,
  panel,
  type Point,
  press10kg,
  ready,
  shareAround,
  slide,
  stretch,
  studyOf,
  tree,
} from "./studies";

/** Where hole 3 comes out of the plate, on each side, and further on its axis. */
const EDGE: Point = [45, -12, 8];
const ABOVE: Point = [45, -12, 22];
const BELOW: Point = [45, -12, -5];
/** Where a box starts, beside the bracket. */
const BESIDE: Point = [75, 0, 7.5];

const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const place = (page: Page, axis: "X" | "Y" | "Z") =>
  page.getByRole("group", { name: "Position du centre (mm)" }).getByRole("textbox", { name: axis });
const size = (page: Page, axis: "X" | "Y" | "Z") =>
  page.getByRole("group", { name: "Dimensions (mm)" }).getByRole("textbox", { name: axis });
const redAround = (page: Page, point: Point) => shareAround(page, point, "red");
/** What a field says, in mm. */
const read = async (field: Locator) => Number((await field.inputValue()).replace(/\s/g, "").replace(",", "."));

async function newObstacle(page: Page, shape: "Cylindre" | "Boîte") {
  await button(page, "Zone interdite").click();
  await choose(page, shape);
}

test("the room of a screw head is kept, on either side of its hole", async ({ app, start, parts }) => {
  test.setTimeout(60_000);
  await openStudy(app, start, parts("bracket.step"));
  await button(start, "Zone interdite").click();
  const tool = panel(start, "Nouvelle zone interdite");
  await expect(tool).toContainText("Un perçage reste toujours vide : inutile de l'interdire.");
  await expect(button(start, "OK")).toHaveAttribute("aria-disabled", "true");
  await hole(start, 3).click();
  await expect(tool).toContainText("Perçage 3, Ø 5 mm");
  // Twice the hole, and out of the part: the wall is 50 mm high.
  await expect(field(start, "Diamètre")).toHaveValue("10");
  await expect(field(start, "Longueur")).toHaveValue("52");
  await expect.poll(() => redAround(start, ABOVE)).toBeGreaterThan(0.8);

  await button(start, "Mettre de l'autre côté").click();
  await expect(field(start, "Longueur")).toHaveValue("10");
  await expect.poll(() => redAround(start, ABOVE)).toBe(0);
  await expect.poll(() => redAround(start, BELOW)).toBeGreaterThan(0.8);
  await button(start, "Mettre de l'autre côté").click();
  await expect.poll(() => redAround(start, ABOVE)).toBeGreaterThan(0.8);

  // With the mouse, then the keyboard, then the mouse again: the view and the fields agree.
  await slide(start, EDGE, 2, 10);
  expect(Math.abs((await read(field(start, "Distance du bord du perçage"))) - 10)).toBeLessThan(0.3);
  await expect(tool).toContainText("Perçage 3, Ø 5 mm"); // the plate behind the handle was not chosen
  await field(start, "Distance du bord du perçage").fill("4");
  await choose(start, "Redimensionner");
  const edge: Point = [45, -12, 12];
  await stretch(start, edge, 0, 1.5);
  expect(Math.abs((await read(field(start, "Diamètre"))) - 15)).toBeLessThan(0.3);
  await stretch(start, edge, 2, 0.5);
  expect(Math.abs((await read(field(start, "Longueur"))) - 26)).toBeLessThan(0.5);
  await expect(field(start, "Distance du bord du perçage")).toHaveValue("4");
  await field(start, "Longueur").fill("30");
  await field(start, "Diamètre").fill("0");
  await expect(button(start, "OK")).toHaveAttribute("aria-disabled", "true");
  await field(start, "Diamètre").fill("16");
  await start.keyboard.press("Enter");

  await expect(button(start, "Zone interdite 1 Ø 16 × 30 mm")).toBeVisible();
  await expect(mark(start, "Zone interdite 1 · Cylindre")).toBeVisible();
  await expect.poll(() => studyOf(app).obstacles).toMatchObject([
    { shape: "cylinder", is_other_side: false, offset_mm: 4, diameter_mm: 16, length_mm: 30 },
  ]);
  // In a small window, its hole is far down the same list: that must not move under a double click.
  await start.setViewportSize({ width: 1280, height: 720 });
  await button(start, /^Zone interdite 1 /).dblclick();
  await expect(panel(start, "Zone interdite 1")).toBeVisible();
  await start.keyboard.press("Escape");
  // Every handle and every field until OK: one change.
  await start.keyboard.press("Control+z");
  await expect(tree(start)).toContainText("Aucune zone interdite");
  await expect.poll(() => redAround(start, [45, -12, 25])).toBe(0);
});

test("a box is placed with its handles or the keyboard, with the same result", async ({ app, start, parts }) => {
  test.setTimeout(60_000);
  await openStudy(app, start, parts("bracket.step"));
  await newObstacle(start, "Boîte");
  for (const [axis, value] of [["X", "75"], ["Y", "0"], ["Z", "7,5"]] as const) {
    await expect(place(start, axis)).toHaveValue(value);
    await expect(size(start, axis)).toHaveValue("15");
  }
  await expect.poll(() => redAround(start, [79, 3, 15])).toBeGreaterThan(0.8);

  // Even when the left button turns the view: a handle comes first.
  await button(start, "Tourner").click();
  const camera = await readCamera(start);
  await slide(start, BESIDE, 0, 12);
  expect(Math.abs((await read(place(start, "X"))) - 87)).toBeLessThan(0.3);
  expect(await readCamera(start)).toEqual(camera);
  await expect(place(start, "Y")).toHaveValue("0");
  await place(start, "X").fill("75");
  await slide(start, BESIDE, 2, 8);
  const z = await place(start, "Z").inputValue();
  const raised: Point = [75, 0, await read(place(start, "Z"))];
  expect(Math.abs(raised[2] - 15.5)).toBeLessThan(0.3);
  await choose(start, "Redimensionner");
  await stretch(start, raised, 1, 1.4);
  const depth = await size(start, "Y").inputValue();
  expect(Math.abs((await read(size(start, "Y"))) - 21)).toBeLessThan(0.3);
  await start.keyboard.press("Enter");
  await expect(button(start, /^Zone interdite 1 15 × /)).toBeVisible();

  // The same values, typed.
  await newObstacle(start, "Boîte");
  await place(start, "Z").fill(z);
  await size(start, "Y").fill(depth);
  await start.keyboard.press("Enter");
  await expect.poll(() => studyOf(app).obstacles.length).toBe(2);
  const [dragged, typed] = studyOf(app).obstacles;
  expect(typed).toEqual({ ...dragged, id: typed?.id, number: 2 });
  await start.keyboard.press("Control+z");
  await expect(button(start, /^Zone interdite 2 /)).toHaveCount(0);

  // Escape gives up what a handle did.
  await button(start, /^Zone interdite 1 /).dblclick();
  await expect(panel(start, "Zone interdite 1")).toBeVisible();
  await slide(start, raised, 0, 20);
  await expect(place(start, "X")).not.toHaveValue("75");
  await start.keyboard.press("Escape");
  await expect.poll(() => studyOf(app).obstacles).toEqual([dragged]);
});

test("the handles have the colours of X, Y and Z, never those of the zones", async ({ app, start, parts }) => {
  await openStudy(app, start, parts("bracket.step"));
  await newObstacle(start, "Boîte");
  await expect.poll(() => redAround(start, [79, 3, 15])).toBeGreaterThan(0.8);
  for (const name of ["sombre", "clair"]) {
    await button(start, `Passer au thème ${name}`).click();
    for (const [axis, token] of (["x", "y", "z"] as const).entries()) {
      const tip = await handleAt(start, BESIDE, axis as 0 | 1 | 2, 1);
      await expect.poll(() => distanceTo(start, tip, `--app-axis-${token}`), `${token}, ${name}`).toBeLessThan(4);
    }
  }
});

test("an obstacle on what is kept is named with it, and one click leads to it", async ({ app, start, parts }) => {
  test.setTimeout(60_000);
  await openStudy(app, start, parts("bracket.step"));
  await fixWall(start);
  await press10kg(start);
  await ready(start); // nothing is asked to keep the holes empty
  await expect(checks(start)).not.toContainText("interdite");

  await newObstacle(start, "Boîte");
  await place(start, "X").fill("4");
  await place(start, "Z").fill("45");
  await start.keyboard.press("Enter");
  const overlap = checks(start).getByRole("button", {
    name: "Zone interdite 1 recouvre la matière gardée par Fixation 1. Déplacez-la ou réduisez-la.",
  });
  await expect(overlap).toBeVisible();
  await expect(button(start, "Calcul")).toHaveAttribute("aria-disabled", "true");
  await overlap.click();
  await expect(panel(start, "Zone interdite 1")).toBeVisible();
  await place(start, "X").fill("40");
  await start.keyboard.press("Enter");
  await ready(start);

  // In front of a hole, from the menu of the view. Its far side is seen from here.
  await clickAt(start, [43.3, -10.3, 7], "right");
  await start.getByRole("menuitem", { name: "Interdire l'espace devant" }).click();
  await expect(panel(start, "Nouvelle zone interdite")).toContainText("Perçage 3, Ø 5 mm");
  await start.keyboard.press("Enter");
  await expect(button(start, /^Zone interdite 2 Ø 10 /)).toBeVisible();
  await button(start, "Masquer Zone interdite 2").click();
  await expect(mark(start, "Zone interdite 2 · Cylindre")).toHaveCount(0);
  await expect.poll(() => studyOf(app).obstacles.length).toBe(2);
});

test("obstacles follow the unit that is corrected afterwards", async ({ app, start, parts }) => {
  await app.createProject(parts("tiny.step")); // 0.5 × 0.3 × 0.2 mm, without any hole
  await openStep(start, "Étude");
  await settled(start);
  await button(start, "Zone interdite").click();
  await expect(start.getByRole("radio", { name: "Boîte" })).toBeChecked();
  await expect(start.getByRole("radio", { name: "Cylindre" })).toBeDisabled();
  await expect(panel(start, "Nouvelle zone interdite")).toContainText("Cette pièce n'a aucun perçage.");
  for (const axis of ["X", "Y", "Z"] as const) await size(start, axis).fill("0,1");
  await place(start, "X").fill("0,5");
  await start.keyboard.press("Enter");
  await expect(button(start, "Zone interdite 1 0,1 × 0,1 × 0,1 mm")).toBeVisible();
  await message(start).getByRole("button", { name: "pouces" }).click();
  await expect(button(start, "Zone interdite 1 2,54 × 2,54 × 2,54 mm")).toBeVisible();
  await button(start, /^Zone interdite 1 /).dblclick();
  await expect(place(start, "X")).toHaveValue("12,7");
});

test("nothing stays in French about the obstacles in English", async ({ app, start, parts }) => {
  const french = /[éèêàçù]|\b(zones?|interdite?s?|perçages?|matière|aucune|boîte|cylindre|poignées?|longueur)\b/i;
  const isEnglish = async () => expect(await start.locator("body").innerText()).not.toMatch(french);
  await openStudy(app, start, parts("bracket.step"));
  await fixWall(start);
  await start.getByRole("button", { name: "Passer en anglais" }).click();
  await button(start, "Obstacle region").click();
  await isEnglish();
  await start.getByRole("button", { name: /^Hole 3\b/ }).click();
  await start.getByRole("textbox", { name: "Diameter" }).fill("0");
  await isEnglish();
  await start.getByRole("textbox", { name: "Diameter" }).fill("12.5");
  await choose(start, "Resize");
  await isEnglish();
  await start.keyboard.press("Enter");
  await expect(button(start, "Obstacle region 1 Ø 12.5 × 52 mm")).toBeVisible();
  await button(start, "Obstacle region").click();
  await choose(start, "Box");
  const centre = start.getByRole("group", { name: "Position of the centre (mm)" });
  await centre.getByRole("textbox", { name: "X" }).fill("4");
  await centre.getByRole("textbox", { name: "Z" }).fill("45");
  await isEnglish();
  await start.keyboard.press("Enter");
  await expect(start.getByRole("region", { name: "Check before solving" })).toContainText(
    "Obstacle region 2 overlaps the matter kept by Support 1.",
  );
  await isEnglish();
});

test("the view stays fluid with 20 elements, and while a handle is dragged", async ({ app, start, parts }) => {
  test.setTimeout(60_000);
  await openStudy(app, start, parts("plate_500.step"));
  const { part } = await app.call<ModelState>("GET", "model");
  const { id, revision, content } = await app.call<OpenProject>("GET", "project");
  const [study] = content.studies;
  if (!part || !study) throw new Error("no part");
  const faces = (at: number) => [...(part.holes[at]?.faces ?? [])];
  const each = <T>(count: number, make: (number: number) => T) => Array.from({ length: count }, (_, i) => make(i + 1));
  const [caseOne] = study.load_cases;
  if (!caseOne) throw new Error("no case");
  const full = {
    ...study,
    supports: each(4, (number) => ({
      id: `support-${number}`, number, faces: faces(number), kind: "fixed", preserved_thickness_mm: 3,
    })),
    load_cases: [{
      ...caseOne,
      loads: each(6, (number) => ({
        id: `load-${number}`, number, faces: faces(40 * number), force_n: 50 * number,
        direction: { kind: "x", vector: null, is_reversed: false }, preserved_thickness_mm: 3,
      })),
    }],
    preserved: each(4, (number) => ({ id: `zone-${number}`, number, faces: faces(100 + 30 * number), thickness_mm: 5 })),
    obstacles: each(6, (number) => ({
      id: `obstacle-${number}`, number, shape: "cylinder", hole_faces: faces(300 + 20 * number),
      is_other_side: false, offset_mm: 0, diameter_mm: 12, length_mm: 40,
    })),
  };
  await app.call("PUT", "project/content", new Blob(
    [JSON.stringify({ project_id: id, revision, content: { ...content, studies: [full] } })],
    { type: "application/json" },
  ));
  await start.reload();
  await openStep(start, "Étude");
  await settled(start);
  await expect(mark(start, "Zone interdite 6 · Cylindre")).toBeVisible();
  await expect(viewer(start).getByRole("img", { name: /^(Fixation|Zone interdite) / })).toHaveCount(10);

  const turning = await turnAndCountImages(start);
  await settled(start);
  await newObstacle(start, "Boîte");
  const middle: Point = [await read(place(start, "X")), await read(place(start, "Y")), await read(place(start, "Z"))];
  const taken = await onScreen(start, await handleAt(start, middle, 0));
  await start.mouse.move(taken.x, taken.y);
  await start.mouse.down();
  const dragging = await countImages(start, { of: place(start, "X"), attribute: "value" }, (step) => ({
    x: taken.x - 100 * Math.abs(Math.sin(step / 25)),
    y: taken.y,
  }));
  await start.mouse.up();
  console.log(`20 elements: ${turning.toFixed(0)} images/s while turning, ${dragging.toFixed(0)} while dragging a handle`);
  expect(turning).toBeGreaterThan(30);
  expect(dragging).toBeGreaterThan(30);
});
