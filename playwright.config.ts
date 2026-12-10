import { defineConfig, devices } from "@playwright/test";

/**
 * Single worker on purpose: all specs share one dev server and one Postgres,
 * and the app's state (quiz sessions, mastery) is per-user but the DB is
 * shared. Parallel workers would race on seeded content and login timing.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3100",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3100",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
