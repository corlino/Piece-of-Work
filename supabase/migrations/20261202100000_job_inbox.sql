-- Job Inbox (PRD 3.8, BL5): postings from public job feeds, filtered by the
-- person's rules and scored against their library, waiting to be added to
-- Interested or dismissed. No existing table changes.
--
-- The daily refresh runs without a signed-in user and writes with the secret
-- key, setting user_id itself; "Refresh now", scoring and every browser write
-- go through RLS.

create type public.inbox_board as enum ('greenhouse', 'lever', 'ashby');
create type public.inbox_status as enum ('new', 'dismissed', 'added');
create type public.inbox_level as enum ('intern', 'associate', 'mid', 'senior', 'unknown');

create table public.inbox_settings (
  user_id             uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  enabled             boolean not null default false,
  title_keywords      text[] not null default array['product designer', 'ux designer', 'ui designer', 'ux/ui designer', 'ui/ux designer', 'interaction designer'],
  exclude_words       text[] not null default array['senior', 'sr', 'lead', 'staff', 'principal', 'manager', 'director', 'head'],
  levels              public.inbox_level[] not null default array['intern', 'associate', 'mid', 'unknown']::public.inbox_level[],
  locations           text[] not null default '{}',
  remote_ok           boolean not null default true,
  max_age_days        integer not null default 14 check (max_age_days between 1 and 60),
  min_fit             integer not null default 50 check (min_fit between 0 and 100),
  use_boards          boolean not null default true,
  use_remotive        boolean not null default true,
  use_adzuna          boolean not null default false,
  adzuna_country      text check (adzuna_country ~ '^[a-z]{2}$'),
  adzuna_where        text check (length(adzuna_where) <= 100),
  muted_companies     text[] not null default '{}',
  refreshed_at        timestamptz,
  remotive_fetched_at timestamptz,
  -- Sources that failed on the last refresh, shown in the inbox.
  last_errors         text[] not null default '{}',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create trigger inbox_settings_updated_at before update on public.inbox_settings
  for each row execute function public.set_updated_at();

-- The company watchlist: a board and the company's name in that board's URL.
create table public.inbox_companies (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  board      public.inbox_board not null,
  slug       text not null check (slug ~ '^[A-Za-z0-9._-]{1,100}$'),
  name       text not null check (length(btrim(name)) between 1 and 100),
  created_at timestamptz not null default now(),
  unique (user_id, board, slug)
);

create table public.inbox_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source      text not null check (source in ('greenhouse', 'lever', 'ashby', 'adzuna', 'remotive')),
  external_id text not null check (length(external_id) between 1 and 200),
  url         text not null check (url ~ '^https?://'),
  title       text not null check (length(btrim(title)) > 0),
  company     text not null check (length(btrim(company)) > 0),
  location    text,
  remote      boolean not null default false,
  posted_at   timestamptz,
  description text,
  salary      text,
  -- Normalised company + title, to skip the same job from another source.
  dedupe_key  text not null,
  status      public.inbox_status not null default 'new',
  level       public.inbox_level,
  years       integer check (years between 0 and 40),
  fit         integer check (fit between 0 and 100),
  reason      text,
  scored_at   timestamptz,
  job_id      uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, source, external_id),
  foreign key (job_id, user_id) references public.jobs (id, user_id) on delete set null (job_id)
);

create index inbox_items_status_idx on public.inbox_items (user_id, status, created_at desc);
create index inbox_items_dedupe_idx on public.inbox_items (user_id, dedupe_key);

create trigger inbox_items_updated_at before update on public.inbox_items
  for each row execute function public.set_updated_at();

alter table public.inbox_settings enable row level security;
create policy owner_select on public.inbox_settings
  for select to authenticated using (user_id = (select auth.uid()));
create policy owner_insert on public.inbox_settings
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy owner_update on public.inbox_settings
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy owner_delete on public.inbox_settings
  for delete to authenticated using (user_id = (select auth.uid()));

alter table public.inbox_companies enable row level security;
create policy owner_select on public.inbox_companies
  for select to authenticated using (user_id = (select auth.uid()));
create policy owner_insert on public.inbox_companies
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy owner_update on public.inbox_companies
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy owner_delete on public.inbox_companies
  for delete to authenticated using (user_id = (select auth.uid()));

alter table public.inbox_items enable row level security;
create policy owner_select on public.inbox_items
  for select to authenticated using (user_id = (select auth.uid()));
create policy owner_insert on public.inbox_items
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy owner_update on public.inbox_items
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy owner_delete on public.inbox_items
  for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, update, delete on table public.inbox_settings to authenticated;
grant select, insert, update, delete on table public.inbox_companies to authenticated;
grant select, insert, update, delete on table public.inbox_items to authenticated;
grant all on table public.inbox_settings to service_role;
grant all on table public.inbox_companies to service_role;
grant all on table public.inbox_items to service_role;
