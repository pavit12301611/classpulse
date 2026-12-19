-- ClassPulse Migration 0009 (applied live as ai_usage_quota): Server-side daily AI quota (20 req/day/Google account, IST)

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  req_count integer not null default 0 check (req_count >= 0 and req_count <= 100),
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_date)
);

alter table public.ai_usage enable row level security;

revoke insert, update, delete on public.ai_usage from anon, authenticated;
grant select on public.ai_usage to authenticated;

drop policy if exists ai_usage_select_self on public.ai_usage;
create policy ai_usage_select_self on public.ai_usage
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists backup_reader_select_ai_usage on public.ai_usage;
create policy backup_reader_select_ai_usage on public.ai_usage
  for select to backup_reader
  using (true);

create or replace function public.is_google_auth_user(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1 from auth.identities i
    where i.user_id = p_uid and i.provider = 'google'
  ) or exists (
    select 1 from auth.users u
    where u.id = p_uid
      and (
        u.raw_app_meta_data->>'provider' = 'google'
        or coalesce(u.raw_app_meta_data->'providers', '[]'::jsonb) ? 'google'
      )
  );
$$;

revoke execute on function public.is_google_auth_user(uuid) from public, anon, authenticated;

create or replace function public.get_ai_quota_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_used integer := 0;
  v_limit integer := 20;
begin
  if v_uid is null then
    return jsonb_build_object('authenticated', false, 'is_google', false, 'used', 0, 'limit', v_limit, 'remaining', 0);
  end if;

  if not public.is_google_auth_user(v_uid) then
    return jsonb_build_object('authenticated', true, 'is_google', false, 'used', 0, 'limit', v_limit, 'remaining', 0);
  end if;

  select coalesce(a.req_count, 0) into v_used
  from public.ai_usage a
  where a.user_id = v_uid and a.usage_date = v_today;

  return jsonb_build_object(
    'authenticated', true,
    'is_google', true,
    'used', coalesce(v_used, 0),
    'limit', v_limit,
    'remaining', greatest(0, v_limit - coalesce(v_used, 0)),
    'usage_date', v_today::text
  );
end;
$$;

revoke execute on function public.get_ai_quota_status() from public, anon;
grant execute on function public.get_ai_quota_status() to authenticated;

create or replace function public.consume_ai_quota(p_limit integer default 20)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_cap integer := least(greatest(coalesce(p_limit, 20), 1), 20);
  v_new_count integer;
begin
  if v_uid is null then
    return jsonb_build_object('allowed', false, 'reason', 'auth_required', 'used', 0, 'limit', v_cap, 'remaining', 0);
  end if;

  if not public.is_google_auth_user(v_uid) then
    return jsonb_build_object('allowed', false, 'reason', 'google_required', 'used', 0, 'limit', v_cap, 'remaining', 0);
  end if;

  insert into public.ai_usage (user_id, usage_date, req_count, updated_at)
  values (v_uid, v_today, 1, now())
  on conflict (user_id, usage_date)
  do update set
    req_count = public.ai_usage.req_count + 1,
    updated_at = now()
  where public.ai_usage.req_count < v_cap
  returning req_count into v_new_count;

  if v_new_count is null then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'daily_limit',
      'used', v_cap,
      'limit', v_cap,
      'remaining', 0,
      'usage_date', v_today::text
    );
  end if;

  return jsonb_build_object(
    'allowed', true,
    'used', v_new_count,
    'limit', v_cap,
    'remaining', greatest(0, v_cap - v_new_count),
    'usage_date', v_today::text
  );
end;
$$;

revoke execute on function public.consume_ai_quota(integer) from public, anon;
grant execute on function public.consume_ai_quota(integer) to authenticated;
