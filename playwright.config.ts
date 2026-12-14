import { defineConfig, devices } from "@playwright/test";
import process from "node:process";

// Exercise the production bundle at a repository subpath like GitHub Pages.
const baseURL = "http://127.0.0.1:4173/plc-learning-studio/";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.pw.ts",
  timeout: 45_000,
  forbidOnly: !!process.env.CI,
  workers: 2,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    trace: "retain-on-failure",
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    },
  },
  webServer: {
    command:
      "npm run preview -- --host 127.0.0.1 --port 4173 --strictPort --base /plc-learning-studio/",
    url: baseURL,
    reuseExistingServer: false,
  },
});
