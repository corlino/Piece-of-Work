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
