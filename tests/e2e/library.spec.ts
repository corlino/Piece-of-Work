import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

import { deleteTestData } from "./cleanup"

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  expect(results.violations).toEqual([])
}

/**
 * PRD journey 9.2 (building the Master Library). Runs against the dev
 * Supabase project as the signed-in owner, and deletes what it creates.
 */
test.describe("Master Library", () => {
  test.skip(!process.env.E2E_PASSWORD, "E2E_PASSWORD not set")
  test.describe.configure({ mode: "serial" })

  // Names this test created; removed afterwards even if the test failed.
  const created = { entryTitles: [] as string[], skillNames: [] as string[] }
  test.afterEach(async () => {
    await deleteTestData(created)
    created.entryTitles = []
    created.skillNames = []
  })

  test("add a role with items and a skill, find it, then delete it", async ({ page }, info) => {
    const id = `${Date.now()}-${info.project.name}`
    const title = `E2E Researcher ${id}`
    const skill = `E2E Skill ${id}`
    created.entryTitles.push(title)
    created.skillNames.push(skill)

    await page.goto("/library")
    await expect(page.getByRole("tab", { name: /Experience/ })).toHaveAttribute("aria-selected", "true")
    await page.getByRole("link", { name: "Add experience" }).first().click()
    await expect(page).toHaveURL(/\/library\/new\?category=experience/)
    await expectAccessible(page)

    // Required field and date checks.
    await page.getByRole("button", { name: "Save experience" }).click()
    await expect(page.getByText("Enter the job title.")).toBeVisible()
    await expect(page.getByLabel("Job title")).toHaveAttribute("aria-invalid", "true")

    await page.getByLabel("Job title").fill(title)
    await page.getByLabel("Company").fill("Playwright Labs")
    await page.getByLabel("Start date: month").selectOption("03")
    await page.getByLabel("Start date: year").fill("2021")
    await page.getByLabel("I work here now").check()
    await page.getByLabel("Tools and technologies").fill("Figma, Dovetail")
    await page.getByRole("button", { name: "Save experience" }).click()

    // Lands on the entry page, ready for items.
    await expect(page).toHaveURL(/\/library\/[0-9a-f-]{36}$/)
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible()

    const responsibility = page.getByLabel("Add a responsibility")
    await responsibility.fill("Ran weekly usability sessions")
    await responsibility.press("Enter")
    await expect(page.getByText("Ran weekly usability sessions")).toBeVisible()
    await responsibility.fill("Planned the research roadmap")
    await page.getByRole("button", { name: "Add responsibility" }).click()
    await expect(page.getByText("Planned the research roadmap")).toBeVisible()

    // Reorder by keyboard-accessible buttons.
    await page.getByRole("button", { name: "Move responsibility 2 up" }).click()
    const items = page.getByRole("region", { name: "Responsibilities" }).getByRole("listitem")
    await expect(items.first()).toContainText("Planned the research roadmap")
    await expect(page.getByRole("button", { name: "Move responsibility 1 down" })).toBeFocused()

    await page.getByLabel("Add an achievement").fill(`Cut onboarding time by 40% ${id}`)
    await page.getByRole("region", { name: "Achievements" }).getByRole("button", { name: "+ Add link" }).click()
    await expect(page.locator("#add-achievement-link")).toBeFocused()
    await page.locator("#add-achievement-link").fill("not a web address")
    await page.locator("#add-achievement-label").fill("Case study")
    await page.getByRole("button", { name: "Add achievement" }).click()
    await expect(page.getByText("Enter a web address")).toBeVisible()
    await page.locator("#add-achievement-link").fill("example.com/case-study")
    await page.getByRole("button", { name: "Add achievement" }).click()
    const achievement = page.getByRole("region", { name: "Achievements" }).getByRole("listitem").first()
    await expect(achievement).toContainText(`Cut onboarding time by 40% ${id}`)
    await expect(achievement.getByRole("link", { name: /Case study/ })).toHaveAttribute("href", "https://example.com/case-study")

    // Change the label; a blank label reads "Link".
    await page.getByRole("button", { name: "Edit achievement 1" }).click()
    await achievement.getByLabel("Label").fill("")
    await achievement.getByRole("button", { name: "Save", exact: true }).click()
    await expect(achievement.getByRole("link", { name: /^Link/ })).toBeVisible()

    // Link a brand-new skill.
    await page.getByLabel("Link a skill").fill(skill)
    await page.getByRole("button", { name: "Link", exact: true }).click()
    await expect(page.getByRole("list", { name: "Linked skills" }).getByText(skill)).toBeVisible()
    await expectAccessible(page)

    // The card in the library shows the summary, and search finds item text.
    await page.getByRole("link", { name: "Back to Panopticon" }).click()
    const card = page.getByRole("article").filter({ hasText: title })
    await expect(card).toContainText("Mar 2021 – Present")
    await expect(card).toContainText("2 responsibilities · 1 achievement")
    await expect(card).toContainText(skill)
    await page.getByLabel("Search the library").fill(`onboarding ${id}`)
    await expect(page).toHaveURL(new RegExp(`q=onboarding`))
    await expect(page.getByRole("article")).toHaveCount(1)
    await expectAccessible(page)

    // The skill shows where it's used.
    await page.getByLabel("Search the library").fill(skill)
    await page.getByRole("tab", { name: /Skills/ }).click()
    await expect(page).toHaveURL(/tab=skills/)
    const skillCard = page.getByRole("article").filter({ hasText: skill })
    await expect(skillCard.getByRole("link", { name: new RegExp(title) })).toBeVisible()

    // Clean up: delete the entry, then the skill.
    await skillCard.getByRole("link", { name: new RegExp(title) }).click()
    await page.getByRole("button", { name: "Delete from library" }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete from library" }).click()
    await expect(page).toHaveURL(/\/library$/)
    await expect(page.getByText(`Deleted ${title}.`)).toBeVisible()

    await page.goto(`/library?tab=skills&q=${encodeURIComponent(skill)}`)
    await page.getByRole("button", { name: `Delete ${skill}` }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete skill" }).click()
    await expect(page.getByText(`Deleted ${skill}.`)).toBeVisible()
  })

  test("additional information entries pick a type", async ({ page }, info) => {
    const title = `E2E French ${Date.now()}-${info.project.name}`
    created.entryTitles.push(title)
    await page.goto("/library?tab=additional")
    await page.getByLabel("Type").selectOption("language")
    await page.getByRole("link", { name: "Add language" }).click()
    await expect(page).toHaveURL(/category=language/)
    await expect(page.getByLabel("Start date: month")).toHaveCount(0)
    await page.getByRole("textbox", { name: "Language", exact: true }).fill(title)
    await page.getByRole("textbox", { name: "Proficiency (optional)" }).fill("Conversational")
    await page.getByRole("button", { name: "Save language" }).click()
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible()

    await page.getByRole("button", { name: "Delete from library" }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete from library" }).click()
    await expect(page).toHaveURL(/tab=additional/)
  })
})
