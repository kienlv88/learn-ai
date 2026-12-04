-- 1. Private schema for RLS helper functions & auth trigger
create schema if not exists private;
grant usage on schema private to authenticated, service_role;

-- 2. Core tables for Phase 1
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role text not null check (role in ('teacher', 'student')),
  created_at timestamptz not null default now()
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  subject text not null,
  grade_level text not null,
  class_code text not null unique,
  teacher_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.class_members (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved')),
  joined_at timestamptz not null default now(),
  constraint class_members_class_student_unique unique (class_id, student_id)
);

create table if not exists public.question_bank (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.users(id) on delete cascade,
  subject text not null,
  grade_level text not null,
  topic text not null,
  difficulty text not null default 'medium',
  question_type text not null,
  content_json jsonb not null default '{}'::jsonb,
  answer_key_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  title text not null,
  description text not null default '',
  due_date timestamptz,
  time_limit_minutes integer check (time_limit_minutes is null or time_limit_minutes > 0),
  questions_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  answers_json jsonb not null default '{}'::jsonb,
  image_urls text[] not null default '{}'::text[],
  score numeric(5,2),
  ai_feedback_json jsonb default '{}'::jsonb,
  submitted_at timestamptz not null default now(),
  graded_at timestamptz
);

create table if not exists public.student_analytics (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.users(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  weak_topics_json jsonb not null default '[]'::jsonb,
  strengths_json jsonb not null default '[]'::jsonb,
  trend_summary text not null default '',
  updated_at timestamptz not null default now(),
  constraint student_analytics_student_class_unique unique (student_id, class_id)
);

-- 3. Indexes on all foreign keys and lookup columns
create index if not exists classes_teacher_id_idx on public.classes (teacher_id);
create index if not exists class_members_class_id_idx on public.class_members (class_id);
create index if not exists class_members_student_id_idx on public.class_members (student_id);
create index if not exists question_bank_teacher_id_idx on public.question_bank (teacher_id);
create index if not exists question_bank_topic_idx on public.question_bank (teacher_id, subject, grade_level);
create index if not exists assignments_class_id_idx on public.assignments (class_id);
create index if not exists submissions_assignment_id_idx on public.submissions (assignment_id);
create index if not exists submissions_student_id_idx on public.submissions (student_id);
create index if not exists student_analytics_student_id_idx on public.student_analytics (student_id);
create index if not exists student_analytics_class_id_idx on public.student_analytics (class_id);

-- 4. Private RLS helper functions (non-exposed schema, explicit auth.uid() checks, search_path locked)
create or replace function private.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.role
  from public.users u
  where u.id = (select auth.uid());
$$;

create or replace function private.is_class_teacher(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.classes c
    where c.id = p_class_id
      and c.teacher_id = (select auth.uid())
  );
$$;

create or replace function private.is_class_member(p_class_id uuid, p_approved_only boolean default false)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.class_members cm
    where cm.class_id = p_class_id
      and cm.student_id = (select auth.uid())
      and (not p_approved_only or cm.status = 'approved')
  );
$$;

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
  );
$$;

create or replace function private.is_assignment_teacher(p_assignment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.assignments a
    join public.classes c on c.id = a.class_id
    where a.id = p_assignment_id
      and c.teacher_id = (select auth.uid())
  );
$$;

create or replace function private.can_student_submit_assignment(p_assignment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.assignments a
    join public.class_members cm on cm.class_id = a.class_id
    where a.id = p_assignment_id
      and cm.student_id = (select auth.uid())
      and cm.status = 'approved'
  );
$$;

grant execute on function private.current_user_role() to authenticated, service_role;
grant execute on function private.is_class_teacher(uuid) to authenticated, service_role;
grant execute on function private.is_class_member(uuid, boolean) to authenticated, service_role;
grant execute on function private.shares_class_with_user(uuid) to authenticated, service_role;
grant execute on function private.is_assignment_teacher(uuid) to authenticated, service_role;
grant execute on function private.can_student_submit_assignment(uuid) to authenticated, service_role;

-- 5. Auth signup trigger: sync auth.users -> public.users & app_metadata
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_full_name text;
begin
  v_role := case
    when (new.raw_user_meta_data ->> 'role') in ('teacher', 'student')
      then (new.raw_user_meta_data ->> 'role')
    else 'student'
  end;

  v_full_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1));

  insert into public.users (id, email, full_name, role)
  values (new.id, new.email, v_full_name, v_role)
  on conflict (id) do update
    set email = excluded.email,
        full_name = excluded.full_name;

  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', v_role)
  where id = new.id;

  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'auth'
      and c.relname = 'users'
      and t.tgname = 'on_auth_user_created'
  ) then
    create trigger on_auth_user_created
      after insert on auth.users
      for each row execute function private.handle_new_user();
  end if;
end $$;

-- 6. Enable RLS & Data API Grants
alter table public.users enable row level security;
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.question_bank enable row level security;
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;
alter table public.student_analytics enable row level security;

grant select, insert, update, delete on public.users, public.classes, public.class_members, public.question_bank, public.assignments, public.submissions, public.student_analytics to authenticated, service_role;

