-- Piece of Work — initial schema (TAD section 4).
--
-- Conventions
--   * Every table carries user_id (default auth.uid()) and Row Level Security
--     limited to the owner, so the app can become multi-user later.
--   * Child rows reference their parent through (parent_id, user_id), so a row
--     can never point at another user's parent even if RLS were bypassed.
--   * Timestamps are timestamptz; updated_at is maintained by trigger.
--   * Saved resume versions are immutable (TAD 4.3).

-- ---------------------------------------------------------------------------
-- Enums (TAD 4.2)
-- ---------------------------------------------------------------------------

create type public.job_status as enum ('interested', 'applied', 'interview', 'rejected', 'offered');

create type public.employment_type as enum (
  'full_time', 'part_time', 'contract', 'temporary', 'internship', 'freelance', 'other'
);

create type public.job_note_kind as enum ('note', 'interview');

create type public.job_event_type as enum ('created', 'status_changed');

create type public.library_category as enum (
  'experience', 'education', 'certification', 'project', 'volunteer',
  'publication', 'award', 'language', 'summary', 'other'
);

create type public.library_item_kind as enum ('responsibility', 'achievement', 'coursework', 'bullet');

create type public.ai_provider as enum ('gemini', 'groq');

-- ---------------------------------------------------------------------------
-- Shared trigger functions
-- ---------------------------------------------------------------------------

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create function public.prevent_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% rows are immutable', tg_table_name using errcode = '42501';
end;
$$;

-- ---------------------------------------------------------------------------
-- Profile and settings
-- ---------------------------------------------------------------------------

create table public.profiles (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  full_name  text,
  email      text,
  phone      text,
  location   text,
  links      jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.settings (
  user_id            uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  gemini_daily_limit integer not null default 20 check (gemini_daily_limit > 0),
  primary_model      text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Job Watch
-- ---------------------------------------------------------------------------

create table public.jobs (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title           text not null check (length(btrim(title)) > 0),
  company         text not null check (length(btrim(company)) > 0),
  description     text,
  posting_url     text,
  status          public.job_status not null default 'interested',
  position        double precision not null default 0, -- order within a column (TAD 4.4)
  location        text,
  salary_range    text,
  employment_type public.employment_type,
  date_discovered date default current_date,
  deadline        date,
  date_applied    date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, user_id)
);

create index jobs_board_idx on public.jobs (user_id, status, position);

create table public.job_contacts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_id     uuid not null,
  name       text not null check (length(btrim(name)) > 0),
  role       text,
  email      text,
  phone      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (job_id, user_id) references public.jobs (id, user_id) on delete cascade
);

create index job_contacts_job_idx on public.job_contacts (job_id);

create table public.job_notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_id     uuid not null,
  kind       public.job_note_kind not null default 'note',
  body       text not null check (length(btrim(body)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (job_id, user_id) references public.jobs (id, user_id) on delete cascade
);

create index job_notes_job_idx on public.job_notes (job_id, created_at);

-- Application history (JW-10). Written only by the trigger below.
create table public.job_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_id      uuid not null,
  type        public.job_event_type not null,
  from_status public.job_status,
  to_status   public.job_status,
  at          timestamptz not null default now(),
  foreign key (job_id, user_id) references public.jobs (id, user_id) on delete cascade
);

create index job_events_job_idx on public.job_events (job_id, at);

-- Record creation and every status change in the same statement that makes
-- it, so a drag on the board writes the move and its history atomically.
-- security definer: job_events has no insert policy, so clients cannot
-- forge history; only this trigger writes it, using the job row's owner.
create function public.record_job_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.job_events (user_id, job_id, type, to_status)
    values (new.user_id, new.id, 'created', new.status);
  elsif new.status is distinct from old.status then
    insert into public.job_events (user_id, job_id, type, from_status, to_status)
    values (new.user_id, new.id, 'status_changed', old.status, new.status);
  end if;
  return new;
end;
$$;

create trigger jobs_record_event
after insert or update of status on public.jobs
for each row execute function public.record_job_event();

-- ---------------------------------------------------------------------------
-- Master Library (Resume Soup)
-- ---------------------------------------------------------------------------

create table public.library_entries (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category        public.library_category not null,
  title           text not null check (length(btrim(title)) > 0),
  organization    text,
  location        text,
  employment_type public.employment_type,
  start_date      date,
  end_date        date,
  is_current      boolean not null default false,
  details         jsonb not null default '{}'::jsonb, -- category-specific fields
  sort_order      double precision not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, user_id),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create index library_entries_category_idx on public.library_entries (user_id, category, sort_order);

create table public.library_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_id   uuid not null,
  kind       public.library_item_kind not null,
  text       text not null check (length(btrim(text)) > 0),
  sort_order double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (entry_id, user_id) references public.library_entries (id, user_id) on delete cascade
);

