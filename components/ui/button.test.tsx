import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Button } from "./button"

describe("Button", () => {
  it("uses black text on red for the primary variant (white on red fails AA)", () => {
    render(<Button>Save</Button>)
    const button = screen.getByRole("button", { name: "Save" })
    expect(button).toHaveClass("bg-primary", "text-primary-foreground", "border-2", "shadow-brutal")
  })

  it("renders the destructive variant as black with white text", () => {
    render(<Button variant="destructive">Delete</Button>)
    expect(screen.getByRole("button", { name: "Delete" })).toHaveClass("bg-pow-black", "text-pow-white")
  })
})
