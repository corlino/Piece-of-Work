@AGENTS.md

# Piece of Work

Personal job-search platform with four features: **Job Watch** (Kanban job
board), **Panopticon** (the master library), **Resume Soup** (resume builder +
AI assist) and **Manifestos** (cover letters + AI assist). Single
user, $0 running cost. The PRD predates the names: its "Master Library" is
Panopticon, which the PRD files under Resume Soup.

## Source documents (Claude Docs)

- PRD v0.2 — https://claude.ai/artifact/TZkBVPERLuKs9WhuzgMauQ
- Visual Style Guide v1.0 — https://claude.ai/artifact/PUb2dGsPh4kv8PHjtGqhkG
- Technical Architecture v0.1 — https://claude.ai/artifact/7VbkBQhodcPiQAJuN4NPR1

These are the spec. Section numbers in code comments (e.g. "style guide 7.1",
"TAD 4.3") refer to them.

## Milestones

M0 scaffold · M1 auth + schema · M2 Job Watch · M3 Master Library ·
M4 Resume Builder + PDF · M5 AI · M6 hardening (export, delete, backups,
fixture suite). Each ends deployable.

## Decisions made during implementation

- Local development uses the **hosted dev Supabase project**, not Docker.
  Data-integrity tests run against that project.
- `/` redirects to `/jobs`; no Dashboard until one is specified.
- Moving a card is a plain `update jobs set status, position` from the browser
  under RLS. A trigger (`record_job_event`) writes `job_events` in the same
  statement, so history is atomic and clients cannot forge it (no insert policy).
- Child tables reference parents by `(parent_id, user_id)` composite keys, so a
  row can never point at another user's parent.
- `jobs.description` and `posting_url` are nullable in the database; the job
  form (M2) enforces what the PRD requires.
- Sign-out ends only the current device's session (`scope: "local"`).
- Auth: `proxy.ts` refreshes the session and redirects signed-out visitors to
  `/login?next=…`; RLS is the real protection. Server code uses
  `lib/supabase/server.ts`, Client Components `lib/supabase/client.ts`.
- Board column order follows the PRD: Interested, Applied, Interview, Rejected, Offered.
- Logo: `components/shell/logo-mark.tsx` (black puzzle piece in the sidebar,
  mobile bar and sign-in card; the embossed white one on the sign-in panel).
  Files in `public/brand/`. The favicon and home-screen icon are the black
  background version (`app/icon.png`, `app/apple-icon.png`).
- Navigation lists the four features (`components/shell/nav-items.ts`), by
  name only. On phones the bottom bar holds them and Settings is the gear in
  the top bar.
- Page headers have no small label above them. A feature's main page is
  headed with the feature's name (Job Watch, Panopticon, Resume Soup,
  Manifestos); pages for one item are headed with its title.
- Manifestos was called Manifesto, and before that Better Letter; its code lives in `features/letters`
  and its pages under `/letters`.
- Phones: small buttons (`sm`, `icon-sm`) grow to 40px below `md`; page
  descriptions are hidden below `sm`; dialogs scroll within the screen; the
  builder's Edit / AI / Preview switch sticks under the top bar.
- Builder cards (Resume details, Contact details, each section and entry)
  collapse with a chevron (`collapse-button.tsx`); collapsed cards show a
  one-line summary. Which are collapsed is remembered per resume in
  localStorage (`use-collapsed.ts`); everything starts open on first paint.
  Collapsed content stays in the DOM with `hidden`, so `aria-controls` holds.
- Home Screen app (iPhone): `app/manifest.ts` (`display: "standalone"`,
  start `/jobs`) plus `appleWebApp` metadata hide Safari's UI. The status bar
  is "default" (white, dark text), since "black-translucent" always draws
  white text, unreadable on the white top bar. `viewportFit: "cover"`, so
  fixed and full-height elements pad with `env(safe-area-inset-*)` (top bar,
  bottom bar, main, sidebar, sheets, dialogs, login; body for landscape).
  `/manifest.webmanifest` is excluded from the sign-in redirect in `proxy.ts`.
