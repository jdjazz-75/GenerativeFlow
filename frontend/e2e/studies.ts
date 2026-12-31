/** The study step in the journeys: its panels, its tools, and what is written on the disk. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import type { OpenProject, Study } from "../src/lib/api/client";
import { expect, type RunningApp } from "./fixtures";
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
