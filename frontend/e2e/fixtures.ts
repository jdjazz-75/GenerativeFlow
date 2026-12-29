import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type Page, test as base } from "@playwright/test";

const BACKEND = join(import.meta.dirname, "..", "..", "backend");

/** The real application, built interface included, with its own data folder. */
export class RunningApp {
  readonly dataDir = mkdtempSync(join(tmpdir(), "generativeflow-e2e-"));
  url = "";
  private process: ChildProcess | null = null;

  async start() {
    this.process = spawn(join(BACKEND, ".venv", "Scripts", "python.exe"), ["-m", "app"], {
      cwd: BACKEND,
      env: { ...process.env, GENERATIVEFLOW_DATA_DIR: this.dataDir, GENERATIVEFLOW_NO_BROWSER: "1" },
      stdio: "ignore",
    });
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      try {
        const runtime = JSON.parse(readFileSync(join(this.dataDir, "runtime.json"), "utf-8")) as {
          port: number;
          instance_id: string;
        };
        const url = `http://127.0.0.1:${runtime.port}`;
        const health = (await (await fetch(`${url}/api/health`)).json()) as { instance_id: string };
        if (health.instance_id === runtime.instance_id) {
          this.url = url;
          return;
        }
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    }
    throw new Error("the application did not start");
  }

  /** Stop the application and its worker at once, as Windows does when the window closes. */
  stop() {
    if (this.process?.pid === undefined) return;
    try {
      execFileSync("taskkill", ["/PID", String(this.process.pid), "/T", "/F"], { stdio: "ignore" });
    } catch {
      // Already stopped.
    }
    this.process = null;
  }

  dispose() {
    this.stop();
    rmSync(this.dataDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  }
}

export interface Camera {
  azimuth: number;
  polar: number;
  distance: number;
  target: [number, number, number];
}

export async function readCamera(page: Page): Promise<Camera> {
  const value = await page.getByTestId("viewer").getAttribute("data-camera");
  return JSON.parse(value ?? "null") as Camera;
}

export const test = base.extend<{ home: Page }, { app: RunningApp }>({
  app: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const app = new RunningApp();
      await app.start();
      await use(app);
      app.dispose();
    },
    { scope: "worker" },
  ],
  /** The interface, opened and ready. */
  home: async ({ app, page }, use) => {
    await page.goto(app.url);
    await page.locator("[data-testid=viewer][data-camera]").waitFor();
    await use(page);
  },
});

export { expect } from "@playwright/test";
