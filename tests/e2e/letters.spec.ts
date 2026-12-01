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

test("the letter PDF route refuses signed-out requests", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  const res = await context.request.get("/api/letters/00000000-0000-4000-8000-000000000000/pdf")
  expect(res.status()).toBe(401)
  await context.close()
})

/**
 * Better Letter: write a cover letter for a job, save a version, export the
 * PDF, copy the text and delete it. Seeds its job through the API and
 * deletes everything it created afterwards.
 */
test.describe("Better Letter", () => {
  test.skip(!process.env.E2E_PASSWORD, "E2E_PASSWORD not set")

  const names = { jobTitles: [] as string[], letterTitles: [] as string[] }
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
    await expect(page.getByLabel("Company")).toHaveValue("Playwright Inc")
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
    await expect(page.getByRole("heading", { level: 1, name: "Cover letters" })).toBeVisible()
    await expectAccessible(page)
    await page.getByRole("button", { name: `Delete ${letterTitle}` }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete letter" }).click()
    await expect(page.getByText(`Deleted ${letterTitle}.`)).toBeVisible()
    await expect(page.getByRole("link", { name: letterTitle })).toHaveCount(0)
  })
})