- In the Home Screen app, new tabs and downloads open a Safari sheet without
  the app's cookies, so downloads (PDFs, the data export) fetch the file and
  open the share sheet instead: `lib/share-file.ts` and `DownloadLink`.
  `navigator.share` needs a recent tap; if building the file took too long,
  a "Your file is ready · Share" toast asks for one.
- No dark theme; the identity is red/white/black by design.
- Muted text is `#6B6B6B`, not `#777777` (style guide 13).
- Red text only at large sizes. Small red labels use black text on a red block.
- Master Library tabs: Experience, Skills, Education, Certifications, Additional
  (summary, project, volunteer, publication, award, language, other). Which
  fields each category asks for lives in `features/library/lib/categories.ts`.
- Category-specific fields go in `library_entries.details` (description,
  tools[], field_of_study, credential_url, url, level); no schema change needed.
- Library dates are month precision: stored as `YYYY-MM-01`, edited with a
  month select plus a year box (native month inputs fail in Safari/Firefox).
- Skills are linked to whole entries in the UI; item-level links exist in the
  schema for later. Typing an unknown skill name creates it.
- Items (responsibilities, achievements, coursework, key points) reorder with
  up/down buttons, not drag and drop.
- Use `mutateAsync().then(...)` rather than `mutate(..., { onSuccess })` when
  the component that triggers a mutation may unmount (delete buttons), because
  TanStack Query skips `mutate` callbacks after unmount.
- End-to-end tests delete what they create in `afterEach`/`afterAll`
  (`tests/e2e/cleanup.ts`), so a failed run leaves no data behind.
- The resume snapshot (TAD 4.3) is defined once in
  `features/resumes/lib/snapshot.ts` (Zod) and changed only through the pure
  helpers in `lib/build.ts`. Summary, Skills and Custom sections hold blocks;
  the others hold entries with blocks. A stored draft that fails validation
  is not opened, so autosave can never overwrite it with an empty resume.
- Resume writes that carry a snapshot (create, autosave, save version) are
  Server Actions that validate it; renaming, linking a job and deleting are
  plain browser CRUD under RLS.
- Ticking a library entry in the builder adds it with all its points; points
  are then unticked individually. "Library updated" compares the entry's and
  items' `updated_at` with `syncedAt`; "Pull latest" keeps resume-only wording.
- The resume header is copied from the Settings profile when the resume is
  created and can be edited per resume.
- Resume sections, entries and points reorder with up/down buttons, as in the
  library.
- PDF: `@react-pdf/renderer` in `app/api/resumes/[id]/pdf` (draft, or
  `?version=N`). The font is Source Sans 3 (OFL) in `public/fonts/resume`,
  shared with the HTML preview. Ligatures are off because some ATS parsers
  read "ff" as "f". Don't add `export const runtime`: it fails with
  `cacheComponents`, and Node is already the default.
- Resume links are clickable (PDF and preview) and underlined. Header links
  show the readable address, which ATS parsers read. Project links appear as
  "Title – Demo" and certification links as "Title – Credential"
  (`titleLink` in `template/contact.ts`); other entry links keep the address
  on their own line. Only http(s) addresses become links.
- Library points (`library_items`) can end with a link: `link` plus an
  optional `link_label` (blank reads "Link"; "Case study", "Demo" offered).
  Blocks copy them as `link`/`linkLabel`, Pull latest updates them on unedited
  points, and changing them in the builder marks the point edited. Resumes
  print the label after the point, underlined and clickable (`pointLink` in
  `template/contact.ts`); the address isn't printed. The AI never sees links.
