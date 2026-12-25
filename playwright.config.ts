import { defineConfig, devices } from "@playwright/test";

const port = 3100;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  // PLAYWRIGHT_CHANNEL=chrome uses the Chrome on this computer, with nothing to download.
  use: { baseURL: `http://localhost:${port}`, channel: process.env.PLAYWRIGHT_CHANNEL },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  // Run `npm run build` first. Tests use their own database folder, never your .data folder.
  webServer: {
    command: `npx next start -p ${port}`,
    url: `http://localhost:${port}/api/health`,
    env: { DATA_DIR: ".data/e2e", INSECURE_COOKIES: "true", DATABASE_URL: "", ANTHROPIC_API_KEY: "" },
  },
});
