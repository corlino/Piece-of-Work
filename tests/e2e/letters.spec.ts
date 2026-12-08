import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Locator, type Page } from "@playwright/test"
import { extractText, getDocumentProxy } from "unpdf"

import { deleteTestData, withOwner } from "./cleanup"

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
  expect(results.violations).toEqual([])
}

/**
 * Only the critique panel, from the top of the page: further down, the sticky Edit / AI draft
 * switch covers whatever is scrolled under it, which axe reports as small targets.
 */
async function expectCritiqueAccessible(page: Page) {
  await page.evaluate(() => window.scrollTo(0, 0))
  const results = await new AxeBuilder({ page }).include('section[aria-labelledby="ai-critique-heading"]').withTags(AXE_TAGS).analyze()
  expect(results.violations).toEqual([])
}

/**
 * Click a control near the end of the page on a phone. Playwright scrolls it only to the
 * bottom edge, under the fixed bottom bar, and the toasts stacked there cover it until they
 * time out, as they would for a person.
 */
async function clickCentred(page: Page, locator: Locator) {
  // A pointer resting on the toasts pauses them.
  await page.mouse.move(1, 1)
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 })
  await locator.evaluate((el) => el.scrollIntoView({ block: "center" }))
  await locator.click()
}

async function pdfText(page: Page, url: string): Promise<string> {
  const res = await page.request.get(url)
  expect(res.status()).toBe(200)
  expect(res.headers()["content-type"]).toBe("application/pdf")
  const pdf = await getDocumentProxy(new Uint8Array(await res.body()))
  return (await extractText(pdf, { mergePages: true })).text
}

test("the letter PDF route refuses signed-out requests", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const res = await context.request.get("/api/letters/00000000-0000-4000-8000-000000000000/pdf")
  expect(res.status()).toBe(401)
  await context.close()
})

test("the letter critique route refuses signed-out requests", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const res = await context.request.post("/api/ai/letter-critique", {
    data: { letterId: "00000000-0000-4000-8000-000000000000", versionNo: 1 },
  })
  expect(res.status()).toBe(401)
  await context.close()
})

/**
 * Manifestos: write a cover letter for a job, save a version, export the
 * PDF, copy the text and delete it. Seeds its job through the API and
 * deletes everything it created afterwards.
 */