- Resumes and letters each store a `design` (classic, accent, modern, bar)
  and a `size` (compact 9pt, standard 9.5pt, roomy 10.5pt) in the snapshot;
  older snapshots read as classic/standard. `template/designs.ts` (`lookFor`)
  holds every size and colour, read by the PDFs (`pdf-parts.tsx`) and the
  previews (`components/preview-parts.tsx`). Keep designs one column of real
  text, and heading letter-spacing under 1pt (wider extracts as
  "S U M M A R Y"). Skills print as one list unless a skill is a labelled
  group ("Design tools: Figma, FigJam"); then one group per line, label bold.
- The live preview renders the same tokens in CSS points; its page breaks are
  approximate, and "View exact PDF" shows the real pages.
- Tests that render PDFs need `// @vitest-environment node`.
- AI (TAD 6) lives in `features/ai`: pure logic in `lib/` (shared with the
  browser), provider calls in `server/` (server-only). Every call goes through
  `callAI()`: Gemini first, Groq on a daily 429 or once the daily limit in
  Settings is reached; one wait-and-retry on a per-minute 429; one retry on a
  malformed answer. Model ids default to `gemini-flash-lite-latest` and
  `openai/gpt-oss-120b`, overridable with `GEMINI_MODEL` / `GROQ_MODEL`.
  Full Flash was often overloaded on the free tier (timeouts), so Lite with
  `thinkingLevel: "low"` is the default; each call times out after 45 s and
  the next provider is tried. Failed calls still count on the usage meter.
- Uses AI SDK 7: `generateText` with `output: Output.object(...)` and
  `instructions` (not `system`); `generateObject` is legacy.
- Models see library rows and resume lines under short ids (E2, I14, S3, B7),
  not UUIDs. The server maps them back and drops any recommendation citing an
  unknown id or the wrong kind; rewrites may not add numbers the item lacks.
- Requirements get ids R1… (essential), P1… (preferred), D1… (duties).
  Keyword status is matched in code (`lib/match.ts`) and updates live as the
  resume changes. Synonym pairs are seeded once (`settings.synonyms_seeded`).
- Analyses are cached by a hash of the normalised job description plus
  `PROMPT_VERSION`; "Refresh recommendations" re-runs only the recommend step.
  `resumes.analysis_id` remembers a resume's analysis, so pasted descriptions
  work without a job.
- Critiques are of saved versions (ai_critiques needs one): "Save version and
  critique" saves first. Keyword Alignment and Requirements Coverage are
  counted in code; the other five come from fixed rubric criteria (`RUBRIC`
  in `lib/score.ts`) rated 0–4 by the model.
- Hourly AI limit: 30 requests per hour via `claim_ai_request()`; a cached
  analysis costs nothing and isn't counted.
- `AI_PROVIDER=fake` (set by Playwright, refused on Vercel) uses the
  deterministic answers in `lib/fake.ts`, which run through the real pipeline
  and leave the usage meter and rate limit alone. Real-provider checks are
  manual, to save the free quota.
- Accepted recommendations change the resume only (PRD D5). Dismissing one
  hides it until the page is reloaded.
- AI fixture suite (TAD 11): `features/ai/fixtures` holds 12 job descriptions
  (including a prompt injection and an unrelated role) and a sample library.
  `fixtures.test.ts` runs them through the recorded answers on every test run;
  `npm run test:ai-live` sends them to the real providers (3 by default,
  `AI_LIVE_COUNT=12` for all). `checkRun()` is the shared set of checks.
- Export (PL-02): `GET /api/export` reads every table with the user's own
  client (RLS) in pages of 1,000. `EXPORT_TABLES` fails the build if a table
  is added to the schema without being listed.
- Delete (PL-03): `DELETE /api/account` needs `{ confirm: "DELETE" }`. Rows
  are deleted with the user's own client, children first, then every table is
  checked for leftovers. Deleting the auth user (optional checkbox) is the only
  use of `SUPABASE_SECRET_KEY` (`lib/supabase/admin.ts`). E2E tests never send
  a signed-in delete: the dev project holds real data.
