-- ==========================================================
-- Admin Role & Center Multi-Teacher Management RPCs
-- ==========================================================

-- 1. Allow 'admin' role in public.users
alter table public.users
  drop constraint if exists users_role_check;

alter table public.users
  add constraint users_role_check
  check (role in ('admin', 'teacher', 'student'));

-- 2. Seed default Center Admin account (admin@lophoc.vn / 123456) if not already present
do $$
declare
  v_admin_id uuid := 'a0000000-0000-4000-8000-000000000001';
begin
  if not exists (
    select 1 from auth.users where lower(email) = 'admin@lophoc.vn'
  ) then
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
      v_admin_id,
      'authenticated',
      'authenticated',
      'admin@lophoc.vn',
      extensions.crypt('123456', extensions.gen_salt('bf')),
      now(),
      '',
      '',
      '',
      '',
      jsonb_build_object(
        'role', 'admin',
        'provider', 'email',
        'providers', array['email']
      ),
      jsonb_build_object(
        'role', 'admin',
        'full_name', 'Quản trị viên Trung tâm',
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
      v_admin_id,
      v_admin_id::text,
      jsonb_build_object(
        'sub', v_admin_id::text,
        'email', 'admin@lophoc.vn',
        'email_verified', true,
        'phone_verified', false
      ),
      'email',
      now(),
      now(),
      now()
    );
  end if;

  insert into public.users (id, email, full_name, role)
  select u.id, lower(u.email), coalesce(u.raw_user_meta_data->>'full_name', 'Quản trị viên Trung tâm'), 'admin'
  from auth.users u
  where lower(u.email) = 'admin@lophoc.vn'
  on conflict (id) do update
    set role = 'admin';
end $$;

