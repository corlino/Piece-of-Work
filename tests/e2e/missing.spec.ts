import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]
const GONE = "00000000-0000-4000-8000-000000000000"

/** Old links and typos get a clear message and a way back, not a blank page. */
test.describe("missing pages", () => {
  test.skip(!process.env.E2E_PASSWORD, "E2E_PASSWORD not set")

  const cases = [
    { path: `/jobs/${GONE}`, text: /This job no longer exists/ },
    { path: "/jobs/not-a-real-id", text: /This job no longer exists/ },
    { path: `/library/${GONE}`, text: /Entry not found/ },
    { path: `/resumes/${GONE}`, text: /no longer exists/ },
    { path: "/no-such-page", text: /page doesn.t exist/i },
  ]

  for (const { path, text } of cases) {
    test(`${path} explains what happened`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByText(text).first()).toBeVisible()
      const axe = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
      expect(axe.violations).toEqual([])
    })
  }

  test("/resumes/new passes axe", async ({ page }) => {
    await page.goto("/resumes/new")
    await expect(page.getByRole("button", { name: "Create resume" })).toBeVisible()
    const axe = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
    expect(axe.violations).toEqual([])
  })
})
