import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

const routes = [
  { path: "/jobs", heading: "Job Watch" },
  { path: "/library", heading: "Panopticon" },
  { path: "/resumes", heading: "Resume Soup" },
  { path: "/letters", heading: "Manifestos" },
  { path: "/settings", heading: "Settings" },
]

test.describe("signed in", () => {
  test.skip(!process.env.E2E_PASSWORD, "E2E_PASSWORD not set")

  test("the root path opens the Job Watch board", async ({ page }) => {
    await page.goto("/")
    await expect(page).toHaveURL(/\/jobs$/)
  })

  test("visiting /login while signed in goes to the board", async ({ page }) => {
    await page.goto("/login")
    await expect(page).toHaveURL(/\/jobs$/)
  })

  for (const { path, heading } of routes) {
    test(`${path} renders and has no accessibility violations`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible()
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(results.violations).toEqual([])
    })
  }

  test("navigation marks the current page", async ({ page }) => {
    await page.goto("/library")
    const nav = page.getByRole("navigation", { name: "Main" }).locator("visible=true")
    await expect(nav.getByRole("link", { name: /panopticon/i })).toHaveAttribute("aria-current", "page")
  })

  test("Settings is reachable from every screen size", async ({ page }) => {
    await page.goto("/jobs")
    await page.getByRole("link", { name: "Settings" }).locator("visible=true").click()
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible()
  })
})

test("the app installs to the Home Screen and opens full screen", async ({ browser }) => {
  // Signed out: iOS reads these when adding to the Home Screen.
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const res = await context.request.get("/manifest.webmanifest")
  expect(res.status()).toBe(200)
  const manifest = await res.json()
  expect(manifest).toMatchObject({ display: "standalone", start_url: "/jobs", name: "Piece of Work" })
  for (const icon of manifest.icons) expect((await context.request.get(icon.src)).status()).toBe(200)

  const page = await context.newPage()
  await page.goto("/login")
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute("content", "yes")
  await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute("content", "default")
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/)
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest")
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1)
  await context.close()
})
