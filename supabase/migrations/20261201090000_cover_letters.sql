-- Better Letter (PRD 8, TAD 4.5): cover letters follow the resume pattern.
--
--   * cover_letters holds the working draft (validated JSON, like resumes).
--   * cover_letter_versions are immutable saved copies.
--   * job_id links a letter to a job; deleting the job keeps the letter.
--   * analysis_id remembers the job description analysis the letter was
--     drafted against (used by the AI draft), including pasted descriptions.
-- No existing table changes.

create table public.cover_letters (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_id      uuid,
  analysis_id uuid,
  title       text not null check (length(btrim(title)) > 0),
  draft       jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id),
  foreign key (job_id, user_id) references public.jobs (id, user_id) on delete set null (job_id),
  foreign key (analysis_id, user_id) references public.ai_analyses (id, user_id) on delete set null (analysis_id)
);

create index cover_letters_user_idx on public.cover_letters (user_id, updated_at desc);
create index cover_letters_job_idx on public.cover_letters (job_id) where job_id is not null;

create table public.cover_letter_versions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  letter_id  uuid not null,
  version_no integer not null check (version_no > 0),
  content    jsonb not null,
  note       text,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (letter_id, version_no),
  foreign key (letter_id, user_id) references public.cover_letters (id, user_id) on delete cascade
);

create trigger cover_letters_set_updated_at
before update on public.cover_letters
for each row execute function public.set_updated_at();

create trigger cover_letter_versions_immutable
before update on public.cover_letter_versions
for each row execute function public.prevent_update();

-- Owner-only access, as everywhere else.
alter table public.cover_letters enable row level security;
create policy owner_all on public.cover_letters for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Saved versions are append-only (and deletable by the owner).
alter table public.cover_letter_versions enable row level security;
create policy owner_select on public.cover_letter_versions
  for select to authenticated using (user_id = (select auth.uid()));
create policy owner_insert on public.cover_letter_versions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy owner_delete on public.cover_letter_versions
  for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, update, delete on table public.cover_letters to authenticated;
grant select, insert, delete on table public.cover_letter_versions to authenticated;
grant all on table public.cover_letters, public.cover_letter_versions to service_role;
