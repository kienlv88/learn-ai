-- ==========================================================
-- Virtual Classroom Shared Works:
-- Teacher approval workflow before student images can be projected
-- ==========================================================

alter table public.classroom_shared_works
  add column if not exists approval_status text not null default 'approved';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'classroom_shared_works_approval_status_check'
  ) then
    alter table public.classroom_shared_works
      add constraint classroom_shared_works_approval_status_check
      check (approval_status in ('pending', 'approved', 'rejected'));
  end if;
end $$;

-- Students only see approved works (or their own pending/rejected submissions);
-- Teachers see all works in their class to review & approve.
alter policy "classroom_shared_works_select_participants"
  on public.classroom_shared_works
  using (
    (select private.is_class_teacher(class_id))
    or (
      (select private.is_class_member(class_id, true))
      and (
        approval_status = 'approved'
        or author_id = (select auth.uid())
      )
    )
  );

-- Students can only insert as pending & unpinned; Teachers insert as approved.
alter policy "classroom_shared_works_insert_participants"
  on public.classroom_shared_works
  with check (
    author_id = (select auth.uid())
    and (
      (select private.is_class_teacher(class_id))
      or (
        (select private.is_class_member(class_id, true))
        and approval_status = 'pending'
        and is_pinned_on_board = false
      )
    )
  );
