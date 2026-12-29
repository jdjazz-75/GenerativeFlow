import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e/.output",
  timeout: 20_000,
  workers: 2,
  fullyParallel: false,
  reporter: "list",
  use: {
    // Edge comes with Windows: no browser to download.
    channel: "msedge",
    viewport: { width: 1440, height: 900 },
    locale: "fr-FR",
    screenshot: "only-on-failure",
  },
});
