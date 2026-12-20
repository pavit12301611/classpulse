-- Self-service personal data deletion for authenticated users.
-- Removes non-creator class memberships, join requests, personal completion records,
-- quiz attempts, recovery codes, AI usage logs, and feedback rows owned by auth.uid().
-- Refuses if the caller is still creator of a non-showcase class (must transfer or destroy first).
create or replace function public.delete_my_account_data()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_owned_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select count(*) into v_owned_count
  from public.class_members cm
  where cm.user_id = v_uid
    and cm.role = 'creator'
    and not public.is_showcase_class(cm.class_id);

  if v_owned_count > 0 then
    raise exception 'Transfer ownership or destroy your created class(es) before deleting your data';
  end if;

  delete from public.assignment_done where user_id = v_uid;
  delete from public.quiz_attempts where user_id = v_uid;
  delete from public.join_requests where user_id = v_uid;
  delete from public.recovery_codes where user_id = v_uid;
  delete from public.ai_usage where user_id = v_uid;
  delete from public.feedback where user_id = v_uid;
  delete from public.doubt_me_too where user_id = v_uid;
  delete from public.class_members where user_id = v_uid;

  return jsonb_build_object('deleted', true, 'user_id', v_uid);
end;
$$;

revoke all on function public.delete_my_account_data() from public, anon;
grant execute on function public.delete_my_account_data() to authenticated;