-- 3. Admin Overview RPC: list all teachers, classes, and center metrics
create or replace function private.admin_get_center_overview_internal(
  p_engine_secret text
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
  v_teachers jsonb;
  v_classes jsonb;
  v_teacher_count integer;
  v_student_count integer;
  v_class_count integer;
  v_assignment_count integer;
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
    raise exception 'Chỉ tài khoản Quản trị viên (Admin) mới có quyền truy cập.';
  end if;

  select coalesce(jsonb_agg(t_row order by t_row->>'created_at' desc), '[]'::jsonb)
  into v_teachers
  from (
    select jsonb_build_object(
      'id', u.id,
      'email', u.email,
      'full_name', u.full_name,
      'created_at', u.created_at,
      'class_count', (
        select count(*) from public.classes c where c.teacher_id = u.id
      ),
      'student_count', (
        select count(distinct cm.student_id)
        from public.classes c
        join public.class_members cm on cm.class_id = c.id
        where c.teacher_id = u.id and cm.status = 'approved'
      ),
      'has_api_key', exists (
        select 1 from private.teacher_secrets ts
        where ts.teacher_id = u.id and length(trim(ts.gemini_api_key)) > 0
      )
    ) as t_row
    from public.users u
    where u.role = 'teacher'
      and u.email not like '%@deleted.local'
  ) sub;

  select coalesce(jsonb_agg(c_row order by c_row->>'created_at' desc), '[]'::jsonb)
  into v_classes
  from (
    select jsonb_build_object(
      'id', c.id,
      'name', c.name,
      'subject', c.subject,
      'grade_level', c.grade_level,
      'class_code', c.class_code,
      'teacher_id', c.teacher_id,
      'teacher_name', coalesce(u.full_name, 'Giáo viên'),
      'student_count', (
        select count(*) from public.class_members cm
        where cm.class_id = c.id and cm.status = 'approved'
      ),
      'created_at', c.created_at
    ) as c_row
    from public.classes c
    left join public.users u on u.id = c.teacher_id
  ) sub_c;

  select count(*) into v_teacher_count
  from public.users where role = 'teacher' and email not like '%@deleted.local';

  select count(*) into v_student_count
  from public.users where role = 'student' and email not like '%@deleted.local';

  select count(*) into v_class_count from public.classes;
  select count(*) into v_assignment_count from public.assignments;

  return jsonb_build_object(
    'teachers', v_teachers,
    'classes', v_classes,
    'summary', jsonb_build_object(
      'teacher_count', v_teacher_count,
      'student_count', v_student_count,
      'class_count', v_class_count,
      'assignment_count', v_assignment_count
    )
  );
end;
$$;

-- 4. Admin Provision Teacher Account RPC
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

    if v_existing_role = 'teacher' then
      return jsonb_build_object(
        'teacher_id', v_existing_id,
        'already_existed', true
      );
    end if;

    raise exception 'Email này đã được sử dụng cho một tài khoản khác trên hệ thống.';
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

-- 5. Admin Reset Teacher Password RPC
create or replace function private.admin_reset_teacher_password_internal(
  p_engine_secret text,
  p_teacher_id uuid,
  p_new_password text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_expected_secret text;
  v_target_role text;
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

  select u.role into v_role from public.users u where u.id = v_uid;
  if v_role is distinct from 'admin' then
    raise exception 'Chỉ Quản trị viên (Admin) mới có quyền đặt lại mật khẩu Giáo viên.';
  end if;

  if length(coalesce(p_new_password, '')) < 6 then
    raise exception 'Mật khẩu mới phải có ít nhất 6 ký tự.';
  end if;

  select u.role into v_target_role from public.users u where u.id = p_teacher_id;
  if v_target_role is distinct from 'teacher' then
    raise exception 'Chỉ được đặt lại mật khẩu cho tài khoản Giáo viên.';
  end if;

  update auth.users
  set encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      updated_at = now()
  where id = p_teacher_id;

  return true;
end;
$$;

-- 6. Admin Disable/Delete Teacher Account RPC
create or replace function private.admin_disable_teacher_account_internal(
  p_engine_secret text,
  p_teacher_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_expected_secret text;
  v_target_role text;
  v_archived_email text;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Chưa xác thực người dùng.';
  end if;

  if v_uid = p_teacher_id then
    raise exception 'Không thể tự xóa tài khoản của chính bạn.';
  end if;

  select sc.value into v_expected_secret
  from private.system_config sc
  where sc.key = 'grading_secret';

  if p_engine_secret is distinct from v_expected_secret then
    raise exception 'Không có quyền thực thi thao tác quản trị.';
  end if;

  select u.role into v_role from public.users u where u.id = v_uid;
  if v_role is distinct from 'admin' then
    raise exception 'Chỉ Quản trị viên (Admin) mới có quyền xóa tài khoản Giáo viên.';
  end if;

  select u.role into v_target_role from public.users u where u.id = p_teacher_id;
  if v_target_role is distinct from 'teacher' then
    raise exception 'Chỉ được xóa tài khoản có vai trò Giáo viên.';
  end if;

  v_archived_email := 'removed_' || left(p_teacher_id::text, 8) || '_' || extract(epoch from now())::bigint::text || '@deleted.local';

  update auth.users
  set banned_until = '2999-12-31 23:59:59+00'::timestamptz,
      encrypted_password = '',
      email = v_archived_email,
      updated_at = now()
  where id = p_teacher_id;

  update public.users
  set email = v_archived_email,
      full_name = '[Đã xóa] ' || full_name
  where id = p_teacher_id;

  return true;
end;
$$;

-- 7. Public SECURITY INVOKER wrappers
create or replace function public.admin_get_center_overview(p_engine_secret text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.admin_get_center_overview_internal(p_engine_secret);
$$;

create or replace function public.admin_provision_teacher(
  p_engine_secret text,
  p_full_name text,
  p_email text,
  p_password text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.admin_provision_teacher_internal(
    p_engine_secret, p_full_name, p_email, p_password
  );
$$;

create or replace function public.admin_reset_teacher_password(
  p_engine_secret text,
  p_teacher_id uuid,
  p_new_password text
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.admin_reset_teacher_password_internal(
    p_engine_secret, p_teacher_id, p_new_password
  );
$$;

create or replace function public.admin_disable_teacher_account(
  p_engine_secret text,
  p_teacher_id uuid
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.admin_disable_teacher_account_internal(
    p_engine_secret, p_teacher_id
  );
$$;

grant execute on function private.admin_get_center_overview_internal(text) to authenticated, service_role;
grant execute on function private.admin_provision_teacher_internal(text, text, text, text) to authenticated, service_role;
grant execute on function private.admin_reset_teacher_password_internal(text, uuid, text) to authenticated, service_role;
grant execute on function private.admin_disable_teacher_account_internal(text, uuid) to authenticated, service_role;

grant execute on function public.admin_get_center_overview(text) to authenticated, service_role;
grant execute on function public.admin_provision_teacher(text, text, text, text) to authenticated, service_role;
grant execute on function public.admin_reset_teacher_password(text, uuid, text) to authenticated, service_role;
grant execute on function public.admin_disable_teacher_account(text, uuid) to authenticated, service_role;
