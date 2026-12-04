-- 1. Extend public.assignments with status ('draft' | 'published') and total_points
alter table public.assignments
  add column if not exists status text not null default 'published' check (status in ('draft', 'published')),
  add column if not exists total_points numeric(6,2) not null default 10;

create index if not exists assignments_class_status_idx
  on public.assignments (class_id, status, created_at desc);

-- Tighten RLS so students only see published assignments
alter policy "assignments_select_teacher_or_approved_student"
  on public.assignments
  using (
    (select private.is_class_teacher(class_id))
    or (
      status = 'published'
      and (select private.is_class_member(class_id, true))
    )
  );

-- Ensure students can only submit to published assignments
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
      and a.status = 'published'
      and cm.student_id = (select auth.uid())
      and cm.status = 'approved'
  );
$$;

-- 2. Server-authoritative exam timer & draft answers table
create table if not exists public.assignment_attempts (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  draft_answers_json jsonb not null default '{}'::jsonb,
  submitted_at timestamptz,
  constraint assignment_attempts_assignment_student_unique unique (assignment_id, student_id)
);

create index if not exists assignment_attempts_assignment_id_idx
  on public.assignment_attempts (assignment_id);
create index if not exists assignment_attempts_student_id_idx
  on public.assignment_attempts (student_id);

alter table public.assignment_attempts enable row level security;
grant select, insert, update on public.assignment_attempts to authenticated, service_role;

create policy "assignment_attempts_select_student_or_teacher"
  on public.assignment_attempts for select
  to authenticated
  using (
    student_id = (select auth.uid())
    or (select private.is_assignment_teacher(assignment_id))
  );

create policy "assignment_attempts_insert_approved_student"
  on public.assignment_attempts for insert
  to authenticated
  with check (
    student_id = (select auth.uid())
    and (select private.current_user_role()) = 'student'
    and (select private.can_student_submit_assignment(assignment_id))
  );

create policy "assignment_attempts_update_own_active"
  on public.assignment_attempts for update
  to authenticated
  using (
    student_id = (select auth.uid())
    and submitted_at is null
  )
  with check (
    student_id = (select auth.uid())
  );

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'submissions_assignment_student_unique'
      and conrelid = 'public.submissions'::regclass
  ) then
    alter table public.submissions
      add constraint submissions_assignment_student_unique unique (assignment_id, student_id);
  end if;
end $$;
