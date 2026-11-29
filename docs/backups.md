# Backups

The Supabase free plan has no automatic backups (TAD 10.2). There are two:

1. **Your own copy:** Settings › Your data › **Export all data** downloads
   everything as one JSON file. Do this before big changes.
2. **Weekly database dump:** `.github/workflows/backup.yml` runs every Monday
   and keeps an encrypted dump for 90 days under the repository's
   **Actions › Weekly backup** runs (the file at the bottom of a run).

## Setting up the weekly dump

In GitHub: Settings › Secrets and variables › Actions › New repository secret.

| Secret | Value |
| --- | --- |
| `SUPABASE_DB_URL` | Supabase › your project › **Connect** › Session pooler connection string, with the database password filled in |
| `BACKUP_PASSPHRASE` | A long random passphrase (a password manager can generate one) |

Keep the passphrase in your password manager too. **Without it the backups
can't be opened**, by you or anyone else; that is what makes it safe to store
them in a public repository.

To test it, open Actions › Weekly backup › **Run workflow**. Without both
secrets the run succeeds with a "Backup skipped" warning.

A weekly run also counts as database activity, which may keep a free project
from pausing (unconfirmed).

## Restoring

1. Download the artifact from the run and unzip it, which gives
   `piece-of-work-backup-YYYY-MM-DD.tar.gz.enc`.
2. Decrypt it in Terminal (macOS's built-in `openssl` works). It asks for the
   passphrase:

   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -in piece-of-work-backup-YYYY-MM-DD.tar.gz.enc -out backup.tar.gz
   ```

3. Unpack it into `schema.sql` and `data.sql`:

   ```bash
   mkdir backup && tar -xzf backup.tar.gz -C backup
   ```

4. Load it into an **empty** Supabase project (Connect › Session pooler URL),
   schema first. `psql` comes with the Postgres tools (`brew install libpq`).

   ```bash
   psql "$DATABASE_URL" -f backup/schema.sql
   psql "$DATABASE_URL" -f backup/data.sql
   ```

   The dump holds the app's tables, not Supabase Auth users. Create the owner
   user again in Supabase › Authentication with the same email first; if its
   id differs from the old one, update `user_id` in the restored rows (or use
   the JSON export as the source instead).
