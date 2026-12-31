import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { onScreen, viewer } from "./parts";
import {
  browser,
  button,
  checks,
  choose,
  clickAt,
  fixWall,
  hole,
  openStudy,
  panel,
  type Point,
  press10kg,
  ready,
  studyOf,
  tree,
  WALL,
} from "./studies";

/** On the top of the plate, 2 mm away from the edge of hole 3, and far from it. */
const NEAR_HOLE: Point = [45, -7.5, 8];
const FAR_FROM_HOLE: Point = [30, 0, 8];

const thickness = (page: Page) => page.getByRole("textbox", { name: "Matière gardée autour" });
const zones = (page: Page) => tree(page).getByRole("list", { name: "Zones conservées" });
const allHoles = (page: Page) => button(page, "Conserver tous les perçages");

/** Share of the pixels around a point of the part that are green. Nothing else is, in the light theme. */
async function greenAround(page: Page, point: Point, width = 6) {
  const { x, y } = await onScreen(page, point);
  await page.mouse.move(5, 5);
  const image = await page.screenshot({ clip: { x: x - width / 2, y: y - width / 2, width, height: width } });
  return page.evaluate(async (data) => {
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(picture.width, picture.height).getContext("2d");
    if (!canvas) throw new Error("no canvas");
    canvas.drawImage(picture, 0, 0);
    const { data: pixels } = canvas.getImageData(0, 0, picture.width, picture.height);
    let green = 0;
    for (let at = 0; at < pixels.length; at += 4) {
      const [red = 0, value = 0, blue = 0] = pixels.subarray(at, at + 3);
      if (value > red + 15 && value > blue + 15) green++;
    }
    return green / (pixels.length / 4);
  }, image.toString("base64"));
}

test("what is fixed or loaded is kept, and every hole is in one click", async ({ app, start, parts }) => {
  test.setTimeout(60_000);
  await openStudy(app, start, parts("bracket.step"));
  await expect(zones(start)).toContainText("Aucune zone conservée");
  await fixWall(start);
  await expect(button(start, "D'office : Fixation 1 3 mm")).toBeVisible();
  await expect.poll(() => greenAround(start, NEAR_HOLE)).toBe(0);

  await allHoles(start).click();
  await expect(button(start, "Zone conservée 1 3 mm")).toBeVisible();
  await expect.poll(() => greenAround(start, NEAR_HOLE)).toBeGreaterThan(0.8);
  expect(await greenAround(start, FAR_FROM_HOLE)).toBe(0);
  await expect(allHoles(start)).toHaveAttribute("aria-disabled", "true");
  await allHoles(start).hover();
  await expect(start.getByRole("tooltip")).toContainText("Tous les perçages sont déjà dans une zone conservée.");

  // Without the support, its holes are still kept: they were also chosen.
  await button(start, "Supprimer Fixation 1").click();
  await expect(zones(start)).not.toContainText("D'office");
  await expect.poll(() => studyOf(app)).toMatchObject({ supports: [], preserved: [{ number: 1, thickness_mm: 3 }] });
  expect(studyOf(app).preserved[0]?.faces).toHaveLength(4);
  await start.keyboard.press("Control+z");
  await start.keyboard.press("Control+z");
  await expect(button(start, "Zone conservée 1 3 mm")).toHaveCount(0);
  await expect.poll(() => greenAround(start, NEAR_HOLE)).toBe(0);
});

