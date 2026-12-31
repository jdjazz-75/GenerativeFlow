import type { Page } from "@playwright/test";

import { serveBigPart } from "./bigPart";
import { expect, open, readCamera, test, turnAndCountImages } from "./fixtures";
import { importPart, onScreen, properties, settled, viewer } from "./parts";

type Point = readonly [number, number, number];

/** In drilled_block, whose blind hole is 3 mm wide and goes from z = 10 down to z = 2, at x = 0 and y = 10. */
const BOTTOM_OF_BLIND_HOLE: Point = [-0.7, 10, 2];
/** Inside the matter, on the planes x = 0 and z = 0. */
const INSIDE: Point = [0, 5, 0];
const TOP_LEFT: Point = [-30, -15, 10];
const TOP_RIGHT: Point = [30, -15, 10];

const tool = (page: Page) => page.getByRole("button", { name: "Plan de coupe" });
const slider = (page: Page) => page.getByRole("slider", { name: "Position" });
const axis = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });
const flip = (page: Page) => page.getByRole("button", { name: "Inverser le côté" });
/** The lines of the grid pass in front of the cut matter. */
const toggleGrid = (page: Page) => page.getByRole("button", { name: "Grille", exact: true }).click();
const nothingSelected = (page: Page) => expect(properties(page)).toContainText("Cliquez sur une face ou un perçage");

async function clickAt(page: Page, point: Point, button: "left" | "right" = "left") {
  const { x, y } = await onScreen(page, point);
  await page.mouse.click(x, y, { button });
}

/** Share of the pixels around a point of the part that have the colour of the cut matter. */
async function cutAround(page: Page, point: Point, width = 8) {
  const { x, y } = await onScreen(page, point);
  await page.mouse.move(5, 5); // no highlight, no tooltip
  await page.waitForTimeout(100);
  const image = await page.screenshot({ clip: { x: x - width / 2, y: y - width / 2, width, height: width } });
  return page.evaluate(async (data) => {
    const token = getComputedStyle(document.documentElement).getPropertyValue("--app-cut").trim();
    const wanted = [1, 3, 5].map((at) => parseInt(token.slice(at, at + 2), 16));
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(picture.width, picture.height).getContext("2d");
    if (!canvas) throw new Error("no canvas");
    canvas.drawImage(picture, 0, 0);
    const { data: pixels } = canvas.getImageData(0, 0, picture.width, picture.height);
    let same = 0;
    for (let at = 0; at < pixels.length; at += 4) {
      if (wanted.every((value, channel) => Math.abs(value - (pixels[at + channel] ?? 0)) <= 3)) same++;
    }
    return same / (pixels.length / 4);
  }, image.toString("base64"));
}

test("the section plane shows the inside, and only what is visible can be selected", async ({ home, parts }) => {
  await importPart(home, parts("drilled_block.step"));
  await toggleGrid(home);
  const measures = await properties(home).getByText("Volume").locator("..").textContent();
  const camera = await readCamera(home);
  expect(await cutAround(home, INSIDE)).toBe(0);

  await tool(home).click();
  await expect(tool(home)).toHaveAttribute("aria-pressed", "true");
  await expect(slider(home)).toHaveAttribute("aria-valuetext", "0 mm");
  expect(await cutAround(home, INSIDE)).toBe(1);
  expect(await cutAround(home, BOTTOM_OF_BLIND_HOLE, 2)).toBe(0); // a few pixels wide

  // The bottom of the blind hole, out of reach without the plane.
  await clickAt(home, BOTTOM_OF_BLIND_HOLE);
  await expect(properties(home)).toContainText("TypePlanAire7,07 mm²");
  await clickAt(home, INSIDE); // not a face of the part
  await clickAt(home, INSIDE, "right");
  await expect(home.getByRole("menu")).toHaveCount(0);
  await expect(properties(home)).toContainText("TypePlanAire7,07 mm²");
  await clickAt(home, TOP_RIGHT); // hidden
  await nothingSelected(home);
  await clickAt(home, TOP_LEFT);
  await expect(properties(home)).toContainText("TypePlan");
  await home.keyboard.press("Escape");

  // Turned over, the camera sees the outside of the other half.
  await flip(home).click();
  expect(await cutAround(home, INSIDE)).toBe(0);
  await clickAt(home, TOP_LEFT);
  await nothingSelected(home);
  await clickAt(home, TOP_RIGHT);
  await expect(properties(home)).toContainText("TypePlan");
  await home.keyboard.press("Escape");

  // The part itself never changed.
  await properties(home).getByRole("button", { name: "Fermer" }).click();
  await expect(slider(home)).toHaveCount(0);
  await expect(tool(home)).toHaveAttribute("aria-pressed", "false");
  expect(await cutAround(home, INSIDE)).toBe(0);
  await clickAt(home, TOP_LEFT);
  await expect(properties(home)).toContainText("TypePlan");
  expect(await properties(home).getByText("Volume").locator("..").textContent()).toBe(measures);
  expect(await readCamera(home)).toEqual(camera);
});

