import { defineConfig, devices } from "@playwright/test"

// Let tests read E2E_PASSWORD etc. from .env.local, as Next.js does for the app.
try {
  process.loadEnvFile(".env.local")
} catch {
  // No .env.local (e.g. in CI, where values come from secrets).
}

const PORT = 3100
export const AUTH_STATE = "playwright/.auth/owner.json"

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    // Signs in once and saves the session for the signed-in projects.
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], storageState: AUTH_STATE },
      dependencies: ["setup"],
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], storageState: AUTH_STATE },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    // Recorded AI answers instead of real Gemini/Groq calls (TAD 11).
    env: { ...(process.env as Record<string, string>), AI_PROVIDER: "fake" },
  },
})
