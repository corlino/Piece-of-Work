# Piece of Work

A personal job-search workspace: track opportunities on a Kanban board
(Job Watch) and assemble tailored resumes from a reusable experience library
(Resume Soup), with AI job-description analysis and resume critique.

Built with Next.js, Tailwind CSS, shadcn/ui and Supabase; deployed on Vercel.

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in once Supabase is set up (M1)
npm run dev
```

Open http://localhost:3000.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types and run `tsc` |
| `npm test` | Unit and component tests (Vitest) |
| `npm run test:e2e` | End-to-end and accessibility tests (Playwright + axe) |

See `CLAUDE.md` for the spec documents, milestones and project conventions.
