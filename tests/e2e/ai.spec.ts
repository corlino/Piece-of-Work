import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"
import { extractText, getDocumentProxy } from "unpdf"

import { deleteTestData, withOwner } from "./cleanup"

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

async function pdfText(page: Page, url: string): Promise<string> {
  const res = await page.request.get(url)
  expect(res.status()).toBe(200)
  const pdf = await getDocumentProxy(new Uint8Array(await res.body()))
  return (await extractText(pdf, { mergePages: true })).text
}

/**
 * Toasts stacked behind the front one fade their text out as they slide under it, so axe can
 * catch them mid-fade with low contrast; they're covered, not read.
 */
async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).exclude('[data-sonner-toast][data-front="false"]').analyze()
  expect(results.violations).toEqual([])
}

test("the AI routes refuse signed-out requests", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  for (const path of ["/api/ai/analyze", "/api/ai/critique"]) {
    const res = await context.request.post(path, { data: { resumeId: "00000000-0000-4000-8000-000000000000", versionNo: 1 } })
    expect(res.status()).toBe(401)
  }
  await context.close()
})

/**
 * PRD journey 9.3 with the AI steps (TAD 11). The app runs with
 * AI_PROVIDER=fake, so the recorded answers go through the real pipeline,
 * grounding checks and scoring without using the free quota.
 */
