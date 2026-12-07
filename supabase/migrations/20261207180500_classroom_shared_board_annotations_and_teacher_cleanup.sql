-- ==========================================================
-- Virtual Classroom Shared Board:
-- 1. Add JSONB annotations column on classroom_shared_works
--    so teacher drawings/notes over portrait paper photos persist
--    and sync across all students.
-- 2. Allow class teacher to delete any shared photo in storage
--    bucket 'classroom-shares' when ending a live class session.
-- ==========================================================

alter table public.classroom_shared_works
  add column if not exists annotations jsonb not null default '[]'::jsonb;

create or replace function private.can_delete_classroom_share(p_object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_seg1 text;
  v_seg2 text;
  v_class_id uuid;
  v_user_id uuid;
begin
  v_seg1 := split_part(p_object_name, '/', 1);
  v_seg2 := split_part(p_object_name, '/', 2);
  if v_seg1 !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or v_seg2 !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  v_class_id := v_seg1::uuid;
  v_user_id := v_seg2::uuid;

  return (v_user_id = (select auth.uid()) and (select private.is_class_member(v_class_id, true)))
     or (select private.is_class_teacher(v_class_id));
end;
$$;

grant execute on function private.can_delete_classroom_share(text) to authenticated, service_role;

alter policy "classroom_shares_storage_delete"
  on storage.objects
  using (
    bucket_id = 'classroom-shares'
    and (select private.can_delete_classroom_share(name))
  );
