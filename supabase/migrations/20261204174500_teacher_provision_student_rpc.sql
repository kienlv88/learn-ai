-- ==========================================================
-- Zero-Rate-Limit Teacher Student Provisioning RPC
-- Allows teachers to provision unlimited student accounts directly
-- without hitting Supabase Auth public signUp email rate limits.
-- ==========================================================

create or replace function private.teacher_provision_student_internal(
  p_engine_secret text,
  p_class_id uuid,
  p_full_name text,
  p_email text,
  p_password text,
  p_auto_enroll boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_expected_secret text;
  v_class_owner uuid;
  v_clean_email text;
  v_clean_name text;
  v_existing_id uuid;
  v_existing_role text;
  v_new_id uuid;
  v_enrolled boolean := false;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Chưa xác thực người dùng.';
  end if;

  select sc.value into v_expected_secret
  from private.system_config sc
  where sc.key = 'grading_secret';

  if p_engine_secret is distinct from v_expected_secret then
    raise exception 'Không có quyền thực thi thao tác nội bộ này.';
  end if;

  select c.teacher_id into v_class_owner
  from public.classes c
  where c.id = p_class_id;

  if v_class_owner is distinct from v_uid then
    raise exception 'Bạn không phải giáo viên phụ trách lớp học này.';
  end if;

  v_clean_email := lower(trim(coalesce(p_email, '')));
  v_clean_name := trim(coalesce(p_full_name, ''));

  if length(v_clean_name) < 2 then
    raise exception 'Họ và tên học sinh phải có ít nhất 2 ký tự.';
  end if;

  if position('@' in v_clean_email) < 2 then
    raise exception 'Địa chỉ email học sinh không hợp lệ.';
  end if;

  if length(coalesce(p_password, '')) < 6 then
    raise exception 'Mật khẩu khởi tạo phải có ít nhất 6 ký tự.';
  end if;

  select u.id into v_existing_id
  from auth.users u
  where lower(u.email) = v_clean_email
  limit 1;

  if v_existing_id is not null then
    select pu.role into v_existing_role
    from public.users pu
    where pu.id = v_existing_id;

    if v_existing_role = 'teacher' then
      raise exception 'Email này đang thuộc tài khoản Giáo viên, không thể cấp làm tài khoản Học sinh.';
    end if;

    if p_auto_enroll then
      insert into public.class_members (class_id, student_id, status)
      values (p_class_id, v_existing_id, 'approved')
      on conflict (class_id, student_id) do update
        set status = 'approved';
      v_enrolled := true;
    end if;

    return jsonb_build_object(
      'student_id', v_existing_id,
      'already_existed', true,
      'enrolled', v_enrolled
    );
  end if;

  v_new_id := gen_random_uuid();

  insert into auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    confirmation_token,
    recovery_token,
    email_change,
    email_change_token_new,
    raw_app_meta_data,
    raw_user_meta_data,
    is_sso_user,
    is_anonymous,
    created_at,
    updated_at
  )
  values (
    '00000000-0000-0000-0000-000000000000',
    v_new_id,
    'authenticated',
    'authenticated',
    v_clean_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')),
    now(),
    '',
    '',
    '',
    '',
    jsonb_build_object(
      'role', 'student',
      'provider', 'email',
      'providers', array['email']
    ),
    jsonb_build_object(
      'role', 'student',
      'full_name', v_clean_name,
      'email_verified', true
    ),
    false,
    false,
    now(),
    now()
  );

  insert into auth.identities (
    id,
    user_id,
    provider_id,
    identity_data,
    provider,
    last_sign_in_at,
    created_at,
    updated_at
  )
  values (
    gen_random_uuid(),
    v_new_id,
    v_new_id::text,
    jsonb_build_object(
      'sub', v_new_id::text,
      'email', v_clean_email,
      'email_verified', true,
      'phone_verified', false
    ),
    'email',
    now(),
    now(),
    now()
  );

  insert into public.users (id, email, full_name, role)
  values (v_new_id, v_clean_email, v_clean_name, 'student')
  on conflict (id) do update
    set full_name = excluded.full_name,
        email = excluded.email;

  if p_auto_enroll then
    insert into public.class_members (class_id, student_id, status)
    values (p_class_id, v_new_id, 'approved')
    on conflict (class_id, student_id) do update
      set status = 'approved';
    v_enrolled := true;
  end if;

  return jsonb_build_object(
    'student_id', v_new_id,
    'already_existed', false,
    'enrolled', v_enrolled
  );
end;
$$;

create or replace function public.teacher_provision_student(
  p_engine_secret text,
  p_class_id uuid,
  p_full_name text,
  p_email text,
  p_password text,
  p_auto_enroll boolean default true
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.teacher_provision_student_internal(
    p_engine_secret,
    p_class_id,
    p_full_name,
    p_email,
    p_password,
    p_auto_enroll
  );
$$;

grant execute on function private.teacher_provision_student_internal(text, uuid, text, text, text, boolean) to authenticated, service_role;
grant execute on function public.teacher_provision_student(text, uuid, text, text, text, boolean) to authenticated, service_role;
