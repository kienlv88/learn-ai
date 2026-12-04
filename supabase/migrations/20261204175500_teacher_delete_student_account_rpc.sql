-- ==========================================================
-- Secure RPC: Teacher permanently disables & releases a managed student account
-- ==========================================================

create or replace function private.teacher_disable_student_account_internal(
  p_engine_secret text,
  p_student_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_expected_secret text;
  v_target_role text;
  v_is_managed boolean;
  v_archived_email text;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Chưa xác thực người dùng.';
  end if;

  if v_uid = p_student_id then
    raise exception 'Không thể tự xóa tài khoản của chính bạn.';
  end if;

  select sc.value into v_expected_secret
  from private.system_config sc
  where sc.key = 'grading_secret';

  if p_engine_secret is distinct from v_expected_secret then
    raise exception 'Không có quyền thực thi thao tác nội bộ này.';
  end if;

  select u.role into v_target_role
  from public.users u
  where u.id = p_student_id;

  if v_target_role is distinct from 'student' then
    raise exception 'Chỉ được phép xóa tài khoản có vai trò Học sinh.';
  end if;

  select (
    exists (
      select 1 from public.teacher_managed_students tms
      where tms.teacher_id = v_uid and tms.student_id = p_student_id
    )
    or exists (
      select 1 from public.classes c
      join public.class_members cm on cm.class_id = c.id
      where c.teacher_id = v_uid and cm.student_id = p_student_id
    )
  ) into v_is_managed;

  if not v_is_managed then
    raise exception 'Học sinh này không thuộc phạm vi quản lý của bạn.';
  end if;

  v_archived_email := 'removed_' || left(p_student_id::text, 8) || '_' || extract(epoch from now())::bigint::text || '@deleted.local';

  -- Permanently lock login and free the original email address for reuse
  update auth.users
  set banned_until = '2999-12-31 23:59:59+00'::timestamptz,
      encrypted_password = '',
      email = v_archived_email,
      updated_at = now()
  where id = p_student_id;

  update public.users
  set email = v_archived_email,
      full_name = '[Đã xóa] ' || full_name
  where id = p_student_id;

  return true;
end;
$$;

create or replace function public.teacher_disable_student_account(
  p_engine_secret text,
  p_student_id uuid
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.teacher_disable_student_account_internal(
    p_engine_secret,
    p_student_id
  );
$$;

grant execute on function private.teacher_disable_student_account_internal(text, uuid) to authenticated, service_role;
grant execute on function public.teacher_disable_student_account(text, uuid) to authenticated, service_role;
