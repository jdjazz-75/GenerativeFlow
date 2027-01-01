import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import { expect, open, test } from "./fixtures";

type Texts = { [key: string]: string | Texts };

const readTexts = (language: string) =>
  JSON.parse(readFileSync(join(import.meta.dirname, "..", "src", "i18n", `${language}.json`), "utf-8")) as Texts;

const flatten = (texts: Texts): string[] =>
  Object.values(texts).flatMap((value) => (typeof value === "string" ? [value] : flatten(value)));

/** Pieces of text, without the inserted values, that only exist in one language. */
function onlyIn(language: "fr" | "en") {
  const own = flatten(readTexts(language)).flatMap((text) => text.split(/{{.*?}}/).map((piece) => piece.trim()));
  const other = flatten(readTexts(language === "fr" ? "en" : "fr")).join("\n");
  return [...new Set(own)].filter((piece) => /\p{L}{2}/u.test(piece) && !other.includes(piece));
}

/** Everything that can be read on the page or by a screen reader, the help of each button included. */
async function readPage(page: Page) {
  const read = () =>
    page.evaluate(() => {
      const labels = [...document.querySelectorAll("[aria-label]")].map((element) => element.ariaLabel);
      return [document.title, document.body.innerText, ...labels].join("\n");
    });
  const texts = [await read()];
  for (const button of await page.getByRole("button").all()) {
    await page.mouse.move(700, 400); // a tooltip must not hide the next button
    await button.hover();
    texts.push(
      await page.evaluate(async () => {
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
        return document.querySelector<HTMLElement>("[role=tooltip]")?.innerText ?? "";
      }),
    );
  }
  await page.mouse.move(700, 400);
  return texts.join("\n");
}

const isWord = (text: string, piece: string) =>
  ` ${text} `.split(piece).some((before, index, parts) => {
    const after = parts[index + 1];
    return after !== undefined && !/\p{L}$/u.test(before) && !/^\p{L}/u.test(after);
  });

const theme = (page: Page) => page.locator("html").getAttribute("data-theme");
const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const width = async (page: Page, name: string) =>
  Math.round((await page.getByRole("region", { name, exact: true }).boundingBox())?.width ?? 0);

async function chooseTheme(page: Page, name: string) {
  await page.getByRole("button", { name: "Réglages" }).click();
  await page.getByRole("menuitemradio", { name }).click();
}

async function dragEdge(page: Page, panel: string, dx: number) {
  const box = await page.getByRole("region", { name: panel, exact: true }).getByRole("separator").boundingBox();
  if (!box) throw new Error("no edge");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + 30, { steps: 10 });
  await page.mouse.up();
}

test("starts in French with the light theme", async ({ home }) => {
  await expect(home.locator("html")).toHaveAttribute("lang", "fr");
  expect(await theme(home)).toBe("light");
});

test("the language changes everywhere, without reloading the page", async ({ app, home }) => {
  test.setTimeout(60_000);
  await home.evaluate(() => Object.assign(window, { sameDocument: true }));
  await home.getByRole("button", { name: "À propos" }).click();
  await home.getByRole("button", { name: "Tester le moteur" }).click();
  await expect(home.getByRole("progressbar")).toBeVisible();
  await home.getByRole("region", { name: "Navigateur" }).getByRole("button", { name: "Replier" }).click();

  const switchTo = {
    en: () => home.getByRole("button", { name: "Passer en anglais" }).click(),
    fr: () => home.getByRole("button", { name: "Switch to French" }).click(),
  };
  const settings = { en: "Settings", fr: "Réglages" };
  const checkZones = async (language: "en" | "fr", zones: () => Promise<string>) => {
    const text = await zones();
    const foreign = onlyIn(language === "en" ? "fr" : "en").filter((piece) => isWord(text, piece));
    expect(foreign, `left in the other language, in ${language}`).toEqual([]);
    const own = onlyIn(language).filter((piece) => isWord(text, piece));
    expect(own.length, `texts found in ${language}`).toBeGreaterThan(20);
  };

  for (const language of ["en", "fr"] as const) {
    await switchTo[language]();
    await expect(home.locator("html")).toHaveAttribute("lang", language);
    await checkZones(language, () => readPage(home));
    await home.getByRole("button", { name: settings[language] }).click();
    await checkZones(language, () => readPage(home));
    await home.keyboard.press("Escape");
  }
  expect(await home.evaluate(() => "sameDocument" in window)).toBe(true);

  // Messages of a stopped engine: changing the language does not need it.
  await app.stop();
  await expect(home.getByRole("alert")).toBeVisible({ timeout: 5000 });
  await switchTo.en();
  await expect(home.getByRole("alert")).toContainText("The engine is not responding");
  await checkZones("en", () => readPage(home));
  await app.restart();
  await expect(home.getByRole("region", { name: "Status" })).toContainText("Engine ready", { timeout: 5000 });
  // The choice made meanwhile reached the engine: another tab has it.
  const other = await home.context().newPage();
  await expect(async () => {
    await open(app, other);
    await expect(other.locator("html")).toHaveAttribute("lang", "en", { timeout: 500 });
  }).toPass({ timeout: 20_000 }); // the project is read again after a restart
  await other.close();
});

