-- ClassPulse Migration 0012: Persistent Class-Wide Shared AI Keys (encrypted at rest) + 1000 req/day quota

-- 1. Stores ONLY AES-256-GCM ciphertext encrypted by Vercel server secret (CLASS_AI_ENC_KEY).
-- Plaintext API keys are NEVER stored in Postgres. Direct table access is revoked from anon/authenticated.
create table if not exists public.class_ai_keys (
  class_id uuid primary key references public.classes(id) on delete cascade,
  provider text not null check (provider in ('groq', 'openai', 'gemini')),
  api_key_ciphertext text not null check (api_key_ciphertext like 'v1:%' and char_length(api_key_ciphertext) between 32 and 2048),
  model text null check (model is null or char_length(model) <= 120),
  daily_limit integer not null default 1000 check (daily_limit between 1 and 10000),
  updated_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now()
);

alter table public.class_ai_keys enable row level security;
revoke all on table public.class_ai_keys from public, anon, authenticated;

drop policy if exists backup_reader_select_class_ai_keys on public.class_ai_keys;
create policy backup_reader_select_class_ai_keys on public.class_ai_keys
  for select to backup_reader
  using (true);

grant select on table public.class_ai_keys to backup_reader;

-- 2. Shared daily usage counter per class (default 1000 req/day for host API keys, IST midnight reset)
create table if not exists public.class_ai_usage (
  class_id uuid not null references public.classes(id) on delete cascade,
  usage_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  req_count integer not null default 0 check (req_count >= 0 and req_count <= 10000),
  updated_at timestamptz not null default now(),
  primary key (class_id, usage_date)
);

alter table public.class_ai_usage enable row level security;
revoke insert, update, delete on table public.class_ai_usage from anon, authenticated;
grant select on table public.class_ai_usage to authenticated;

drop policy if exists class_ai_usage_select_member on public.class_ai_usage;
create policy class_ai_usage_select_member on public.class_ai_usage
  for select to authenticated
  using (public.is_class_member(class_id));

drop policy if exists backup_reader_select_class_ai_usage on public.class_ai_usage;
create policy backup_reader_select_class_ai_usage on public.class_ai_usage
  for select to backup_reader
  using (true);

grant select on table public.class_ai_usage to backup_reader;

-- 3. Safe status RPC for any class member (NEVER returns key or ciphertext)
create or replace function public.get_class_ai_status(p_class_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_key record;
  v_used integer := 0;
begin
  if v_uid is null or not public.is_class_member(p_class_id) then
    return jsonb_build_object(
      'has_key', false,
      'is_creator', false,
      'used', 0,
      'limit', 1000,
      'remaining', 0
    );
  end if;

  select provider, model, daily_limit, updated_at
  into v_key
  from public.class_ai_keys
  where class_id = p_class_id;

  if not found then
    return jsonb_build_object(
      'has_key', false,
      'is_creator', public.is_class_creator(p_class_id),
      'used', 0,
      'limit', 1000,
      'remaining', 0,
      'usage_date', v_today::text
    );
  end if;

  select coalesce(req_count, 0) into v_used
  from public.class_ai_usage
  where class_id = p_class_id and usage_date = v_today;

  return jsonb_build_object(
    'has_key', true,
    'provider', v_key.provider,
    'model', v_key.model,
    'daily_limit', v_key.daily_limit,
    'used', coalesce(v_used, 0),
    'limit', v_key.daily_limit,
    'remaining', greatest(0, v_key.daily_limit - coalesce(v_used, 0)),
    'usage_date', v_today::text,
    'updated_at', v_key.updated_at,
    'is_creator', public.is_class_creator(p_class_id)
  );
end;
$$;

revoke execute on function public.get_class_ai_status(uuid) from public, anon;
grant execute on function public.get_class_ai_status(uuid) to authenticated;

-- 4. Save / update encrypted host API key for the whole class (creator only, writable non-showcase class)
create or replace function public.set_class_ai_key(
  p_class_id uuid,
  p_provider text,
  p_api_key_ciphertext text,
  p_model text default null,
  p_daily_limit integer default 1000
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_daily_limit, 1000), 1), 10000);
  v_model text := nullif(btrim(coalesce(p_model, '')), '');
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.is_showcase_class(p_class_id) then
    raise exception 'Cannot store API keys on showcase class';
  end if;
  if not public.is_class_creator(p_class_id) then
    raise exception 'Only the class creator can manage the shared API key';
  end if;
  if not public.is_class_writable(p_class_id) then
    raise exception 'This class is archived and read-only';
  end if;
  if p_provider not in ('groq', 'openai', 'gemini') then
    raise exception 'Unsupported provider';
  end if;
  if p_api_key_ciphertext is null or p_api_key_ciphertext not like 'v1:%' then
    raise exception 'API key must be encrypted server-side before saving';
  end if;
  if v_model is not null and char_length(v_model) > 120 then
    raise exception 'Model name too long';
  end if;

  insert into public.class_ai_keys (class_id, provider, api_key_ciphertext, model, daily_limit, updated_by, updated_at)
  values (p_class_id, p_provider, p_api_key_ciphertext, v_model, v_limit, v_uid, now())
  on conflict (class_id)
  do update set
    provider = excluded.provider,
    api_key_ciphertext = excluded.api_key_ciphertext,
    model = excluded.model,
    daily_limit = excluded.daily_limit,
    updated_by = excluded.updated_by,
    updated_at = now();

  return public.get_class_ai_status(p_class_id);
