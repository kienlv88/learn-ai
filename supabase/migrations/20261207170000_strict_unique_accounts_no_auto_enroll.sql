-- ==========================================================
-- Strict Account Uniqueness:
-- 1. Teacher / Admin / Student emails must NEVER overlap.
-- 2. Duplicate student or teacher provisioning is rejected
--    (no auto-enrollment into class), requiring a different email.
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
  v_role text;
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

  select u.role into v_role
  from public.users u
  where u.id = v_uid;

  if v_role is distinct from 'teacher' then
    raise exception 'Chỉ tài khoản Giáo viên mới có quyền cấp tài khoản học sinh.';
  end if;

  if p_class_id is not null then
    select c.teacher_id into v_class_owner
    from public.classes c
    where c.id = p_class_id;

    if v_class_owner is distinct from v_uid then
      raise exception 'Bạn không phải giáo viên phụ trách lớp học này.';
    end if;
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

  -- Check both auth.users and public.users for any existing account with this email
  select u.id into v_existing_id
  from auth.users u
  where lower(u.email) = v_clean_email
  limit 1;

  if v_existing_id is not null then
    select pu.role into v_existing_role
    from public.users pu
    where pu.id = v_existing_id;

    if v_existing_role in ('teacher', 'admin') then
      raise exception 'Email "%" đang thuộc tài khoản Giáo viên / Quản trị viên. Tài khoản Giáo viên và Học sinh không được trùng nhau — vui lòng lập bằng email khác.', v_clean_email;
    end if;

    raise exception 'Tài khoản học sinh với email "%" đã tồn tại trên hệ thống (không tự động đưa vào lớp). Vui lòng lập tài khoản mới bằng email khác.', v_clean_email;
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

  insert into public.teacher_managed_students (teacher_id, student_id)
  values (v_uid, v_new_id)
  on conflict (teacher_id, student_id) do nothing;

  if p_class_id is not null and p_auto_enroll then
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

create or replace function private.admin_provision_teacher_internal(
  p_engine_secret text,
  p_full_name text,
  p_email text,
  p_password text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_expected_secret text;
  v_clean_email text;
  v_clean_name text;
  v_existing_id uuid;
  v_existing_role text;
  v_new_id uuid;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Chưa xác thực người dùng.';
  end if;

  select sc.value into v_expected_secret
  from private.system_config sc
  where sc.key = 'grading_secret';

  if p_engine_secret is distinct from v_expected_secret then
    raise exception 'Không có quyền thực thi thao tác quản trị.';
  end if;

  select u.role into v_role
  from public.users u
  where u.id = v_uid;

  if v_role is distinct from 'admin' then
    raise exception 'Chỉ Quản trị viên (Admin) mới có quyền cấp tài khoản Giáo viên.';
  end if;

  v_clean_email := lower(trim(coalesce(p_email, '')));
  v_clean_name := trim(coalesce(p_full_name, ''));

  if length(v_clean_name) < 2 then
    raise exception 'Họ và tên Giáo viên phải có ít nhất 2 ký tự.';
  end if;

  if position('@' in v_clean_email) < 2 then
    raise exception 'Địa chỉ email Giáo viên không hợp lệ.';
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

    if v_existing_role = 'student' then
      raise exception 'Email "%" đang thuộc tài khoản Học sinh. Tài khoản Giáo viên và Học sinh không được trùng nhau — vui lòng dùng email khác.', v_clean_email;
    end if;

    raise exception 'Tài khoản Giáo viên với email "%" đã tồn tại trên hệ thống. Vui lòng nhập email khác để lập tài khoản mới.', v_clean_email;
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
      'role', 'teacher',
      'provider', 'email',
      'providers', array['email']
    ),
    jsonb_build_object(
      'role', 'teacher',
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
  values (v_new_id, v_clean_email, v_clean_name, 'teacher')
  on conflict (id) do update
    set full_name = excluded.full_name,
        email = excluded.email,
        role = 'teacher';

  return jsonb_build_object(
    'teacher_id', v_new_id,
    'already_existed', false
  );
end;
$$;
