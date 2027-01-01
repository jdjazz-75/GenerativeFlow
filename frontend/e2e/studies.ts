/** The study step in the journeys: its panels, its tools, and what is written on the disk. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import type { OpenProject, Study } from "../src/lib/api/client";
import { expect, readCamera, type RunningApp } from "./fixtures";
import { onScreen, openStep, settled, viewer } from "./parts";

export type Point = readonly [number, number, number];

/** In the bracket: the wall has holes 1 and 2, along X. The plate has holes 3 and 4, along Z. */
export const PLATE: Point = [30, 0, 8];
export const END: Point = [60, 0, 4];
export const WALL: Point = [8, 0, 25];

export const browser = (page: Page) => page.getByRole("region", { name: "Navigateur" });
export const tree = (page: Page) => page.getByRole("region", { name: "Étude 1" });
export const checks = (page: Page) => page.getByRole("region", { name: "Contrôle avant calcul" });
export const panel = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
export const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
export const hole = (page: Page, number: number) => browser(page).getByRole("button", { name: new RegExp(`^Perçage ${number}\\b`) });
export const force = (page: Page) => page.getByRole("textbox", { name: "Force totale" });
export const choose = (page: Page, name: string) => page.getByRole("radio", { name, exact: true }).click();
export const ready = (page: Page) => expect(checks(page)).toContainText("L'étude est prête.");
export const mark = (page: Page, name: string) => viewer(page).getByRole("img", { name });

export async function clickAt(page: Page, point: Point, button: "left" | "right" = "left") {
  const { x, y } = await onScreen(page, point);
  await page.mouse.click(x, y, { button });
}

type Pixel = readonly [red: number, green: number, blue: number];

/** The pixels of the view around a point of the part, without the mouse. */
async function pixelsAround(page: Page, point: Point, width: number): Promise<Pixel[]> {
  const { x, y } = await onScreen(page, point);
  await page.mouse.move(5, 5);
  const image = await page.screenshot({ clip: { x: x - width / 2, y: y - width / 2, width, height: width } });
  return page.evaluate(
    async (data) => {
      const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const canvas = new OffscreenCanvas(picture.width, picture.height).getContext("2d");
      if (!canvas) throw new Error("no canvas");
      canvas.drawImage(picture, 0, 0);
      const { data: pixels } = canvas.getImageData(0, 0, picture.width, picture.height);
      return Array.from({ length: pixels.length / 4 }, (_, index) => {
        const [red = 0, green = 0, blue = 0] = pixels.subarray(4 * index);
        return [red, green, blue] as const;
      });
    },
    image.toString("base64"),
  );
}

/**
 * Share of the pixels around a point of the part that are green, as the matter that is kept, or red, as a
 * space to keep empty. Nothing else is, in the light theme.
 */
export async function shareAround(page: Page, point: Point, color: "green" | "red", width = 6) {
  const pixels = await pixelsAround(page, point, width);
  const isColored = ([red, green, blue]: Pixel) =>
    color === "red" ? red > Math.max(green, blue) + 15 : green > Math.max(red, blue) + 15;
  return pixels.filter(isColored).length / pixels.length;
}

/** How far this colour of the theme is from the closest pixel around a point: 0 when it is there. */
export async function distanceTo(page: Page, point: Point, token: string, width = 16) {
  const written = await page.evaluate((name) => getComputedStyle(document.documentElement).getPropertyValue(name), token);
  const wanted = [1, 3, 5].map((at) => parseInt(written.trim().slice(at, at + 2), 16));
  const pixels = await pixelsAround(page, point, width);
  return Math.min(...pixels.map((pixel) => Math.max(...wanted.map((value, i) => Math.abs(value - (pixel[i] ?? 0))))));
}

/** The mean colour around a point of the part, to compare it with the one of another moment. */
export async function colorAround(page: Page, point: Point, width = 6): Promise<Pixel> {
  const pixels = await pixelsAround(page, point, width);
  const mean = (channel: 0 | 1 | 2) => pixels.reduce((sum, pixel) => sum + pixel[channel], 0) / pixels.length;
  return [mean(0), mean(1), mean(2)];
}

type Axis = 0 | 1 | 2;

const moved = (point: Point, axis: Axis, by: number): Point => {
  const place: [number, number, number] = [...point];
  place[axis] += by;
  return place;
};

/** Size of the handles, compared with the usual one, and share of their length where the mouse takes them. */
const HANDLE = { size: 0.8, share: 0.8 };

/** Where to take the handle of X, Y or Z, for something that has its handles on `anchor`. */
export async function handleAt(page: Page, anchor: Point, axis: Axis, share = HANDLE.share) {
  const { azimuth, polar, distance, target } = await readCamera(page);
  const toEye = [
    target[0] + distance * Math.sin(polar) * Math.cos(azimuth),
    target[1] + distance * Math.sin(polar) * Math.sin(azimuth),
    target[2] + distance * Math.cos(polar),
  ].map((place, i) => place - (anchor[i] ?? 0));
  // It has the same length on the screen at any distance, and turns towards the eye.
  const length = (HANDLE.size * Math.hypot(...toEye) * 1.9 * Math.tan((Math.PI * 35) / 360)) / 7;
  return moved(anchor, axis, Math.sign(toEye[axis] ?? 0) * length * share);
}

/** Drag from a point of the part to another. */
async function drag(page: Page, from: Point, to: Point) {
  const [start, end] = [await onScreen(page, from), await onScreen(page, to)];
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 6 });
  await page.mouse.up();
}

/** Move by some mm what has its handles on `anchor`. */
export async function slide(page: Page, anchor: Point, axis: Axis, by: number) {
  const handle = await handleAt(page, anchor, axis);
  await drag(page, handle, moved(handle, axis, by));
}

/** Make it larger, or smaller. */
export async function stretch(page: Page, anchor: Point, axis: Axis, times: number) {
  const handle = await handleAt(page, anchor, axis);
  await drag(page, handle, moved(anchor, axis, times * (handle[axis] - anchor[axis])));
}

export const contentOf = (app: RunningApp) =>
  JSON.parse(readFileSync(join(app.projectsDir, "bracket", "project.json"), "utf-8")) as OpenProject["content"];
export const studyOf = (app: RunningApp) => contentOf(app).studies[0] as Study;
export const loadsOf = (app: RunningApp) => studyOf(app).load_cases[0]?.loads ?? [];

/** The bracket, in the study step. */
export async function openStudy(app: RunningApp, page: Page, path: string) {
  await app.createProject(path);
  await openStep(page, "Étude");
  await settled(page);
}

export async function fixWall(page: Page) {
  await button(page, "Fixation").click();
  await hole(page, 1).click();
  await hole(page, 2).click({ modifiers: ["Control"] });
  await page.keyboard.press("Enter");
  await expect(button(page, /^Fixation 1 Fixe · 2 perçages/)).toBeVisible();
}

export async function press10kg(page: Page) {
  await button(page, "Effort").click();
  await clickAt(page, PLATE);
  await page.keyboard.type("10");
  await page.keyboard.press("Enter");
  await expect(button(page, /^Effort 1 10 kg · 1 face/)).toBeVisible();
}

const json = (content: unknown) => new Blob([JSON.stringify(content)], { type: "application/json" });

/** Change the open project without the interface, before a page shows it. */
export async function writeContent(app: RunningApp, change: (content: OpenProject["content"]) => Partial<OpenProject["content"]>) {
  const { id, revision, content } = await app.call<OpenProject>("GET", "project");
  await app.call("PUT", "project/content", json({ project_id: id, revision, content: { ...content, ...change(content) } }));
}
