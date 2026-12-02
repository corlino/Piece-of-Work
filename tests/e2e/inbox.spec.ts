import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

import type { Database } from "@/lib/supabase/database.types"

import { withOwner } from "./cleanup"

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]

async function expectAccessible(page: Page, include?: string) {
  const builder = new AxeBuilder({ page }).withTags(AXE_TAGS)
  const results = await (include ? builder.include(include) : builder).analyze()
  expect(results.violations).toEqual([])
}

// The postings AI_PROVIDER=fake serves instead of fetching (features/inbox/server/refresh.ts).
const FAKE_TITLES = ["E2E Associate Product Designer", "E2E Senior Product Designer", "E2E Junior UX Designer"]
const FAKE_COMPANIES = ["E2E Inbox Co", "E2E Remote Co"]

type SettingsRow = Database["public"]["Tables"]["inbox_settings"]["Row"]

test("the inbox routes refuse signed-out requests and the cron needs its secret", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } })
  expect((await context.request.post("/api/inbox/refresh")).status()).toBe(401)
  expect((await context.request.post("/api/inbox/score")).status()).toBe(401)
  expect((await context.request.post("/api/inbox/details", { data: { itemId: "00000000-0000-4000-8000-000000000000" } })).status()).toBe(401)
  expect((await context.request.get("/api/inbox/refresh")).status()).toBe(401)
  expect((await context.request.get("/api/inbox/refresh", { headers: { Authorization: "Bearer wrong-secret-0000000" } })).status()).toBe(401)
  await context.close()
})

/**
 * Job inbox (PRD 3.8): refresh, score, add one posting to Interested and
 * dismiss another. The settings row is the account's own, so the test runs
 * on one project only and puts the row back as it found it.
 */
test.describe("Job inbox", () => {
  test.skip(!process.env.E2E_PASSWORD, "E2E_PASSWORD not set")

  let saved: SettingsRow | null | undefined

  async function removeTestRows() {
    await withOwner(async (s) => {
      await s.from("inbox_items").delete().in("company", FAKE_COMPANIES)
      await s.from("jobs").delete().in("title", FAKE_TITLES).in("company", FAKE_COMPANIES)
    })
  }

  test.beforeEach(async ({}, info) => {
    test.skip(info.project.name !== "desktop", "Shares the account's inbox settings, so it runs once")
    await removeTestRows()
    saved = await withOwner(async (s) => {
      const { data } = await s.from("inbox_settings").select("*").maybeSingle()
      const { error } = await s.from("inbox_settings").upsert({
        enabled: true,
        locations: [],
        remote_ok: true,
        levels: ["intern", "associate", "mid", "unknown"],
        min_fit: 50,
        use_boards: false,
        use_remotive: false,
        use_adzuna: false,
        refreshed_at: null,
        last_errors: [],
      })
      if (error) throw error
      return data
    })
  })

  test.afterEach(async ({}, info) => {
    if (info.project.name !== "desktop") return
    await removeTestRows().catch(() => undefined)
    await withOwner(async (s) => {
      if (saved) {
        const rest: Partial<SettingsRow> = { ...saved }
        for (const key of ["user_id", "created_at", "updated_at"] as const) delete rest[key]
        await s.from("inbox_settings").update(rest).not("user_id", "is", null)
      } else await s.from("inbox_settings").delete().not("user_id", "is", null)
    }).catch(() => undefined)
  })

  test("refresh, score, add to Interested and dismiss", async ({ page }) => {
    test.setTimeout(90_000)

    await page.goto("/settings")
    const card = page.locator("#job-inbox")
    await expect(card.getByRole("heading", { name: "Job inbox" })).toBeVisible()
    await expect(card.getByLabel("Turn on the job inbox")).toBeChecked()
    await expectAccessible(page)

    await page.goto("/jobs")
    await page.getByRole("button", { name: /^Inbox/ }).click()
    const sheet = page.getByRole("dialog", { name: "Job inbox" })
    await expect(sheet.getByText("Nothing waiting.")).toBeVisible()

    await sheet.getByRole("button", { name: "Refresh now" }).click()
    await expect(page.getByText("2 new postings.")).toBeVisible()

    // The senior posting is ruled out by its title; the other two are scored.
    const associate = sheet.getByRole("article", { name: "E2E Associate Product Designer" })
    const junior = sheet.getByRole("article", { name: "E2E Junior UX Designer" })
    await expect(associate.getByText("72")).toBeVisible({ timeout: 20_000 })
    await expect(junior).toContainText("Worldwide · Remote")
    await expect(junior).toContainText("Associate / junior")
    await expect(sheet.getByText("E2E Senior Product Designer")).toHaveCount(0)
    // Behind the open sheet, so hidden from the accessibility tree.
    await expect(page.getByRole("button", { name: /^Inbox 2 new/, includeHidden: true })).toBeAttached()
    await expectAccessible(page, '[role="dialog"]')

    // The job's fields come from the posting's details (no page fetch with AI_PROVIDER=fake).
    const details = page.waitForResponse((r) => r.url().endsWith("/api/inbox/details"))
    await associate.getByRole("button", { name: "Add to Interested" }).click()
    expect((await details).status()).toBe(200)
    await expect(page.getByText("E2E Associate Product Designer added to Interested.")).toBeVisible()
    await expect(associate).toHaveCount(0)

    await junior.getByRole("button", { name: "Dismiss E2E Junior UX Designer" }).click()
    await expect(junior).toHaveCount(0)
    await expect(sheet.getByText("Nothing waiting.")).toBeVisible()

    await page.keyboard.press("Escape")
    await expect(page.getByRole("link", { name: /E2E Associate Product Designer/ })).toBeVisible()

    // The job carries the posting's link and description.
    const job = await withOwner(async (s) =>
      (await s.from("jobs").select("status, posting_url, description, location, date_posted").eq("title", "E2E Associate Product Designer").single()).data,
    )
    expect(job).toMatchObject({
      status: "interested",
      posting_url: "https://example.com/jobs/e2e-1",
      description: "Design flows with the team. Figma, user research.",
      location: "London, UK",
    })
    // The fake posting went up an hour ago.
    expect(job?.date_posted).toBe(new Date(Date.now() - 3_600_000).toISOString().slice(0, 10))
  })
})