create index library_items_entry_idx on public.library_items (entry_id, sort_order);

create table public.skills (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (length(btrim(name)) > 0),
  description text,
  proficiency smallint check (proficiency between 1 and 5),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, user_id)
);

create unique index skills_name_per_user_idx on public.skills (user_id, lower(btrim(name)));

-- A skill is linked to either a whole entry or a single item, never both.
create table public.skill_links (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  skill_id   uuid not null,
  entry_id   uuid,
  item_id    uuid,
  created_at timestamptz not null default now(),
  check (num_nonnulls(entry_id, item_id) = 1),
  foreign key (skill_id, user_id) references public.skills (id, user_id) on delete cascade,
  foreign key (entry_id, user_id) references public.library_entries (id, user_id) on delete cascade,
  foreign key (item_id, user_id) references public.library_items (id, user_id) on delete cascade
);

create unique index skill_links_entry_idx on public.skill_links (skill_id, entry_id) where entry_id is not null;
create unique index skill_links_item_idx on public.skill_links (skill_id, item_id) where item_id is not null;

-- ---------------------------------------------------------------------------
-- Resumes (TAD 4.3: resumes copy library text and keep a pointer to its source)
-- ---------------------------------------------------------------------------

create table public.resumes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_id     uuid,
  title      text not null check (length(btrim(title)) > 0),
  draft      jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  -- Deleting a job keeps its resumes, unlinked.
  foreign key (job_id, user_id) references public.jobs (id, user_id) on delete set null (job_id)
);

create index resumes_user_idx on public.resumes (user_id, updated_at desc);
create index resumes_job_idx on public.resumes (job_id) where job_id is not null;

create table public.resume_versions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  resume_id  uuid not null,
  version_no integer not null check (version_no > 0),
  content    jsonb not null,
  note       text,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (resume_id, version_no),
  foreign key (resume_id, user_id) references public.resumes (id, user_id) on delete cascade
);

create trigger resume_versions_immutable
before update on public.resume_versions
for each row execute function public.prevent_update();

-- ---------------------------------------------------------------------------
-- AI (TAD 6) — results are cached and record which provider produced them
-- ---------------------------------------------------------------------------

create table public.ai_analyses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_id     uuid,
  input_hash text not null,
  provider   public.ai_provider not null,
  model      text not null,
  result     jsonb not null,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (job_id, user_id) references public.jobs (id, user_id) on delete set null (job_id)
);

create index ai_analyses_cache_idx on public.ai_analyses (user_id, input_hash, model);

create table public.ai_critiques (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  resume_version_id uuid not null,
  analysis_id       uuid,
  provider          public.ai_provider not null,
  model             text not null,
  result            jsonb not null,
  created_at        timestamptz not null default now(),
  foreign key (resume_version_id, user_id) references public.resume_versions (id, user_id) on delete cascade,
  foreign key (analysis_id, user_id) references public.ai_analyses (id, user_id) on delete set null (analysis_id)
);

create index ai_critiques_version_idx on public.ai_critiques (resume_version_id, created_at desc);

create table public.keyword_synonyms (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  terms      text[] not null check (cardinality(terms) >= 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Daily usage per provider; `day` is the Pacific date the quota resets on.
create table public.ai_usage (
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day          date not null,
  provider     public.ai_provider not null,
  calls        integer not null default 0 check (calls >= 0),
  tokens       integer not null default 0 check (tokens >= 0),
  exhausted_at timestamptz,
  updated_at   timestamptz not null default now(),
  primary key (user_id, day, provider)
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'settings', 'jobs', 'job_contacts', 'job_notes',
    'library_entries', 'library_items', 'skills', 'resumes',
    'keyword_synonyms', 'ai_usage'
  ]
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security: owner-only access on every table
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  -- Full read/write for the owner.
  foreach t in array array[
    'profiles', 'settings', 'jobs', 'job_contacts', 'job_notes',
    'library_entries', 'library_items', 'skills', 'skill_links', 'resumes',
    'ai_analyses', 'ai_critiques', 'keyword_synonyms', 'ai_usage'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))',
      'owner_all', t
    );
  end loop;

  -- Read-only for the owner: history is written by trigger only.
  alter table public.job_events enable row level security;
  create policy owner_select on public.job_events
    for select to authenticated using (user_id = (select auth.uid()));

  -- Append-only for the owner: saved versions are never edited.
  foreach t in array array['resume_versions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))',
      'owner_select', t
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',
      'owner_insert', t
    );
  end loop;
end;
$$;

-- Saved versions can still be deleted with their resume (cascade) or by the owner.
create policy owner_delete on public.resume_versions
  for delete to authenticated using (user_id = (select auth.uid()));

-- The anonymous role never touches app data.
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;
revoke execute on function public.record_job_event() from public, authenticated;
