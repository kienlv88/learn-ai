create or replace function private.join_class_by_code_internal(p_class_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_class record;
  v_existing_status text;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Vui lòng đăng nhập để tham gia lớp học.';
  end if;

  select u.role into v_role
  from public.users u
  where u.id = v_uid;

  if v_role is distinct from 'student' then
    raise exception 'Chỉ tài khoản Học sinh mới có thể tham gia lớp bằng mã lớp.';
  end if;

  select c.id, c.name, c.subject, c.grade_level, c.class_code
  into v_class
  from public.classes c
  where upper(trim(c.class_code)) = upper(trim(p_class_code));

  if v_class.id is null then
    raise exception 'Không tìm thấy lớp học với mã "%". Vui lòng kiểm tra lại.', trim(p_class_code);
  end if;

  select cm.status into v_existing_status
  from public.class_members cm
  where cm.class_id = v_class.id
    and cm.student_id = v_uid;

  if v_existing_status is not null then
    return jsonb_build_object(
      'already_joined', true,
      'status', v_existing_status,
      'class_id', v_class.id,
      'class_name', v_class.name
    );
  end if;

  insert into public.class_members (class_id, student_id, status)
  values (v_class.id, v_uid, 'pending');

  return jsonb_build_object(
    'already_joined', false,
    'status', 'pending',
    'class_id', v_class.id,
    'class_name', v_class.name
  );
end;
$$;

grant execute on function private.join_class_by_code_internal(text) to authenticated, service_role;

create or replace function public.join_class_by_code(p_class_code text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.join_class_by_code_internal(p_class_code);
$$;

grant execute on function public.join_class_by_code(text) to authenticated;
