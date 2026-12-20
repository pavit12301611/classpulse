-- Permanently destroy a class (creator only, never showcase) or leave a class (non-creator).
create or replace function public.destroy_class(
  p_class_id uuid,
  p_confirm_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_storage_paths text[];
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select c.name into v_name
  from public.classes c
  where c.id = p_class_id
  for update;

  if not found then
    raise exception 'Class not found';
  end if;

  if public.is_showcase_class(p_class_id) then
    raise exception 'The showcase demo class cannot be destroyed';
  end if;

  if not public.is_class_creator(p_class_id) then
    raise exception 'Only the class creator can destroy this class';
  end if;

  if p_confirm_name is null or lower(btrim(p_confirm_name)) <> lower(btrim(v_name)) then
    raise exception 'Confirmation name does not match class name';
  end if;

  select coalesce(array_agg(nf.storage_path), '{}'::text[])
    into v_storage_paths
  from public.note_files nf
  where nf.class_id = p_class_id
    and nf.storage_path is not null
    and btrim(nf.storage_path) <> '';

  delete from public.classes where id = p_class_id;

  return jsonb_build_object(
    'destroyed', true,
    'class_id', p_class_id,
    'name', v_name,
    'storage_paths', to_jsonb(v_storage_paths)
  );
end;
$$;

create or replace function public.leave_class(
  p_class_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select cm.role into v_role
  from public.class_members cm
  where cm.class_id = p_class_id
    and cm.user_id = v_uid
  for update;

  if not found then
    raise exception 'You are not a member of this class';
  end if;

  if v_role = 'creator' then
    raise exception 'Transfer creator ownership or destroy the class instead of leaving';
  end if;

  delete from public.class_members
  where class_id = p_class_id
    and user_id = v_uid;

  return jsonb_build_object('left', true, 'class_id', p_class_id);
end;
$$;

revoke all on function public.destroy_class(uuid, text) from public, anon;
grant execute on function public.destroy_class(uuid, text) to authenticated;

revoke all on function public.leave_class(uuid) from public, anon;
grant execute on function public.leave_class(uuid) to authenticated;
