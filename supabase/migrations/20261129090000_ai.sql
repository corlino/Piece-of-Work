-- M5: AI analysis and critique (TAD 6).
--
--   * resumes.analysis_id remembers the job description analysis a resume is
--     being tailored against, including pasted descriptions with no job.
--   * ai_requests is the per-user hourly rate limit (TAD 9.1), so a loop
--     can't burn the free quota. Rows older than a day are pruned on insert.
--   * record_ai_usage() bumps the daily meter in one statement.
--   * settings.synonyms_seeded records that the common synonym pairs were
--     added once, so deleting them in Settings sticks.

alter table public.resumes
  add column analysis_id uuid,
  add foreign key (analysis_id, user_id)
    references public.ai_analyses (id, user_id) on delete set null (analysis_id);

alter table public.settings
  add column synonyms_seeded boolean not null default false;

create table public.ai_requests (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index ai_requests_user_idx on public.ai_requests (user_id, created_at desc);

alter table public.ai_requests enable row level security;
create policy owner_select on public.ai_requests
  for select to authenticated using (user_id = (select auth.uid()));
create policy owner_insert on public.ai_requests
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy owner_delete on public.ai_requests
  for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, delete on table public.ai_requests to authenticated;
grant all on table public.ai_requests to service_role;

-- Claim one AI request. Returns false, and records nothing, when the caller
-- already made max_per_hour requests in the last hour.
create function public.claim_ai_request(max_per_hour integer)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  recent integer;
begin
  delete from public.ai_requests
  where user_id = (select auth.uid()) and created_at < now() - interval '1 day';

  select count(*) into recent
  from public.ai_requests
  where user_id = (select auth.uid()) and created_at > now() - interval '1 hour';

  if recent >= max_per_hour then
    return false;
  end if;

  insert into public.ai_requests default values;
  return true;
end;
$$;

-- Add one call (and its tokens) to the caller's meter for `p_day`, the
-- Pacific date. `p_exhausted` marks the provider used up for that day.
create function public.record_ai_usage(
  p_day date,
  p_provider public.ai_provider,
  p_calls integer,
  p_tokens integer,
  p_exhausted boolean
)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.ai_usage (day, provider, calls, tokens, exhausted_at)
  values (p_day, p_provider, greatest(p_calls, 0), greatest(p_tokens, 0), case when p_exhausted then now() end)
  on conflict (user_id, day, provider) do update
    set calls        = public.ai_usage.calls + excluded.calls,
        tokens       = public.ai_usage.tokens + excluded.tokens,
        exhausted_at = coalesce(public.ai_usage.exhausted_at, excluded.exhausted_at);
$$;

revoke all on function public.claim_ai_request(integer) from public, anon;
revoke all on function public.record_ai_usage(date, public.ai_provider, integer, integer, boolean) from public, anon;
grant execute on function public.claim_ai_request(integer) to authenticated;
grant execute on function public.record_ai_usage(date, public.ai_provider, integer, integer, boolean) to authenticated;