test.describe("Manifestos", () => {
  test.skip(!process.env.E2E_PASSWORD, "E2E_PASSWORD not set")

  const names = { jobTitles: [] as string[], letterTitles: [] as string[], entryTitles: [] as string[], skillNames: [] as string[] }
  test.afterEach(async () => {
    await deleteTestData(names)
  })

  test("write a cover letter for a job, save a version, export and copy it", async ({ page, context, isMobile }, info) => {
    test.setTimeout(120_000)
    const id = `${Date.now()}-${info.project.name}`
    const jobTitle = `E2E Letter Job ${id}`
    const letterTitle = `${jobTitle} – Playwright Inc cover letter`
    names.jobTitles.push(jobTitle)
    names.letterTitles.push(letterTitle)

    const jobId = await withOwner(async (s) => {
      const job = await s.from("jobs").insert({ title: jobTitle, company: "Playwright Inc", description: "Design things." }).select("id").single()
      if (job.error) throw job.error
      return job.data.id
    })
    if (!jobId) throw new Error("Couldn't seed test data")

    // Start from the job.
    await page.goto(`/jobs/${jobId}`)
    await page.getByRole("link", { name: "Create cover letter" }).click()
    await expect(page).toHaveURL(new RegExp(`/letters/new\\?jobId=${jobId}`))
    await expect(page.getByLabel("Title")).toHaveValue(letterTitle)
    await expectAccessible(page)
    await page.getByRole("button", { name: "Create letter" }).click()
    await expect(page).toHaveURL(/\/letters\/[0-9a-f-]{36}$/)
    const letterId = page.url().split("/").pop()!
    await expect(page.getByRole("heading", { level: 1, name: letterTitle })).toBeVisible()

    // The job's company is the recipient; write the letter.
    await expect(page.getByLabel("Company", { exact: true })).toHaveValue("Playwright Inc")
    await page.getByLabel("Name", { exact: true }).fill("Test Person")
    await page.getByLabel("Signature").fill("Test Person")
    await page.getByLabel("Their name").fill("Sam Rivera")
    await page.getByLabel("Greeting").fill("Dear Sam Rivera,")
    await page.getByLabel("Paragraph 1 text").fill(`I'm applying for the role ${id}.`)
    await page.getByLabel("Paragraph 2 text").fill("At Acme I cut checkout drop-off by 18%.")
    await page.getByLabel("Paragraph 4 text").fill("I'd welcome the chance to talk.")

    // Reorder by buttons, then delete the empty paragraph.
    await page.getByRole("button", { name: "Move paragraph 2 down" }).click()
    await expect(page.getByLabel("Paragraph 3 text")).toHaveValue("At Acme I cut checkout drop-off by 18%.")
    await page.getByRole("button", { name: "Delete paragraph 2" }).click()
    await expect(page.getByLabel(/^Paragraph \d text$/)).toHaveCount(3)
    await expectAccessible(page)

    // Live preview (a separate view on phones).
    if (isMobile) await page.getByRole("button", { name: "Preview", exact: true }).click()
    const preview = page.getByRole("article", { name: "Letter preview" })
    await expect(preview).toContainText("Dear Sam Rivera,")
    await expect(preview).toContainText("drop-off by 18%")
    await expectAccessible(page)
    if (isMobile) await page.getByRole("button", { name: "Edit", exact: true }).click()

    await expect(page.getByText("All changes saved")).toBeVisible({ timeout: 10_000 })
    await page.getByRole("button", { name: "Save version" }).click()
    await page.getByLabel("Note").fill("Sent with application")
    await page.getByRole("dialog").getByRole("button", { name: "Save version" }).click()
    await expect(page.getByText("Saved version 1.")).toBeVisible()

    // The PDF has real text in reading order.
    const text = await pdfText(page, `/api/letters/${letterId}/pdf`)
    for (const s of ["Test Person", "Sam Rivera", "Playwright Inc", "Dear Sam Rivera,", `the role ${id}`, "drop-off by 18%", "Sincerely,"]) {
      expect(text).toContain(s)
    }
    expect(text.indexOf("Dear Sam Rivera,")).toBeLessThan(text.indexOf(`the role ${id}`))
    expect(text.indexOf(`the role ${id}`)).toBeLessThan(text.indexOf("drop-off by 18%"))

    // Edits after saving don't change the saved version.
    await page.getByLabel("Paragraph 1 text").fill("A different opening.")
    await expect(page.getByText("All changes saved")).toBeVisible({ timeout: 10_000 })
    const versionText = await pdfText(page, `/api/letters/${letterId}/pdf?version=1`)
    expect(versionText).toContain(`the role ${id}`)
    expect(versionText).not.toContain("A different opening.")

    // Copy without the header: greeting first, no contact details.
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await page.getByRole("button", { name: "Copy text" }).click()
    await page.getByRole("menuitem", { name: /Without the header/ }).click()
    await expect(page.getByText("Copied the letter without the header.")).toBeVisible()
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied.startsWith("Dear Sam Rivera,\n\nA different opening.")).toBe(true)
    expect(copied).not.toContain("Playwright Inc")
    expect(copied.endsWith("Sincerely,\nTest Person")).toBe(true)

    await page.getByRole("button", { name: /^Versions/ }).click()
    await expect(page.getByRole("dialog").getByText("Sent with application")).toBeVisible()
    await page.keyboard.press("Escape")

    // The job links to its letter.
    await page.goto(`/jobs/${jobId}`)
    await expect(page.getByRole("link", { name: letterTitle })).toBeVisible()

    // Delete it from the list.
    await page.goto("/letters")
    await expect(page.getByRole("heading", { level: 1, name: "Manifestos" })).toBeVisible()
    await expectAccessible(page)
    await page.getByRole("button", { name: `Delete ${letterTitle}` }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete letter" }).click()
    await expect(page.getByText(`Deleted ${letterTitle}.`)).toBeVisible()
    await expect(page.getByRole("link", { name: letterTitle })).toHaveCount(0)
  })

  /**
   * The AI draft with recorded answers (AI_PROVIDER=fake): analyze the job,
   * pick highlights, write the draft, rewrite one paragraph and undo it.
   */
  test("draft a letter with AI from picked highlights", async ({ page, isMobile }, info) => {
    test.setTimeout(120_000)
    const id = `${Date.now()}-${info.project.name}`
    const jobTitle = `E2E AI Letter Job ${id}`
    const letterTitle = `${jobTitle} – Playwright Inc cover letter`
    const role = `E2E Letter Role ${id}`
    const skill = `E2E Letter Skill ${id}`
    const point = `Cut checkout drop-off by 18% through usability testing ${id}`
    const other = `Ran user research with 40 customers ${id}`
    names.jobTitles.push(jobTitle)
    names.letterTitles.push(letterTitle)
    names.entryTitles.push(role)
    names.skillNames.push(skill)

    const description = [
      `Senior Product Designer ${id}`,
      "",
      "About us",
      "Playwright Inc makes testing tools for web teams.",
      "Requirements:",
      "- User research experience with real customers",
      "- Usability testing and prototyping",
      "Nice to have:",
      "- Figma and design systems",
      "You will:",
      "- Lead accessibility improvements across checkout",
    ].join("\n")

    const jobId = await withOwner(async (s) => {
      const job = await s.from("jobs").insert({ title: jobTitle, company: "Playwright Inc", description }).select("id").single()
      const entry = await s
        .from("library_entries")
        .insert({ category: "experience", title: role, organization: "Acme", start_date: "2026-11-01", is_current: true, details: {} })
        .select("id")
        .single()
      if (job.error || entry.error) throw job.error ?? entry.error
      const items = await s.from("library_items").insert([
        { entry_id: entry.data.id, kind: "achievement", text: point, sort_order: 1 },
        { entry_id: entry.data.id, kind: "responsibility", text: other, sort_order: 1 },
      ])
      const sk = await s.from("skills").insert({ name: skill })
      if (items.error || sk.error) throw items.error ?? sk.error
      return job.data.id
    })
    if (!jobId) throw new Error("Couldn't seed test data")

    await page.goto(`/letters/new?jobId=${jobId}`)
    await page.getByRole("button", { name: "Create letter" }).click()
    await expect(page.getByRole("heading", { level: 1, name: letterTitle })).toBeVisible()
    // Rewriting needs an analysis first.
    await expect(page.getByRole("button", { name: "Rewrite paragraph 1 with AI" })).toHaveCount(0)

    await page.getByRole("button", { name: "AI draft", exact: true }).click()
    await page.getByRole("button", { name: "Analyze job description" }).click()
    await expect(page.getByText(`Senior Product Designer ${id}`, { exact: true })).toBeVisible({ timeout: 30_000 })

    // The seeded points match the job's keywords, so they start ticked.
    const highlights = page.getByRole("region", { name: "Highlights" })
    await expect(highlights.getByLabel(point)).toBeChecked()

    // Company research: the posting's About line starts ticked, and the person adds their own reasons.
    const research = page.getByRole("region", { name: "Why this company" })
    await expect(research.getByLabel("Playwright Inc makes testing tools for web teams.")).toBeChecked()
    await research.getByLabel("What you know or like about Playwright Inc").fill("I run their tests every day.")
    await expect(research.getByText("1 fact · your notes")).toBeVisible()
    await expectAccessible(page)

    // Write from exactly the seeded content.
    await highlights.getByRole("button", { name: "Clear all" }).click()
    await expect(highlights.getByLabel(point)).not.toBeChecked()
    await highlights.getByLabel(point).check()
    await highlights.getByLabel(other).check()
    await highlights.getByLabel(skill).check()
    await expect(highlights.getByText("2 points · 1 skill")).toBeVisible()
    await page.getByLabel("Length").selectOption("short")
    await page.getByRole("button", { name: "Write draft" }).click()
    await expect(page.getByText(/Draft written: 3 paragraphs/)).toBeVisible({ timeout: 30_000 })

    await page.getByRole("button", { name: "Edit", exact: true }).click()
    await expect(page.getByLabel(/^Paragraph \d text$/)).toHaveCount(3)
    await expect(page.getByLabel("Paragraph 1 text")).toHaveValue(new RegExp(`Senior Product Designer ${id} role at Playwright Inc`))
    await expect(page.getByLabel("Paragraph 1 text")).toHaveValue(/What draws me: Playwright Inc makes testing tools for web teams\./)
    const written = (await page.getByLabel(/^Paragraph \d text$/).evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).value))).join("\n")
    expect(written).toContain(point)
    expect(written).toContain(other)
    await expect(page.getByLabel("Paragraph 3 text")).toHaveValue(new RegExp(skill))

    // Rewrite one paragraph, then undo it.
    const before = await page.getByLabel("Paragraph 2 text").inputValue()
    await page.getByRole("button", { name: "Rewrite paragraph 2 with AI" }).click()
    await page.getByLabel("What to change").fill("make it shorter")
    // Check contrast once the dialog has finished fading in.
    await page.getByRole("dialog").evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
    await expectAccessible(page)
    await page.getByRole("dialog").getByRole("button", { name: "Rewrite" }).click()
    await expect(page.getByLabel("Paragraph 2 text")).toHaveValue(/\(Rewritten: make it shorter\.\)$/)
    await page.getByRole("button", { name: "Undo" }).click()
    await expect(page.getByLabel("Paragraph 2 text")).toHaveValue(before)

    // A second draft asks before replacing the paragraphs.
    await page.getByRole("button", { name: "AI draft", exact: true }).click()
    await page.getByRole("button", { name: "Rewrite the whole draft" }).click()
    // The first draft's toast may still be showing, and the critique buttons are disabled only
    // while the draft is written (too briefly to catch on a fast machine), so wait for the answer.
    const secondDraft = page.waitForResponse((r) => r.url().endsWith("/api/ai/letter-draft") && r.ok(), { timeout: 30_000 })
    await page.getByRole("alertdialog").getByRole("button", { name: "Replace paragraphs" }).click()
    await secondDraft
    await expect(page.getByRole("button", { name: "Save version and critique" })).toBeEnabled()
    await expect(page.getByText(/Draft written: 3 paragraphs/).first()).toBeVisible()

    // Critique: saves a version first, then scores it.
    const critique = page.getByRole("region", { name: "Letter critique" })
    await critique.getByRole("button", { name: "Save version and critique" }).click()
    await expect(page.getByText("Critique of version 1 ready.")).toBeVisible({ timeout: 30_000 })
    await expect(critique.getByText("Overall · version 1")).toBeVisible()
    await expect(critique.getByRole("meter", { name: "Fit to the Job" })).toBeVisible()
    await expect(critique.getByText(/words in the paragraphs\./)).toBeVisible()
    await expect(critique.getByRole("button", { name: "Critique version 1" })).toBeVisible()
    await expectCritiqueAccessible(page)

    // Apply a suggestion: it rewrites the paragraph it names, shows the new text, and undoes.
    const opening = await page.getByLabel("Paragraph 1 text").inputValue()
    await clickCentred(page, critique.getByRole("button", { name: "Rewrite paragraph 1 with this" }))
    await expect(critique.getByText("Paragraph 1 now reads:")).toBeVisible({ timeout: 30_000 })
    await expect(critique.getByText(/\(Rewritten: Open paragraph 1 with the result/)).toBeVisible()
    await expectCritiqueAccessible(page)
    await clickCentred(page, critique.getByRole("button", { name: "Undo the rewrite of paragraph 1" }))
    await expect(critique.getByRole("button", { name: "Rewrite paragraph 1 with this" })).toBeVisible()
    await expect(page.getByLabel("Paragraph 1 text")).toHaveValue(opening)

    // It saves, and the PDF has the AI-written text.
    await expect(page.getByText("All changes saved")).toBeVisible({ timeout: 10_000 })
    const letterId = page.url().split("/").pop()!
    const text = (await pdfText(page, `/api/letters/${letterId}/pdf`)).replace(/\s+/g, " ")
    expect(text).toContain("role at Playwright Inc")
    if (isMobile) await page.getByRole("button", { name: "Preview", exact: true }).click()
    await expect(page.getByRole("article", { name: "Letter preview" })).toContainText("role at Playwright Inc")

    // A second letter for the same job starts with the same company research.
    await page.goto(`/letters/new?jobId=${jobId}`)
    await page.getByRole("button", { name: "Create letter" }).click()
    await page.waitForURL((u) => /\/letters\/[0-9a-f-]{36}$/.test(u.pathname) && !u.pathname.endsWith(letterId))
    await page.getByRole("button", { name: "AI draft", exact: true }).click()
    await expect(page.getByRole("region", { name: "Why this company" }).getByLabel("What you know or like about Playwright Inc")).toHaveValue(
      "I run their tests every day.",
    )
  })

  test("in the Home Screen app, Download PDF opens the share sheet with the file", async ({ page }, info) => {
    const letterTitle = `E2E Share ${Date.now()}-${info.project.name}`
    names.letterTitles.push(letterTitle)
    // Pretend to be the iPhone Home Screen app, and record what reaches the share sheet.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "standalone", { value: true })
      const w = window as unknown as { shared: { name: string; type: string; size: number }[] }
      w.shared = []
      Object.defineProperty(navigator, "canShare", { value: () => true })
      Object.defineProperty(navigator, "share", {
        value: async ({ files }: { files: File[] }) => {
          w.shared.push(...files.map((f) => ({ name: f.name, type: f.type, size: f.size })))
        },
      })
    })

    await page.goto("/letters/new")
    await page.getByLabel("Title").fill(letterTitle)
    await page.getByRole("button", { name: "Create letter" }).click()
    await expect(page.getByRole("heading", { level: 1, name: letterTitle })).toBeVisible()
    await page.getByLabel("Paragraph 1 text").fill("Shared from the Home Screen app.")
    await page.getByRole("button", { name: "Download PDF" }).click()

    await expect.poll(() => page.evaluate(() => (window as unknown as { shared: unknown[] }).shared.length)).toBe(1)
    const [file] = await page.evaluate(() => (window as unknown as { shared: { name: string; type: string; size: number }[] }).shared)
    expect(file.name).toBe(`${letterTitle}.pdf`)
    expect(file.type).toBe("application/pdf")
    expect(file.size).toBeGreaterThan(1000)
  })
})
