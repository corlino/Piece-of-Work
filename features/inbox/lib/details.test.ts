import { describe, expect, it } from "vitest"

import { combineDetails, detailsFromHtml, employmentFromText, NO_DETAILS, salaryFromText } from "./details"

const now = new Date("2026-12-02T12:00:00Z")

// The shape of a real company careers page's JSON-LD (Stripe's, trimmed).
const page = `<html><head>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Ignored"}</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"JobPosting","title":"Product Designer - Dashboard",
"description":"<article><h2>Pay</h2><p>The annual US base salary range for this role is $133,200 - $238,900.</p></article>",
"datePosted":"2026-06-04T18:34:56.995Z","employmentType":"FULL_TIME","validThrough":"2027-01-15",
"jobLocation":[{"@type":"Place","address":{"@type":"PostalAddress","addressLocality":"New York","addressCountry":"US"}},
{"@type":"Place","address":{"@type":"PostalAddress","addressLocality":"South San Francisco HQ","addressCountry":"US"}}],
"jobLocationType":"TELECOMMUTE",
"baseSalary":{"@type":"MonetaryAmount","currency":"USD","value":{"@type":"QuantitativeValue","minValue":133200,"maxValue":238900,"unitText":"YEAR"}}}</script>
<script type="application/ld+json">{ not json </script>
</head><body>Apply</body></html>`

describe("posting details", () => {
  it("reads a page's JobPosting data", () => {
    expect(detailsFromHtml(page, now)).toEqual({
      salary: "$133,200–$238,900 a year",
      employmentType: "full_time",
      deadline: "2027-01-15",
      datePosted: "2026-06-04",
      location: "New York, US; South San Francisco HQ, US",
      remote: true,
      description: "Pay\nThe annual US base salary range for this role is $133,200 - $238,900.",
    })
    const graph = `<script type="application/ld+json">{"@graph":[{"@type":["JobPosting"],"employmentType":["CONTRACTOR"],"validThrough":"2026-01-01",
      "baseSalary":{"currency":"GBP","value":{"value":"40000","unitText":"YEAR"}}}]}</script>`
    expect(detailsFromHtml(graph, now)).toMatchObject({ salary: "£40,000 a year", employmentType: "contract", deadline: null })
    expect(detailsFromHtml("<html>No data</html>", now)).toEqual(NO_DETAILS)
  })

  it("finds a pay range in the text", () => {
    expect(salaryFromText("The annual US base salary range for this role is $133,200 - $238,900. Benefits")).toBe("$133,200 - $238,900")
    expect(salaryFromText("Salary: £35k–£42k per year, hybrid")).toBe("£35k–£42k per year")
    expect(salaryFromText("Pay is €45.000 to €55.000 annually")).toBe("€45.000 to €55.000 annually")
    expect(salaryFromText("$28 - $35 per hour")).toBe("$28 - $35 per hour")
    expect(salaryFromText("Save $5 - $10 on lunch")).toBeNull()
    expect(salaryFromText("4+ years of experience")).toBeNull()
  })

  it("reads the employment type from the title, or a description that names one", () => {
    expect(employmentFromText("Product Design Intern", "Full-time summer role")).toBe("internship")
    expect(employmentFromText("Internal Tools Designer", "This is a full-time role.")).toBe("full_time")
    expect(employmentFromText("UX Designer", "A 6-month fixed-term contract.")).toBe("contract")
    expect(employmentFromText("UX Designer", "Full-time or part-time considered.")).toBeNull()
    expect(employmentFromText("UX Designer", null)).toBeNull()
  })

  it("keeps the feed's fields and fills the gaps from the page", () => {
    const item = { title: "Product Designer", location: "US / Canada", remote: false, description: "Short snippet…", salary: null }
    const fromPage = detailsFromHtml(page, now)
    expect(combineDetails(item, fromPage, null)).toMatchObject({
      location: "US / Canada · Remote",
      salary: "$133,200–$238,900 a year",
      employmentType: "full_time",
      deadline: "2027-01-15",
      description: fromPage.description,
    })
    const long = "Design things. ".repeat(200)
    expect(combineDetails({ ...item, description: long, salary: "£50k" }, fromPage, null)).toMatchObject({ description: long, salary: "£50k" })
    expect(combineDetails({ ...item, location: null, remote: true }, NO_DETAILS, "Pay: $90,000 - $110,000 a year")).toMatchObject({
      location: "Remote",
      salary: "$90,000 - $110,000 a year",
    })
  })
})
