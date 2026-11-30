#!/usr/bin/env node
/**
 * Load an "Export all data" file (Settings › Your data) into a Supabase
 * project under that project's owner account. Used once to move the real
 * data from the dev project to production; also a restore path from a JSON
 * export (docs/backups.md).
 *
 *   node scripts/import-export.mjs <export.json>            # check only, changes nothing
 *   node scripts/import-export.mjs <export.json> --apply    # import
 *
 * Reads the target from .env.prod.local (never committed):
 *   TARGET_SUPABASE_URL=https://<prod-ref>.supabase.co
 *   TARGET_SUPABASE_SECRET_KEY=sb_secret_…
 *   TARGET_OWNER_EMAIL=you@example.com
 *
 * Row ids are kept, so links between rows survive; user_id is rewritten to
 * the target's owner. It refuses to run if the target already has data.
 */
import { readFile } from "node:fs/promises";

import { createClient } from "@supabase/supabase-js";

const ENV_FILE = ".env.prod.local";

// Parents before children. ai_requests (the hourly rate-limit log) isn't copied.
const ORDER = [
  "profiles",
  "settings",
  "jobs",
  "job_contacts",
  "job_notes",
  "job_events",
  "library_entries",
  "library_items",
  "skills",
  "skill_links",
  "ai_analyses",
  "resumes",
  "resume_versions",
  "ai_critiques",
  "keyword_synonyms",
  "ai_usage",
];
const CHECK = [...ORDER, "ai_requests"];
const BATCH = 500;

function fail(message) {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}

const [file, flag] = process.argv.slice(2);
if (!file)
  fail("Usage: node scripts/import-export.mjs <export.json> [--apply]");
const apply = flag === "--apply";

try {
  // .env.local (dev) only to refuse importing into the dev project by mistake.
  process.loadEnvFile(".env.local");
} catch {
  // Not needed to import.
}
try {
  process.loadEnvFile(ENV_FILE);
} catch {
  fail(
    `Couldn't read ${ENV_FILE}. Create it with TARGET_SUPABASE_URL, TARGET_SUPABASE_SECRET_KEY and TARGET_OWNER_EMAIL.`,
  );
}
// Accept the project URL with or without a path such as /rest/v1/.
const rawUrl = process.env.TARGET_SUPABASE_URL?.trim();
const url = rawUrl ? new URL(rawUrl).origin : undefined;
const secret = process.env.TARGET_SUPABASE_SECRET_KEY?.trim();
const email = process.env.TARGET_OWNER_EMAIL?.trim().toLowerCase();
if (!url || !secret || !email)
  fail(
    `Set TARGET_SUPABASE_URL, TARGET_SUPABASE_SECRET_KEY and TARGET_OWNER_EMAIL in ${ENV_FILE}.`,
  );
if (url === process.env.NEXT_PUBLIC_SUPABASE_URL)
  fail(
    "The target is the same project as NEXT_PUBLIC_SUPABASE_URL. Point it at production.",
  );

const data = JSON.parse(await readFile(file, "utf8"));
if (
  data.format !== "piece-of-work-export" ||
  data.version !== 1 ||
  typeof data.tables !== "object"
) {
  fail("This isn't a Piece of Work export (version 1).");
}

const supabase = createClient(url, secret, {
  auth: { persistSession: false, autoRefreshToken: false },
});
console.log(`Target: ${new URL(url).host}`);
console.log(`Export: ${file} (exported ${data.exportedAt})`);

// The target's owner account.
let owner = null;
for (let page = 1; !owner; page++) {
  const { data: list, error } = await supabase.auth.admin.listUsers({
    page,
    perPage: 200,
  });
  if (error) fail(`Couldn't list users: ${error.message}`);
  owner = list.users.find((u) => u.email?.toLowerCase() === email) ?? null;
  if (list.users.length < 200) break;
}
if (!owner)
  fail(
    `No user with the email in TARGET_OWNER_EMAIL in the target project. Create it in Authentication › Users first.`,
  );
console.log(`Owner: found (${owner.id.slice(0, 8)}…)`);

// Refuse to mix into existing data.
for (const table of CHECK) {
  const { count, error } = await supabase
    .from(table)
    .select("*", { count: "exact", head: true });
  if (error)
    fail(
      `Couldn't read ${table} in the target (are the migrations applied?): ${error.message}`,
    );
  if (count)
    fail(
      `The target already has ${count} rows in ${table}. Import only into an empty project.`,
    );
}

const sourceUsers = new Set();
const rows = Object.fromEntries(
  ORDER.map((table) => {
    const list = data.tables[table] ?? [];
    for (const r of list) sourceUsers.add(r.user_id);
    return [table, list.map((r) => ({ ...r, user_id: owner.id }))];
  }),
);
if (sourceUsers.size > 1)
  fail(`The export has rows from ${sourceUsers.size} users; expected one.`);

console.log("\nRows to import:");
for (const table of ORDER)
  console.log(`  ${table.padEnd(18)} ${rows[table].length}`);

if (!apply) {
  console.log(
    "\nChecks passed. Nothing was changed. Run again with --apply to import.",
  );
  process.exit(0);
}

async function insert(table, list) {
  for (let i = 0; i < list.length; i += BATCH) {
    const { error } = await supabase
      .from(table)
      .insert(list.slice(i, i + BATCH));
    if (error)
      fail(
        `Couldn't insert into ${table}: ${error.message}. Delete the imported rows (Settings › Your data in production) and try again.`,
      );
  }
}

for (const table of ORDER) {
  await insert(table, rows[table]);
  if (table === "jobs" && rows.jobs.length) {
    // Inserting a job records a first history entry; replace those with the real history.
    const ids = rows.jobs.map((j) => j.id);
    for (let i = 0; i < ids.length; i += BATCH) {
      const { error } = await supabase
        .from("job_events")
        .delete()
        .in("job_id", ids.slice(i, i + BATCH));
      if (error) fail(`Couldn't clear automatic job history: ${error.message}`);
    }
  }
  process.stdout.write(`  ✓ ${table}\n`);
}

// Every table should now hold exactly what the export had.
let mismatch = false;
for (const table of ORDER) {
  const { count } = await supabase
    .from(table)
    .select("*", { count: "exact", head: true });
  if (count !== rows[table].length) {
    mismatch = true;
    console.error(
      `  ✗ ${table}: expected ${rows[table].length}, found ${count}`,
    );
  }
}
if (mismatch) fail("Some counts don't match.");
console.log("\nImport complete. Every table matches the export.");
