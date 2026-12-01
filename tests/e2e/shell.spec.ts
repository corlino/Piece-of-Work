import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

const routes = [
  { path: "/jobs", heading: "The board" },
  { path: "/library", heading: "Master Library" },
  { path: "/resumes", heading: "Resumes" },
  { path: "/letters", heading: "Cover letters" },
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