test.describe("AI analysis and critique", () => {
  test.skip(!process.env.E2E_PASSWORD, "E2E_PASSWORD not set")
  test.describe.configure({ mode: "serial" })

  const names = { jobTitles: [] as string[], entryTitles: [] as string[], skillNames: [] as string[], resumeTitles: [] as string[] }
  test.afterEach(async () => {
    await deleteTestData(names)
  })

  test("analyze a job, accept recommendations and critique a version", async ({ page }, info) => {
    test.setTimeout(120_000)
    const id = `${Date.now()}-${info.project.name}`
    const jobTitle = `E2E AI Job ${id}`
    const role = `E2E Research Role ${id}`
    const other = `E2E Accessibility Lead ${id}`
    const skill = `Figma ${id}`
    const resumeTitle = `${jobTitle} – Playwright Inc`
    names.jobTitles.push(jobTitle)
    names.entryTitles.push(role, other)
    names.skillNames.push(skill)
    names.resumeTitles.push(resumeTitle)

    const description = [
      `Product Designer ${id}`,
      "",
      "Requirements",
      "- Experience leading user research",
      "- Accessibility audits of web products",
      "",
      "Nice to have",
      "- Figma prototyping",
      "",
      "You will",
      "- Work with engineers on design systems",
    ].join("\n")

    const seeded = await withOwner(async (s) => {
      const job = await s.from("jobs").insert({ title: jobTitle, company: "Playwright Inc", description }).select("id").single()
      const entries = await s
        .from("library_entries")
        .insert([
          { category: "experience", title: role, organization: "Acme", start_date: "2021-03-01", end_date: null, is_current: true, details: {} },
          { category: "experience", title: other, organization: "Beta", start_date: "2019-01-01", end_date: "2021-01-01", is_current: false, details: {} },
        ])
        .select("id, title")
      if (job.error || entries.error) throw job.error ?? entries.error
      const roleId = entries.data.find((e) => e.title === role)!.id
      const items = await s.from("library_items").insert([
        { entry_id: roleId, kind: "achievement", text: "Ran user research with 30 customers", sort_order: 1 },
      ])
      const sk = await s.from("skills").insert({ name: skill })
      if (items.error || sk.error) throw items.error ?? sk.error
      return { jobId: job.data.id }
    })
    if (!seeded) throw new Error("Couldn't seed test data")

    // Create the resume from the job and pick the role.
    await page.goto(`/resumes/new?jobId=${seeded.jobId}`)
    await page.getByRole("button", { name: "Create resume" }).click()
    await expect(page).toHaveURL(/\/resumes\/[0-9a-f-]{36}$/)
    const experience = page.getByRole("region", { name: "Experience" })
    await experience.getByRole("button", { name: "Choose from library" }).click()
    await page.getByRole("dialog", { name: "Add to Experience" }).getByLabel(new RegExp(role)).check()
    await page.keyboard.press("Escape")
    await expect(page.getByText("All changes saved")).toBeVisible({ timeout: 10_000 })

    // Run the analysis (journey 9.3 steps 3 and 4).
    await page.getByRole("button", { name: "AI assistant" }).click()
    await expect(page.getByText(/Uses the description saved with/)).toBeVisible()
    await page.getByRole("button", { name: "Analyze job description" }).click()
    await expect(page.getByText("Analysis ready.")).toBeVisible({ timeout: 30_000 })

    await expect(page.getByRole("heading", { name: /Essential requirements/ })).toBeVisible()
    await expect(page.getByRole("region", { name: /Essential requirements/ }).getByText("Experience leading user research")).toBeVisible()
    await expect(page.getByRole("region", { name: /Preferred qualifications/ }).getByText("Figma prototyping")).toBeVisible()
    const figmaChip = page.getByRole("listitem").filter({ hasText: /^Figma: / })
    await expect(figmaChip).toContainText("In library, not in resume")
    // The recorded answer cites an id that doesn't exist; the grounding check drops it.
    await expect(page.getByText(/1 suggestion was left out because it didn't match your library/)).toBeVisible()
    await expectAccessible(page)

    // Accept two recommendations: they change this resume only.
    const skillCard = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Highlight this skill" }) }).filter({ hasText: skill })
    await skillCard.getByRole("button", { name: /^Accept/ }).click()
    await expect(skillCard.getByText("In resume")).toBeVisible()
    await expect(figmaChip).toContainText("In resume")

    const entryCard = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Include this experience" }) }).filter({ hasText: other })
    await entryCard.getByRole("button", { name: /^Accept/ }).click()
    await expect(entryCard.getByText("In resume")).toBeVisible()

    const rewordCard = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Reword for clarity" }) }).first()
    await rewordCard.getByRole("button", { name: /^Dismiss/ }).click()
    await expect(rewordCard).toBeHidden()

    // Critique (journey 9.3 step 8): saves a version first.
    await page.getByRole("button", { name: "Save version and critique" }).click()
    await expect(page.getByText(/Critique of version 1 ready/)).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText("Overall · version 1")).toBeVisible()
    for (const category of ["Keyword Alignment", "Requirements Coverage", "Structure"]) {
      await expect(page.getByRole("meter", { name: category })).toBeVisible()
    }
    await expect(page.getByText(/doesn't predict interviews/)).toBeVisible()
    await page.getByText("How this is scored", { exact: false }).first().click()
    await expect(page.getByText(/share of essential requirements/).first()).toBeVisible()
    await expectAccessible(page)

    // The editor has the accepted content, and everything is still there after a reload.
    await page.getByRole("button", { name: "Edit", exact: true }).click()
    await expect(page.getByRole("region", { name: "Experience" }).getByText(other)).toBeVisible()
    await expect(page.getByText("All changes saved")).toBeVisible({ timeout: 10_000 })
    await page.reload()
    await page.getByRole("button", { name: "AI assistant" }).click()
    await expect(page.getByRole("region", { name: /Essential requirements/ }).getByText("Experience leading user research")).toBeVisible()
    await expect(page.getByText("Overall · version 1")).toBeVisible()
    await expect(page.getByRole("button", { name: "Refresh recommendations" })).toBeVisible()

    // Journey 9.3 ends with the PDF: the accepted experience is in version 1.
    const resumeId = page.url().split("/").pop()!
    expect(await pdfText(page, `/api/resumes/${resumeId}/pdf?version=1`)).toContain(other)

    // Journey 9.4: change the resume, save a new version and critique it.
    await page.getByRole("button", { name: "Edit", exact: true }).click()
    await page.getByLabel("Name", { exact: true }).fill(`Revised ${id}`)
    await expect(page.getByText("All changes saved")).toBeVisible({ timeout: 10_000 })
    await page.getByRole("button", { name: "Save version", exact: true }).click()
    await page.getByLabel("Note").fill("After critique")
    await page.getByRole("dialog").getByRole("button", { name: "Save version" }).click()
    await expect(page.getByText("Saved version 2.")).toBeVisible()
    await page.getByRole("button", { name: "AI assistant" }).click()
    await page.getByRole("button", { name: "Critique version 2" }).click()
    await expect(page.getByText(/Critique of version 2 ready/)).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText("Overall · version 2")).toBeVisible()
    expect(await pdfText(page, `/api/resumes/${resumeId}/pdf?version=2`)).toContain(`Revised ${id}`)
  })

  test("Settings shows AI usage and keyword synonyms", async ({ page }) => {
    await page.goto("/settings")
    await expect(page.getByRole("heading", { name: "AI usage" })).toBeVisible()
    await expect(page.getByRole("meter", { name: /Gemini/ })).toBeVisible()
    await expect(page.getByLabel("Gemini requests per day")).toBeVisible()
    await expect(page.getByRole("heading", { name: "Keyword synonyms" })).toBeVisible()
    await expect(page.getByLabel("Add synonyms")).toBeVisible()
    await expectAccessible(page)
  })
})
