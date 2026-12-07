-- ==========================================================
-- Admin Center Management for BOTH Teachers & Students
-- ==========================================================

-- 1. Allow Admin to manage class_members, teacher_managed_students, student_tuition_records
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'class_members' and policyname = 'admin_all_class_members'
  ) then
    create policy "admin_all_class_members"
      on public.class_members for all to authenticated
      using ((select private.current_user_role()) = 'admin')
      with check ((select private.current_user_role()) = 'admin');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'teacher_managed_students' and policyname = 'admin_all_tms'
  ) then
    create policy "admin_all_tms"
      on public.teacher_managed_students for all to authenticated
      using ((select private.current_user_role()) = 'admin')
      with check ((select private.current_user_role()) = 'admin');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'student_tuition_records' and policyname = 'admin_all_tuition'
  ) then
    create policy "admin_all_tuition"
      on public.student_tuition_records for all to authenticated
      using ((select private.current_user_role()) = 'admin')
      with check ((select private.current_user_role()) = 'admin');
  end if;
end $$;

-- 2. Extend admin_get_center_overview_internal to include all active students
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
  v_students jsonb;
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

  select coalesce(jsonb_agg(s_row order by s_row->>'created_at' desc), '[]'::jsonb)
  into v_students
  from (
    select jsonb_build_object(
      'id', u.id,
      'email', u.email,
      'full_name', u.full_name,
      'created_at', u.created_at,
      'classes', coalesce((
        select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'class_code', c.class_code))
        from public.class_members cm
        join public.classes c on c.id = cm.class_id
        where cm.student_id = u.id and cm.status = 'approved'
      ), '[]'::jsonb),
      'tuition_due', coalesce((
        select sum(str.amount_due) from public.student_tuition_records str where str.student_id = u.id
      ), 0),
      'tuition_paid', coalesce((
        select sum(str.amount_paid) from public.student_tuition_records str where str.student_id = u.id
      ), 0)
    ) as s_row
    from public.users u
    where u.role = 'student'
      and u.email not like '%@deleted.local'
  ) sub_s;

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
    'students', v_students,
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

-- 3. Admin Provision Student Account (strict unique email, optional class enrollment)
create or replace function private.admin_provision_student_internal(
  p_engine_secret text,
  p_full_name text,
  p_email text,
  p_password text,
  p_class_id uuid default null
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
  v_class_teacher uuid;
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
    raise exception 'Không có quyền thực thi thao tác quản trị.';
  end if;

  select u.role into v_role from public.users u where u.id = v_uid;
  if v_role is distinct from 'admin' then
    raise exception 'Chỉ Quản trị viên (Admin) mới có quyền thực hiện thao tác này.';
  end if;

  v_clean_email := lower(trim(coalesce(p_email, '')));
  v_clean_name := trim(coalesce(p_full_name, ''));

  if length(v_clean_name) < 2 then
    raise exception 'Họ và tên Học sinh phải có ít nhất 2 ký tự.';
  end if;

  if position('@' in v_clean_email) < 2 then
    raise exception 'Địa chỉ email Học sinh không hợp lệ.';
  end if;

  if length(coalesce(p_password, '')) < 6 then
    raise exception 'Mật khẩu khởi tạo phải có ít nhất 6 ký tự.';
  end if;

  select u.id into v_existing_id
  from auth.users u
  where lower(u.email) = v_clean_email
  limit 1;

  if v_existing_id is not null then
    select pu.role into v_existing_role from public.users pu where pu.id = v_existing_id;
    if v_existing_role in ('teacher', 'admin') then
      raise exception 'Email "%" đang thuộc tài khoản Giáo viên / Quản trị viên. Tài khoản Giáo viên và Học sinh không được trùng nhau — vui lòng dùng email khác.', v_clean_email;
    end if;
    raise exception 'Tài khoản Học sinh với email "%" đã tồn tại trên hệ thống (không tự động đưa vào lớp). Vui lòng lập tài khoản mới bằng email khác.', v_clean_email;
  end if;

  v_new_id := gen_random_uuid();

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change, email_change_token_new,
    raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous, created_at, updated_at
  )
  values (
    '00000000-0000-0000-0000-000000000000', v_new_id, 'authenticated', 'authenticated',
    v_clean_email, extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    '', '', '', '',
    jsonb_build_object('role', 'student', 'provider', 'email', 'providers', array['email']),
    jsonb_build_object('role', 'student', 'full_name', v_clean_name, 'email_verified', true),
    false, false, now(), now()
  );

  insert into auth.identities (
    id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  )
  values (
    gen_random_uuid(), v_new_id, v_new_id::text,
    jsonb_build_object('sub', v_new_id::text, 'email', v_clean_email, 'email_verified', true, 'phone_verified', false),
    'email', now(), now(), now()
  );

  insert into public.users (id, email, full_name, role)
  values (v_new_id, v_clean_email, v_clean_name, 'student')
  on conflict (id) do update
    set full_name = excluded.full_name, email = excluded.email, role = 'student';

  if p_class_id is not null then
    select c.teacher_id into v_class_teacher from public.classes c where c.id = p_class_id;
    if v_class_teacher is not null then
      insert into public.class_members (class_id, student_id, status)
      values (p_class_id, v_new_id, 'approved')
      on conflict (class_id, student_id) do update set status = 'approved';

      insert into public.teacher_managed_students (teacher_id, student_id)
      values (v_class_teacher, v_new_id)
      on conflict (teacher_id, student_id) do nothing;
      v_enrolled := true;
    end if;
  end if;

  return jsonb_build_object('student_id', v_new_id, 'enrolled', v_enrolled);
