-- 1. Live Classroom Roll-Call / Attendance Table
create table if not exists public.class_attendance (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.users(id) on delete cascade,
  session_date date not null default current_date,
  status text not null default 'present' check (status in ('present', 'late', 'absent')),
  checked_in_at timestamptz not null default now(),
  stars integer not null default 0,
  constraint class_attendance_unique unique (class_id, student_id, session_date)
);

create index if not exists class_attendance_class_date_idx
  on public.class_attendance (class_id, session_date);
create index if not exists class_attendance_student_id_idx
  on public.class_attendance (student_id);

alter table public.class_attendance enable row level security;
grant select, insert, update, delete on public.class_attendance to authenticated, service_role;

create policy "class_attendance_select_class_participants"
  on public.class_attendance for select
  to authenticated
  using (
    (select private.is_class_teacher(class_id))
    or (select private.is_class_member(class_id, true))
  );

create policy "class_attendance_insert_teacher_or_self_student"
  on public.class_attendance for insert
  to authenticated
  with check (
    (select private.is_class_teacher(class_id))
    or (
      student_id = (select auth.uid())
      and status = 'present'
      and stars = 0
      and (select private.is_class_member(class_id, true))
    )
  );

create policy "class_attendance_update_teacher_or_self_student"
  on public.class_attendance for update
  to authenticated
  using (
    (select private.is_class_teacher(class_id))
    or (
      student_id = (select auth.uid())
      and (select private.is_class_member(class_id, true))
    )
  )
  with check (
    (select private.is_class_teacher(class_id))
    or (
      student_id = (select auth.uid())
      and status = 'present'
      and (select private.is_class_member(class_id, true))
    )
  );

create policy "class_attendance_delete_teacher_only"
  on public.class_attendance for delete
  to authenticated
  using ((select private.is_class_teacher(class_id)));

-- 2. Classroom Shared Exercise Photos Table (projected on Smartboard)
create table if not exists public.classroom_shared_works (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  author_id uuid not null references public.users(id) on delete cascade,
  author_name text not null,
  author_role text not null check (author_role in ('teacher', 'student')),
  caption text not null default '',
  storage_path text not null,
  is_pinned_on_board boolean not null default false,
  teacher_comment text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists classroom_shared_works_class_idx
  on public.classroom_shared_works (class_id, created_at desc);
create index if not exists classroom_shared_works_author_idx
  on public.classroom_shared_works (author_id);

alter table public.classroom_shared_works enable row level security;
grant select, insert, update, delete on public.classroom_shared_works to authenticated, service_role;

create policy "classroom_shared_works_select_participants"
  on public.classroom_shared_works for select
  to authenticated
  using (
    (select private.is_class_teacher(class_id))
    or (select private.is_class_member(class_id, true))
  );

create policy "classroom_shared_works_insert_participants"
  on public.classroom_shared_works for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and (
      (select private.is_class_teacher(class_id))
      or (select private.is_class_member(class_id, true))
    )
  );

create policy "classroom_shared_works_update_teacher_or_author"
  on public.classroom_shared_works for update
  to authenticated
  using (
    (select private.is_class_teacher(class_id))
    or author_id = (select auth.uid())
  )
  with check (
    (select private.is_class_teacher(class_id))
    or author_id = (select auth.uid())
  );

create policy "classroom_shared_works_delete_teacher_or_author"
  on public.classroom_shared_works for delete
  to authenticated
  using (
    (select private.is_class_teacher(class_id))
    or author_id = (select auth.uid())
  );

-- 3. Private Storage Bucket for Live Shared Exercise Photos
insert into storage.buckets (id, name, public, file_size_limit)
values ('classroom-shares', 'classroom-shares', false, 15728640)
on conflict (id) do nothing;

create or replace function private.can_upload_classroom_share(p_object_name text)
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

  return v_user_id = (select auth.uid())
     and (private.is_class_teacher(v_class_id) or private.is_class_member(v_class_id, true));
end;
$$;

create or replace function private.can_read_classroom_share(p_object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_seg1 text;
  v_class_id uuid;
begin
  v_seg1 := split_part(p_object_name, '/', 1);
  if v_seg1 !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  v_class_id := v_seg1::uuid;
  return private.is_class_teacher(v_class_id) or private.is_class_member(v_class_id, true);
end;
$$;

grant execute on function private.can_upload_classroom_share(text) to authenticated, service_role;
grant execute on function private.can_read_classroom_share(text) to authenticated, service_role;

create policy "classroom_shares_storage_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'classroom-shares'
    and (select private.can_read_classroom_share(name))
  );

create policy "classroom_shares_storage_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'classroom-shares'
    and (select private.can_upload_classroom_share(name))
  );

create policy "classroom_shares_storage_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'classroom-shares'
    and (select private.can_upload_classroom_share(name))
  )
  with check (
    bucket_id = 'classroom-shares'
    and (select private.can_upload_classroom_share(name))
  );

create policy "classroom_shares_storage_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'classroom-shares'
    and (select private.can_upload_classroom_share(name))
  );

-- 4. Allow approved classmates in the same class to see classmates' desks in Virtual Classroom Simulation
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
    from public.class_members cm_self
    join public.class_members cm_peer on cm_peer.class_id = cm_self.class_id
    where cm_self.student_id = (select auth.uid())
      and cm_self.status = 'approved'
      and cm_peer.student_id = p_target_user_id
      and cm_peer.status = 'approved'
  );
$$;

alter policy "class_members_select_student_or_teacher"
  on public.class_members
  using (
    student_id = (select auth.uid())
    or (select private.is_class_teacher(class_id))
    or (
      status = 'approved'
      and (select private.is_class_member(class_id, true))
    )
  );
