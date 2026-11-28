import { beforeEach, describe, expect, it, vi } from "vitest"

const signInWithPassword = vi.fn()
const redirect = vi.fn((url: string) => {
  throw new Error(`REDIRECT:${url}`)
})

vi.mock("server-only", () => ({}))
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirect(url) }))
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signInWithPassword, signOut: vi.fn() } }),
}))

const { signIn } = await import("./actions")

function form(fields: Record<string, string>) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

describe("signIn", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv("OWNER_EMAIL", "owner@example.test")
  })

  it("asks for a password when none is given, without calling Supabase", async () => {
    const result = await signIn({ error: null }, form({ password: "" }))
    expect(result.error).toMatch(/enter your password/i)
    expect(signInWithPassword).not.toHaveBeenCalled()
  })

  it("pairs the password with the owner email from the environment", async () => {
    signInWithPassword.mockResolvedValue({ error: null })
    await expect(signIn({ error: null }, form({ password: "pw", next: "/library" }))).rejects.toThrow(
      "REDIRECT:/library"
    )
    expect(signInWithPassword).toHaveBeenCalledWith({ email: "owner@example.test", password: "pw" })
  })

  it("ignores an unsafe next target", async () => {
    signInWithPassword.mockResolvedValue({ error: null })
    await expect(
      signIn({ error: null }, form({ password: "pw", next: "https://evil.example" }))
    ).rejects.toThrow("REDIRECT:/jobs")
  })

  it("gives a generic message for a wrong password", async () => {
    signInWithPassword.mockResolvedValue({ error: { status: 400, message: "Invalid login credentials" } })
    const result = await signIn({ error: null }, form({ password: "wrong" }))
    expect(result.error).toBe("That password didn't work. Try again.")
  })

  it("explains rate limiting", async () => {
    signInWithPassword.mockResolvedValue({ error: { status: 429, message: "rate limited" } })
    const result = await signIn({ error: null }, form({ password: "pw" }))
    expect(result.error).toMatch(/too many attempts/i)
  })

  it("reports missing configuration instead of calling Supabase", async () => {
    vi.stubEnv("OWNER_EMAIL", "")
    vi.spyOn(console, "error").mockImplementation(() => {})
    const result = await signIn({ error: null }, form({ password: "pw" }))
    expect(result.error).toMatch(/OWNER_EMAIL/)
    expect(signInWithPassword).not.toHaveBeenCalled()
  })
})
