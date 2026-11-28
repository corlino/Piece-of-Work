-- Explicit table privileges.
--
-- Newer Supabase projects no longer grant table access to the API roles by
-- default, so the signed-in role had none. Privileges say which operations a
-- role may attempt; the RLS policies from the init migration still decide
-- which rows (only the owner's).

grant usage on schema public to authenticated, service_role;

-- Owner read/write tables.
grant select, insert, update, delete on table
  public.profiles,
  public.settings,
  public.jobs,
  public.job_contacts,
  public.job_notes,
  public.library_entries,
  public.library_items,
  public.skills,
  public.skill_links,
  public.resumes,
  public.ai_analyses,
  public.ai_critiques,
  public.keyword_synonyms,
  public.ai_usage
to authenticated;

-- History is read-only to clients; the record_job_event trigger writes it.
grant select on table public.job_events to authenticated;

-- Saved versions are append-only (and deletable); a trigger blocks updates.
grant select, insert, delete on table public.resume_versions to authenticated;

-- Server-side admin work (export, delete all data in M6) uses the secret key.
grant all on all tables in schema public to service_role;

-- anon stays without any table access (revoked in the init migration).
