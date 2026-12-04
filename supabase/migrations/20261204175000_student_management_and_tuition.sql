-- ==========================================================
-- Teacher Student Account Registry & Tuition Fee Management
-- ==========================================================

-- 1. Track every student account provisioned or managed by a teacher
create table if not exists public.teacher_managed_students (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.users(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  parent_phone text not null default '',
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (teacher_id, student_id)
);

create index if not exists idx_teacher_managed_students_teacher
  on public.teacher_managed_students (teacher_id, created_at desc);

create index if not exists idx_teacher_managed_students_student
  on public.teacher_managed_students (student_id);

alter table public.teacher_managed_students enable row level security;

grant select, insert, update, delete on public.teacher_managed_students to authenticated, service_role;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'teacher_managed_students'
      and policyname = 'tms_teacher_manage_own'
  ) then
    create policy "tms_teacher_manage_own"
      on public.teacher_managed_students for all
      to authenticated
      using (teacher_id = (select auth.uid()))
      with check (teacher_id = (select auth.uid()));
  end if;
end $$;

-- 2. Tuition Fee Records per student / class / billing period
create table if not exists public.student_tuition_records (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.users(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  class_id uuid references public.classes(id) on delete set null,
  billing_period text not null,
  amount_due integer not null default 0 check (amount_due >= 0),
  amount_paid integer not null default 0 check (amount_paid >= 0),
  status text not null default 'unpaid' check (status in ('unpaid', 'partial', 'paid')),
  due_date date,
  paid_at timestamptz,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tuition_teacher_period
  on public.student_tuition_records (teacher_id, created_at desc);

create index if not exists idx_tuition_student
  on public.student_tuition_records (student_id);

create index if not exists idx_tuition_class
  on public.student_tuition_records (class_id);

alter table public.student_tuition_records enable row level security;

grant select, insert, update, delete on public.student_tuition_records to authenticated, service_role;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'student_tuition_records'
      and policyname = 'tuition_teacher_manage_own'
  ) then
    create policy "tuition_teacher_manage_own"
      on public.student_tuition_records for all
      to authenticated
      using (teacher_id = (select auth.uid()))
      with check (teacher_id = (select auth.uid()));
  end if;
end $$;

-- 3. Backfill existing class students into teacher_managed_students so the registry is immediately populated
insert into public.teacher_managed_students (teacher_id, student_id)
select distinct c.teacher_id, cm.student_id
from public.class_members cm
join public.classes c on c.id = cm.class_id
on conflict (teacher_id, student_id) do nothing;

-- 4. Allow teacher to read profiles of students in teacher_managed_students even before they join a class
create or replace function private.shares_class_with_user(p_target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.classes c
    join public.class_members cm on cm.class_id = c.id
    where (c.teacher_id = (select auth.uid()) and cm.student_id = p_target_user_id)
       or (cm.student_id = (select auth.uid()) and c.teacher_id = p_target_user_id)
  )
  or exists (
    select 1
    from public.teacher_managed_students tms
    where tms.teacher_id = (select auth.uid())
      and tms.student_id = p_target_user_id
  );
$$;

-- 5. Enhance teacher_provision_student_internal to allow optional p_class_id (null allowed) & auto-record in teacher_managed_students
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

    insert into public.teacher_managed_students (teacher_id, student_id)
    values (v_uid, v_existing_id)
    on conflict (teacher_id, student_id) do nothing;

    if p_class_id is not null and p_auto_enroll then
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

-- 6. Secure RPC: Teacher resets a managed student's password
create or replace function private.teacher_reset_student_password_internal(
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
  v_expected_secret text;
  v_target_role text;
  v_is_managed boolean;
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

  if length(coalesce(p_new_password, '')) < 6 then
    raise exception 'Mật khẩu mới phải có ít nhất 6 ký tự.';
  end if;

  select u.role into v_target_role
  from public.users u
  where u.id = p_student_id;

  if v_target_role is distinct from 'student' then
    raise exception 'Chỉ được đặt lại mật khẩu cho tài khoản Học sinh.';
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

  update auth.users
  set encrypted_password = extensions.crypt(p_new_password, extensions.gen_salt('bf')),
      updated_at = now()
  where id = p_student_id;

  return true;
end;
$$;

create or replace function public.teacher_reset_student_password(
  p_engine_secret text,
  p_student_id uuid,
  p_new_password text
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  select private.teacher_reset_student_password_internal(
    p_engine_secret,
    p_student_id,
    p_new_password
  );
$$;

grant execute on function private.teacher_reset_student_password_internal(text, uuid, text) to authenticated, service_role;
grant execute on function public.teacher_reset_student_password(text, uuid, text) to authenticated, service_role;