- Route Handlers get the user from `currentUser()` (`lib/auth/session.ts`),
  which calls `connection()` so GET handlers aren't prerendered.
- Weekly backup: `.github/workflows/backup.yml` dumps the database and
  encrypts it with `BACKUP_PASSPHRASE` (openssl AES-256, PBKDF2) before
  uploading, because public repositories' artifacts are downloadable. Setup
  and restore: `docs/backups.md`.
- Production has its own Supabase project (`fwueqgticyfpfbipocgu`); Vercel's
  Production scope uses it, Preview and local use dev. Migrations go to dev,
  then `npm run db:push:prod`. `scripts/import-export.mjs` loads an export
  into an empty project. Details: `docs/production.md`.
- Manifestos (`features/letters`) follows the resume pattern: `cover_letters`
  holds a validated draft (`lib/snapshot.ts`, template `letter-v1`, plus the resume designs) and
  `cover_letter_versions` immutable copies. The header has the resume's shape
  and is edited with the same fields (`HeaderFields`). The body is paragraph
  blocks with a role (opening, body, closing) that reorder with up/down
  buttons; blank paragraphs don't print. Paragraphs carry `sources` (library
  ids) for the AI draft. PDF at `app/api/letters/[id]/pdf`, same font and
  tokens as resumes; "Copy text" copies the whole letter or the greeting to
  the signature (for a form's text box).
- Manifestos AI draft: the letter reuses the job description analysis
  (`analyze()` takes a resume or letter target; `cover_letters.analysis_id`),
  so a job already analysed for a resume costs no call. Highlights are
  pre-ticked in code (`suggestPicks` in `features/letters/lib/ai.ts`: keyword
  weights plus recommended targets) and the model sees only the ticked ones.
  Citations to ids not sent are dropped; numbers in neither the cited library
  text nor the job description, and placeholders, are shown as "Check before
  you send it" warnings rather than removed. Drafts and rewrites aren't saved
  by the server: the editor puts them in the draft, which autosaves, and a
  paragraph rewrite can be undone from its toast. Writing uses temperature 0.6.
- Company research ("Why this company"): the extraction also lists what the
  posting says about the company (`extraction.company`, C1…; missing on
  analyses made before `PROMPT_VERSION` v2, which offer "Analyze again"). The
  letter snapshot keeps `research` {facts, angle}: `facts` null means the
  posting's first three. `researchText()` becomes the `<company_research>`
  block in draft, rewrite and critique prompts; the model may say things about
  the company only from it or the job description, and its numbers are
  allowed by the checks. The critique rates `jf_company`. A new letter for a
  job copies `research` from that job's latest letter.
- Manifestos letter critique: `cover_letter_critiques` (its own table, since
  `ai_critiques` needs a resume version) scores a saved letter version.
  "Save version and critique" saves first. Requirements Addressed and Keyword
  Alignment are counted in code; Fit to the Job, Evidence, Opening and
  Closing, Clarity and Tone, and Structure and Length come from
  `LETTER_RUBRIC` (`features/letters/lib/critique.ts`), rated 0–4. Fit and
  Evidence weigh most; coverage counts less than for resumes, since a letter
  needn't cover every requirement. The model sees paragraphs as B1… and the
  whole library; numbers not in the library, job description or header, and
  a length outside about 200–450 words, are listed as "Check before you send
  it". `ScoreReport` in `critique-view.tsx` renders both critiques.
- Critique suggestions can be applied: each recommendation stores the
  snapshot ids of the paragraphs it cites (`paragraphIds`) and the library
  rows it names (`sources`). "Rewrite paragraph N with this" sends the
  suggestion through the paragraph rewrite (`suggestion` field, separate from
  the person's 300-character request) with those rows added to the picks;
  the new text shows under the suggestion with Undo. Paragraphs deleted since
  the critique show "no longer in the letter". Critique buttons are disabled
  while a whole draft is being written.
- Job Inbox (PRD 3.8, BL5) lives in `features/inbox`: postings from
  company boards on the watchlist (Greenhouse, Lever, Ashby public JSON),
  Remotive and Adzuna. Only official feeds; never scrape LinkedIn, Indeed
  or Glassdoor. Parsers (`lib/sources.ts`) treat every field as optional and
  skip postings without a title or link. The rule filter (`lib/filter.ts`:
  whole-word title phrases, exclude words, locations, age, muted companies)
  and duplicate keys (company + title, against the inbox and the board) run
  in code before any AI call.
- The daily refresh is a Vercel cron (`vercel.json`, once a day on Hobby)
  calling `GET /api/inbox/refresh` with `CRON_SECRET`. It has no signed-in
  user, so it uses the secret-key client (the second use of
  `SUPABASE_SECRET_KEY`) and only fetches and filters; every query in
  `refreshInbox` names `user_id`. "Refresh now" (`POST`) runs the same as
  the user, at most every 15 minutes. Remotive is fetched at most every
  6 hours (its terms allow 4 a day). AI scoring (`POST /api/inbox/score`,
  20 postings, 10 per call) runs when the inbox sheet is opened, signed in,
  so the usual limits apply; postings appear as J1… to the model.
- The age limit applies to every source, counted from the first-posted date
  (Greenhouse `first_published`), and the inbox also hides waiting postings
  that have since passed it. Locations match other names for the same place
  (`SAME_PLACE` in `lib/filter.ts`: US/USA/United States, UK/United Kingdom,
  NYC/New York…).
- Add to Interested calls `POST /api/inbox/details`, which fetches the
  posting's page once (public http(s) addresses only, redirects checked,
  8 s, 2 MB) and reads its schema.org JobPosting JSON-LD for pay,
  employment type, closing date, location and the full description; pay
  ranges written in the text are found by `salaryFromText`
  (`lib/details.ts`), which also runs at refresh so cards show pay. The
  feed's own fields win; if the page can't be read, the job is made from
  the feed alone.
- With `AI_PROVIDER=fake`, the refresh serves three "E2E …" postings instead
  of fetching. The inbox e2e test runs on the desktop project only, because
  it changes the account's own settings row (and puts it back).
- Shared editor pieces live in `components/editor/` (A4 preview frame, save
  indicator, Save version dialog, versions sheet) and `lib/hooks/use-autosave.ts`.
- Malformed ids in URLs are "not found" without a query (`lib/ids.ts`).
  `app/not-found.tsx` and `app/(app)/error.tsx` cover unknown pages and
  unexpected errors.

## Conventions

- Next.js 16 App Router; read `node_modules/next/dist/docs/` before using an API.
- Folder layout per TAD 7.2: `app/`, `features/<module>/`, `components/ui/`
  (shadcn), `components/shell/`, `lib/`.
- Design tokens live in `app/globals.css`. Use `pow-*` colours and
  `shadow-brutal*` utilities; never hard-code colours, radii or shadows.
- shadcn/ui components are restyled in place; corners are always square.
- `cn` comes from the `cn` package (shadcn's clsx + tailwind-merge replacement).
- Every page must pass axe (WCAG 2.2 AA) on desktop and mobile in Playwright.

## Commands

```
npm run dev         # local dev server
npm run lint
npm run typecheck   # next typegen && tsc
npm test            # Vitest unit/component tests
npm run test:e2e    # Playwright + axe (builds and starts the app on :3100)
npm run test:ai-live # AI fixture suite against the real providers (uses free quota)
npm run db:push     # apply supabase/migrations to the linked dev project (asks for the DB password)
npm run db:push:prod # apply supabase/migrations to production (asks for its DB password)
npm run db:types    # regenerate lib/supabase/database.types.ts from the dev project
```

Signed-in Playwright tests run only when `E2E_PASSWORD` is set (in `.env.local`
or as a CI secret); otherwise they are skipped.