end;
$$;

revoke execute on function public.set_class_ai_key(uuid, text, text, text, integer) from public, anon;
grant execute on function public.set_class_ai_key(uuid, text, text, text, integer) to authenticated;

-- 5. Remove class API key (creator only)
create or replace function public.delete_class_ai_key(p_class_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.is_showcase_class(p_class_id) then
    raise exception 'Cannot modify showcase class';
  end if;
  if not public.is_class_creator(p_class_id) then
    raise exception 'Only the class creator can remove the shared API key';
  end if;

  delete from public.class_ai_keys where class_id = p_class_id;
  return public.get_class_ai_status(p_class_id);
end;
$$;

revoke execute on function public.delete_class_ai_key(uuid) from public, anon;
grant execute on function public.delete_class_ai_key(uuid) to authenticated;

-- 6. Atomic consume for ANY member of the class using the class's saved API key (1000/day default).
-- Returns ONLY AES-256-GCM ciphertext (v1:...) which can ONLY be decrypted inside /api/ai using CLASS_AI_ENC_KEY.
create or replace function public.consume_class_ai_quota(p_class_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_key record;
  v_new_count integer;
begin
  if v_uid is null then
    return jsonb_build_object('allowed', false, 'reason', 'auth_required');
  end if;

  if not public.is_class_member(p_class_id) then
    return jsonb_build_object('allowed', false, 'reason', 'not_member');
  end if;

  select provider, model, api_key_ciphertext, daily_limit
  into v_key
  from public.class_ai_keys
  where class_id = p_class_id;

  if not found then
    return jsonb_build_object('allowed', false, 'reason', 'no_class_key');
  end if;

  insert into public.class_ai_usage (class_id, usage_date, req_count, updated_at)
  values (p_class_id, v_today, 1, now())
  on conflict (class_id, usage_date)
  do update set
    req_count = public.class_ai_usage.req_count + 1,
    updated_at = now()
  where public.class_ai_usage.req_count < v_key.daily_limit
  returning req_count into v_new_count;

  if v_new_count is null then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'daily_limit',
      'used', v_key.daily_limit,
      'limit', v_key.daily_limit,
      'remaining', 0,
      'usage_date', v_today::text
    );
  end if;

  return jsonb_build_object(
    'allowed', true,
    'provider', v_key.provider,
    'model', v_key.model,
    'api_key_ciphertext', v_key.api_key_ciphertext,
    'used', v_new_count,
    'limit', v_key.daily_limit,
    'remaining', greatest(0, v_key.daily_limit - v_new_count),
    'usage_date', v_today::text
  );
end;
$$;

revoke execute on function public.consume_class_ai_quota(uuid) from public, anon;
grant execute on function public.consume_class_ai_quota(uuid) to authenticated;
