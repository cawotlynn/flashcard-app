import { defineConfig } from "@playwright/test";

const PORT = 4199; // separate from the dev server, which can stay running

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "chrome", // the installed Chrome, so there is no browser to download
    viewport: { width: 1200, height: 800 },
    screenshot: "only-on-failure",
  },
  // Tests run against the production build.
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    port: PORT,
    timeout: 60_000,
  },
});
