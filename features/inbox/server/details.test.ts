// @vitest-environment node
import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const { isPublicUrl } = await import("./details")

describe("isPublicUrl", () => {
  it("allows public web addresses only", () => {
    expect(isPublicUrl("https://stripe.com/careers/listing/product-designer-dashboard/7980578")).toBe(true)
    expect(isPublicUrl("http://jobs.lever.co/acme/123")).toBe(true)
    for (const url of [
      "ftp://example.com/x",
      "http://localhost:3000/",
      "http://127.0.0.1/",
      "http://169.254.169.254/latest/meta-data",
      "http://[::1]/",
      "http://intranet/",
      "http://printer.local/",
      "https://user:pass@example.com/",
      "https://example.com:8443/",
      "not a url",
    ]) {
      expect(isPublicUrl(url), url).toBe(false)
    }
  })
})
