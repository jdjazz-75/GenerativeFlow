import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

import type { Locator, Page } from "@playwright/test";

import type { ModelState } from "../src/lib/api/client";
import { BACKEND, expect, PYTHON, readCamera, test as base } from "./fixtures";

/** The STEP files of the engine tests, written once per worker. */
export const test = base.extend<object, { parts: (name: string) => string }>({
  parts: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const folder = mkdtempSync(join(tmpdir(), "generativeflow-parts-"));
      execFileSync(PYTHON, [join(BACKEND, "tests", "fixtures", "make_parts.py"), folder], { stdio: "ignore" });
      await use((name) => join(folder, name));
      rmSync(folder, { recursive: true, force: true });
    },
    { scope: "worker", timeout: 60_000 },
  ],
});

export const viewer = (page: Page) => page.getByTestId("viewer");
export const properties = (page: Page) => page.getByRole("region", { name: "Propriétés", exact: true });
export const message = (page: Page) => page.getByRole("region", { name: "Vue 3D" }).getByRole("alert");

export const chooseFile = (page: Page, path: string) => page.getByTestId("step-file").setInputFiles(path);

/** Import a file with the button, and wait until the view shows something new. */
export async function importPart(page: Page, path: string) {
  // The part of the previous test may still be on its way to a page that has just opened.
  const answer = await page.request.get(new URL("/api/model", page.url()).href);
  const { part, choice } = (await answer.json()) as ModelState;
  const previous = (choice ?? part)?.id ?? null;
  if (previous !== null) await expect(viewer(page)).toHaveAttribute("data-part", previous);
  await chooseFile(page, path);
  await expect(viewer(page)).toHaveAttribute("data-part", /./, { timeout: 15_000 });
  if (previous !== null) await expect(viewer(page)).not.toHaveAttribute("data-part", previous, { timeout: 15_000 });
  await settled(page);
}

/** Wait until the camera stops moving. */
export async function settled(page: Page) {
  let last = "";
  await expect
    .poll(
      async () => {
        const [before, now] = [last, JSON.stringify(await readCamera(page))];
        last = now;
        return before === now;
      },
      { intervals: [150] },
    )
    .toBe(true);
}

/** Drop a file on an element, as the Windows explorer does. */
export async function dropFile(target: Locator, path: string) {
  const data = await target.evaluateHandle(
    (_, { name, content }) => {
      const bytes = Uint8Array.from(atob(content), (letter) => letter.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], name));
      return transfer;
    },
    { name: basename(path), content: readFileSync(path).toString("base64") },
  );
  await target.dispatchEvent("dragover", { dataTransfer: data });
  await target.dispatchEvent("drop", { dataTransfer: data });
}

const HALF_FOV = (35 * Math.PI) / 360;

/** Where a point of the part, in mm, is on the screen. */
export async function onScreen(page: Page, [x, y, z]: readonly [number, number, number]) {
  const box = await viewer(page).boundingBox();
  if (!box) throw new Error("no viewer");
  const { azimuth, polar, distance, target } = await readCamera(page);
  const [dx, dy, dz] = [x - target[0], y - target[1], z - target[2]];
  const [sinA, cosA, sinP, cosP] = [Math.sin(azimuth), Math.cos(azimuth), Math.sin(polar), Math.cos(polar)];
  const right = -sinA * dx + cosA * dy;
  const up = -cosP * cosA * dx - cosP * sinA * dy + sinP * dz;
  const depth = distance - (sinP * cosA * dx + sinP * sinA * dy + cosP * dz);
  const scale = box.height / 2 / Math.tan(HALF_FOV) / depth;
  return { x: box.x + box.width / 2 + right * scale, y: box.y + box.height / 2 - up * scale };
}
