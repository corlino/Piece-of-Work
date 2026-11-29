import { readFile } from "node:fs/promises"

import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

import { deleteTestData, withOwner } from "./cleanup"

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

test("export and account deletion refuse signed-out requests", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  expect((await context.request.get("/api/export")).status()).toBe(401)
  expect((await context.request.delete("/api/account", { data: { confirm: "DELETE" } })).status()).toBe(401)
  await context.close()
})

/**
 * PL-02 and PL-03. These run against the shared dev project, which holds real
 * data, so the delete test stops at the confirmation step and never sends the
 * request; the delete logic is covered by unit tests.
 */
test.describe("Your data", () => {
  test.skip(!process.env.E2E_PASSWORD, "E2E_PASSWORD not set")

  const names = { jobTitles: [] as string[] }
  test.afterEach(async () => {
    await deleteTestData(names)
  })

  test("export downloads every table as JSON", async ({ page }, info) => {
    const jobTitle = `E2E Export Job ${Date.now()}-${info.project.name}`
    names.jobTitles.push(jobTitle)
    const jobId = await withOwner(async (s) => {
      const { data, error } = await s.from("jobs").insert({ title: jobTitle, company: "Playwright Inc" }).select("id").single()
      if (error) throw error
      return data.id
    })
    if (!jobId) throw new Error("Couldn't seed a job")

    await page.goto("/settings")
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Export all data" }).click(),
    ])
    expect(download.suggestedFilename()).toMatch(/^piece-of-work-export-\d{4}-\d{2}-\d{2}\.json$/)

    const data = JSON.parse(await readFile((await download.path())!, "utf8"))
    expect(data).toMatchObject({ format: "piece-of-work-export", version: 1 })
    for (const table of ["profiles", "jobs", "job_events", "library_entries", "resumes", "resume_versions", "ai_usage"]) {
      expect(Array.isArray(data.tables[table]), table).toBe(true)
      expect(data.counts[table]).toBe(data.tables[table].length)
    }
    const job = data.tables.jobs.find((j: { id: string }) => j.id === jobId)
    expect(job).toMatchObject({ title: jobTitle, company: "Playwright Inc" })
    // Adding a job records its first stage in the history.
    expect(data.tables.job_events.some((e: { job_id: string }) => e.job_id === jobId)).toBe(true)
  })

  test("delete asks for the typed confirmation and can be cancelled", async ({ page }) => {
    let deleteRequests = 0
    page.on("request", (r) => {
      if (r.url().endsWith("/api/account") && r.method() === "DELETE") deleteRequests++
    })
    await page.goto("/settings")
    await page.getByRole("button", { name: "Delete all data" }).click()
    const dialog = page.getByRole("alertdialog", { name: "Delete all your data?" })
    await expect(dialog).toBeVisible()

    const confirm = dialog.getByRole("button", { name: "Delete all data" })
    await expect(confirm).toBeDisabled()
    await dialog.getByLabel("Type DELETE to confirm").fill("delete")
    await expect(confirm).toBeDisabled()
    await dialog.getByLabel("Type DELETE to confirm").fill("DELETE")
    await expect(confirm).toBeEnabled()
    await dialog.getByLabel("Also delete my sign-in account").check()
    await expect(dialog.getByRole("button", { name: "Delete data and account" })).toBeEnabled()

    const axe = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze()
    expect(axe.violations).toEqual([])

    await dialog.getByRole("button", { name: "Keep my data" }).click()
    await expect(dialog).toBeHidden()
    // Reopening starts fresh.
    await page.getByRole("button", { name: "Delete all data" }).click()
    await expect(dialog.getByLabel("Type DELETE to confirm")).toHaveValue("")
    await expect(dialog.getByLabel("Also delete my sign-in account")).not.toBeChecked()
    await page.keyboard.press("Escape")
    expect(deleteRequests).toBe(0)
  })
})