test("a thickness is seen while it is written, and one that weighs too much is explained", async ({ app, start, parts }) => {
  test.setTimeout(60_000);
  await openStudy(app, start, parts("bracket.step"));
  await fixWall(start);
  await press10kg(start);
  await ready(start);

  await button(start, "Zone conservée").click();
  await hole(start, 3).click();
  await expect(panel(start, "Nouvelle zone conservée")).toContainText("1 perçage");
  await thickness(start).fill("0");
  await expect(button(start, "OK")).toHaveAttribute("aria-disabled", "true");
  await thickness(start).fill("1,5");
  await start.keyboard.press("Enter");
  await expect(checks(start)).toContainText("Zone conservée 1 ne garde que 1,5 mm de matière");
  await ready(start); // only a warning

  await checks(start).getByRole("button", { name: /ne garde que 1,5 mm/ }).click();
  await expect(panel(start, "Zone conservée 1")).toBeVisible();
  await expect.poll(() => greenAround(start, WALL)).toBe(0);
  await thickness(start).fill("30");
  await start.keyboard.press("Enter");
  await expect(checks(start)).toContainText(/Les zones conservées pèsent [\d,]+ g, plus que la masse visée de 11,9 g/);
  await expect(button(start, "Calcul")).toHaveAttribute("aria-disabled", "true");

  // The tool shows what it will keep, and gives it up with Escape.
  await start.keyboard.press("Control+z");
  await ready(start);
  await clickAt(start, WALL, "right");
  await start.getByRole("menuitem", { name: "Conserver" }).click();
  await expect.poll(() => greenAround(start, [8, 0, 45])).toBe(0); // chosen: in the colour of the selection
  await thickness(start).fill("8");
  await expect.poll(() => greenAround(start, [4, 0, 50])).toBeGreaterThan(0.8); // the top of the wall, right through
  await start.keyboard.press("Escape");
  await expect.poll(() => greenAround(start, [4, 0, 50])).toBe(0);
  await expect(browser(start)).not.toContainText("Zone conservée 2");
});

test("the matter is seen inside the part, and cut with it", async ({ app, start, parts }) => {
  await openStudy(app, start, parts("bracket.step"));
  await allHoles(start).click();
  /** Around hole 3, in the middle of the plate. */
  const inside: Point = [45, -7.5, 4];
  await button(start, "Transparent").click();
  await expect.poll(() => greenAround(start, inside)).toBeGreaterThan(0.8);
  await button(start, "Avec arêtes").click();
  await button(start, "Plan de coupe").click();
  await choose(start, "Z");
  const slider = start.getByRole("slider", { name: "Position" });
  await slider.fill("40"); // z = 4
  await expect.poll(() => greenAround(start, inside)).toBeGreaterThan(0.8);
  expect(await greenAround(start, [30, 0, 4])).toBe(0); // the cut matter of the part has its own colour
  await expect(viewer(start)).toBeVisible();
});

test("a part without any hole says so", async ({ app, start, parts }) => {
  await openStudy(app, start, parts("huge.step"));
  await expect(allHoles(start)).toHaveAttribute("aria-disabled", "true");
  await allHoles(start).hover();
  await expect(start.getByRole("tooltip")).toContainText("Cette pièce n'a aucun perçage.");
});

test("nothing stays in French about the preserved regions in English", async ({ app, start, parts }) => {
  const french = /[éèêàçù]|\b(zones?|conserver|perçages?|matière|aucune|office)\b/i;
  const isEnglish = async () => expect(await start.locator("body").innerText()).not.toMatch(french);
  await openStudy(app, start, parts("bracket.step"));
  await fixWall(start);
  await start.getByRole("button", { name: "Passer en anglais" }).click();
  await expect(button(start, "Automatic: Support 1 3 mm")).toBeVisible();
  await button(start, "Preserved region").click();
  await clickAt(start, WALL);
  await start.getByRole("textbox", { name: "Matter kept around" }).fill("1.5");
  await isEnglish();
  await start.keyboard.press("Enter");
  await expect(button(start, "Preserved region 1 1.5 mm")).toBeVisible();
  await expect(start.getByRole("region", { name: "Check before solving" })).toContainText("Preserved region 1 only keeps 1.5 mm");
  await isEnglish();
  await button(start, "Preserve all holes").click();
  await expect(button(start, "Preserve all holes")).toHaveAttribute("aria-disabled", "true");
  await isEnglish();
});
