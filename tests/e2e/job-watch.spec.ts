import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

import { deleteTestData } from "./cleanup"

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

/**
 * PRD journey 9.1 (add and track a job). Runs against the dev Supabase
 * project as the signed-in owner, and deletes what it creates.
 */
test.describe("Job Watch", () => {
  test.skip(!process.env.E2E_PASSWORD, "E2E_PASSWORD not set")
  // Both projects share one database; run serially per project and use unique titles.
  test.describe.configure({ mode: "serial" })

  const title = `E2E Designer ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`

  // Remove this run's jobs even if a test failed before deleting its own.
  test.afterAll(async () => {
    await deleteTestData({ jobTitles: [title] })
  })

  async function addJob(page: Page) {
    await page.goto("/jobs")
    await page.getByRole("button", { name: /add (your first )?job/i }).first().click()
    const dialog = page.getByRole("dialog", { name: "Add a job" })
    await dialog.getByLabel("Job title").fill(title)
    await dialog.getByLabel("Company").fill("Playwright Inc")
    await dialog.getByLabel("Job posting link").fill("https://example.com/jobs/1")
    await dialog.getByLabel("Job description").fill("Design accessible things.\n\nRequirements: testing.")
    await dialog.getByLabel("Notes").fill("Created by an automated test.")
    await dialog.getByRole("button", { name: "Add job" }).click()
    await expect(dialog).toBeHidden()
  }

  test("add a job, move it, see its history, then delete it", async ({ page, isMobile }) => {
    await addJob(page)

    const card = page.getByRole("article").filter({ hasText: title })
    await expect(card).toBeVisible()
    await expect(card.getByText("Interested", { exact: true })).toBeVisible()

    // Move with the non-drag menu (works on every device).
    await card.getByRole("button", { name: new RegExp(`Move ${title}`) }).click()
    await page.getByRole("menuitem", { name: "Applied" }).click()

    if (isMobile) await page.getByRole("tab", { name: /Applied/ }).click()
    const moved = page.getByRole("article").filter({ hasText: title })
    await expect(moved.getByText("Applied", { exact: true })).toBeVisible()
    await expect(moved.getByText(/^Applied [A-Z][a-z]{2} \d/)).toBeVisible() // applied date filled in

    // Open the details.
    await moved.getByRole("link", { name: title }).click()
    await expect(page.getByRole("heading", { name: title })).toBeVisible()
    await expect(page.getByText("Moved from Interested to Applied")).toBeVisible()
    await expect(page.getByText("Created by an automated test.")).toBeVisible()

    const axe = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
    expect(axe.violations).toEqual([])

    // Delete it.
    await page.getByRole("button", { name: "Delete job" }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete job" }).click()
    await expect(page.getByText("Job deleted.")).toBeVisible()
    await page.goto("/jobs")
    await expect(page.getByRole("article").filter({ hasText: title })).toHaveCount(0)
  })

  test("required fields are explained", async ({ page }) => {
    await page.goto("/jobs")
    await page.getByRole("button", { name: /add (your first )?job/i }).first().click()
    const dialog = page.getByRole("dialog", { name: "Add a job" })
    await dialog.getByRole("button", { name: "Add job" }).click()
    await expect(dialog.getByText("Enter the job title.")).toBeVisible()
    await expect(dialog.getByLabel("Job title")).toHaveAttribute("aria-invalid", "true")
    const axe = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
    expect(axe.violations).toEqual([])
  })

  test("drag a card to another column with the keyboard", async ({ page, isMobile }) => {
    test.skip(isMobile, "phones use the Move to menu instead of dragging")
    await addJob(page)
    const handle = page.getByRole("button", { name: new RegExp(`Drag ${title}`) })
    await handle.focus()
    // Wait for each screen-reader announcement so dnd-kit has measured the board.
    await page.keyboard.press("Space")
    await expect(page.getByText(`${title} at Playwright Inc is over Interested.`)).toBeAttached()
    await page.keyboard.press("ArrowRight")
    await expect(page.getByText(`${title} at Playwright Inc is over Applied.`)).toBeAttached()
    await page.keyboard.press("Space")
    const card = page.getByRole("article").filter({ hasText: title })
    await expect(card.getByText("Applied", { exact: true })).toBeVisible()

    // Clean up.
    await card.getByRole("link", { name: title }).click()
    await page.getByRole("button", { name: "Delete job" }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete job" }).click()
    await expect(page.getByText("Job deleted.")).toBeVisible()
  })
})
