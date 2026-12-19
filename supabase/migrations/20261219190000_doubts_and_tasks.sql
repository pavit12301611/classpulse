-- ClassPulse Migration 0006: Group Task Board & Anonymous Doubt Box (with moderator-only traceability)
-- Implements the core MVP recommendations from school-website-recommendations.md:
--   * Group Task Board (To do / Doing / Done with owner & due date)
--   * Anonymous Doubt Box (hidden from peers, traceable to creator/teacher moderators)
--   * Abuse flag/report compatibility with public.content_flags

create table if not exists public.group_tasks (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  created_by uuid not null default auth.uid(),
  subject text not null default 'Group Project' check (char_length(subject) between 1 and 40),
  title text not null check (char_length(title) between 2 and 140),
  owner_name text not null default 'Unassigned' check (char_length(owner_name) between 1 and 40),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  due_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.class_doubts (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  author_id uuid not null default auth.uid(),
  subject text not null default 'General' check (char_length(subject) between 1 and 40),
  question text not null check (char_length(question) between 5 and 400),
  is_anonymous boolean not null default true,
  flagged boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.doubt_me_too (
  doubt_id uuid not null references public.class_doubts(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (doubt_id, user_id)
);

create table if not exists public.doubt_answers (
  id uuid primary key default gen_random_uuid(),
  doubt_id uuid not null references public.class_doubts(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  author_id uuid not null default auth.uid(),
  author_label text not null check (char_length(author_label) between 1 and 50),
  is_teacher boolean not null default false,
  body text not null check (char_length(body) between 2 and 500),
  created_at timestamptz not null default now()
);

create index if not exists idx_group_tasks_class on public.group_tasks(class_id, status);
create index if not exists idx_class_doubts_class on public.class_doubts(class_id, created_at desc);
create index if not exists idx_doubt_answers_doubt on public.doubt_answers(doubt_id, created_at asc);

alter table public.group_tasks enable row level security;
alter table public.class_doubts enable row level security;
alter table public.doubt_me_too enable row level security;
alter table public.doubt_answers enable row level security;

-- Privacy hardening: peers cannot directly SELECT author_id on class_doubts!
revoke select on public.class_doubts from anon, authenticated;
grant insert (class_id, subject, question, is_anonymous) on public.class_doubts to authenticated;
grant delete on public.class_doubts to authenticated;
grant update (flagged) on public.class_doubts to authenticated;

-- RLS for group_tasks
create policy "gt_read_member_or_showcase" on public.group_tasks
  for select using (public.is_class_member(class_id) or public.is_showcase_class(class_id));

create policy "gt_insert_member" on public.group_tasks
  for insert to authenticated
  with check (
    public.is_class_member(class_id)
    and not public.is_showcase_class(class_id)
    and not public.is_class_archived(class_id)
    and created_by = (select auth.uid())
  );

create policy "gt_update_member" on public.group_tasks
  for update to authenticated
  using (
    public.is_class_member(class_id)
    and not public.is_showcase_class(class_id)
    and not public.is_class_archived(class_id)
  )
  with check (public.is_class_member(class_id));

create policy "gt_delete_owner_or_mod" on public.group_tasks
  for delete to authenticated
  using (
    (created_by = (select auth.uid()) or public.is_class_creator_or_teacher(class_id))
    and not public.is_showcase_class(class_id)
  );

-- RLS for class_doubts (reads go through list_class_doubts RPC to hide author_id from peers)
create policy "cd_insert_member" on public.class_doubts
  for insert to authenticated
  with check (
    public.is_class_member(class_id)
    and not public.is_showcase_class(class_id)
    and not public.is_class_archived(class_id)
    and author_id = (select auth.uid())
  );

create policy "cd_delete_author_or_mod" on public.class_doubts
  for delete to authenticated
  using (
    (author_id = (select auth.uid()) or public.is_class_creator_or_teacher(class_id))
    and not public.is_showcase_class(class_id)
  );

create policy "cd_flag_member" on public.class_doubts
  for update to authenticated
  using (public.is_class_member(class_id) and not public.is_showcase_class(class_id))
  with check (public.is_class_member(class_id));

-- RLS for doubt_me_too
create policy "dmt_read_member" on public.doubt_me_too
  for select using (
    exists (
      select 1 from public.class_doubts d
      where d.id = doubt_id
        and (public.is_class_member(d.class_id) or public.is_showcase_class(d.class_id))
    )
  );

create policy "dmt_insert_self" on public.doubt_me_too
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.class_doubts d
      where d.id = doubt_id and public.is_class_member(d.class_id) and not public.is_showcase_class(d.class_id)
    )
  );

create policy "dmt_delete_self" on public.doubt_me_too
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- RLS for doubt_answers
create policy "da_read_member_or_showcase" on public.doubt_answers
  for select using (public.is_class_member(class_id) or public.is_showcase_class(class_id));

create policy "da_insert_member" on public.doubt_answers
  for insert to authenticated
  with check (
    public.is_class_member(class_id)
    and not public.is_showcase_class(class_id)
    and not public.is_class_archived(class_id)
    and author_id = (select auth.uid())
  );

create policy "da_delete_author_or_mod" on public.doubt_answers
  for delete to authenticated
  using (
    (author_id = (select auth.uid()) or public.is_class_creator_or_teacher(class_id))
    and not public.is_showcase_class(class_id)
  );

-- Safe read RPC: masks anonymous author identities from peers while letting
-- class creator/teacher moderators trace abuse if reported.
create or replace function public.list_class_doubts(p_class_id uuid)
returns table (
  id uuid,
  class_id uuid,
  subject text,
  question text,
  is_anonymous boolean,
  flagged boolean,
  author_display text,
  me_too_count bigint,
  i_pressed_me_too boolean,
  is_mine boolean,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    d.id,
    d.class_id,
    d.subject,
    d.question,
    d.is_anonymous,
    d.flagged,
    case
      when not d.is_anonymous then coalesce(cm.display_name, 'Classmate')
      when public.is_class_creator_or_teacher(p_class_id) then coalesce(cm.display_name, 'Member') || ' (anon to peers)'
      else 'Anonymous student'
    end as author_display,
    (select count(*) from public.doubt_me_too m where m.doubt_id = d.id) as me_too_count,
    exists (
      select 1 from public.doubt_me_too m
      where m.doubt_id = d.id and m.user_id = (select auth.uid())
    ) as i_pressed_me_too,
    (d.author_id = (select auth.uid())) as is_mine,
    d.created_at
  from public.class_doubts d
  left join public.class_members cm
    on cm.class_id = d.class_id and cm.user_id = d.author_id
  where d.class_id = p_class_id
    and (public.is_class_member(p_class_id) or public.is_showcase_class(p_class_id))
  order by d.created_at desc
  limit 100;
$$;

grant execute on function public.list_class_doubts(uuid) to anon, authenticated;