-- 7. RLS Policies
create policy "users_select_own_or_shared_class"
  on public.users for select
  to authenticated
  using (
    id = (select auth.uid())
    or (select private.shares_class_with_user(id))
  );

create policy "users_insert_self"
  on public.users for insert
  to authenticated
  with check (
    id = (select auth.uid())
    and role in ('teacher', 'student')
  );

create policy "users_update_self_immutable_role"
  on public.users for update
  to authenticated
  using (id = (select auth.uid()))
  with check (
    id = (select auth.uid())
    and role = (select private.current_user_role())
  );

create policy "classes_select_teacher_or_member"
  on public.classes for select
  to authenticated
  using (
    teacher_id = (select auth.uid())
    or (select private.is_class_member(id, false))
  );

create policy "classes_insert_teacher_only"
  on public.classes for insert
  to authenticated
  with check (
    teacher_id = (select auth.uid())
    and (select private.current_user_role()) = 'teacher'
  );

create policy "classes_update_teacher_only"
  on public.classes for update
  to authenticated
  using (teacher_id = (select auth.uid()))
  with check (teacher_id = (select auth.uid()));

create policy "classes_delete_teacher_only"
  on public.classes for delete
  to authenticated
  using (teacher_id = (select auth.uid()));

create policy "class_members_select_student_or_teacher"
  on public.class_members for select
  to authenticated
  using (
    student_id = (select auth.uid())
    or (select private.is_class_teacher(class_id))
  );

create policy "class_members_insert_student_or_teacher"
  on public.class_members for insert
  to authenticated
  with check (
    (
      student_id = (select auth.uid())
      and (select private.current_user_role()) = 'student'
      and status = 'pending'
    )
    or (select private.is_class_teacher(class_id))
  );

create policy "class_members_update_teacher_only"
  on public.class_members for update
  to authenticated
  using ((select private.is_class_teacher(class_id)))
  with check ((select private.is_class_teacher(class_id)));

create policy "class_members_delete_student_or_teacher"
  on public.class_members for delete
  to authenticated
  using (
    student_id = (select auth.uid())
    or (select private.is_class_teacher(class_id))
  );

create policy "question_bank_select_owner_teacher"
  on public.question_bank for select
  to authenticated
  using (
    teacher_id = (select auth.uid())
    and (select private.current_user_role()) = 'teacher'
  );

create policy "question_bank_insert_owner_teacher"
  on public.question_bank for insert
  to authenticated
  with check (
    teacher_id = (select auth.uid())
    and (select private.current_user_role()) = 'teacher'
  );

create policy "question_bank_update_owner_teacher"
  on public.question_bank for update
  to authenticated
  using (teacher_id = (select auth.uid()))
  with check (teacher_id = (select auth.uid()));

create policy "question_bank_delete_owner_teacher"
  on public.question_bank for delete
  to authenticated
  using (teacher_id = (select auth.uid()));

create policy "assignments_select_teacher_or_approved_student"
  on public.assignments for select
  to authenticated
  using (
    (select private.is_class_teacher(class_id))
    or (select private.is_class_member(class_id, true))
  );

create policy "assignments_insert_teacher_only"
  on public.assignments for insert
  to authenticated
  with check ((select private.is_class_teacher(class_id)));

create policy "assignments_update_teacher_only"
  on public.assignments for update
  to authenticated
  using ((select private.is_class_teacher(class_id)))
  with check ((select private.is_class_teacher(class_id)));

create policy "assignments_delete_teacher_only"
  on public.assignments for delete
  to authenticated
  using ((select private.is_class_teacher(class_id)));

create policy "submissions_select_student_or_teacher"
  on public.submissions for select
  to authenticated
  using (
    student_id = (select auth.uid())
    or (select private.is_assignment_teacher(assignment_id))
  );

create policy "submissions_insert_approved_student"
  on public.submissions for insert
  to authenticated
  with check (
    student_id = (select auth.uid())
    and (select private.current_user_role()) = 'student'
    and (select private.can_student_submit_assignment(assignment_id))
  );

create policy "submissions_update_teacher_or_ungraded_student"
  on public.submissions for update
  to authenticated
  using (
    (select private.is_assignment_teacher(assignment_id))
    or (student_id = (select auth.uid()) and graded_at is null)
  )
  with check (
    (select private.is_assignment_teacher(assignment_id))
    or (
      student_id = (select auth.uid())
      and graded_at is null
      and score is null
    )
  );

create policy "submissions_delete_teacher_only"
  on public.submissions for delete
  to authenticated
  using ((select private.is_assignment_teacher(assignment_id)));

create policy "student_analytics_select_student_or_teacher"
  on public.student_analytics for select
  to authenticated
  using (
    student_id = (select auth.uid())
    or (select private.is_class_teacher(class_id))
  );

create policy "student_analytics_insert_teacher_only"
  on public.student_analytics for insert
  to authenticated
  with check ((select private.is_class_teacher(class_id)));

create policy "student_analytics_update_teacher_only"
  on public.student_analytics for update
  to authenticated
  using ((select private.is_class_teacher(class_id)))
  with check ((select private.is_class_teacher(class_id)));

create policy "student_analytics_delete_teacher_only"
  on public.student_analytics for delete
  to authenticated
  using ((select private.is_class_teacher(class_id)));
