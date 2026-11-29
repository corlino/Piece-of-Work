@AGENTS.md

# Piece of Work

Personal job-search platform: **Job Watch** (Kanban tracker) and **Resume Soup**
(master experience library + modular resume builder with AI analysis). Better
Letter (cover letters) is a future module. Single user, $0 running cost.

## Source documents (Claude Docs)

- PRD v0.2 — https://claude.ai/artifact/TZkBVPERLuKs9WhuzgMauQ
- Visual Style Guide v1.0 — https://claude.ai/artifact/PUb2dGsPh4kv8PHjtGqhkG
- Technical Architecture v0.1 — https://claude.ai/artifact/7VbkBQhodcPiQAJuN4NPR1

These are the spec. Section numbers in code comments (e.g. "style guide 7.1",
"TAD 4.3") refer to them.

## Milestones

M0 scaffold · M1 auth + schema · M2 Job Watch · M3 Master Library ·
M4 Resume Builder + PDF · M5 AI · M6 hardening. Each ends deployable.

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
- The live preview renders the same tokens in CSS points; its page breaks are
  approximate, and "View exact PDF" shows the real pages.
- Tests that render PDFs need `// @vitest-environment node`.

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
npm run db:push     # apply supabase/migrations to the linked dev project (asks for the DB password)
npm run db:types    # regenerate lib/supabase/database.types.ts from the dev project
```

Signed-in Playwright tests run only when `E2E_PASSWORD` is set (in `.env.local`
or as a CI secret); otherwise they are skipped.