test("the theme can be light, dark, or the one of Windows", async ({ home }) => {
  const light = await background(home);
  await home.getByRole("button", { name: "Passer au thème sombre" }).click();
  expect(await theme(home)).toBe("dark");
  const dark = await background(home);
  expect(dark).not.toBe(light);
  await home.getByRole("button", { name: "Passer au thème clair" }).click();
  expect(await background(home)).toBe(light);

  await chooseTheme(home, "Celui de Windows");
  expect(await theme(home)).toBe("light");
  await home.emulateMedia({ colorScheme: "dark" }); // Windows changes: the interface follows
  await expect.poll(() => background(home)).toBe(dark);
  await home.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => background(home)).toBe(light);
});

test("choices are kept after closing the application, even at another address", async ({ app, home, context }) => {
  await dragEdge(home, "Navigateur", 90);
  await dragEdge(home, "Propriétés", -60);
  expect([await width(home, "Navigateur"), await width(home, "Propriétés")]).toEqual([350, 360]);
  await home.getByRole("region", { name: "Propriétés" }).getByRole("button", { name: "Replier" }).click();
  await home.getByRole("button", { name: "Passer au thème sombre" }).click();
  await home.getByRole("button", { name: "Passer en anglais" }).click();
  await home.close(); // at once: the last change must not be lost

  await app.restartElsewhere();
  const page = await context.newPage();
  await open(app, page);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await theme(page)).toBe("dark");
  expect(await width(page, "Browser")).toBe(350);
  expect(await width(page, "Properties")).toBeLessThan(40);
  await page.getByRole("button", { name: "Reopen the panel" }).click();
  expect(await width(page, "Properties")).toBe(360);
});

test("the 3D view takes the place left by the panels", async ({ home }) => {
  const total = async () =>
    (await width(home, "Navigateur")) + (await width(home, "Vue 3D")) + (await width(home, "Propriétés"));
  expect(await total()).toBe(1440);
  const before = await width(home, "Vue 3D");
  await dragEdge(home, "Navigateur", 1000); // over the 3D view, beyond the limit
  expect(await width(home, "Navigateur")).toBe(480);
  expect(await width(home, "Vue 3D")).toBe(before - 220);
  await dragEdge(home, "Navigateur", -1000);
  expect(await width(home, "Navigateur")).toBe(200);
  for (const panel of ["Navigateur", "Propriétés"]) {
    await home.getByRole("region", { name: panel }).getByRole("button", { name: "Replier" }).click();
  }
  expect(await width(home, "Vue 3D")).toBe(1440 - 64);
  expect(await total()).toBe(1440);
  // The canvas follows, and a tool still opens in the collapsed right panel.
  await expect.poll(async () => (await home.locator("canvas").boundingBox())?.width).toBe(1440 - 64);
  await home.getByRole("button", { name: "À propos" }).click();
  expect(await width(home, "À propos")).toBe(300);
});

test("the 3D view follows the edge of a panel while it moves", async ({ home }) => {
  const box = await home.getByRole("separator").first().boundingBox();
  if (!box) throw new Error("no edge");
  await home.mouse.move(box.x + 3, box.y + 100);
  await home.mouse.down();
  const delays: number[] = [];
  for (let i = 1; i <= 25; i++) {
    await home.mouse.move(box.x + 3 + 6 * i, box.y + 100);
    delays.push(
      await home.evaluate(async () => {
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
        const canvas = document.querySelector<HTMLElement>(".viewer canvas");
        return Math.abs((canvas?.clientWidth ?? 0) - (canvas?.closest(".viewer")?.clientWidth ?? 0));
      }),
    );
  }
  await home.mouse.up();
  expect(Math.max(...delays), "pixels between the view and the panel").toBeLessThanOrEqual(12);
});

test("the dark theme is there from the first display", async ({ app, home }) => {
  await home.getByRole("button", { name: "Passer au thème sombre" }).click();
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await home.route("**/api/preferences", async (route) => {
    await held;
    await route.continue();
  });
  await home.goto(app.url);
  expect(await theme(home)).toBe("dark");
  await expect(home.getByRole("region")).toHaveCount(0); // nothing in the wrong language meanwhile
  answer();
  await expect(home.getByRole("region", { name: "Navigateur" })).toBeVisible();
  expect(await theme(home)).toBe("dark");
});