test("the plane moves along each axis, from one end of the part to the other", async ({ home, parts }) => {
  await importPart(home, parts("drilled_block.step"));
  await toggleGrid(home);
  await tool(home).click();
  for (const [name, half, position, inside] of [
    ["X", 40, -20, [-20, 8, -3]],
    ["Y", 20, 12, [-10, 12, -3]],
    ["Z", 10, -3, [-10, 12, -3]],
  ] as const) {
    await axis(home, name).check();
    await expect(slider(home)).toHaveAttribute("aria-valuetext", "0 mm");
    await slider(home).focus();
    await home.keyboard.press("End");
    await expect(slider(home)).toHaveAttribute("aria-valuetext", `${half} mm`);
    await home.keyboard.press("Home");
    await expect(slider(home)).toHaveAttribute("aria-valuetext", `-${half} mm`);
    await home.keyboard.press("ArrowRight");
    await expect(slider(home)).toHaveAttribute("aria-valuetext", `-${half - 1},9 mm`);

    // Through a point inside the matter. The slider counts in tenths of a millimetre.
    await slider(home).fill(String(10 * position));
    expect(await cutAround(home, inside), name).toBe(1);
  }

  // The view follows the mouse on the slider.
  const track = await slider(home).boundingBox();
  if (!track) throw new Error("no slider");
  await home.mouse.move(track.x + track.width / 2, track.y + track.height / 2);
  await home.mouse.down();
  await home.mouse.move(track.x + track.width - 1, track.y + track.height / 2, { steps: 5 });
  await expect(slider(home)).toHaveAttribute("aria-valuetext", "10 mm");
  await home.mouse.up();
  expect(await cutAround(home, TOP_LEFT)).toBe(0); // exactly on the top, which stays whole
  await clickAt(home, TOP_LEFT);
  await expect(properties(home)).toContainText("TypePlan");
});

test("the settings of the plane are always within reach, and another part starts whole", async ({ home, parts }) => {
  await importPart(home, parts("drilled_block.step"));
  await properties(home).getByRole("button", { name: "Replier le panneau" }).click();
  await tool(home).click();
  await expect(slider(home)).toBeVisible();
  await tool(home).click();
  await expect(slider(home)).toHaveCount(0);
  await home.getByRole("button", { name: "À propos" }).click();
  await tool(home).click();
  await expect(slider(home)).toBeVisible();

  // Not while a solid must be chosen. When the user gives up, the part comes back as it was.
  await importPart(home, parts("two_solids.step"));
  await expect(tool(home)).toHaveAttribute("aria-disabled", "true");
  await home.mouse.move(5, 5);
  await tool(home).hover();
  await expect(home.getByRole("tooltip")).toContainText("importer une pièce");
  await home.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(tool(home)).toHaveAttribute("aria-pressed", "true");

  await importPart(home, parts("bracket.step"));
  await expect(slider(home)).toHaveCount(0);
  await expect(tool(home)).toHaveAttribute("aria-pressed", "false");
});

test("the view stays fluid with a section plane through 500,000 triangles", async ({ app, page }) => {
  test.setTimeout(60_000);
  app.forgetPreferences();
  await serveBigPart(page);
  await open(app, page);
  await expect(viewer(page)).toHaveAttribute("data-part", "ball", { timeout: 20_000 });
  await settled(page);
  await toggleGrid(page);
  await tool(page).click();
  expect(await cutAround(page, [0, 0, 0])).toBe(1);
  await toggleGrid(page);

  const images = await turnAndCountImages(page);
  const delays = await slider(page).evaluate(async (input: HTMLInputElement) => {
    const image = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const measured: number[] = [];
    for (let i = 0; i < 60; i++) {
      const start = performance.now();
      // As the browser does: React ignores a value set on the element itself.
      Reflect.set(HTMLInputElement.prototype, "value", String(Math.round(400 * Math.sin(i))), input);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await image(); // drawn here
      await image(); // and shown before this one
      measured.push(performance.now() - start);
    }
    return measured.sort((a, b) => a - b);
  });
  const [median = 0, slowest = 0] = [delays[30], delays.at(-1)];
  console.log(`section, 500,000 triangles: ${images.toFixed(0)} images/s, plane moved in ${median.toFixed(0)} ms, at worst ${slowest.toFixed(0)} ms`);
  expect(images).toBeGreaterThan(30);
  expect(slowest).toBeLessThan(100);
});
