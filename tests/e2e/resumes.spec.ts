import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"
import { extractText, getDocumentProxy } from "unpdf"

import { deleteTestData, withOwner } from "./cleanup"

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  expect(results.violations).toEqual([])
}

async function pdfText(page: Page, url: string): Promise<string> {
  const res = await page.request.get(url)
  expect(res.status()).toBe(200)
  expect(res.headers()["content-type"]).toBe("application/pdf")
  const pdf = await getDocumentProxy(new Uint8Array(await res.body()))
  return (await extractText(pdf, { mergePages: true })).text
}

test("the PDF route refuses signed-out requests", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const res = await context.request.get("/api/resumes/00000000-0000-4000-8000-000000000000/pdf")
  expect(res.status()).toBe(401)
  await context.close()
})

/**
 * PRD journey 9.3 up to the AI steps (those arrive in M5), plus snapshot
 * integrity (PRD 11.3): editing the library never changes a saved resume.
 * Seeds its job, library entry and skill through the API, and deletes
 * everything it created afterwards.
 */
test.describe("Resume builder", () => {
  test.skip(!process.env.E2E_PASSWORD, "E2E_PASSWORD not set")
  test.describe.configure({ mode: "serial" })

  const names = { jobTitles: [] as string[], entryTitles: [] as string[], skillNames: [] as string[], resumeTitles: [] as string[] }
  test.afterEach(async () => {
    await deleteTestData(names)
  })

  test("build a tailored resume from the library, save a version and export it", async ({ page, isMobile }, info) => {
    test.setTimeout(120_000)
    const id = `${Date.now()}-${info.project.name}`
    const jobTitle = `E2E Job ${id}`
    const role = `E2E Role ${id}`
    const skill = `E2E Skill ${id}`
    const resumeTitle = `${jobTitle} – Playwright Inc`
    names.jobTitles.push(jobTitle)
    names.entryTitles.push(role)
    names.skillNames.push(skill)
    names.resumeTitles.push(resumeTitle)

    const seeded = await withOwner(async (s) => {
      const job = await s.from("jobs").insert({ title: jobTitle, company: "Playwright Inc", description: "Design things." }).select("id").single()
      const entry = await s
        .from("library_entries")
        .insert({ category: "experience", title: role, organization: "Acme", start_date: "2021-03-01", is_current: true, details: {} })
        .select("id")
        .single()
      if (job.error || entry.error) throw job.error ?? entry.error
      const items = await s
        .from("library_items")
        .insert([
          { entry_id: entry.data.id, kind: "responsibility", text: `Ran research sessions ${id}`, sort_order: 1 },
          { entry_id: entry.data.id, kind: "responsibility", text: "Owned the design system", sort_order: 2 },
          {
            entry_id: entry.data.id,
            kind: "achievement",
            text: "Cut checkout drop-off by 18%",
            sort_order: 1,
            link: "example.com/checkout-case",
            link_label: "Case study",
          },
        ])
        .select("id, text")
      const sk = await s.from("skills").insert({ name: skill }).select("id").single()
      if (items.error || sk.error) throw items.error ?? sk.error
      return { jobId: job.data.id, itemId: items.data.find((i) => i.text.startsWith("Ran research"))!.id }
    })
    if (!seeded) throw new Error("Couldn't seed test data")

    // Start from the job (journey 9.3, step 1).
    await page.goto(`/jobs/${seeded.jobId}`)
    await page.getByRole("link", { name: "Create resume" }).click()
    await expect(page).toHaveURL(new RegExp(`/resumes/new\\?jobId=${seeded.jobId}`))
    await expect(page.getByLabel("Title")).toHaveValue(resumeTitle)
    await expectAccessible(page)
    await page.getByRole("button", { name: "Create resume" }).click()
    await expect(page).toHaveURL(/\/resumes\/[0-9a-f-]{36}$/)
    const resumeId = page.url().split("/").pop()!
    await expect(page.getByRole("heading", { level: 1, name: resumeTitle })).toBeVisible()
    await expect(page.getByRole("link", { name: `${jobTitle} · Playwright Inc` })).toBeVisible()

    await page.getByLabel("Name", { exact: true }).fill("Test Person")

    // Pick the role, then leave out one of its points.
    const experience = page.getByRole("region", { name: "Experience" })
    await experience.getByRole("button", { name: "Choose from library" }).click()
    const drawer = page.getByRole("dialog", { name: "Add to Experience" })
    await drawer.getByLabel(new RegExp(role)).check()
    await drawer.getByLabel("Owned the design system").uncheck()
    await expectAccessible(page)
    await page.keyboard.press("Escape")
    await expect(drawer).toBeHidden()
    // Points are list items inside the entry's list item.
    const points = experience.getByRole("listitem").getByRole("listitem")
    await expect(points).toHaveCount(2)

    // Reword a point for this resume only, then reorder by buttons.
    await experience.getByRole("button", { name: "Edit point 2" }).click()
    await experience.getByLabel("Edit point 2 for this resume").fill("Cut checkout drop-off by 18% in six months")
    await experience.getByRole("button", { name: "Save", exact: true }).click()
    await expect(experience.getByText("Edited for this resume")).toBeVisible()
    await experience.getByRole("button", { name: "Move point 2 up" }).click()
    await expect(points.first()).toContainText("in six months")
    await expect(experience.getByRole("button", { name: "Move point 1 down" })).toBeFocused()

    const skills = page.getByRole("region", { name: "Skills" })
    await skills.getByRole("button", { name: "Choose from library" }).click()
    await page.getByRole("dialog", { name: "Add to Skills" }).getByLabel(skill).check()
    await page.keyboard.press("Escape")

    // Live preview (a separate view on phones).
    if (isMobile) await page.getByRole("button", { name: "Preview", exact: true }).click()
    const preview = page.getByRole("article", { name: "Resume preview" })
    await expect(preview).toContainText("Test Person")
    await expect(preview).toContainText("in six months")
    // The library point's link came with it and survived the rewording.
    await expect(preview.getByRole("link", { name: "Case study" })).toHaveAttribute("href", "https://example.com/checkout-case")
    await expect(preview).not.toContainText("Owned the design system")
    await expect(preview).toContainText(skill)
    // Design and text size are saved with the draft and used by the PDF.
    await page.getByLabel("Design", { exact: true }).selectOption("accent")
    await page.getByLabel("Text size", { exact: true }).selectOption("compact")
    await expect(preview.getByText("Test Person", { exact: true })).toHaveCSS("text-transform", "uppercase")
    // Choosing scrolled the pickers under the phones' sticky view bar, which axe reads as overlapping targets.
    await page.evaluate(() => window.scrollTo(0, 0))
    await expectAccessible(page)
    if (isMobile) await page.getByRole("button", { name: "Edit", exact: true }).click()

    await expect(page.getByText("All changes saved")).toBeVisible({ timeout: 10_000 })
    await page.getByRole("button", { name: "Save version" }).click()
    await page.getByLabel("Note").fill("Sent with application")
    await page.getByRole("dialog").getByRole("button", { name: "Save version" }).click()
    await expect(page.getByText("Saved version 1.")).toBeVisible()

    // The PDF has real text, in section order.
    const text = await pdfText(page, `/api/resumes/${resumeId}/pdf`)
    // Accent prints the name in capitals.
    expect(text).toContain("TEST PERSON")
    expect(text.indexOf("EXPERIENCE")).toBeGreaterThan(-1)
    expect(text.indexOf("EXPERIENCE")).toBeLessThan(text.indexOf("SKILLS"))
    expect(text).toContain(`Ran research sessions ${id}`)
    expect(text).not.toContain("Owned the design system")
    expect(text).toMatch(/in six months\s+Case study/)

    // Snapshot integrity: change the library item after saving.
    await withOwner(async (s) => {
      const { error } = await s.from("library_items").update({ text: `Ran weekly research ${id}` }).eq("id", seeded.itemId)
      if (error) throw error
    })
    await page.reload()
    await expect(experience.getByText("Library updated")).toBeVisible()
    await expect(page.getByLabel("Design", { exact: true })).toHaveValue("accent")
    await expect(page.getByLabel("Text size", { exact: true })).toHaveValue("compact")
    await expect(experience.getByText(`Ran research sessions ${id}`)).toBeVisible()
    const versionText = await pdfText(page, `/api/resumes/${resumeId}/pdf?version=1`)
    expect(versionText).toContain(`Ran research sessions ${id}`)
    expect(versionText).not.toContain("Ran weekly research")

    // Pull latest updates the untouched point and keeps the reworded one.
    await experience.getByRole("button", { name: "Pull latest" }).click()
    await expect(experience.getByText(`Ran weekly research ${id}`)).toBeVisible()
    await expect(experience.getByText("in six months")).toBeVisible()
    await expect(experience.getByText("Library updated")).toBeHidden()

    await page.getByRole("button", { name: /^Versions/ }).click()
    await expect(page.getByRole("dialog").getByText("Sent with application")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByText("All changes saved")).toBeVisible({ timeout: 10_000 })

    // The job links to its resume.
    await page.goto(`/jobs/${seeded.jobId}`)
    await expect(page.getByRole("link", { name: resumeTitle })).toBeVisible()

    // Delete it from the list.
    await page.goto("/resumes")
    await expect(page.getByRole("heading", { level: 1, name: "Resume Soup" })).toBeVisible()
    await expectAccessible(page)
    await page.getByRole("button", { name: `Delete ${resumeTitle}` }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete resume" }).click()
    await expect(page.getByText(`Deleted ${resumeTitle}.`)).toBeVisible()
    await expect(page.getByRole("link", { name: resumeTitle })).toHaveCount(0)
  })

  test("cards collapse, and stay collapsed after a reload", async ({ page }, info) => {
    const resumeTitle = `E2E Collapse ${Date.now()}-${info.project.name}`
    names.resumeTitles.push(resumeTitle)

    await page.goto("/resumes/new")
    await page.getByLabel("Title").fill(resumeTitle)
    await page.getByRole("button", { name: "Create resume" }).click()
    await expect(page.getByRole("heading", { level: 1, name: resumeTitle })).toBeVisible()

    const experience = page.getByRole("region", { name: "Experience" })
    const toggle = experience.getByRole("button", { name: "Experience contents" })
    await expect(toggle).toHaveAttribute("aria-expanded", "true")
    await expect(experience.getByLabel("Section heading")).toBeVisible()

    await toggle.click()
    await expect(toggle).toHaveAttribute("aria-expanded", "false")
    await expect(experience.getByLabel("Section heading")).toBeHidden()
    await expect(experience.getByText("Empty")).toBeVisible()
    await expectAccessible(page)

    await page.reload()
    await expect(page.getByRole("button", { name: "Experience contents" })).toHaveAttribute("aria-expanded", "false")

    await page.getByRole("button", { name: "Collapse all" }).click()
    await expect(page.getByLabel("Name", { exact: true })).toBeHidden()
    await page.getByRole("button", { name: "Expand all" }).click()
    await expect(page.getByLabel("Name", { exact: true })).toBeVisible()
    await expect(experience.getByLabel("Section heading")).toBeVisible()
  })
})
