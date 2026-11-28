import { describe, expect, it } from "vitest"

import { contactSchema, emptyJobForm, jobFormSchema } from "./schema"
import { statusChangeExtras } from "./stages"

const valid = {
  ...emptyJobForm("2026-11-28"),
  title: " Product Designer ",
  company: "Acme",
  description: "Design things.",
  posting_url: "https://jobs.example.com/1",
}

describe("jobFormSchema", () => {
  it("accepts the required fields and turns blanks into nulls", () => {
    const out = jobFormSchema.parse(valid)
    expect(out.title).toBe("Product Designer")
    expect(out.location).toBeNull()
    expect(out.employment_type).toBeNull()
    expect(out.deadline).toBeNull()
    expect(out.date_discovered).toBe("2026-11-28")
  })

  it("requires title, company, description and a web link", () => {
    const result = jobFormSchema.safeParse({
      ...valid,
      title: "",
      company: " ",
      description: "",
      posting_url: "jobs.example.com",
    })
    expect(result.success).toBe(false)
    const fields = result.error!.issues.map((i) => i.path[0])
    expect(fields).toEqual(expect.arrayContaining(["title", "company", "description", "posting_url"]))
  })

  it("rejects non-web links", () => {
    expect(jobFormSchema.safeParse({ ...valid, posting_url: "javascript:alert(1)" }).success).toBe(false)
  })
})

describe("contactSchema", () => {
  it("allows a name alone and validates email when given", () => {
    expect(contactSchema.parse({ name: "Sam", role: "", email: "", phone: "" })).toEqual({
      name: "Sam",
      role: null,
      email: null,
      phone: null,
    })
    expect(contactSchema.safeParse({ name: "Sam", role: "", email: "nope", phone: "" }).success).toBe(false)
  })
})

describe("statusChangeExtras", () => {
  it("fills the applied date when a job moves to Applied or later", () => {
    expect(statusChangeExtras({ status: "interested", date_applied: null }, "applied", "2026-11-28")).toEqual(
      {
        date_applied: "2026-11-28",
      },
    )
    expect(
      statusChangeExtras({ status: "interested", date_applied: null }, "interview", "2026-11-28"),
    ).toEqual({
      date_applied: "2026-11-28",
    })
  })

  it("leaves existing dates and non-application moves alone", () => {
    expect(
      statusChangeExtras({ status: "interested", date_applied: "2026-11-01" }, "applied", "2026-11-28"),
    ).toEqual({})
    expect(
      statusChangeExtras({ status: "interested", date_applied: null }, "rejected", "2026-11-28"),
    ).toEqual({})
    expect(statusChangeExtras({ status: "applied", date_applied: null }, "applied", "2026-11-28")).toEqual({})
  })
})
