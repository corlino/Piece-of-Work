# Production

Production runs on its own Supabase project (`fwueqgticyfpfbipocgu`). The dev
project (linked to the CLI) is used for local development, Vercel Preview
deployments and the e2e tests.

## Vercel environment variables

The Production scope points at the production project; Preview and
Development point at dev.

| Name                                            | Production                                 |
| ----------------------------------------------- | ------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`                      | `https://fwueqgticyfpfbipocgu.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`          | production publishable key                 |
| `SUPABASE_SECRET_KEY`                           | production secret key (Sensitive)          |
| `OWNER_EMAIL`, `GEMINI_API_KEY`, `GROQ_API_KEY` | same as dev                                |

`NEXT_PUBLIC_` values are built into the app, so redeploy after changing them.

## Migrations

Apply new migrations to dev first, then to production:

```
npm run db:push        # dev (linked project)
npm run db:push:prod   # production, without relinking (asks for its DB password)
```

## Importing an export

`scripts/import-export.mjs` loads a file from Settings › Your data › Export
into an **empty** project under its owner account. It was used once to copy
dev to production, and is also a way to restore from a JSON export.

Create `.env.prod.local` (ignored by git):

```
TARGET_SUPABASE_URL=https://fwueqgticyfpfbipocgu.supabase.co
TARGET_SUPABASE_SECRET_KEY=sb_secret_…
TARGET_OWNER_EMAIL=you@example.com
```

The owner must already exist in the target (Authentication › Users). Then:

```
node scripts/import-export.mjs export.json          # checks only, changes nothing
node scripts/import-export.mjs export.json --apply  # imports and verifies the counts
```

It keeps row ids, rewrites `user_id` to the target owner, replaces the
automatic job history with the exported one, and refuses to run if the
target already has data or if the target is the dev project. The hourly AI
request log isn't copied.
