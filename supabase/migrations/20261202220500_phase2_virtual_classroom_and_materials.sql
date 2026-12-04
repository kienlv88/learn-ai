-- 1. Extend public.classes for Phase 2 Virtual Classroom
alter table public.classes
  add column if not exists description text not null default '',
  add column if not exists room_key text not null default substr(md5(gen_random_uuid()::text), 1, 16),
  add column if not exists is_live boolean not null default false;

-- 2. Class materials & lecture recordings table
create table if not exists public.class_materials (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  uploaded_by uuid not null references public.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  material_type text not null check (material_type in ('document', 'video', 'recording', 'link')),
  file_url text not null default '',
  storage_path text,
  file_name text,
  file_size bigint,
  created_at timestamptz not null default now()
);

create index if not exists class_materials_class_id_idx
  on public.class_materials (class_id, created_at desc);
create index if not exists class_materials_uploaded_by_idx
  on public.class_materials (uploaded_by);

alter table public.class_materials enable row level security;
grant select, insert, update, delete on public.class_materials to authenticated, service_role;

create policy "class_materials_select_teacher_or_approved_student"
  on public.class_materials for select
  to authenticated
  using (
    (select private.is_class_teacher(class_id))
    or (select private.is_class_member(class_id, true))
  );

create policy "class_materials_insert_teacher_only"
  on public.class_materials for insert
  to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and (select private.is_class_teacher(class_id))
  );

create policy "class_materials_update_teacher_only"
  on public.class_materials for update
  to authenticated
  using ((select private.is_class_teacher(class_id)))
  with check ((select private.is_class_teacher(class_id)));

create policy "class_materials_delete_teacher_only"
  on public.class_materials for delete
  to authenticated
  using ((select private.is_class_teacher(class_id)));

-- 3. In-class live chat messages table
create table if not exists public.class_messages (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  sender_id uuid not null references public.users(id) on delete cascade,
  sender_name text not null,
  sender_role text not null check (sender_role in ('teacher', 'student')),
  content text not null check (char_length(trim(content)) > 0 and char_length(content) <= 2000),
  created_at timestamptz not null default now()
);

create index if not exists class_messages_class_id_idx
  on public.class_messages (class_id, created_at asc);
create index if not exists class_messages_sender_id_idx
  on public.class_messages (sender_id);

alter table public.class_messages enable row level security;
grant select, insert, delete on public.class_messages to authenticated, service_role;

create policy "class_messages_select_teacher_or_approved_student"
  on public.class_messages for select
  to authenticated
  using (
    (select private.is_class_teacher(class_id))
    or (select private.is_class_member(class_id, true))
  );

create policy "class_messages_insert_teacher_or_approved_student"
  on public.class_messages for insert
  to authenticated
  with check (
    sender_id = (select auth.uid())
    and (
      (select private.is_class_teacher(class_id))
      or (select private.is_class_member(class_id, true))
    )
  );

create policy "class_messages_delete_teacher_or_sender"
  on public.class_messages for delete
  to authenticated
  using (
    sender_id = (select auth.uid())
    or (select private.is_class_teacher(class_id))
  );

-- 4. Private Storage Bucket & Path-Scoped RLS for Class Materials / Recordings
insert into storage.buckets (id, name, public, file_size_limit)
values ('class-materials', 'class-materials', false, 104857600)
on conflict (id) do nothing;

create or replace function private.can_manage_class_storage(p_object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_first_segment text;
  v_class_id uuid;
begin
  v_first_segment := split_part(p_object_name, '/', 1);
  if v_first_segment !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  v_class_id := v_first_segment::uuid;
  return private.is_class_teacher(v_class_id);
end;
$$;

create or replace function private.can_read_class_storage(p_object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_first_segment text;
  v_class_id uuid;
begin
  v_first_segment := split_part(p_object_name, '/', 1);
  if v_first_segment !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  v_class_id := v_first_segment::uuid;
  return private.is_class_teacher(v_class_id) or private.is_class_member(v_class_id, true);
end;
$$;

grant execute on function private.can_manage_class_storage(text) to authenticated, service_role;
grant execute on function private.can_read_class_storage(text) to authenticated, service_role;

create policy "class_materials_storage_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'class-materials'
    and (select private.can_read_class_storage(name))
  );

create policy "class_materials_storage_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'class-materials'
    and (select private.can_manage_class_storage(name))
  );

create policy "class_materials_storage_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'class-materials'
    and (select private.can_manage_class_storage(name))
  )
  with check (
    bucket_id = 'class-materials'
    and (select private.can_manage_class_storage(name))
  );

create policy "class_materials_storage_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'class-materials'
    and (select private.can_manage_class_storage(name))
  );

-- 5. Enable Realtime Postgres Changes for class_messages and classes
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'class_messages'
  ) then
    alter publication supabase_realtime add table public.class_messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'classes'
  ) then
    alter publication supabase_realtime add table public.classes;
  end if;
end $$;
