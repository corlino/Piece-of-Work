import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test("the login page renders and is accessible", async ({ page }) => {
    await page.goto("/login")
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible()
    const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
    expect(results.violations).toEqual([])
  })

  test("app pages redirect to login and remember where you were going", async ({ page }) => {
    await page.goto("/library")
    await expect(page).toHaveURL(/\/login\?next=%2Flibrary$/)
  })

  test("the root path redirects to login", async ({ page }) => {
    await page.goto("/")
    await expect(page).toHaveURL(/\/login$/)
  })

  test("a wrong password shows an error tied to the field", async ({ page }) => {
    test.skip(!process.env.OWNER_EMAIL, "needs OWNER_EMAIL and a Supabase project")
    await page.goto("/login")
    await page.getByLabel("Password").fill("definitely-not-the-password")
    await page.getByRole("button", { name: "Sign in" }).click()
    const alert = page.getByRole("alert").filter({ hasText: "password" })
    await expect(alert).toHaveText("That password didn't work. Try again.")
    await expect(page.getByLabel("Password")).toHaveAttribute("aria-describedby", "password-error")
  })
})
