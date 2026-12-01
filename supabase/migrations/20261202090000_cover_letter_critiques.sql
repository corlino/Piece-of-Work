-- Manifesto letter critique (PRD 8, TAD 6.3): scores a saved letter version
-- against the job description analysis, like ai_critiques does for resumes.
-- ai_critiques requires a resume version, so letters get their own table.
-- No existing table changes.

create table public.cover_letter_critiques (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  letter_version_id uuid not null,
  analysis_id       uuid,
  provider          public.ai_provider not null,
  model             text not null,
  result            jsonb not null,
  created_at        timestamptz not null default now(),
  foreign key (letter_version_id, user_id) references public.cover_letter_versions (id, user_id) on delete cascade,
  foreign key (analysis_id, user_id) references public.ai_analyses (id, user_id) on delete set null (analysis_id)
);

create index cover_letter_critiques_version_idx on public.cover_letter_critiques (letter_version_id, created_at desc);

-- Critiques are written once and never edited (deletable by the owner).
alter table public.cover_letter_critiques enable row level security;
create policy owner_select on public.cover_letter_critiques
  for select to authenticated using (user_id = (select auth.uid()));
create policy owner_insert on public.cover_letter_critiques
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy owner_delete on public.cover_letter_critiques
  for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, delete on table public.cover_letter_critiques to authenticated;
grant all on table public.cover_letter_critiques to service_role;