end;
$$;

-- 4. Admin Reset Student Password
create or replace function private.admin_reset_student_password_internal(
  p_engine_secret text,
  p_student_id uuid,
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
  from private.system_config sc where sc.key = 'grading_secret';
  if p_engine_secret is distinct from v_expected_secret then
    raise exception 'Không có quyền thực thi thao tác quản trị.';
  end if;

  select u.role into v_role from public.users u where u.id = v_uid;
  if v_role is distinct from 'admin' then
    raise exception 'Chỉ Quản trị viên (Admin) mới có quyền đặt lại mật khẩu Học sinh.';
  end if;

  if length(coalesce(p_new_password, '')) < 6 then
    raise exception 'Mật khẩu mới phải có ít nhất 6 ký tự.';
  end if;

  select u.role into v_target_role from public.users u where u.id = p_student_id;
  if v_target_role is distinct from 'student' then
    raise exception 'Chỉ được đặt lại mật khẩu cho tài khoản Học sinh.';
  end if;

  update auth.users
  set encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      updated_at = now()
  where id = p_student_id;

  return true;
end;
$$;

-- 5. Admin Disable Student Account
create or replace function private.admin_disable_student_account_internal(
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
  v_role text;
  v_expected_secret text;
  v_target_role text;
  v_archived_email text;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Chưa xác thực người dùng.';
  end if;

  select sc.value into v_expected_secret
  from private.system_config sc where sc.key = 'grading_secret';
  if p_engine_secret is distinct from v_expected_secret then
    raise exception 'Không có quyền thực thi thao tác quản trị.';
  end if;

  select u.role into v_role from public.users u where u.id = v_uid;
  if v_role is distinct from 'admin' then
    raise exception 'Chỉ Quản trị viên (Admin) mới có quyền xóa tài khoản Học sinh.';
  end if;

  select u.role into v_target_role from public.users u where u.id = p_student_id;
  if v_target_role is distinct from 'student' then
    raise exception 'Chỉ được xóa tài khoản có vai trò Học sinh.';
  end if;

  v_archived_email := 'removed_' || left(p_student_id::text, 8) || '_' || extract(epoch from now())::bigint::text || '@deleted.local';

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

-- 6. Public SECURITY INVOKER wrappers
create or replace function public.admin_provision_student(
  p_engine_secret text,
  p_full_name text,
  p_email text,
  p_password text,
  p_class_id uuid default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.admin_provision_student_internal(
    p_engine_secret, p_full_name, p_email, p_password, p_class_id
  );
$$;

create or replace function public.admin_reset_student_password(
  p_engine_secret text,
  p_student_id uuid,
  p_new_password text
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.admin_reset_student_password_internal(
    p_engine_secret, p_student_id, p_new_password
  );
$$;

create or replace function public.admin_disable_student_account(
  p_engine_secret text,
  p_student_id uuid
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.admin_disable_student_account_internal(
    p_engine_secret, p_student_id
  );
$$;

grant execute on function private.admin_provision_student_internal(text, text, text, text, uuid) to authenticated, service_role;
grant execute on function private.admin_reset_student_password_internal(text, uuid, text) to authenticated, service_role;
grant execute on function private.admin_disable_student_account_internal(text, uuid) to authenticated, service_role;

grant execute on function public.admin_provision_student(text, text, text, text, uuid) to authenticated, service_role;
grant execute on function public.admin_reset_student_password(text, uuid, text) to authenticated, service_role;
grant execute on function public.admin_disable_student_account(text, uuid) to authenticated, service_role;
