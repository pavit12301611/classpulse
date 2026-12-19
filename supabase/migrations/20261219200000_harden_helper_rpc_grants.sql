-- Revoke unneeded PUBLIC/anon execution on privileged class-check helpers
-- so unauthenticated callers cannot probe arbitrary class UUIDs.
revoke execute on function public.is_class_writable(uuid) from public, anon;
revoke execute on function public.is_class_creator(uuid) from public, anon;
revoke execute on function public.is_class_creator_or_teacher(uuid) from public, anon;
grant execute on function public.is_class_writable(uuid) to authenticated;
grant execute on function public.is_class_creator(uuid) to authenticated;
grant execute on function public.is_class_creator_or_teacher(uuid) to authenticated;

-- Lock down anonymous doubt listing to authenticated sessions only.
revoke execute on function public.list_class_doubts(uuid) from public, anon;
grant execute on function public.list_class_doubts(uuid) to authenticated;

-- Ensure the 3 new table SELECT policies apply to authenticated only so
-- is_class_member(uuid) does not need anon EXECUTE either.
alter policy "gt_read_member_or_showcase" on public.group_tasks to authenticated;
alter policy "dmt_read_member" on public.doubt_me_too to authenticated;
alter policy "da_read_member_or_showcase" on public.doubt_answers to authenticated;
revoke execute on function public.is_class_member(uuid) from public, anon;
grant execute on function public.is_class_member(uuid) to authenticated;
