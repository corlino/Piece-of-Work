import fs from "node:fs"
import path from "node:path"

import { expect, test as setup } from "@playwright/test"

import { AUTH_STATE } from "../../playwright.config"

setup("sign in as the owner", async ({ page }) => {
  fs.mkdirSync(path.dirname(AUTH_STATE), { recursive: true })

  const password = process.env.E2E_PASSWORD
  if (!password) {
    // No password: save an empty session so signed-in tests skip cleanly.
    fs.writeFileSync(AUTH_STATE, JSON.stringify({ cookies: [], origins: [] }))
    setup.skip(true, "E2E_PASSWORD not set; signed-in tests will be skipped")
    return
  }

  await page.goto("/login")
  await page.getByLabel("Password").fill(password)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page).toHaveURL(/\/jobs$/)
  await page.context().storageState({ path: AUTH_STATE })
})
